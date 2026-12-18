import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner, TerritoryCell } from '../types';
import { InputManager } from '../core/InputManager';
import { Player } from '../entities/Player';
import { CombatEngine } from '../core/CombatEngine';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { createFortification, FortificationType } from '../entities/Fortification';
import { HostManager } from '../core/HostManager';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { DebugFlags } from '../config/DebugFlags';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { SaveSystem } from '../systems/SaveSystem';
import { AwarenessSystem } from '../systems/AwarenessSystem';
import { SpawnSystem } from '../systems/SpawnSystem';
import { LootSystem } from '../systems/LootSystem';
import { PackManager } from '../core/PackManager';
import { Stalker } from '../entities/Stalker';
import { PackRecord } from '../types';
import { HeartStone } from '../entities/HeartStone';
import { FortificationEntity } from '../entities/FortificationEntity';
import { BlightNightSystem } from '../systems/BlightNightSystem';
import { TrapSystem } from '../systems/TrapSystem';
import { TrapInventory, TrapType } from '../traps/TrapInventory';
import { NetworkManager } from '../network/NetworkManager';

/**
 * MainScene (Tactical Grid View) — Now with Infinite Horizon Exploration
 * 
 * Displays the 100x100 territory with player-following and fog of war.
 */
export class MainScene extends Phaser.Scene {
    private worldState!: WorldState;
    private inputManager!: InputManager;
    private combatEngine!: CombatEngine;
    private player!: Player;
    private spiderBot!: SpiderBot;
    private enemies!: EnemyPool;
    private telemetryBuffer!: TelemetryBuffer;
    private saveSystem?: SaveSystem;
    private awarenessSystem!: AwarenessSystem;
    private packManager!: PackManager;
    private spawnSystem!: SpawnSystem;
    private lootSystem!: LootSystem;
    private heartStoneEntity!: HeartStone;
    private fortificationEntities = new Map<string, FortificationEntity>();
    private blightNightSystem!: BlightNightSystem;
    private trapSystem!: TrapSystem;
    private watchClosedHandler?: () => void;
    
    private gridGraphics: Phaser.GameObjects.Graphics | null = null;
    private structureGraphics: Phaser.GameObjects.Graphics | null = null;
    private tileImages: Phaser.GameObjects.Image[] = [];
    private tileImageIndex: number = 0;
    private cellSize: number = 40;
    private margin: number = 80;
    private lastRenderedCamCellX: number = -999;
    private lastRenderedCamCellY: number = -999;
    public territoryDirty: boolean = true;
    private fragment: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc | null = null;
    private fragmentPos: { x: number, y: number } | null = null;
    private beaconVisuals = new Map<string, { aura: Phaser.GameObjects.Arc; core: Phaser.GameObjects.Arc; label?: Phaser.GameObjects.Text }>();
    private lastInteractPrompt: string = '';
    private projectileSystem!: ProjectileSystem;
    private combatSystem!: CombatSystem;

    constructor() {
        super('MainScene');
    }

    public init() {
        this.worldState = this.registry.get('worldState');
        this.inputManager = new InputManager(this);
        this.combatEngine = new CombatEngine(this);
        this.telemetryBuffer = new TelemetryBuffer(this.worldState.getTelemetry());
        console.log('[MainScene] Persistent World Engine initialized.');
    }

