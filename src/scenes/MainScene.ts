import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner, TerritoryCell } from '../types';
import { InputManager } from '../core/InputManager';
import { TouchInput } from '../core/TouchInput';
import { loadGameFonts } from '../core/GameSettings';
import { triggerCameraShake } from '../utils/GameFeel';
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
import { TerritorySystem } from '../systems/TerritorySystem';
import { TutorialSystem, TutorialStateSnapshot } from '../systems/TutorialSystem';
import { ChargeReticle } from '../ui/ChargeReticle';
import { PackManager } from '../core/PackManager';
import { Stalker } from '../entities/Stalker';
import { HeartStone } from '../entities/HeartStone';
import { FortificationEntity } from '../entities/FortificationEntity';
import { BlightNightSystem } from '../systems/BlightNightSystem';
import { TrapSystem } from '../systems/TrapSystem';
import { TrapInventory, TrapType } from '../traps/TrapInventory';
import { NetworkManager } from '../network/NetworkManager';
import { AudioSystem, computeDeepPulseProximity } from '../systems/AudioSystem';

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
    private territorySystem!: TerritorySystem;
    private tutorialSystem?: TutorialSystem;
    private chargeReticle?: ChargeReticle;
    private lastTutorialPlayerPos: { x: number; y: number } | null = null;
    private heartStoneEntity!: HeartStone;
    private fortificationEntities = new Map<string, FortificationEntity>();
    private blightNightSystem!: BlightNightSystem;
    private trapSystem!: TrapSystem;
    private audioSystem?: AudioSystem;
    private unbindAudioEvents?: () => void;
    private lastAudioProximityCheckMs: number = 0;
    private watchClosedHandler?: () => void;
    private scarfMendedHandler?: () => void;
    
    private gridGraphics: Phaser.GameObjects.Graphics | null = null;
    private structureGraphics: Phaser.GameObjects.Graphics | null = null;
    private tileImages: Phaser.GameObjects.Image[] = [];
    private tileImageIndex: number = 0;
    private blightCreepSprites: Phaser.GameObjects.Sprite[] = [];
    private blightCreepSpriteIndex: number = 0;
    private fogSprites: Phaser.GameObjects.Sprite[] = [];
    private fogSpriteIndex: number = 0;
    private tunnelSprites = new Map<string, { sprite: Phaser.GameObjects.Sprite; purified: boolean }>();
    private cellSize: number = GameConfig.world.cellSize;
    private margin: number = GameConfig.world.margin;
    private lastRenderedCamCellX: number = -999;
    private lastRenderedCamCellY: number = -999;
    public territoryDirty: boolean = true;
    private fragment: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc | null = null;
    private fragmentPos: { x: number, y: number } | null = null;
    private lastInteractPrompt: string = '';
    private projectileSystem!: ProjectileSystem;
    private combatSystem!: CombatSystem;

    constructor() {
        super('MainScene');
    }

    public init() {
        this.resetPooledRenderState();
        this.fortificationEntities.clear();
        this.fragment = null;
        this.fragmentPos = null;
        this.lastInteractPrompt = '';
        this.lastTutorialPlayerPos = null;
        this.lastAudioProximityCheckMs = 0;
        this.worldState = this.registry.get('worldState');
        this.inputManager = new InputManager(this, new TouchInput(this));
        this.combatEngine = new CombatEngine(this);
        this.telemetryBuffer = new TelemetryBuffer(this.worldState.getTelemetry());
        console.log('[MainScene] Persistent World Engine initialized.');
    }

    private resetPooledRenderState(destroyObjects: boolean = false): void {
        if (destroyObjects) {
            this.tileImages.forEach(img => { if (img.scene) img.destroy?.(); });
            this.blightCreepSprites.forEach(s => { if (s.scene) s.destroy?.(); });
            this.fogSprites.forEach(s => { if (s.scene) s.destroy?.(); });
            this.tunnelSprites.forEach(entry => { if (entry.sprite.scene) entry.sprite.destroy?.(); });
        }
        this.tileImages = [];
        this.tileImageIndex = 0;
        this.blightCreepSprites = [];
        this.blightCreepSpriteIndex = 0;
        this.fogSprites = [];
        this.fogSpriteIndex = 0;
        this.tunnelSprites.clear();
        this.lastRenderedCamCellX = -999;
        this.lastRenderedCamCellY = -999;
        this.territoryDirty = true;
    }

    public getTouchInput(): TouchInput | null {
        return this.inputManager?.getTouchInput?.() ?? null;
    }

    public create() {
        void loadGameFonts();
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

        // 3c. Loot & Territory Systems
        this.lootSystem = new LootSystem(this, this.worldState, this.player, this.spiderBot, this.cellSize, this.margin);
        this.territorySystem = new TerritorySystem(this, this.worldState, {
            cellSize: this.cellSize,
            margin: this.margin,
            onGridChanged: () => {
                this.territoryDirty = true;
                this.renderGrid();
            }
        });
        this.tutorialSystem = new TutorialSystem(this, this.worldState);
        this.chargeReticle = new ChargeReticle(this, 50);
        this.lastTutorialPlayerPos = { x: this.player.x, y: this.player.y };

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
        this.territorySystem.restoreBeacons();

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

        // Phase 8 AudioSystem attachment (singleton bus + overworld mood + gameplay SFX)
        this.audioSystem = AudioSystem.getInstance(this);
        this.audioSystem.setMusicSlot('overworld');
        this.unbindAudioEvents?.();
        this.unbindAudioEvents = this.audioSystem.bindSceneGameplayAudio(this);

        // 6. The Unravelling (90s Real-time siege via TerritorySystem; Blight Night is purely gameplay-driven per D12/D13)
        this.territorySystem.startUnravellingTimer();

        this.renderGrid();

        // Resume physics when Weaver's Watch closes
        this.watchClosedHandler = () => {
            this.physics.resume();
        };
        this.game.events.on(Events.WATCH_CLOSED, this.watchClosedHandler);

        this.scarfMendedHandler = () => {
            const prof = this.worldState?.getPlayerProfile();
            if (prof && this.player) {
                this.player.hydrateFromProfile(prof);
            }
        };
        this.game.events.on(Events.SCARF_MENDED, this.scarfMendedHandler);

        const onOverworldResume = () => {
            if (this.cameras?.main) this.cameras.main.setVisible(true);
            this.audioSystem?.attachScene(this);
            this.audioSystem?.setMusicSlot('overworld');
            const resumedProfile = this.worldState?.getPlayerProfile();
            if (resumedProfile && this.player) {
                this.player.hydrateFromProfile(resumedProfile);
            }
            if (resumedProfile?.sparky && this.spiderBot) {
                this.spiderBot.deserialize(resumedProfile.sparky);
            }
            this.territoryDirty = true;
            if (this.gridGraphics) this.renderGrid();
            this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
            this.tutorialSystem?.emitState();
            if (this.worldState?.isBlightNightPending()) {
                this.game?.events?.emit?.(Events.BLIGHT_NIGHT_WARNING, { pending: true, active: false, remainingMs: 0 });
                this.game?.events?.emit?.(Events.HUD_PROMPT, {
                    message: 'Dusk Threat gathers. Return near Hollow Haven to prepare for Blight Night.',
                    durationMs: 4500
                });
            }
        };

        this.events.on('wake', onOverworldResume);
        this.events.on('resume', onOverworldResume);

        this.events.on('shutdown', () => {
            DebugFlags.uninstall(this);
            this.unbindAudioEvents?.();
            this.unbindAudioEvents = undefined;
            this.audioSystem?.detachScene(this);
            this.audioSystem = undefined;
            this.lastInteractPrompt = '';
            this.game?.events?.emit?.(Events.HUD_INTERACT_PROMPT, '');
            if (this.watchClosedHandler) {
                this.game?.events?.off?.(Events.WATCH_CLOSED, this.watchClosedHandler);
                this.watchClosedHandler = undefined;
            }
            if (this.scarfMendedHandler) {
                this.game?.events?.off?.(Events.SCARF_MENDED, this.scarfMendedHandler);
                this.scarfMendedHandler = undefined;
            }
            if (this.input?.keyboard && typeof this.input.keyboard.off === 'function') {
                this.input.keyboard.off('keydown-Z');
                this.input.keyboard.off('keydown-X');
                this.input.keyboard.off('keydown-C');
                this.input.keyboard.off('keydown-V');
                this.input.keyboard.off('keydown-B');
                this.input.keyboard.off('keydown-R');
                this.input.keyboard.off('keydown-U');
            }
            this.saveSystem?.destroy();
            this.awarenessSystem?.destroy();
            this.spawnSystem?.destroy();
            this.lootSystem?.destroy();
            this.territorySystem?.destroy();
            this.tutorialSystem?.destroy();
            this.chargeReticle?.destroy();
            this.trapSystem?.destroy();
            this.blightNightSystem?.destroy();
            this.inputManager?.destroy?.();
            this.heartStoneEntity?.destroy();
            this.fortificationEntities.forEach(f => f.destroy());
            this.fortificationEntities.clear();
            this.resetPooledRenderState(true);
            this.gridGraphics = null;
            this.structureGraphics = null;
            this.fragment = null;
            this.fragmentPos = null;
            this.lastTutorialPlayerPos = null;
            this.lastInteractPrompt = '';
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

        const interactRadius = GameConfig.world.interactRadiusPx;

        // 1. Tunnel Entrance
        const tunnels = this.worldState.getTunnels();
        for (const t of tunnels) {
            const tx = this.margin + t.c * this.cellSize + (this.cellSize / 2);
            const ty = this.margin + t.r * this.cellSize + (this.cellSize / 2);
            const dist = Phaser.Math.Distance.Between(playerX, playerY, tx, ty);
            if (dist < interactRadius && !(this.worldState as any).isPurified(t.r, t.c)) {
                return {
                    prompt: '[E] Descend into the Artery',
                    execute: () => this.deployCombat(t.c, t.r)
                };
            }
        }

        // 2. Base Reclaim (if Heart-Stone is fallen)
        const baseCenterX = this.margin + GameConfig.world.baseCenterCell * this.cellSize + (this.cellSize / 2);
        const baseCenterY = this.margin + GameConfig.world.baseCenterCell * this.cellSize + (this.cellSize / 2);
        const distToBase = Phaser.Math.Distance.Between(playerX, playerY, baseCenterX, baseCenterY);

        if (this.worldState.getIsHeartStoneFallen()) {
            if (distToBase < GameConfig.world.baseReclaimInteractRadiusPx) {
                return {
                    prompt: '[E] Reclaim the Fallen Heart-Stone',
                    execute: () => this.deployCombat(GameConfig.world.baseCenterCell, GameConfig.world.baseCenterCell)
                };
            }
        } else if (distToBase < interactRadius) {
            // 3. Heart-Stone interact menu (D11 + D14): Mend lost Scarf, free Tracking Arrows, traps (15T/trap), Watch upgrades
            const maxTracking = GameConfig.bow.trackingCharges;
            const currentTracking = this.player.getTrackingArrows();
            const inv = this.worldState.getInventory();
            const trapCost = GameConfig.traps.restockCost;
            const trapInv = this.trapSystem?.getInventory() ?? TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
            const missingTraps = trapInv.getMissingTrapCount();
            const affordableTraps = Math.min(missingTraps, Math.floor(inv.threads / trapCost));
            const missingScarf = Math.max(0, this.player.getBaseMaxHealth() - this.player.getMaxHealth());
            const mendCost = GameConfig.player.scarfMendCostThreads;
            const canMendScarf = missingScarf > 0 && inv.threads >= mendCost;

            if (canMendScarf) {
                const mendAmt = Math.min(missingScarf, GameConfig.player.scarfMendAmount);
                return {
                    prompt: `[E] Mend Lost Scarf (+${mendAmt} Max, ${mendCost}T) | [U] Watch`,
                    execute: () => {
                        this.mendScarfAtHeartStone();
                        if (this.player.getTrackingArrows() < maxTracking) {
                            this.player.restockTrackingArrows(maxTracking);
                        }
                    }
                };
            } else if (currentTracking < maxTracking) {
                const mendHint = missingScarf > 0 ? ` | Mend Scarf (${mendCost}T)` : '';
                return {
                    prompt: `[E] Recharge Tracking Arrows (Free) | [R] Traps (${trapCost}T/trap) | [U] Upgrades${mendHint}`,
                    execute: () => {
                        this.territorySystem.restockAtOutpost(this.player, trapInv, 'Heart-Stone');
                    }
                };
            } else if (affordableTraps > 0) {
                return {
                    prompt: `[E] Restock Traps (${affordableTraps * trapCost}T) | [U] Watch Upgrades`,
                    execute: () => {
                        this.territorySystem.restockAtOutpost(this.player, trapInv, 'Heart-Stone');
                    }
                };
            } else {
                const mendHint = missingScarf > 0 ? ` (Mend Scarf needs ${mendCost}T)` : '';
                return {
                    prompt: `[E] Open Weaver's Watch Upgrades${mendHint}`,
                    execute: () => {
                        this.openWeaversWatch(true);
                    }
                };
            }
        }

        // 4. Scarf Fragment Recovery
        if (this.fragmentPos) {
            const distFrag = Phaser.Math.Distance.Between(playerX, playerY, this.fragmentPos.x, this.fragmentPos.y);
            if (distFrag < interactRadius) {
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
                        prompt: `[E/B] Repair ${existing.type} (${existing.repairCost} Threads)`,
                        execute: () => this.tryRepairFortification(existing)
                    };
                }
            } else {
                return {
                    prompt: `[Z] Wall (${GameConfig.structures.wallCost}T)  [X] Sentry (${GameConfig.structures.sentryCost}T)  [C] Spikes (${GameConfig.structures.spikePitCost}T)  [V] Pit (${GameConfig.structures.pitCost}T)`,
                    execute: () => this.tryPlaceFortification(py, px, 'wall')
                };
            }
        }

        // 6. Active Heart-Beacon Forward Outpost (D11)
        if (this.territorySystem) {
            const trapInv = this.trapSystem?.getInventory() ?? TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
            const outpostInteract = this.territorySystem.resolveForwardOutpostInteract(this.player, trapInv);
            if (outpostInteract) {
                return outpostInteract;
            }
        }

        // 7. Heart-Beacon placement
        if (this.territorySystem?.canPlaceBeacon(py, px).ok) {
            return {
                prompt: `[E] Place Heart-Beacon (${GameConfig.territory.beaconThreadCost} Threads)`,
                execute: () => this.tryBuildBeacon()
            };
        }

        // 8. Resource node salvage
        if (this.lootSystem) {
            const nearbyNode = this.lootSystem.findNearbyAvailableNode(playerX, playerY, GameConfig.world.interactRadiusPx);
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

    private tryBuildBeacon() {
        this.territorySystem.placeBeaconAtWorldPos(this.player.x, this.player.y);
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

        // Distinct perimeter build & repair hotkeys (Z/X/C/V + B) so 1/2/3 always select traps cleanly without conflict
        this.input.keyboard.on('keydown-Z', () => this.handlePerimeterKeyBuild('wall'));
        this.input.keyboard.on('keydown-X', () => this.handlePerimeterKeyBuild('sentryTurret'));
        this.input.keyboard.on('keydown-C', () => this.handlePerimeterKeyBuild('spikePit'));
        this.input.keyboard.on('keydown-V', () => this.handlePerimeterKeyBuild('pit'));
        this.input.keyboard.on('keydown-B', () => this.handlePerimeterRepairKey());
        this.input.keyboard.on('keydown-R', () => this.handleRestockTrapsKey());
        this.input.keyboard.on('keydown-U', () => this.handleOpenWatchUpgradesKey());
    }

    private handlePerimeterRepairKey() {
        if (!this.player || !this.player.active || !this.worldState) return;
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        const direct = this.worldState.getStructureAt(py, px);
        if (direct && direct.hp < direct.maxHp) {
            this.tryRepairFortification(direct);
            return;
        }
        // Fallback: nearest damaged fortification within interact radius
        for (const entity of this.fortificationEntities.values()) {
            if (entity.record.hp < entity.record.maxHp && entity.isPlayerNearby(this.player.x, this.player.y, GameConfig.world.interactRadiusPx)) {
                this.tryRepairFortification(entity.record);
                return;
            }
        }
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
        const nearbyBeacon = this.territorySystem?.findNearbyBeacon(this.player.x, this.player.y);

        if ((distToBase < 60 && !this.worldState.getIsHeartStoneFallen()) || nearbyBeacon) {
            const trapInv = this.trapSystem?.getInventory() ?? TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
            this.territorySystem.restockAtOutpost(
                this.player,
                trapInv,
                nearbyBeacon ? 'Heart-Beacon' : 'Heart-Stone'
            );
        }
    }

    private handleOpenWatchUpgradesKey() {
        if (!this.player || !this.player.active) return;
        const baseCenterX = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const baseCenterY = this.margin + 50 * this.cellSize + (this.cellSize / 2);
        const distToBase = Phaser.Math.Distance.Between(this.player.x, this.player.y, baseCenterX, baseCenterY);
        if (distToBase < 60 && !this.worldState.getIsHeartStoneFallen()) {
            this.openWeaversWatch(true);
        }
    }

    private openWeaversWatch(nearHeartStone?: boolean): void {
        this.syncProfileToWorldState();
        const isNearStone = nearHeartStone ?? this.isPlayerNearHeartStone();
        this.audioSystem?.playSfx('sfx_ui_select');
        this.physics.pause();
        this.scene.launch('WeaversWatch', { spiderBot: this.spiderBot, nearHeartStone: isNearStone });
    }

    private isPlayerNearHeartStone(): boolean {
        if (!this.player || !this.worldState || this.worldState.getIsHeartStoneFallen()) return false;
        const baseCenterX = this.margin + GameConfig.world.baseCenterCell * this.cellSize + (this.cellSize / 2);
        const baseCenterY = this.margin + GameConfig.world.baseCenterCell * this.cellSize + (this.cellSize / 2);
        return Phaser.Math.Distance.Between(this.player.x, this.player.y, baseCenterX, baseCenterY) <= GameConfig.blightNight.havenTriggerRadiusPx;
    }

    public mendScarfAtHeartStone(): boolean {
        if (!this.player || !this.worldState || this.worldState.getIsHeartStoneFallen()) return false;
        const missing = this.player.getBaseMaxHealth() - this.player.getMaxHealth();
        if (missing <= 0) return false;
        const cost = GameConfig.player.scarfMendCostThreads;
        const inv = this.worldState.getInventory();
        if (inv.threads < cost) return false;

        inv.threads -= cost;
        const mended = this.player.mendMaxScarf(GameConfig.player.scarfMendAmount);
        this.syncProfileToWorldState();
        this.cameras?.main?.flash?.(200, 180, 220, 255);
        this.game?.events?.emit?.(Events.HUD_PROMPT, `Heart-Stone mends your frayed Scarf (+${mended} Max Scarf).`);
        return mended > 0;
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
        this.audioSystem?.playSfx('sfx_build');
        this.cameras.main.flash(250, 180, 220, 255);
        this.territoryDirty = true;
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
        const amount = Math.ceil(structure.maxHp * GameConfig.fortifications.repairRatio);
        this.worldState.repairStructure(structure.id, amount);
        const key = structure.r !== undefined && structure.c !== undefined ? `${structure.r}_${structure.c}` : null;
        if (key && this.fortificationEntities.has(key)) {
            this.fortificationEntities.get(key)!.repair(amount);
        }
        this.blightNightSystem?.computeFlowField();

        console.log(`[MainScene] ${structure.type} repaired under pressure at Hollow Haven.`);
        this.audioSystem?.playSfx('sfx_repair');
        this.cameras.main.flash(180, 120, 255, 180);
        this.territoryDirty = true;
        this.renderGrid();
        return true;
    }

    private updateDeepPulse(time: number = this.time?.now ?? Date.now()) {
        const tunnels = this.worldState.getTunnels();
        const px = this.player.x;
        const py = this.player.y;
        
        let minDist = 99999;
        let minUnpurifiedDist = 99999;
        tunnels.forEach(t => {
            const tx = this.margin + t.c * this.cellSize;
            const ty = this.margin + t.r * this.cellSize;
            const d = Phaser.Math.Distance.Between(px, py, tx, ty) / this.cellSize;
            if (d < minDist) minDist = d;
            if (!(this.worldState as any).isPurified?.(t.r, t.c) && d < minUnpurifiedDist) {
                minUnpurifiedDist = d;
            }
        });

        // Threshold 15 cells
        const pulseRadius = GameConfig.world.deepPulseRadiusCells;
        if (minDist < pulseRadius) {
            const intensity = 1 - (minDist / pulseRadius);
            const pulse = (Math.sin(this.time.now / 300) + 1) / 2; // Rhythmic beat
            this.cameras.main.setBackgroundColor(`rgba(20, 0, 10, ${intensity * pulse * 0.5})`);
        } else {
            this.cameras.main.setBackgroundColor('#1a1a1a');
        }

        if (this.audioSystem && time - this.lastAudioProximityCheckMs >= GameConfig.audio.proximityUpdateIntervalMs) {
            this.lastAudioProximityCheckMs = time;
            const proximity01 = computeDeepPulseProximity(minUnpurifiedDist, pulseRadius, {
                isBlightNightActive: this.blightNightSystem?.getIsActive?.() ?? false,
                isBlightNightWarning: this.blightNightSystem?.getIsWarning?.() ?? false
            });
            this.audioSystem.setDeepPulseProximity(proximity01);
        }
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
                this.openWeaversWatch();
            }
        }

        if (this.scene.isActive('WeaversWatch')) {
            this.chargeReticle?.hideAndRestoreCursor();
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
        if (this.tutorialSystem && this.lastTutorialPlayerPos) {
            const moved = Math.hypot(this.player.x - this.lastTutorialPlayerPos.x, this.player.y - this.lastTutorialPlayerPos.y);
            if (moved > 0) {
                this.tutorialSystem.recordMovement(moved);
            }
        }
        this.lastTutorialPlayerPos = { x: this.player.x, y: this.player.y };

        if (this.chargeReticle) {
            const aim = this.player.getAimVector();
            this.chargeReticle.update({
                playerX: this.player.x,
                playerY: this.player.y,
                aimX: aim.x,
                aimY: aim.y,
                charge01: this.player.getBowCharge01(),
                isDead: this.player.getIsDead(),
                isTrackingArrow: this.player.getArrowType() === 'tracking',
                touchInput: this.getTouchInput(),
                nowMs: time
            });
        }

        this.spiderBot.update(time, delta);
        this.lootSystem.update(time, delta);

        const liveTaggedPositions: { x: number; y: number }[] = [];
        const liveTaggedIds = new Set<string>();
        this.enemies.getChildren().forEach((enemy: any) => {
            if (enemy?.active && enemy?.isTagged) {
                liveTaggedIds.add(enemy.id);
                liveTaggedPositions.push({ x: enemy.x, y: enemy.y });
            }
        });
        for (const loc of this.worldState.getTaggedLocations()) {
            if (!liveTaggedIds.has(loc.id)) {
                liveTaggedPositions.push({
                    x: this.margin + loc.c * this.cellSize + this.cellSize / 2,
                    y: this.margin + loc.r * this.cellSize + this.cellSize / 2
                });
            }
        }
        this.spiderBot.checkTaggedProximity(liveTaggedPositions, time);

        this.combatSystem.update(time, delta);
        this.awarenessSystem.update(time);
        this.spawnSystem.update(time);
        this.packManager.update(delta);

        // Update deep pulse (debug telemetry lives in HudScene at zoom 1.0)
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        this.updateDeepPulse(time);
        this.audioSystem?.update(time, delta);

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
        const fogR = GameConfig.world.fogDiscoveryRadiusCells;
        for (let r = py - fogR; r <= py + fogR; r++) {
            for (let c = px - fogR; c <= px + fogR; c++) {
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

            if (enemy?.id) {
                this.worldState.untagEnemy(enemy.id);
            }
            this.enemies?.updateResistanceProfile?.(this.telemetryBuffer.getResistanceProfile());
            
            // Dynamic Territory Capture & Thread Reward
            if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                this.worldState.updateCell(r, c, Owner.HUMAN);
                this.territoryDirty = true;
                this.renderGrid();
                this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
            }
            const inv = this.worldState.getInventory();
            inv.threads += GameConfig.enemies.stalkerKillThreads;
        });

        this.events.on(Events.PLAYER_DEATH, (data: any) => {
            this.handlePlayerDeath(data.x, data.y);
        });

        this.events.on(Events.ENEMY_TAGGED, ({ enemyId, x, y }: { enemyId: string; x?: number; y?: number }) => {
            const worldX = x ?? this.player?.x;
            const worldY = y ?? this.player?.y;
            if (worldX !== undefined && worldY !== undefined) {
                const r = Math.max(0, Math.min(WorldState.GRID_SIZE - 1, Math.floor((worldY - this.margin) / this.cellSize)));
                const c = Math.max(0, Math.min(WorldState.GRID_SIZE - 1, Math.floor((worldX - this.margin) / this.cellSize)));
                this.worldState.tagEnemy(enemyId, r, c);
            } else {
                this.worldState.tagEnemy(enemyId);
            }
        });

        this.events.on(Events.TAGGED_ENEMY_MOVED, ({ enemyId, x, y }: { enemyId: string; x: number; y: number }) => {
            const r = Math.max(0, Math.min(WorldState.GRID_SIZE - 1, Math.floor((y - this.margin) / this.cellSize)));
            const c = Math.max(0, Math.min(WorldState.GRID_SIZE - 1, Math.floor((x - this.margin) / this.cellSize)));
            this.worldState.updateTaggedEnemyLocation(enemyId, r, c);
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

    private getPooledSprite(
        pool: Phaser.GameObjects.Sprite[],
        index: number,
        textureKey: string,
        depth: number
    ): { sprite: Phaser.GameObjects.Sprite; nextIndex: number } {
        if (index < pool.length) {
            return { sprite: pool[index], nextIndex: index + 1 };
        }
        const spr = this.add.sprite(0, 0, textureKey, 0);
        spr.setDepth?.(depth);
        pool.push(spr);
        return { sprite: spr, nextIndex: index + 1 };
    }

    private syncTunnelSprites(): void {
        if (!this.textures?.exists?.('tunnel_mouth') || typeof this.add?.sprite !== 'function') return;
        const tunnels = this.worldState?.getTunnels?.() ?? [];
        for (const t of tunnels) {
            const key = `${t.r}_${t.c}`;
            const isPurified = Boolean((this.worldState as any).isPurified?.(t.r, t.c));
            let entry = this.tunnelSprites.get(key);
            if (!entry) {
                const tx = this.margin + t.c * this.cellSize + this.cellSize / 2;
                const ty = this.margin + t.r * this.cellSize + this.cellSize / 2;
                const spr = this.add.sprite(tx, ty, 'tunnel_mouth', isPurified ? 4 : 0);
                spr.setDepth?.(2.5);
                entry = { sprite: spr, purified: !isPurified }; // force initial state sync below
                this.tunnelSprites.set(key, entry);
            }
            if (entry.purified !== isPurified) {
                entry.purified = isPurified;
                if (isPurified) {
                    if (this.anims?.exists?.('tunnel_purified')) {
                        entry.sprite.play?.('tunnel_purified');
                    } else {
                        entry.sprite.setFrame?.(4);
                    }
                } else if (this.anims?.exists?.('tunnel_active')) {
                    entry.sprite.play?.('tunnel_active');
                } else {
                    entry.sprite.setFrame?.(0);
                }
            }
        }
    }

    public renderTerritory(force: boolean = false) {
        this.renderGrid(force);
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
        this.blightCreepSpriteIndex = 0;
        this.fogSpriteIndex = 0;

        this.syncTunnelSprites();

        const hasBlightCreepSheet = Boolean(this.textures?.exists?.('blight_creep')) && typeof this.add?.sprite === 'function';
        const hasFogSheet = Boolean(this.textures?.exists?.('fog')) && typeof this.add?.sprite === 'function';
        const hasBeaconSheet = Boolean(this.textures?.exists?.('beacon'));
        const hasTunnelSheet = Boolean(this.textures?.exists?.('tunnel_mouth'));

        const grid: TerritoryCell[][] = this.worldState.getGrid();
        const viewDist = GameConfig.world.renderWindowRadiusCells; // Radius of window

        const startR = Math.max(0, cy - viewDist);
        const endR = Math.min(WorldState.GRID_SIZE - 1, cy + viewDist);
        const startC = Math.max(0, cx - viewDist);
        const endC = Math.min(WorldState.GRID_SIZE - 1, cx + viewDist);

        for (let r = startR; r <= endR; r++) {
            for (let c = startC; c <= endC; c++) {
                const cell = grid[r][c];
                
                const x = this.margin + c * this.cellSize;
                const y = this.margin + r * this.cellSize;

                // 5. Fog of War: cover undiscovered cells with autotiled fog (or fallback dark rect) and skip tile rendering
                if (!cell.discovered) {
                    if (hasFogSheet) {
                        const n = grid[r - 1]?.[c] ? (!grid[r - 1][c].discovered ? 1 : 0) : 1;
                        const e = grid[r]?.[c + 1] ? (!grid[r][c + 1].discovered ? 2 : 0) : 2;
                        const s = grid[r + 1]?.[c] ? (!grid[r + 1][c].discovered ? 4 : 0) : 4;
                        const w = grid[r]?.[c - 1] ? (!grid[r][c - 1].discovered ? 8 : 0) : 8;
                        const mask = n | e | s | w;
                        const frame = mask === 15 ? 16 : mask;
                        const res = this.getPooledSprite(this.fogSprites, this.fogSpriteIndex, 'fog', 5000);
                        this.fogSpriteIndex = res.nextIndex;
                        res.sprite.setPosition(x + this.cellSize / 2, y + this.cellSize / 2);
                        res.sprite.setFrame?.(frame);
                        res.sprite.setDisplaySize?.(this.cellSize, this.cellSize);
                        res.sprite.setVisible(true);
                    } else {
                        this.gridGraphics.fillStyle(0x080810, 0.92);
                        this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);
                    }
                    continue;
                }

                if (cell.owner === Owner.BLIGHT) {
                    if (hasBlightCreepSheet) {
                        const n = grid[r - 1]?.[c]?.owner === Owner.BLIGHT ? 1 : 0;
                        const e = grid[r]?.[c + 1]?.owner === Owner.BLIGHT ? 2 : 0;
                        const s = grid[r + 1]?.[c]?.owner === Owner.BLIGHT ? 4 : 0;
                        const w = grid[r]?.[c - 1]?.owner === Owner.BLIGHT ? 8 : 0;
                        const mask = n | e | s | w;
                        const frame = mask === 15 ? 16 + ((r * 31 + c * 17) & 3) : mask;
                        const res = this.getPooledSprite(this.blightCreepSprites, this.blightCreepSpriteIndex, 'blight_creep', 1.2);
                        this.blightCreepSpriteIndex = res.nextIndex;
                        res.sprite.setPosition(x + this.cellSize / 2, y + this.cellSize / 2);
                        res.sprite.setFrame?.(frame);
                        res.sprite.setDisplaySize?.(this.cellSize, this.cellSize);
                        res.sprite.setVisible(true);
                    } else {
                        // Blight creep overlay fallback
                        this.gridGraphics.fillStyle(0x3e2848, 0.45);
                        this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);
                    }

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
                
                // Render Heart-Beacons (skip flat circle placeholder when ART-04 beacon sprite exists)
                if (!hasBeaconSheet && this.worldState.getBeacons().some(b => b.r === r && b.c === c)) {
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

                // Render Tunnels (Nexus Points) fallback when ART-04 tunnel_mouth sprite is absent
                if (!hasTunnelSheet) {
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
                }

                if (cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(r, c)) {
                    this.structureGraphics.lineStyle(2, 0xffff00);
                    this.structureGraphics.strokeRect(x, y, this.cellSize - 1, this.cellSize - 1);
                }
            }
        }

        // Hide any unused images/sprites in the pools
        for (let i = this.tileImageIndex; i < this.tileImages.length; i++) {
            this.tileImages[i].setVisible(false);
        }
        for (let i = this.blightCreepSpriteIndex; i < this.blightCreepSprites.length; i++) {
            this.blightCreepSprites[i].setVisible(false);
        }
        for (let i = this.fogSpriteIndex; i < this.fogSprites.length; i++) {
            this.fogSprites[i].setVisible(false);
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
             this.audioSystem?.playSfx('sfx_door_membrane');
             this.game?.events?.emit?.(Events.ARTERY_ENTERED, { r: row, c: col });
             this.chargeReticle?.hideAndRestoreCursor();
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
        // Double-death consumes the previously unrecovered Scarf-Fragment (D14: recoverable via Heart-Stone mending)
        if (this.fragmentPos) {
            console.log('[MainScene] The Echo-Mind consumes the adrift Scarf-Fragment. Mend lost Scarf at the Heart-Stone.');
        }

        // 1. Record fragment position at exact death coordinates
        this.fragmentPos = { x: deathX, y: deathY };

        // 2. D14: Blight Surge consumes 3 frontier cells on death
        if (typeof this.worldState?.blightSurge === 'function') {
            this.worldState.blightSurge(GameConfig.player.deathBlightSurgeCells);
            this.territoryDirty = true;
            this.renderGrid();
            this.game?.events?.emit?.(Events.TERRITORY_UPDATED);
        }
        if (typeof this.worldState?.getPlayerProfile === 'function' && this.player) {
            this.syncProfileToWorldState();
        }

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
        triggerCameraShake(this, 300, 0.02);
        this.cameras.main.fade(1000, 10, 5, 15);

        // 4. Dramatic beat before reviving at base Heart-Stone
        this.time.delayedCall(GameConfig.player.deathRespawnDelayMs, () => {
            const baseCenterX = this.margin + GameConfig.world.baseCenterCell * this.cellSize + (this.cellSize / 2);
            const baseCenterY = this.margin + GameConfig.world.baseCenterCell * this.cellSize + (this.cellSize / 2);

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

    public getTerritorySystem(): TerritorySystem | undefined {
        return this.territorySystem;
    }

    public getTutorialSystem(): TutorialSystem | undefined {
        return this.tutorialSystem;
    }

    public getTutorialState(): TutorialStateSnapshot | null {
        return this.tutorialSystem?.getState() ?? null;
    }

    public syncProfileToWorldState(): void {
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