    public create() {
        const totalSize = (WorldState.GRID_SIZE * this.cellSize) + (this.margin * 2); 
        this.physics.world.setBounds(0, 0, totalSize, totalSize);
        this.cameras.main.setBounds(0, 0, totalSize, totalSize);
        console.log(`[MainScene] Bounds stabilized at ${totalSize}px`);
        
        // No solid background rectangle - allowing canvas transparency/darkness

        // World background: the map.png art stretched across the full world canvas
        const mapBg = this.add.image(totalSize / 2, totalSize / 2, 'map_bg');
        mapBg.setDisplaySize(totalSize, totalSize);
        mapBg.setDepth(0);

        this.gridGraphics = this.add.graphics();
        this.gridGraphics.setDepth(1);

        this.structureGraphics = this.add.graphics();
        this.structureGraphics.setDepth(3);
        
        // 2. Instantiate & Hydrate Player & Follower from persisted profile
        const centerPos = (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin;
        const profile = this.worldState.getPlayerProfile();
        const hasSavedPos = Boolean(
            profile?.lastPos &&
            Number.isFinite(profile.lastPos.x) &&
            Number.isFinite(profile.lastPos.y) &&
            profile.lastPos.x >= 0 && profile.lastPos.x <= totalSize &&
            profile.lastPos.y >= 0 && profile.lastPos.y <= totalSize
        );
        const spawnX = hasSavedPos ? profile.lastPos!.x : centerPos;
        const spawnY = hasSavedPos ? profile.lastPos!.y : centerPos;

        this.projectileSystem = new ProjectileSystem(this);
        this.player = new Player(this, spawnX, spawnY, this.combatEngine, this.inputManager, this.projectileSystem);
        this.player.setDepth(5);
        if (profile) {
            this.player.hydrateFromProfile(profile);
        }

        const sparkySpawnX = Math.max(0, Math.min(totalSize, spawnX - 50));
        this.spiderBot = new SpiderBot(this, sparkySpawnX, spawnY, this.player);
        this.spiderBot.setDepth(5);
        if (profile?.sparky) {
            this.spiderBot.deserialize(profile.sparky);
        }

        // 3. Enemy Pool
        const resistanceProfile = this.telemetryBuffer.getResistanceProfile();
        this.enemies = new EnemyPool(this, this.player, resistanceProfile);

        // 3a. Awareness, PackManager, Spawn & Trap Systems
        this.packManager = new PackManager();
        this.awarenessSystem = new AwarenessSystem(this, this.player, this.enemies.getChildren() as Stalker[]);
        this.spawnSystem = new SpawnSystem(
            this,
            this.worldState,
            this.player,
            this.enemies,
            this.packManager,
            this.awarenessSystem,
            this.cellSize,
            this.margin
        );
        this.trapSystem = new TrapSystem(this, this.worldState, this.player, { isDungeonMode: false });
        this.trapSystem.registerEnemyGroup(this.enemies);

        // 3b. Combat System
        this.combatSystem = new CombatSystem(this, this.player, this.spiderBot, this.projectileSystem, this.telemetryBuffer);
        this.combatSystem.registerEnemyGroup(this.enemies);

        this.setupCombatListeners();

        // 3c. Loot System
        this.lootSystem = new LootSystem(this, this.worldState, this.player, this.spiderBot, this.cellSize, this.margin);

        // 4. Camera Follow (world/entities stay at cameraZoom = 2; fixed HUD lives in HudScene at zoom 1.0)
        this.cameras.main.setZoom(GameConfig.world.cameraZoom); 
        this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

        this.createHeartStoneVisual(centerPos);

        // Restore active fortifications
        this.worldState.getStructures().forEach(record => {
            const entity = new FortificationEntity(this, record, this.cellSize, this.margin);
            this.fortificationEntities.set(`${record.r}_${record.c}`, entity);
        });

        // Restore active beacons
        this.worldState.getBeacons().forEach(b => {
            this.createBeaconEntity(b.r, b.c);
        });

        const hostManager = this.registry.get('hostManager') as HostManager;
        if (hostManager && this.worldState) {
            this.saveSystem = new SaveSystem(hostManager, this.worldState);
            this.saveSystem.setSyncCallback(() => {
                this.syncProfileToWorldState();
            });
            this.saveSystem.startAutosave();
        }

        // Initialize Blight Night System
        this.blightNightSystem = new BlightNightSystem(
            this,
            this.worldState,
            this.player,
            this.heartStoneEntity,
            this.lootSystem,
            this.fortificationEntities,
            hostManager,
            this.saveSystem,
            this.cellSize,
            this.margin
        );
        const hordeGroup = this.blightNightSystem.getHordeGroup();
        this.combatSystem.registerEnemyGroup(hordeGroup);
        this.trapSystem.registerEnemyGroup(hordeGroup);
        this.fortificationEntities.forEach(entity => this.wireFortificationPhysics(entity));

        const offlineReport = this.blightNightSystem.checkOfflineBlightNight();
        if (offlineReport) {
            this.game?.events?.emit?.(Events.HUD_PROMPT, offlineReport);
        }

        this.setupPerimeterBuildKeys();
        this.installDebugHotkeys();

        // 6. The Unravelling (90s Real-time siege)
        this.time.addEvent({
            delay: 90000,
            callback: () => this.executeUnravelling(),
            loop: true
        });

        this.renderGrid();

        // Resume physics when Weaver's Watch closes
        this.watchClosedHandler = () => {
            this.physics.resume();
        };
        this.game.events.on(Events.WATCH_CLOSED, this.watchClosedHandler);

        const onOverworldResume = () => {
            if (this.cameras?.main) this.cameras.main.setVisible(true);
            const resumedProfile = this.worldState?.getPlayerProfile();
            if (resumedProfile && this.player) {
                this.player.hydrateFromProfile(resumedProfile);
            }
            if (resumedProfile?.sparky && this.spiderBot) {
                this.spiderBot.deserialize(resumedProfile.sparky);
            }
            if (this.gridGraphics) this.renderGrid();
            this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
        };

        this.events.on('wake', onOverworldResume);
        this.events.on('resume', onOverworldResume);

        this.events.on('shutdown', () => {
            DebugFlags.uninstall(this);
            this.lastInteractPrompt = '';
            this.game?.events?.emit?.(Events.HUD_INTERACT_PROMPT, '');
            if (this.watchClosedHandler) {
                this.game?.events?.off?.(Events.WATCH_CLOSED, this.watchClosedHandler);
                this.watchClosedHandler = undefined;
            }
            if (this.input?.keyboard && typeof this.input.keyboard.off === 'function') {
                this.input.keyboard.off('keydown-Z');
                this.input.keyboard.off('keydown-X');
                this.input.keyboard.off('keydown-C');
                this.input.keyboard.off('keydown-V');
                this.input.keyboard.off('keydown-R');
                this.input.keyboard.off('keydown-U');
            }
            this.saveSystem?.destroy();
            this.awarenessSystem?.destroy();
            this.spawnSystem?.destroy();
            this.lootSystem?.destroy();
            this.trapSystem?.destroy();
            this.blightNightSystem?.destroy();
            this.inputManager?.destroy?.();
            this.heartStoneEntity?.destroy();
            this.fortificationEntities.forEach(f => f.destroy());
            this.fortificationEntities.clear();
        });

        // Restore fragment from profile if exists
        if (profile?.fragment) {
            this.fragmentPos = { ...profile.fragment };
            if (this.textures?.exists('scarf_fragment')) {
                const fragSprite = this.add.sprite(profile.fragment.x, profile.fragment.y, 'scarf_fragment').setDepth(4);
                if (this.anims?.exists('scarf_fragment_flutter')) {
                    fragSprite.play('scarf_fragment_flutter');
                }
                this.fragment = fragSprite;
            } else {
                this.fragment = this.add.circle(profile.fragment.x, profile.fragment.y, 12, 0xd03030).setDepth(4);
            }
        }
    }

    private createHeartStoneVisual(centerPos: number) {
        this.heartStoneEntity = new HeartStone(this, centerPos, centerPos, this.worldState.getHeartStoneHp());
    }

    private updateHeartStoneVisual() {
        if (!this.heartStoneEntity) return;
        this.heartStoneEntity.updateHp(this.worldState.getHeartStoneHp(), this.worldState.getIsHeartStoneFallen());
    }

    private resolveInteraction(): { prompt: string; execute: () => void } | null {
        if (!this.player || !this.player.active) return null;

        const playerX = this.player.x;
        const playerY = this.player.y;
        const px = Math.floor((playerX - this.margin) / this.cellSize);
        const py = Math.floor((playerY - this.margin) / this.cellSize);

        // 1. Tunnel Entrance
        const tunnels = this.worldState.getTunnels();
        for (const t of tunnels) {
            const tx = this.margin + t.c * this.cellSize + (this.cellSize / 2);
            const ty = this.margin + t.r * this.cellSize + (this.cellSize / 2);
            const dist = Phaser.Math.Distance.Between(playerX, playerY, tx, ty);
            if (dist < 60 && !(this.worldState as any).isPurified(t.r, t.c)) {
                return {
                    prompt: '[E] Descend into the Artery',
                    execute: () => this.deployCombat(t.c, t.r)
                };
            }
        }

        // 2. Base Reclaim (if Heart-Stone is fallen)
        const baseCenterX = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const baseCenterY = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const distToBase = Phaser.Math.Distance.Between(playerX, playerY, baseCenterX, baseCenterY);

        if (this.worldState.getIsHeartStoneFallen()) {
            if (distToBase < 120) {
                return {
                    prompt: '[E] Reclaim the Fallen Heart-Stone',
                    execute: () => this.deployCombat(50, 50)
                };
            }
        } else if (distToBase < 60) {
            // 3. Heart-Stone interact menu: tracking arrows, traps, Watch upgrades
            const maxTracking = GameConfig.bow.trackingCharges;
            const currentTracking = this.player.getTrackingArrows();
            const inv = this.worldState.getInventory();
            const trackingCost = GameConfig.bow.trackingRestockCost;
            const trapCost = GameConfig.traps.restockCostPerTrap;
            const trapInv = this.trapSystem?.getInventory() ?? TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
            const trapsNeeded = trapInv.needsRestock();

            if (currentTracking < maxTracking && inv.threads >= trackingCost) {
                return {
                    prompt: `[E] Restock Tracking Arrows (${trackingCost} T) | [R] Traps (${trapCost} T) | [U] Upgrades`,
                    execute: () => {
                        inv.threads -= trackingCost;
                        this.player.restockTrackingArrows();
                        this.cameras.main.flash(200, 180, 240, 255);
                        console.log('[MainScene] Tracking arrows replenished with White-Root threads.');
                    }
                };
            } else if (trapsNeeded && inv.threads >= trapCost) {
                return {
                    prompt: `[E] Restock Traps (${trapCost} T) | [U] Watch Upgrades`,
                    execute: () => {
                        inv.threads -= trapCost;
                        trapInv.restock(false);
                        this.cameras.main.flash(200, 180, 240, 255);
                        console.log('[MainScene] Traps replenished at Heart-Stone.');
                    }
                };
            } else {
                return {
                    prompt: `[E] Open Weaver's Watch Upgrades`,
                    execute: () => {
                        this.physics.pause();
                        this.scene.launch('WeaversWatch', { spiderBot: this.spiderBot });
                    }
                };
            }
        }

        // 4. Scarf Fragment Recovery
        if (this.fragmentPos) {
            const distFrag = Phaser.Math.Distance.Between(playerX, playerY, this.fragmentPos.x, this.fragmentPos.y);
            if (distFrag < 60) {
                return {
                    prompt: '[E] Reclaim Scarf Fragment',
                    execute: () => {
                        this.player.recoverFragment();
                        this.fragment?.destroy();
                        this.fragment = null;
                        this.fragmentPos = null;
                        const prof = this.worldState.getPlayerProfile();
                        if (prof) prof.fragment = null;
                    }
                };
            }
        }

        // 5. Structure repair / build on base perimeter
        if (this.worldState.isBasePerimeterCell(py, px)) {
            const existing = this.worldState.getStructureAt(py, px);
            if (existing) {
                if (existing.hp < existing.maxHp) {
                    return {
                        prompt: `[E] Repair ${existing.type} (${existing.repairCost} Threads)`,
                        execute: () => this.tryRepairFortification(existing)
                    };
                }
            } else {
                return {
                    prompt: `[E/Z] Wall (30T)  [X] Sentry (45T)  [C] Spikes (25T)  [V] Pit (20T)`,
                    execute: () => this.tryPlaceFortification(py, px, 'wall')
                };
            }
        }

        // 6. Heart-Beacon placement
        const cell = this.worldState.getCell(py, px);
        const beacons = this.worldState.getBeacons();
        const hasBeacon = beacons.some(b => b.r === py && b.c === px);
        if (cell && cell.owner === Owner.HUMAN && !hasBeacon) {
            const inv = this.worldState.getInventory();
            if (inv.threads >= 50) {
                return {
                    prompt: '[E] Place Heart-Beacon (50 Threads)',
                    execute: () => this.tryBuildBeacon()
                };
            }
        }

        // 7. Resource node salvage
        if (this.lootSystem) {
            const nearbyNode = this.lootSystem.findNearbyAvailableNode(playerX, playerY, 60);
            if (nearbyNode && nearbyNode.charges > 0) {
                return {
                    prompt: `[E] Command Sparky to salvage ${nearbyNode.type.toUpperCase()} (${nearbyNode.charges}/3)`,
                    execute: () => {
                        this.lootSystem.commandSparkyToNode(nearbyNode);
                    }
                };
            }
        }

        return null;
    }

    private createBeaconEntity(r: number, c: number) {
        const key = `${r}_${c}`;
        if (this.beaconVisuals.has(key)) return;

        const bx = this.margin + c * this.cellSize + (this.cellSize / 2);
        const by = this.margin + r * this.cellSize + (this.cellSize / 2);

        if (typeof this.add?.circle === 'function') {
            const aura = this.add.circle(bx, by, 120, 0x66eeff, 0.12).setDepth(2);
            const core = this.add.circle(bx, by, 10, 0xd0f8ff, 0.95).setDepth(4);
            let label: Phaser.GameObjects.Text | undefined;
            if (typeof this.add?.text === 'function') {
                label = this.add.text(bx, by + 16, 'BEACON', {
                    fontSize: '10px',
                    color: '#b0f0ff',
                    fontStyle: 'bold'
                }).setOrigin(0.5).setDepth(4);
            }
            this.beaconVisuals.set(key, { aura, core, label });
        }
    }

    private tryBuildBeacon() {
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        const cell = this.worldState.getCell(py, px);
        const inv = this.worldState.getInventory();

        if (this.worldState.getBeacons().length >= 8) {
            console.log('[MainScene] Maximum 8 Heart-Beacons deployed.');
            this.game?.events?.emit(Events.HUD_PROMPT, 'Maximum 8 Beacons deployed.');
            return;
        }

        if (cell && cell.owner === Owner.HUMAN && inv.threads >= 50) {
            (this.worldState as any).inventory.threads -= 50;
            this.worldState.addBeacon(py, px);
            this.createBeaconEntity(py, px);
            console.log(`[MainScene] Heart-Beacon deployed at [${py}:${px}]`);
            if (this.cameras?.main?.flash) {
                this.cameras.main.flash(500, 255, 255, 200);
            }
            this.game?.events?.emit(Events.HUD_PROMPT, 'Heart-Beacon anchored.');
            this.territoryDirty = true;
            this.renderGrid();
        } else {
            console.log('[MainScene] Insufficient threads or invalid location for Beacon.');
            this.game?.events?.emit(Events.HUD_PROMPT, 'Requires 50 threads on Human ground.');
        }
    }

    private installDebugHotkeys() {
        // F1 is registered by BlightNightSystem (gated on DebugFlags.enabled)
        DebugFlags.install(this, {
            onAddThreads: (amount: number) => {
                this.worldState.getInventory().threads += amount;
            },
            onRevealMap: () => {
                for (let r = 0; r < WorldState.GRID_SIZE; r++) {
                    for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                        this.worldState.discoverCell(r, c);
                    }
                }
                this.territoryDirty = true;
                this.renderGrid(true);
                this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
            },
            onTeleportToTunnel: () => {
                const tunnels = this.worldState.getTunnels().filter(t => !this.worldState.isPurified(t.r, t.c));
                const target = tunnels[0] ?? this.worldState.getTunnels()[0];
                if (!target || !this.player) return;
                const tx = this.margin + target.c * this.cellSize + this.cellSize / 2;
                const ty = this.margin + target.r * this.cellSize + this.cellSize / 2;
                this.player.setPosition(tx, ty);
                this.spiderBot?.setPosition(tx - 32, ty);
                this.cameras?.main?.centerOn?.(tx, ty);
            },
            onKillVisibleEnemies: () => {
                const view = this.cameras?.main?.worldView;
                this.enemies?.getChildren().forEach((enemy: any) => {
                    if (!enemy?.active) return;
                    const inView = !view || (
                        enemy.x >= view.x &&
                        enemy.x <= view.right &&
                        enemy.y >= view.y &&
                        enemy.y <= view.bottom
                    );
                    if (inView && typeof enemy.takeDamage === 'function') {
                        enemy.takeDamage(9999, 'holy');
                    }
                });
            }
        });
    }

    private setupPerimeterBuildKeys() {
        if (!this.input?.keyboard) return;

        // Distinct perimeter build hotkeys (Z/X/C/V) so 1/2/3 always select traps cleanly without conflict
        this.input.keyboard.on('keydown-Z', () => this.handlePerimeterKeyBuild('wall'));
        this.input.keyboard.on('keydown-X', () => this.handlePerimeterKeyBuild('sentryTurret'));
        this.input.keyboard.on('keydown-C', () => this.handlePerimeterKeyBuild('spikePit'));
        this.input.keyboard.on('keydown-V', () => this.handlePerimeterKeyBuild('pit'));
        this.input.keyboard.on('keydown-R', () => this.handleRestockTrapsKey());
        this.input.keyboard.on('keydown-U', () => this.handleOpenWatchUpgradesKey());
    }

    private handlePerimeterKeyBuild(type: FortificationType) {
        if (!this.player || !this.player.active) return;
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        if (this.worldState.isBasePerimeterCell(py, px) && !this.worldState.getStructureAt(py, px)) {
            this.tryPlaceFortification(py, px, type);
        }
    }

    private handleRestockTrapsKey() {
        if (!this.player || !this.player.active) return;
        const baseCenterX = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const baseCenterY = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const distToBase = Phaser.Math.Distance.Between(this.player.x, this.player.y, baseCenterX, baseCenterY);
        if (distToBase < 60 && !this.worldState.getIsHeartStoneFallen()) {
            const trapCost = GameConfig.traps.restockCostPerTrap;
            const inv = this.worldState.getInventory();
            const trapInv = this.trapSystem?.getInventory() ?? TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
            if (trapInv.needsRestock() && inv.threads >= trapCost) {
                inv.threads -= trapCost;
                trapInv.restock(false);
                this.cameras.main.flash(200, 180, 240, 255);
                console.log('[MainScene] Traps replenished at Heart-Stone.');
            }
        }
    }

    private handleOpenWatchUpgradesKey() {
        if (!this.player || !this.player.active) return;
        const baseCenterX = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const baseCenterY = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const distToBase = Phaser.Math.Distance.Between(this.player.x, this.player.y, baseCenterX, baseCenterY);
        if (distToBase < 60 && !this.worldState.getIsHeartStoneFallen()) {
            this.physics.pause();
            this.scene.launch('WeaversWatch', { spiderBot: this.spiderBot });
        }
    }

    public tryPlaceFortification(row: number, col: number, type: FortificationType = 'wall') {
        const existing = this.worldState.getStructureAt(row, col);
        if (existing) {
            return this.tryRepairFortification(existing);
        }

        const fortification = createFortification(type);
        const inventory = this.worldState.getInventory();

        if (inventory.threads < fortification.threadCost) {
            console.log('[MainScene] Insufficient threads for base fortification.');
            return false;
        }

        const record = fortification.toRecord(row, col);
        const placed = this.worldState.addStructure(record);
        if (!placed) {
            console.log('[MainScene] A fortification already holds this perimeter sector.');
            return false;
        }

        inventory.threads -= fortification.threadCost;
        const entity = new FortificationEntity(this, record, this.cellSize, this.margin);
        this.fortificationEntities.set(`${row}_${col}`, entity);
        this.wireFortificationPhysics(entity);
        this.blightNightSystem?.computeFlowField();

        console.log(`[MainScene] ${fortification.type} raised at Hollow Haven [${row}:${col}].`);
        this.cameras.main.flash(250, 180, 220, 255);
        this.renderGrid();
        return true;
    }

    private wireFortificationPhysics(entity: FortificationEntity): void {
        if (!this.physics?.add) return;
        const hordeGroup = this.blightNightSystem?.getHordeGroup();
        const hasHordePhysicsGroup = Boolean(hordeGroup && 'getChildren' in hordeGroup);

        if (entity.wallBody && typeof this.physics.add.collider === 'function') {
            if (this.enemies) {
                this.physics.add.collider(this.enemies, entity.wallBody);
            }
            if (hasHordePhysicsGroup) {
                this.physics.add.collider(hordeGroup as Phaser.Physics.Arcade.Group, entity.wallBody);
            }
        }

        if (entity.hazardBody && typeof this.physics.add.overlap === 'function') {
            const onOverlap = (enemy: any) => {
                entity.onEnemyStep(enemy, this.time?.now ?? Date.now());
            };
            if (this.enemies) {
                this.physics.add.overlap(this.enemies, entity.hazardBody, onOverlap);
            }
            if (hasHordePhysicsGroup) {
                this.physics.add.overlap(hordeGroup as Phaser.Physics.Arcade.Group, entity.hazardBody, onOverlap);
            }
        }
    }

    public tryRepairFortification(structure: { id: string; hp: number; maxHp: number; repairCost: number; type: string; r?: number; c?: number }) {
        if (structure.hp >= structure.maxHp) {
            console.log('[MainScene] This fortification is already holding steady.');
            return false;
        }

        const inventory = this.worldState.getInventory();
        if (inventory.threads < structure.repairCost) {
            console.log('[MainScene] Insufficient threads to repair the fortification.');
            return false;
        }

        inventory.threads -= structure.repairCost;
        const amount = Math.ceil(structure.maxHp * 0.35);
        this.worldState.repairStructure(structure.id, amount);
        const key = structure.r !== undefined && structure.c !== undefined ? `${structure.r}_${structure.c}` : null;
        if (key && this.fortificationEntities.has(key)) {
            this.fortificationEntities.get(key)!.repair(amount);
        }
        this.blightNightSystem?.computeFlowField();

        console.log(`[MainScene] ${structure.type} repaired under pressure at Hollow Haven.`);
        this.cameras.main.flash(180, 120, 255, 180);
        this.renderGrid();
        return true;
    }

    private updateDeepPulse() {
        const tunnels = this.worldState.getTunnels();
        const px = this.player.x;
        const py = this.player.y;
        
        let minDist = 99999;
        tunnels.forEach(t => {
            const tx = this.margin + t.c * this.cellSize;
            const ty = this.margin + t.r * this.cellSize;
            const d = Phaser.Math.Distance.Between(px, py, tx, ty) / this.cellSize;
            if (d < minDist) minDist = d;
        });

        // Threshold 15 cells
        if (minDist < 15) {
            const intensity = 1 - (minDist / 15);
            const pulse = (Math.sin(this.time.now / 300) + 1) / 2; // Rhythmic beat
            this.cameras.main.setBackgroundColor(`rgba(20, 0, 10, ${intensity * pulse * 0.5})`);
        } else {
            this.cameras.main.setBackgroundColor('#1a1a1a');
        }
    }

    private executeUnravelling() {
        const hostManager = this.registry.get('hostManager') as HostManager;
        if (!this.blightNightSystem.getIsActive() && !this.blightNightSystem.getIsWarning() && hostManager?.shouldTriggerBlightNight()) {
            this.blightNightSystem.triggerBlightNight();
        }

        const grid = this.worldState.getGrid();
        const beacons = this.worldState.getBeacons();
        const candidates: { r: number, c: number }[] = [];

        // Find boundary human cells
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (grid[r][c].owner === Owner.HUMAN && this.isAdjacentToBlight(r, c)) {
                    candidates.push({ r, c });
                }
            }
        }

        if (candidates.length > 0) {
            const target = candidates[Math.floor(Math.random() * candidates.length)];
            
            // Check Protection: Base (Radius 2), Beacon (Radius 3), or Nexus Purification (Radius 2)
            const isBase = Math.abs(target.r - 50) <= 2 && Math.abs(target.c - 50) <= 2;
            const isProtected = isBase || beacons.some(b => 
                Math.abs(b.r - target.r) <= 3 && Math.abs(b.c - target.c) <= 3
            ) || this.worldState.isPurified(target.r, target.c);

            if (isProtected) {
                console.log(`[MainScene] Safe sector [${target.r}:${target.c}] held against the Unravelling.`);
                if (this.cameras?.main?.flash) this.cameras.main.flash(200, 255, 255, 255);
            } else {
                this.worldState.updateCell(target.r, target.c, Owner.BLIGHT);
                console.log(`[MainScene] The Unravelling has consumed sector [${target.r}:${target.c}]!`);
                if (this.cameras?.main?.shake) this.cameras.main.shake(300, 0.005);
            }
            this.renderGrid();
            this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
        }
    }

    private isAdjacentToBlight(r: number, c: number): boolean {
        const neighbors = [[r-1, c], [r+1, c], [r, c-1], [r, c+1]];
        for (const [nr, nc] of neighbors) {
            if (this.worldState.getCell(nr, nc)?.owner === Owner.BLIGHT) return true;
        }
        return false;
    }

    public update(time: number, delta: number) {
        if (this.scene.isActive('DungeonScene')) return;

        const input = this.inputManager.poll();

        // Weaver's Watch toggle
        if (input.watch) {
            if (this.scene.isActive('WeaversWatch')) {
                this.scene.stop('WeaversWatch');
                this.physics.resume();
            } else {
                this.physics.pause();
                this.scene.launch('WeaversWatch', { spiderBot: this.spiderBot });
            }
        }

        if (this.scene.isActive('WeaversWatch')) {
            return;
        }

        // Contextual Interaction Resolution (dedicated HUD_INTERACT_PROMPT channel so timed toasts stay intact)
        const interaction = this.resolveInteraction();
        const nextInteractPrompt = interaction ? interaction.prompt : '';
        if (nextInteractPrompt !== this.lastInteractPrompt) {
            this.lastInteractPrompt = nextInteractPrompt;
            this.game.events.emit(Events.HUD_INTERACT_PROMPT, nextInteractPrompt);
        }
        if (interaction && input.interact) {
            interaction.execute();
        }

        // Live Trap Selection (1/2/3) & Placement (T / Pad X)
        this.trapSystem?.handleInput(input, time);
        this.trapSystem?.update(time);

        this.player.update(input);
        this.spiderBot.update(time, delta);
        this.lootSystem.update(time, delta);

        const taggedPositions = this.worldState.getTaggedLocations().map(loc => ({
            x: this.margin + loc.c * this.cellSize + this.cellSize / 2,
            y: this.margin + loc.r * this.cellSize + this.cellSize / 2
        }));
        this.spiderBot.checkTaggedProximity(taggedPositions, time);

        this.combatSystem.update(time, delta);
        this.awarenessSystem.update(time);
        this.spawnSystem.update(time);
        this.packManager.update(delta);

        // Update deep pulse (debug telemetry lives in HudScene at zoom 1.0)
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        this.updateDeepPulse();

        // Update all active enemies
        this.enemies.getChildren().forEach((enemy: any) => {
            if (enemy.active) {
                enemy.update(time);
            }
        });

        // Update Fortifications
        const allEnemies = [
            ...this.enemies.getChildren(),
            ...this.blightNightSystem.getHordeEntities()
        ];
        this.fortificationEntities.forEach(f => f.update(time, delta, allEnemies, this.projectileSystem));

        // Update Blight Night System
        this.blightNightSystem.update(time, delta);

        // Update HeartStone HUD bar
        this.heartStoneEntity.updateHp(this.worldState.getHeartStoneHp(), this.worldState.getIsHeartStoneFallen());
        this.heartStoneEntity.updateHudBarVisibility(this.player.x, this.player.y);

        // Fog of War: Discovery around the active character
        let discoveredNew = false;
        for (let r = py - 8; r <= py + 8; r++) {
            for (let c = px - 8; c <= px + 8; c++) {
                if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                    const cell = this.worldState.getGrid()[r][c];
                    if (cell && !cell.discovered) {
                        this.worldState.discoverCell(r, c);
                        discoveredNew = true;
                    }
                }
            }
        }

        if (discoveredNew) {
            this.territoryDirty = true;
            this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
        }

        // 3. Scarf Fragment Check
        if (this.fragmentPos) {
            const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.fragmentPos.x, this.fragmentPos.y);
            if (dist < 40) {
                this.player.recoverFragment();
                this.fragment?.destroy();
                this.fragment = null;
                this.fragmentPos = null;
                const prof = this.worldState.getPlayerProfile();
                if (prof) prof.fragment = null;
            }
        }

        this.updateHeartStoneVisual();
        this.renderGrid();
    }

    private setupCombatListeners() {
        this.events.on(Events.STALKER_DEFEATED, (enemy: any) => {
            const r = Math.floor((enemy.y - this.margin) / this.cellSize);
            const c = Math.floor((enemy.x - this.margin) / this.cellSize);
            
            // Dynamic Territory Capture & Thread Reward
            if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                this.worldState.updateCell(r, c, Owner.HUMAN);
                this.territoryDirty = true;
                this.renderGrid();
                this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
            }
            const inv = this.worldState.getInventory();
            inv.threads += 5;
        });

        this.events.on(Events.PLAYER_DEATH, (data: any) => {
            this.handlePlayerDeath(data.x, data.y);
        });

        this.events.on(Events.ENEMY_TAGGED, ({ enemyId }: { enemyId: string }) => {
            this.worldState.tagEnemy(enemyId);
        });

        this.events.on(Events.SIGNAL_ALPHA_DEFEATED, (enemy: any) => {
            this.blightNightSystem.onEnemyDefeated(enemy);
            const inv = this.worldState.getInventory();
            inv.threads += GameConfig.enemies.signalAlphaBountyThreads;
            console.log('[MainScene] Pure Scarf-Thread gleams. +50 threads from Signal-Alpha bounty.');
            if (this.cameras?.main?.flash) {
                this.cameras.main.flash(300, 255, 200, 100);
            }
        });

        this.events.on(Events.PACK_CLEARED, (packRecord: PackRecord) => {
            this.handlePackCleared(packRecord);
        });
    }

    private handlePackCleared(packRecord: PackRecord) {
        console.log(`[MainScene] Pack cleared at [${packRecord.homeR}, ${packRecord.homeC}]. Reclaiming territory.`);
        const flipRadius = 4;
        let flippedCount = 0;

        for (let r = packRecord.homeR - flipRadius; r <= packRecord.homeR + flipRadius; r++) {
            for (let c = packRecord.homeC - flipRadius; c <= packRecord.homeC + flipRadius; c++) {
                if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                    const dist = Math.hypot(r - packRecord.homeR, c - packRecord.homeC);
                    if (dist <= flipRadius) {
                        const cell = this.worldState.getCell(r, c);
                        if (cell && cell.owner === Owner.BLIGHT) {
                            this.worldState.updateCell(r, c, Owner.HUMAN);
                            flippedCount++;
                        }
                    }
                }
            }
        }

        if (flippedCount > 0) {
            this.territoryDirty = true;
            this.renderGrid();
            this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
        }

        if (this.cameras?.main?.flash) {
            this.cameras.main.flash(400, 200, 240, 255);
        }
        this.game?.events?.emit(Events.HUD_PROMPT, {
            message: 'The Steady Breath falters here.',
            durationMs: 4000
        });
    }

    private hash2D(x: number, y: number): number {
        const val = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        return val - Math.floor(val);
    }

    private noise2D(x: number, y: number): number {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;

        // Smoothstep interpolation
        const ux = fx * fx * (3.0 - 2.0 * fx);
        const uy = fy * fy * (3.0 - 2.0 * fy);

        const a = this.hash2D(ix, iy);
        const b = this.hash2D(ix + 1, iy);
        const c = this.hash2D(ix, iy + 1);
        const d = this.hash2D(ix + 1, iy + 1);

        return a * (1 - ux) * (1 - uy) +
               b * ux * (1 - uy) +
               c * (1 - ux) * uy +
               d * ux * uy;
    }

    private getTileImage(): Phaser.GameObjects.Image {
        if (this.tileImageIndex < this.tileImages.length) {
            return this.tileImages[this.tileImageIndex++];
        }
        const img = this.add.image(0, 0, 'bush1');
        img.setDepth(2);
        this.tileImages.push(img);
        this.tileImageIndex++;
        return img;
    }

    public renderGrid(force: boolean = false) {
        if (!this.gridGraphics || !this.structureGraphics) return;

        // 4. Procedural Window: Only render around camera center to stay in viewport
        const cam = this.cameras.main;
        const cx = Math.floor((cam.scrollX + cam.width / 2 - this.margin) / this.cellSize);
        const cy = Math.floor((cam.scrollY + cam.height / 2 - this.margin) / this.cellSize);

        // Early return if camera hasn't crossed a cell boundary and territory hasn't changed
        if (!force && !this.territoryDirty && cx === this.lastRenderedCamCellX && cy === this.lastRenderedCamCellY) {
            return;
        }

        this.lastRenderedCamCellX = cx;
        this.lastRenderedCamCellY = cy;
        this.territoryDirty = false;

        this.gridGraphics.clear();
        this.structureGraphics.clear();
        this.tileImageIndex = 0;
        
        const grid: TerritoryCell[][] = this.worldState.getGrid();
        const viewDist = 15; // Radius of window

        const startR = Math.max(0, cy - viewDist);
        const endR = Math.min(WorldState.GRID_SIZE - 1, cy + viewDist);
        const startC = Math.max(0, cx - viewDist);
        const endC = Math.min(WorldState.GRID_SIZE - 1, cx + viewDist);

        for (let r = startR; r <= endR; r++) {
            for (let c = startC; c <= endC; c++) {
                const cell = grid[r][c];
                
                const x = this.margin + c * this.cellSize;
                const y = this.margin + r * this.cellSize;

                // 5. Fog of War: cover undiscovered cells with dark overlay and skip tile rendering
                if (!cell.discovered) {
                    this.gridGraphics.fillStyle(0x080810, 0.92);
                    this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);
                    continue;
                }

                if (cell.owner === Owner.BLIGHT) {
                    // Blight creep overlay
                    this.gridGraphics.fillStyle(0x3e2848, 0.45);
                    this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);

                    // Scatter blight decor
                    const randVal = this.hash2D(r, c);
                    let tileKey: string = '';
                    const blightRiftNoise = this.noise2D(r * 0.1, c * 0.1);
                    const blightTreeNoise = this.noise2D(r * 0.15, c * 0.15);
                    const blightShroomNoise = this.noise2D(r * 0.25, c * 0.25);
                    const blightPlantNoise = this.noise2D(r * 0.2, c * 0.2);

                    if (blightRiftNoise > 0.78) {
                        const choices = ['blightrift1', 'blightrift2', 'blightrift3', 'blightrift4'];
                        tileKey = choices[Math.floor(randVal * choices.length)];
                    } else if (blightTreeNoise > 0.65) {
                        const choices = ['blighttree1', 'blighttree2', 'blighttree3', 'blighttree4'];
                        tileKey = choices[Math.floor(randVal * choices.length)];
                    } else if (blightShroomNoise > 0.72) {
                        const choices = ['blightshroom1', 'blightshroom2'];
                        tileKey = choices[Math.floor(randVal * choices.length)];
                    } else if (blightPlantNoise > 0.55) {
                        const choices = ['blightplant1', 'blightplant2', 'blightplant3', 'blightplant4', 'blightplant5', 'blightplant6'];
                        tileKey = choices[Math.floor(randVal * choices.length)];
                    } else if (randVal > 0.85) {
                        tileKey = 'blightboulder1';
                    } else if (randVal > 0.6) {
                        tileKey = 'blightshortgrass1';
                    }

                    if (tileKey) {
                        const img = this.getTileImage();
                        img.setPosition(x + this.cellSize / 2, y + this.cellSize / 2);
                        img.setTexture(tileKey);
                        img.setDisplaySize(this.cellSize, this.cellSize);
                        img.setVisible(true);
                    }
                } else if (cell.owner === Owner.MOUNTAIN) {
                    this.gridGraphics.fillStyle(0x444455, 0.4);
                    this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);
                } else if (cell.owner === Owner.WATER) {
                    this.gridGraphics.fillStyle(0x224466, 0.4);
                    this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);
                }
                // HUMAN cells: map.png untouched (no fill, no scatter)
                
                // Render Heart-Beacons
                if (this.worldState.getBeacons().some(b => b.r === r && b.c === c)) {
                    this.structureGraphics.lineStyle(3, 0xffcc00);
                    this.structureGraphics.strokeCircle(x + this.cellSize/2, y + this.cellSize/2, this.cellSize/3);
                    this.structureGraphics.fillStyle(0xffffff, 0.8);
                    this.structureGraphics.fillCircle(x + this.cellSize/2, y + this.cellSize/2, this.cellSize/6);
                }

                const structure = this.worldState.getStructureAt(r, c);
                if (structure) {
                    const integrity = Math.max(0.15, structure.hp / structure.maxHp);
                    if (structure.type === 'wall') {
                        this.structureGraphics.lineStyle(4, 0xc9d6df, integrity);
                        this.structureGraphics.strokeRect(x + 6, y + 6, this.cellSize - 13, this.cellSize - 13);
                    } else if (structure.type === 'sentryTurret') {
                        this.structureGraphics.lineStyle(3, 0x88f5ff, integrity);
                        this.structureGraphics.strokeCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 4);
                        this.structureGraphics.fillStyle(0x88f5ff, integrity * 0.7);
                        this.structureGraphics.fillCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 7);
                    } else if (structure.type === 'spikePit') {
                        this.structureGraphics.lineStyle(2, 0xffaa44, integrity);
                        this.structureGraphics.strokeCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 4);
                        this.structureGraphics.lineBetween(x + 10, y + 10, x + this.cellSize - 10, y + this.cellSize - 10);
                        this.structureGraphics.lineBetween(x + this.cellSize - 10, y + 10, x + 10, y + this.cellSize - 10);
                    } else if (structure.type === 'pit') {
                        this.structureGraphics.fillStyle(0x111111, integrity);
                        this.structureGraphics.fillCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 4);
                    }
                }

                const center = Math.floor(WorldState.GRID_SIZE / 2);
                const isBaseCell = r >= center - 2 && r <= center + 1 && c >= center - 2 && c <= center + 1;
                if (isBaseCell) {
                    this.structureGraphics.lineStyle(2, 0x88ddff, 0.95);
                    this.structureGraphics.strokeRect(x + 2, y + 2, this.cellSize - 5, this.cellSize - 5);
                }

                // Render Tunnels (Nexus Points)
                const isTunnel = this.worldState.getTunnels().some(t => t.r === r && t.c === c);
                if (isTunnel) {
                    const isPurified = (this.worldState as any).isPurified(r, c);
                    const pulse = (Math.sin(this.time.now / 400) + 1) / 2;
                    
                    this.structureGraphics.lineStyle(4, isPurified ? 0x00ffff : 0xff00ff);
                    this.structureGraphics.strokeRect(x + 5, y + 5, this.cellSize - 11, this.cellSize - 11);
                    
                    if (!isPurified) {
                        this.structureGraphics.fillStyle(0x330033, 0.5 + pulse * 0.5);
                        this.structureGraphics.fillRect(x + 8, y + 8, this.cellSize - 17, this.cellSize - 17);
                    }
                }

                if (cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(r, c)) {
                    this.structureGraphics.lineStyle(2, 0xffff00);
                    this.structureGraphics.strokeRect(x, y, this.cellSize - 1, this.cellSize - 1);
                }
            }
        }

        // Hide any unused images in the pool
        for (let i = this.tileImageIndex; i < this.tileImages.length; i++) {
            this.tileImages[i].setVisible(false);
        }
    }

    private isAdjacentToHuman(r: number, c: number): boolean {
        const neighbors = [[r-1, c], [r+1, c], [r, c-1], [r, c+1]];
        for (const [nr, nc] of neighbors) {
            if (this.worldState.getCell(nr, nc)?.owner === Owner.HUMAN) return true;
        }
        return false;
    }

    private deployCombat(col: number, row: number) {
        const cell = this.worldState.getCell(row, col);
        const isTunnel = this.worldState.getTunnels().some(t => t.r === row && t.c === col);
        const isPurified = (this.worldState as any).isPurified(row, col);

        console.log(`[MainScene] Interaction detected for [${row}:${col}]. IsTunnel: ${isTunnel}`);

        if (isTunnel && !isPurified) {
             console.log(`[MainScene] LAUNCHING DUNGEON SCENE at Artery [${row}:${col}]`);
             this.saveSystem?.save();
             this.lastInteractPrompt = '';
             this.game?.events?.emit?.(Events.HUD_INTERACT_PROMPT, '');
             if (this.cameras?.main) this.cameras.main.setVisible(false);
             this.player.setVisible(false);
             this.player.setActive(false);
             this.scene.pause();
             this.scene.launch('DungeonScene', { cell, artery: { r: row, c: col }, tunnel: { r: row, c: col } });
             if (typeof this.scene.bringToTop === 'function') {
                 this.scene.bringToTop('HudScene');
             }
             return;
        }

        // Note: Generic cell clicking no longer launches CombatScene.
        // Engagement is now purely real-time on the map.

        // Soft Game Over: Base Reclaim Encounter
        if (this.worldState.getIsHeartStoneFallen()) {
            const center = Math.floor(WorldState.GRID_SIZE / 2);
            const isBaseCell = row >= center - 2 && row <= center + 1 && col >= center - 2 && col <= center + 1;
            if (isBaseCell) {
                console.log('[MainScene] LAUNCHING BASE RECLAIM at corrupted Hollow Haven.');
                this.saveSystem?.save();
                this.lastInteractPrompt = '';
                this.game?.events?.emit?.(Events.HUD_INTERACT_PROMPT, '');
                if (this.cameras?.main) this.cameras.main.setVisible(false);
                this.player.setVisible(false);
                this.player.setActive(false);
                const reclaimCell = { row, col, owner: Owner.BLIGHT, discovered: true, capturedAt: 0 };
                this.scene.pause();
                this.scene.launch('DungeonScene', {
                    cell: reclaimCell,
                    tunnel: { r: row, c: col },
                    isBaseReclaim: true
                });
                if (typeof this.scene.bringToTop === 'function') {
                    this.scene.bringToTop('HudScene');
                }
            }
        }
    }

    public handlePlayerDeath(deathX: number, deathY: number) {
        // 1. Record fragment position at exact death coordinates
        this.fragmentPos = { x: deathX, y: deathY };

        // 2. Spawn red Scarf Fragment with pulsing aura ring
        if (this.fragment) this.fragment.destroy();
        if (this.textures?.exists('scarf_fragment')) {
            const fragSprite = this.add.sprite(deathX, deathY, 'scarf_fragment').setDepth(4);
            if (this.anims?.exists('scarf_fragment_flutter')) {
                fragSprite.play('scarf_fragment_flutter');
            }
            this.fragment = fragSprite;
        } else {
            this.fragment = this.add.circle(deathX, deathY, 12, 0xd03030).setDepth(4);
            if (typeof this.add.tween === 'function') {
                this.add.tween({
                    targets: this.fragment,
                    scale: 1.35,
                    alpha: 0.4,
                    duration: 600,
                    yoyo: true,
                    repeat: -1
                });
            }
        }

        // 3. Screen fade / shake
        this.cameras.main.shake(300, 0.02);
        this.cameras.main.fade(1000, 10, 5, 15);

        // 4. Dramatic beat before reviving at base Heart-Stone
        this.time.delayedCall(1500, () => {
            const baseCenterX = this.margin + 50 * this.cellSize + (this.cellSize / 2);
            const baseCenterY = this.margin + 50 * this.cellSize + (this.cellSize / 2);

            if (this.player) {
                this.player.respawn(baseCenterX, baseCenterY);
            }
            if (this.spiderBot) {
                this.spiderBot.setPosition(baseCenterX - 40, baseCenterY + 20);
            }
            this.cameras.main.centerOn(baseCenterX, baseCenterY);
            this.cameras.main.fadeIn(500, 10, 5, 15);
            console.log(`[MainScene] Scarf Fragment remains adrift at [${deathX.toFixed(0)}, ${deathY.toFixed(0)}]. Travel back to reclaim lost purity.`);
        });
    }

    public syncPlayer(x: number, y: number, isDeath: boolean = false) {
        if (isDeath) {
            this.handlePlayerDeath(x, y);
            return;
        }

        if (this.player) {
            this.player.setPosition(x, y);
            this.player.setVisible(true);
            this.player.setActive(true);
            this.cameras.main.centerOn(x, y);
        }
    }

    public getBlightNightHorde() {
        return this.blightNightSystem ? this.blightNightSystem.getHordeEntities() : [];
    }

    public getBlightNightActive() {
        return this.blightNightSystem ? this.blightNightSystem.getIsActive() : false;
    }

    public getSelectedTrap(): TrapType {
        return this.trapSystem ? this.trapSystem.getSelectedTrap() : 'vineSnare';
    }

    public getTrapSystem(): TrapSystem | undefined {
        return this.trapSystem;
    }

    private syncProfileToWorldState(): void {
        if (!this.player || !this.worldState) return;
        const profile = this.worldState.getPlayerProfile();
        profile.maxScarf = this.player.getBaseMaxHealth();
        profile.currentMaxScarf = this.player.getMaxHealth();
        profile.scarf = this.player.getHealth();
        profile.trackingArrows = this.player.getTrackingArrows();
        profile.neuralSkills = Array.from(this.player.neuralSkills);
        profile.lastPos = { x: this.player.x, y: this.player.y };
        profile.fragment = this.fragmentPos ? { ...this.fragmentPos } : null;
        if (this.trapSystem) {
            profile.traps = this.trapSystem.getInventory().getCounts();
        }
        if (this.spiderBot) {
            profile.sparky = this.spiderBot.serialize();
        }
        this.worldState.setPlayerProfile(profile);
    }
}
