import Phaser from 'phaser';
import { Player, NeuralSkill } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { Stalker } from '../entities/Stalker';
import { Alpha } from '../entities/Alpha';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { TouchInput } from '../core/TouchInput';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { WorldState } from '../core/WorldState';
import { DungeonSession } from '../dungeons/DungeonSession';
import { BlightArtery } from '../dungeons/BlightArtery';
import { StrainHeart } from '../dungeons/StrainHeart';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { TrapSystem } from '../systems/TrapSystem';
import { TrapType } from '../traps/TrapInventory';
import { DungeonGenerator, DungeonLayout, DungeonTileType, DungeonRoom } from '../dungeons/DungeonGenerator';
import { StrainHeartBoss } from '../entities/StrainHeartBoss';
import { ChargeReticle } from '../ui/ChargeReticle';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { DebugFlags } from '../config/DebugFlags';
import { DamageType, InputState, Owner } from '../types';
import { triggerCameraShake } from '../utils/GameFeel';
import { AudioSystem, computeDeepPulseProximity } from '../systems/AudioSystem';

interface DungeonSceneInitData {
    artery?: { r: number; c: number };
    tunnel?: { r: number; c: number };
    playerCount?: number;
    spawnX?: number;
    spawnY?: number;
    isBaseReclaim?: boolean;
    cell?: any;
}

interface DoorEntity {
    id: string;
    sprite: Phaser.GameObjects.Sprite;
    collider: Phaser.Physics.Arcade.Sprite;
    roomId?: string;
    sealed: boolean;
}

interface PlateEntity {
    id: string;
    x: number;
    y: number;
    sprite: Phaser.GameObjects.Sprite;
    isPressed: boolean;
    heldBy: 'player' | 'sparky' | null;
}

export class DungeonScene extends Phaser.Scene {
    private player!: Player;
    private spiderBot!: SpiderBot;
    private enemies!: EnemyPool;
    private combatEngine!: CombatEngine;
    private inputManager!: InputManager;
    private telemetryBuffer!: TelemetryBuffer;
    private worldState!: WorldState;
    private dungeonSession!: DungeonSession;
    private artery: { r: number; c: number } = { r: 55, c: 55 };
    private spawnPoint: { x: number; y: number } = { x: 400, y: 300 };
    private vesselRegenStartedAt: number | null = null;
    private activeStrainHeart: StrainHeart | null = null;
    private isBaseReclaim: boolean = false;
    private projectileSystem!: ProjectileSystem;
    private combatSystem!: CombatSystem;
    private trapSystem!: TrapSystem;

    private layout!: DungeonLayout;
    private wallsGroup!: Phaser.Physics.Arcade.StaticGroup;
    private doorEntities: DoorEntity[] = [];
    private plateEntities: PlateEntity[] = [];
    private bossInstance: StrainHeartBoss | null = null;

    private darknessTexture!: Phaser.GameObjects.RenderTexture;
    private lightMaskStamp: Phaser.GameObjects.Arc | null = null;
    private lastLightMaskRadius: number = -1;
    private darknessAlpha: number = 0.94;
    private lightRadius: number = 140;
    private isBlightFogActive: boolean = false;
    private fogSprite: Phaser.GameObjects.TileSprite | null = null;

    private clearedRoomIds = new Set<string>();
    private startedRoomIds = new Set<string>();
    private roomEnemies = new Map<string, (Stalker | Alpha)[]>();
    private activeRoomId: string | null = null;
    private restShrineUsed: boolean = false;
    private corruptedHeartStoneHp: number = 10;
    private corruptedHeartStoneSprite: Phaser.GameObjects.Sprite | null = null;
    private chargeReticle?: ChargeReticle;
    private audioSystem?: AudioSystem;
    private unbindAudioEvents?: () => void;
    private lastAudioProximityCheckMs: number = 0;

    constructor() {
        super('DungeonScene');
    }

    public getTouchInput(): TouchInput | null {
        return this.inputManager?.getTouchInput?.() ?? null;
    }

    public init(data: DungeonSceneInitData = {}) {
        this.artery = data.artery ?? data.tunnel ?? this.artery;
        this.isBaseReclaim = data.isBaseReclaim ?? false;

        // Reset per-run state cleanly so subsequent artery descents start fresh
        this.clearedRoomIds.clear();
        this.startedRoomIds.clear();
        this.roomEnemies.clear();
        this.activeRoomId = null;
        this.bossInstance = null;
        this.doorEntities = [];
        this.plateEntities = [];
        this.lightMaskStamp = null;
        this.lastLightMaskRadius = -1;
        this.fogSprite = null;
        this.isBlightFogActive = false;
        this.lightRadius = 140;
        this.restShrineUsed = false;
        this.corruptedHeartStoneHp = 10;
        this.corruptedHeartStoneSprite = null;
        this.vesselRegenStartedAt = null;
        this.activeStrainHeart = null;
        this.lastAudioProximityCheckMs = 0;

        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this, new TouchInput(this));
        this.worldState = this.registry.get('worldState');
        this.telemetryBuffer = new TelemetryBuffer(this.worldState?.getTelemetry() ?? {});
        this.dungeonSession = new DungeonSession(data.playerCount ?? 1);

        // Generate Dungeon Layout
        const worldSeed = this.worldState?.getWorldSeed() ?? 1337;
        this.layout = DungeonGenerator.generate({
            tunnelR: this.artery.r,
            tunnelC: this.artery.c,
            worldSeed,
            isBaseReclaim: this.isBaseReclaim
        });

        this.spawnPoint = {
            x: data.spawnX ?? this.layout.spawnPoint.x,
            y: data.spawnY ?? this.layout.spawnPoint.y
        };
    }

    public create() {
        // 1. Build Dungeon Tilemap and Walls + stabilize physics & camera bounds to dungeon dimensions
        const TILE = DungeonGenerator.TILE_SIZE;
        const worldWidth = this.layout.width * TILE;
        const worldHeight = this.layout.height * TILE;
        if (this.physics?.world && typeof this.physics.world.setBounds === 'function') {
            this.physics.world.setBounds(0, 0, worldWidth, worldHeight);
        }
        if (this.cameras?.main && typeof this.cameras.main.setBounds === 'function') {
            this.cameras.main.setBounds(0, 0, worldWidth, worldHeight);
        }
        this.buildDungeonWorld();

        // 2. Systems & Entities (hydrated from persisted PlayerProfile)
        const profile = this.worldState?.getPlayerProfile();
        this.projectileSystem = new ProjectileSystem(this);
        this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y, this.combatEngine, this.inputManager, this.projectileSystem);
        if (profile) {
            this.player.hydrateFromProfile(profile);
        }
        this.spiderBot = new SpiderBot(this, this.spawnPoint.x - 30, this.spawnPoint.y + 20, this.player);
        if (profile?.sparky) {
            this.spiderBot.deserialize(profile.sparky);
        }

        // 3. Enemy Pool, Combat System & Trap System (no restock in dungeon mode)
        this.enemies = new EnemyPool(this, this.player, this.telemetryBuffer.getResistanceProfile());
        this.combatSystem = new CombatSystem(this, this.player, this.spiderBot, this.projectileSystem, this.telemetryBuffer);
        this.combatSystem.registerEnemyGroup(this.enemies);
        if (this.worldState) {
            this.trapSystem = new TrapSystem(this, this.worldState, this.player, { isDungeonMode: true });
            this.trapSystem.registerEnemyGroup(this.enemies);
        }

        // Physics Colliders with Walls & Membrane Doors
        if (this.physics?.add?.collider) {
            if (this.wallsGroup) {
                this.physics.add.collider(this.player, this.wallsGroup);
                this.physics.add.collider(this.spiderBot, this.wallsGroup);
                this.physics.add.collider(this.enemies, this.wallsGroup);
            }
            for (const door of this.doorEntities) {
                this.physics.add.collider(this.player, door.collider);
                this.physics.add.collider(this.enemies, door.collider);
            }
        }

        // 4. Artery / Boss encounter state (D14: Panic Stun stays active in pack rooms; disabled ONLY inside boss_arena)
        if (!this.isBaseReclaim) {
            const arteryObj = new BlightArtery(this.worldState, this.artery.r, this.artery.c);
            this.activeStrainHeart = new StrainHeart(arteryObj);
            this.activeStrainHeart.bindSpiderBot(this.spiderBot);
            this.activeStrainHeart.stopRegen();
        }

        // 5. Camera (Zoom 2 per VERTICAL_SLICE_PLAN.md 6.2)
        if (typeof this.cameras?.main?.setZoom === 'function') {
            this.cameras.main.setZoom(2);
        }
        if (typeof this.cameras?.main?.centerOn === 'function') {
            this.cameras.main.centerOn(this.player.x, this.player.y);
        }
        if (typeof this.cameras?.main?.startFollow === 'function') {
            this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
        }
        if (typeof (this.cameras?.main as any)?.preRender === 'function') {
            (this.cameras.main as any).preRender();
        }

        // 6. Darkness & Lighting Layer (6.2)
        this.setupDarknessLayer();

        // 6b. Bow Charge Reticle (above darkness layer)
        this.chargeReticle = new ChargeReticle(this, GameConfig.dungeon.reticleDepth);

        // 7. Ensure HudScene overlay always renders above DungeonScene darkness
        if (typeof this.scene?.bringToTop === 'function') {
            this.scene.bringToTop('HudScene');
        }

        // 8. Event Listeners & ?debug=1 Hotkeys (P2-15)
        this.setupEventListeners();
        this.installDebugHotkeys();

        // 9. Phase 8 AudioSystem (dungeon mood + Deep-Pulse)
        this.audioSystem = AudioSystem.getInstance(this);
        this.audioSystem.setMusicSlot('dungeon');
        this.audioSystem.setDeepPulseProximity(
            computeDeepPulseProximity(0, GameConfig.world.deepPulseRadiusCells, { inDungeon: true })
        );
        this.unbindAudioEvents?.();
        this.unbindAudioEvents = this.audioSystem.bindSceneGameplayAudio(this);

        // UI Header notification (above darkness layer & reticle)
        const titleText = this.isBaseReclaim ? 'RECLAIM HOLLOW HAVEN' : 'BLIGHT ARTERY — THE THROAT OF THE WORLD';
        if (typeof this.add?.text === 'function') {
            this.add.text(this.spawnPoint.x, this.spawnPoint.y - 120, titleText, {
                fontSize: '14px',
                color: this.isBaseReclaim ? '#ff9a3c' : '#c95ad6',
                fontStyle: 'bold',
                stroke: '#120c18',
                strokeThickness: 3
            }).setOrigin(0.5).setDepth(GameConfig.dungeon.headerDepth);
        }
    }

    /**
     * Builds tiles and interactive props from DungeonGenerator layout
     */
    private buildDungeonWorld() {
        const TILE = DungeonGenerator.TILE_SIZE;
        if (typeof this.physics?.add?.staticGroup === 'function') {
            this.wallsGroup = this.physics.add.staticGroup();
        } else if (typeof this.physics?.add?.group === 'function') {
            this.wallsGroup = this.physics.add.group() as any;
        }

        this.doorEntities = [];
        this.plateEntities = [];

        if (typeof this.add?.sprite !== 'function') {
            return;
        }

        for (let y = 0; y < this.layout.height; y++) {
            for (let x = 0; x < this.layout.width; x++) {
                const tileType = this.layout.tiles[y][x];
                const wx = x * TILE + TILE / 2;
                const wy = y * TILE + TILE / 2;

                if (tileType === DungeonTileType.VOID) {
                    continue;
                }

                // Render floor tile underneath
                const floorFrame = this.isBaseReclaim ? 5 : ((x + y * 3) % 4);
                this.add.sprite(wx, wy, 'dungeon_tiles', floorFrame).setDepth(0);

                if (tileType === DungeonTileType.WALL) {
                    // Wall tile
                    const wallFrame = this.isBaseReclaim ? 11 : 8;
                    const wallSprite = this.wallsGroup.create(wx, wy, 'dungeon_tiles', wallFrame);
                    wallSprite.setDepth(2);
                    wallSprite.refreshBody();
                } else if (tileType === DungeonTileType.DOOR_SEALED || tileType === DungeonTileType.DOOR_OPEN) {
                    const isSealed = tileType === DungeonTileType.DOOR_SEALED;
                    let matchedRoomId: string | undefined;
                    let matchedDoorId = `door_${x}_${y}`;
                    for (const room of this.layout.rooms) {
                        const match = room.doors.find(d => Math.floor(d.x / TILE) === x && Math.floor(d.y / TILE) === y);
                        if (match) {
                            matchedRoomId = room.id;
                            matchedDoorId = match.id;
                            break;
                        }
                    }

                    const doorSprite = this.add.sprite(wx, wy, 'dungeon_tiles', isSealed ? 18 : 20).setDepth(3);
                    const collider = this.physics.add.staticSprite(wx, wy, 'dungeon_tiles', isSealed ? 18 : 20);
                    collider.setVisible(false);
                    // P1-13: refreshBody() MUST precede sizing the StaticBody so updateFromGameObject()
                    // does not overwrite the 3-tile corridor width back to 32x32.
                    if (typeof collider.refreshBody === 'function') {
                        collider.refreshBody();
                    }
                    if (collider.body && typeof (collider.body as Phaser.Physics.Arcade.StaticBody).setSize === 'function') {
                        (collider.body as Phaser.Physics.Arcade.StaticBody).setSize(TILE * 3, TILE, true);
                    } else if (typeof collider.setBodySize === 'function') {
                        collider.setBodySize(TILE * 3, TILE, true);
                    } else if (typeof collider.setSize === 'function') {
                        collider.setSize(TILE * 3, TILE);
                    }
                    if (collider.body) {
                        collider.body.enable = isSealed;
                    }

                    this.doorEntities.push({
                        id: matchedDoorId,
                        sprite: doorSprite,
                        collider,
                        roomId: matchedRoomId,
                        sealed: isSealed
                    });
                } else if (tileType === DungeonTileType.PRESSURE_PLATE) {
                    const plateSprite = this.add.sprite(wx, wy, 'dungeon_tiles', 16).setDepth(1);
                    this.plateEntities.push({
                        id: `plate_${x}_${y}`,
                        x: wx,
                        y: wy,
                        sprite: plateSprite,
                        isPressed: false,
                        heldBy: null
                    });
                } else if (tileType === DungeonTileType.VENT) {
                    this.add.sprite(wx, wy, 'dungeon_tiles', 21).setDepth(1);
                } else if (tileType === DungeonTileType.REST_SHRINE) {
                    this.add.sprite(wx, wy, 'dungeon_tiles', 24).setDepth(1);
                } else if (tileType === DungeonTileType.CORRUPTED_HEART_STONE) {
                    this.corruptedHeartStoneSprite = this.add.sprite(wx, wy, 'heart_stone', 2).setDepth(5);
                    this.corruptedHeartStoneSprite.setTint(0xff3355);
                }
            }
        }
    }

    /**
     * Darkness layer via full-viewport RenderTexture sized to world-view dimensions
     * (W/zoom x H/zoom) centered at (W/2, H/2) with scrollFactor(0) so camera zoom
     * scales it cleanly across 100% of the viewport and world coordinates map 1:1.
     */
    private setupDarknessLayer() {
        if (!this.scale || typeof this.add?.renderTexture !== 'function') return;

        const { width, height } = this.scale;
        const zoom = this.cameras?.main?.zoom || 2;
        const viewW = Math.ceil(width / zoom);
        const viewH = Math.ceil(height / zoom);

        this.darknessTexture = this.add.renderTexture(width / 2, height / 2, viewW, viewH);
        if (typeof this.darknessTexture.setOrigin === 'function') {
            this.darknessTexture.setOrigin(0.5, 0.5);
        }
        this.darknessTexture.setScrollFactor(0);
        this.darknessTexture.setDepth(GameConfig.dungeon.darknessDepth);

        // Single reusable light-mask stamp in 1:1 world-pixel RT space (zero per-frame allocations)
        if (typeof this.add?.circle === 'function') {
            this.lightMaskStamp = this.add.circle(0, 0, this.lightRadius, 0xffffff).setVisible(false);
            this.lastLightMaskRadius = this.lightRadius;
        }

        // Blight-Fog background layer (invisible until 2nd vessel breaks)
        if (typeof this.add?.tileSprite === 'function') {
            this.fogSprite = this.add.tileSprite(width / 2, height / 2, viewW, viewH, 'blight_fog');
            if (typeof this.fogSprite.setOrigin === 'function') {
                this.fogSprite.setOrigin(0.5, 0.5);
            }
            this.fogSprite.setScrollFactor(0);
            this.fogSprite.setDepth(GameConfig.dungeon.fogDepth);
            this.fogSprite.setAlpha(0);
        }
    }

    private setupEventListeners() {
        this.events.on(Events.PLAYER_DEATH, (data: { x: number; y: number }) => {
            this.handlePlayerWipe(data);
        });

        this.events.on(Events.BOSS_SUMMON, (data: { count: number; x1: number; y1: number; x2: number; y2: number }) => {
            if (this.enemies) {
                const s1 = this.enemies.spawn(data.x1, data.y1, 1.2);
                const s2 = this.enemies.spawn(data.x2, data.y2, 1.2);
                if (s1) s1.setAwarenessState('hunt');
                if (s2) s2.setAwarenessState('hunt');
            }
        });

        this.events.on(Events.BLIGHT_FOG_ACTIVE, () => {
            this.isBlightFogActive = true;
            this.lightRadius = 90;
            if (this.fogSprite) {
                this.tweens.add({
                    targets: this.fogSprite,
                    alpha: 0.6,
                    duration: 2000
                });
            }
        });

        this.events.on(Events.BOSS_DEFEATED, () => {
            this.handleBossVictory();
        });

        this.events.on(Events.STALKER_DEFEATED, (enemy: Stalker) => {
            this.checkRoomClear((enemy as any)?.dungeonRoomId, enemy);
        });

        this.events.on(Events.ALPHA_KILLED, (alpha: Alpha) => {
            if (this.enemies && typeof (this.enemies as any).remove === 'function') {
                this.enemies.remove(alpha, false, false);
            }
            const roomId = (alpha as any)?.dungeonRoomId;
            alpha.destroy();
            this.checkRoomClear(roomId, alpha);
        });

        this.events.on('shutdown', () => {
            DebugFlags.uninstall(this);
            this.spiderBot?.setBehaviorMode?.('follow');
            this.unbindAudioEvents?.();
            this.unbindAudioEvents = undefined;
            this.audioSystem?.detachScene(this);
            this.audioSystem = undefined;
            if (this.lightMaskStamp) {
                if (typeof this.lightMaskStamp.destroy === 'function') {
                    this.lightMaskStamp.destroy();
                }
                this.lightMaskStamp = null;
            }
            this.lastLightMaskRadius = -1;
            if (this.darknessTexture && typeof this.darknessTexture.destroy === 'function') {
                this.darknessTexture.destroy();
            }
            if (this.fogSprite && typeof this.fogSprite.destroy === 'function') {
                this.fogSprite.destroy();
                this.fogSprite = null;
            }
            this.activeStrainHeart?.onEncounterExit();
            this.chargeReticle?.destroy();
            this.chargeReticle = undefined;
            this.trapSystem?.destroy();
            this.inputManager?.destroy?.();
            this.bossInstance = null;
            this.roomEnemies.clear();
            this.startedRoomIds.clear();
            this.clearedRoomIds.clear();
            this.doorEntities = [];
            this.plateEntities = [];
            this.activeRoomId = null;
        });
    }

    private installDebugHotkeys() {
        if (!DebugFlags.enabled) return;
        DebugFlags.install(this, {
            onAddThreads: (amount: number) => {
                if (this.worldState) {
                    this.worldState.getInventory().threads += amount;
                }
            },
            onKillVisibleEnemies: () => {
                if (!this.enemies) return;
                const activeEnemies = [...this.enemies.getChildren()];
                for (const enemy of activeEnemies as any[]) {
                    if (!enemy?.active) continue;
                    if (typeof enemy.takeDamage === 'function') {
                        enemy.takeDamage(9999, DamageType.HOLY);
                    }
                }
                this.checkRoomClear();
            }
        });
    }

    public update(time: number, delta: number) {
        if (!this.player || !this.player.active) return;

        const input = this.inputManager.poll();
        this.trapSystem?.handleInput(input, time);
        this.trapSystem?.update(time);

        this.player.update(input);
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
        this.spiderBot?.update(time, delta);
        this.combatSystem?.update(time, delta);

        if (this.enemies) {
            this.enemies.getChildren().forEach((enemy: any) => {
                if (enemy.active) enemy.update(time);
            });
        }

        // Boss Update
        if (this.bossInstance) {
            this.bossInstance.update(time, delta);
        }

        // Check Room Triggers (Pack rooms, Boss arena, Corrupted chamber)
        this.checkRoomTriggers();

        // Fail-safe check for pack room clear transitions
        this.checkRoomClear();

        // Check Puzzle Room Pressure Plates
        this.updatePressurePlates();

        // Check Interactive Keypresses (Vents, Rest Shrine, Sparky Plate command)
        this.handleInteractions(input);

        // Update Darkness Layer Visuals
        this.renderDarknessLayer();

        // Scroll Blight-Fog
        if (this.fogSprite && this.isBlightFogActive) {
            this.fogSprite.tilePositionX += delta * 0.02;
            this.fogSprite.tilePositionY += delta * 0.01;
        }

        // Update 60 bpm Deep-Pulse proximity & ambience scheduler
        if (this.audioSystem) {
            if (time - this.lastAudioProximityCheckMs >= GameConfig.audio.proximityUpdateIntervalMs) {
                this.lastAudioProximityCheckMs = time;
                const isBossActive = Boolean(this.bossInstance && !this.bossInstance.getIsDefeated());
                const isBossDefeated = Boolean(this.bossInstance?.getIsDefeated());
                this.audioSystem.setDeepPulseProximity(
                    computeDeepPulseProximity(0, GameConfig.world.deepPulseRadiusCells, {
                        inDungeon: true,
                        isBossActive,
                        isBossDefeated
                    })
                );
            }
            this.audioSystem.update(time, delta);
        }
    }

    /**
     * Checks if player entered a pack room or the boss arena
     */
    private checkRoomTriggers() {
        const TILE = DungeonGenerator.TILE_SIZE;
        const px = this.player.x;
        const py = this.player.y;

        for (const room of this.layout.rooms) {
            const rx1 = room.x * TILE;
            const rx2 = (room.x + room.w) * TILE;
            const ry1 = room.y * TILE;
            const ry2 = (room.y + room.h) * TILE;

            if (px >= rx1 && px <= rx2 && py >= ry1 && py <= ry2) {
                if (this.activeRoomId !== room.id) {
                    this.onEnterRoom(room);
                }
                break;
            }
        }
    }

    private onEnterRoom(room: DungeonRoom) {
        this.activeRoomId = room.id;

        // If Sparky was guarding a solved puzzle plate, automatically resume follow when Weaver moves on
        if (
            room.type !== 'puzzle_room' &&
            this.clearedRoomIds.has('room_puzzle') &&
            this.spiderBot?.getBehaviorMode?.() === 'guard'
        ) {
            this.spiderBot.setBehaviorMode('follow');
        }

        if (room.type === 'pack_room' && !this.clearedRoomIds.has(room.id) && !this.startedRoomIds.has(room.id)) {
            this.startedRoomIds.add(room.id);

            // Seal entry and exit doors belonging to this pack room
            this.setDoorsSealed(room.id, true);

            // Spawn pack enemies (Alpha + Soot-Walkers, all registered in EnemyPool/CombatSystem)
            const spawned: (Stalker | Alpha)[] = [];
            if (room.packSpawns && this.enemies) {
                let alpha: Alpha | null = null;
                const packMembers: Stalker[] = [];
                const resistanceProfile = this.telemetryBuffer.getResistanceProfile();

                room.packSpawns.forEach((spawn, idx) => {
                    if (idx === 0 && room.packSpawns!.length >= 2 && !this.isBaseReclaim) {
                        alpha = new Alpha(this, spawn.x, spawn.y, this.player, resistanceProfile);
                        alpha.homePosition = { x: spawn.x, y: spawn.y };
                        alpha.setAwarenessState('hunt');
                        (alpha as any).dungeonRoomId = room.id;
                        if (typeof (this.enemies as any).add === 'function') {
                            this.enemies.add(alpha);
                        }
                        spawned.push(alpha);
                    } else {
                        const stalker = this.enemies.spawn(spawn.x, spawn.y, 1.2);
                        if (stalker) {
                            stalker.homePosition = { x: spawn.x, y: spawn.y };
                            stalker.setAwarenessState('hunt');
                            (stalker as any).dungeonRoomId = room.id;
                            packMembers.push(stalker);
                            spawned.push(stalker);
                        }
                    }
                });

                if (alpha) {
                    (alpha as Alpha).setPack(packMembers);
                    (alpha as Alpha).assignEngagementSlots();
                }
            }

            this.roomEnemies.set(room.id, spawned);
            if (spawned.length === 0) {
                this.onRoomCleared(room.id);
            }
        } else if (room.type === 'boss_arena' && !this.bossInstance && !this.clearedRoomIds.has(room.id)) {
            // D14: Disable Sparky Panic Stun strictly inside StrainHeartBoss arena
            this.activeStrainHeart?.onEncounterEnter();
            // Seal boss arena door
            this.setDoorsSealed(room.id, true);
            this.audioSystem?.setMusicSlot('boss');
            this.audioSystem?.playSfx('sfx_boss_roar');

            // Instantiate StrainHeartBoss and register vessels with CombatSystem
            if (room.bossHeart && room.vessels && this.activeStrainHeart) {
                this.bossInstance = new StrainHeartBoss(
                    this,
                    room.bossHeart.x,
                    room.bossHeart.y,
                    room.vessels,
                    this.activeStrainHeart,
                    this.player
                );
                if (this.combatSystem) {
                    for (const vesselTarget of this.bossInstance.getVesselCombatTargets()) {
                        this.combatSystem.registerBossTarget(vesselTarget);
                    }
                }
            }
        }
    }

    private checkRoomClear(roomId?: string, defeatedEnemy?: Stalker | Alpha): void {
        const idsToCheck = roomId ? [roomId] : Array.from(this.roomEnemies.keys());
        for (const id of idsToCheck) {
            if (this.clearedRoomIds.has(id)) continue;
            const tracked = this.roomEnemies.get(id);
            if (!tracked) continue;

            const anyAlive = tracked.some(e => e !== defeatedEnemy && e.active);
            if (!anyAlive) {
                this.onRoomCleared(id);
            }
        }
    }

    private onRoomCleared(roomId: string): void {
        if (this.clearedRoomIds.has(roomId)) return;
        this.clearedRoomIds.add(roomId);
        this.roomEnemies.delete(roomId);
        this.setDoorsSealed(roomId, false);

        console.log(`[DungeonScene] Pack room ${roomId} cleared. Membrane doors unseal.`);
        this.events?.emit(Events.DUNGEON_ROOM_CLEARED, { roomId });
        this.game?.events?.emit?.(Events.HUD_PROMPT, 'The membrane relaxes. Passage opens.');
        if (this.cameras?.main?.flash) {
            this.cameras.main.flash(250, 120, 220, 255);
        }
    }

    private setDoorsSealed(roomId: string, sealed: boolean) {
        let changed = false;
        for (const door of this.doorEntities) {
            if (door.roomId && door.roomId !== roomId) continue;
            if (door.sealed !== sealed) changed = true;
            door.sealed = sealed;
            door.sprite.setFrame(sealed ? 18 : 20);
            if (door.collider.body) {
                door.collider.body.enable = sealed;
            }
        }
        if (changed) {
            this.audioSystem?.playSfx('sfx_door_membrane');
        }
    }

    /**
     * Puzzle Room: checks whether Player or Sparky are standing on pressure plates
     */
    private updatePressurePlates() {
        let platesHeldCount = 0;

        for (const plate of this.plateEntities) {
            const wasPressed = plate.isPressed;
            const playerDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, plate.x, plate.y);
            const sparkyDist = Phaser.Math.Distance.Between(this.spiderBot.x, this.spiderBot.y, plate.x, plate.y);

            const isHeldByPlayer = playerDist < 24;
            const isHeldBySparky = sparkyDist < 24;

            if (isHeldByPlayer) {
                plate.heldBy = 'player';
                plate.isPressed = true;
                plate.sprite.setFrame(17);
                platesHeldCount++;
            } else if (isHeldBySparky) {
                plate.heldBy = 'sparky';
                plate.isPressed = true;
                plate.sprite.setFrame(17);
                platesHeldCount++;
            } else {
                plate.heldBy = null;
                plate.isPressed = false;
                plate.sprite.setFrame(16);
            }
            if (!wasPressed && plate.isPressed) {
                this.audioSystem?.playSfx('sfx_plate');
            }
        }

        // If both plates held: latch puzzle room solved and keep puzzle exit door open
        if (this.plateEntities.length >= 2) {
            const puzzleRoom = this.layout.rooms.find(r => r.type === 'puzzle_room');
            if (puzzleRoom) {
                const alreadySolved = this.clearedRoomIds.has(puzzleRoom.id);
                const bothHeld = platesHeldCount >= 2;
                const shouldBeOpen = alreadySolved || bothHeld;
                if (bothHeld && !alreadySolved) {
                    this.clearedRoomIds.add(puzzleRoom.id);
                    this.audioSystem?.playSfx('sfx_door_membrane');
                    this.game?.events?.emit?.(Events.HUD_PROMPT, 'The twin plates lock. The membrane unseals.');
                }
                for (const door of this.doorEntities) {
                    if (door.roomId === puzzleRoom.id || door.id.includes('puzzle') || Math.abs(door.sprite.y - puzzleRoom.y * 32) < 32) {
                        door.sealed = !shouldBeOpen;
                        door.sprite.setFrame(shouldBeOpen ? 20 : 18);
                        if (door.collider.body) {
                            door.collider.body.enable = !shouldBeOpen;
                        }
                    }
                }
            }
        }
    }

    /**
     * Contextual interactions on key E (Vents, Shrine, Sparky Plate command, Portal)
     */
    private handleInteractions(inputState?: InputState) {
        const input = inputState ?? this.inputManager.poll();
        if (!input.interact) return;

        const px = this.player.x;
        const py = this.player.y;

        // 1. Exit Portal Check
        const exitDist = Phaser.Math.Distance.Between(px, py, this.layout.exitPoint.x, this.layout.exitPoint.y);
        if (exitDist < 36) {
            this.audioSystem?.playSfx('sfx_door_membrane');
            this.returnToOverworld(false);
            return;
        }

        // 2. Rest Shrine Check
        const restRoom = this.layout.rooms.find(r => r.type === 'rest_shrine');
        if (restRoom && restRoom.shrine && !this.restShrineUsed) {
            const shrineDist = Phaser.Math.Distance.Between(px, py, restRoom.shrine.x, restRoom.shrine.y);
            if (shrineDist < 36) {
                this.restShrineUsed = true;
                this.player.setHealth(this.player.getMaxHealth());
                this.player.restockTrackingArrows(3);
                this.audioSystem?.playSfx('sfx_pickup_pure');
                console.log('[DungeonScene] White-Root sanctuary node touched. Health and tracking threads restored.');
                return;
            }
        }

        // 3. Crawlspace Vent Check (Solo Stealth Route)
        const pack2 = this.layout.rooms.find(r => r.id === 'room_pack_2');
        if (pack2 && pack2.vents && pack2.vents.length >= 2) {
            const ventIn = pack2.vents[0];
            const ventOut = pack2.vents[1];
            const distIn = Phaser.Math.Distance.Between(px, py, ventIn.x, ventIn.y);
            const distOut = Phaser.Math.Distance.Between(px, py, ventOut.x, ventOut.y);

            if (distIn < 36) {
                this.player.setPosition(ventOut.x, ventOut.y);
                this.audioSystem?.playSfx('sfx_dodge');
                console.log('[DungeonScene] The Weaver slips through the crawlspace vent, bypassing the pack.');
                return;
            } else if (distOut < 36) {
                this.player.setPosition(ventIn.x, ventIn.y);
                this.audioSystem?.playSfx('sfx_dodge');
                return;
            }
        }

        // 4. Command Sparky to Pressure Plate (P1-14: guard-anchor on plate, or recall on second interact)
        for (const plate of this.plateEntities) {
            const dist = Phaser.Math.Distance.Between(px, py, plate.x, plate.y);
            if (dist < 40) {
                const guardAnchor = this.spiderBot.getGuardAnchor?.();
                const isGuardingThisPlate =
                    this.spiderBot.getBehaviorMode?.() === 'guard' &&
                    guardAnchor != null &&
                    Phaser.Math.Distance.Between(guardAnchor.x, guardAnchor.y, plate.x, plate.y) < 24;

                if (isGuardingThisPlate) {
                    this.spiderBot.setBehaviorMode('follow');
                    this.audioSystem?.playSfx('sfx_sparky_chirp');
                    this.game?.events?.emit?.(Events.HUD_PROMPT, 'Sparky recalled from the pressure plate.');
                    console.log(`[DungeonScene] Sparky recalled from pressure plate [${plate.id}].`);
                    return;
                }

                this.dungeonSession.assignSparkyToPressurePlate(plate.id);
                this.spiderBot.setPosition(plate.x, plate.y);
                this.spiderBot.setBehaviorMode('guard', plate.x, plate.y);
                this.audioSystem?.playSfx('sfx_sparky_chirp');
                this.game?.events?.emit?.(Events.HUD_PROMPT, 'Sparky holds the pressure plate.');
                console.log(`[DungeonScene] Sparky assigned to hold pressure plate [${plate.id}].`);
                return;
            }
        }

        // 5. Corrupted Heart-Stone in Base Reclaim Mode
        if (this.isBaseReclaim && this.corruptedHeartStoneSprite) {
            const dist = Phaser.Math.Distance.Between(px, py, this.corruptedHeartStoneSprite.x, this.corruptedHeartStoneSprite.y);
            if (dist < 48) {
                this.corruptedHeartStoneHp--;
                this.audioSystem?.playSfx(this.corruptedHeartStoneHp <= 0 ? 'sfx_heartstone_shatter' : 'sfx_heartstone_hit');
                triggerCameraShake(this, 100, 0.01);
                console.log(`[DungeonScene] Corrupted Heart-Stone struck! Remaining resilience: ${this.corruptedHeartStoneHp}`);
                if (this.corruptedHeartStoneHp <= 0) {
                    this.handleBaseReclaimVictory();
                }
            }
        }
    }

    /**
     * Renders dark shroud with circular vision hole around player reusing a single stamp object
     */
    private renderDarknessLayer() {
        if (!this.darknessTexture || !this.lightMaskStamp) return;

        this.darknessTexture.clear();

        // Dark background
        this.darknessTexture.fill(0x060309, this.darknessAlpha);

        // Erase circle around player (radius 140 -> 90 during Blight-Fog) without allocating per frame.
        // Because darknessTexture has dimensions (W/zoom x H/zoom) and is zoomed by cam.zoom around screen center,
        // world points map 1:1 into RT pixel space via (worldPos - cam.worldView).
        const cam = this.cameras.main;
        const zoom = cam.zoom || 2;
        const viewW = this.scale ? Math.ceil(this.scale.width / zoom) : 640;
        const viewH = this.scale ? Math.ceil(this.scale.height / zoom) : 360;
        const hasValidWorldView = Boolean(
            cam.worldView &&
            (cam.worldView.width === undefined || cam.worldView.width > 0)
        );
        const worldViewX = hasValidWorldView
            ? cam.worldView.x
            : (cam.scrollX ?? 0) + ((cam.width ?? this.scale?.width ?? 1280) - viewW) * 0.5;
        const worldViewY = hasValidWorldView
            ? cam.worldView.y
            : (cam.scrollY ?? 0) + ((cam.height ?? this.scale?.height ?? 720) - viewH) * 0.5;
        const localPx = this.player.x - worldViewX;
        const localPy = this.player.y - worldViewY;
        const targetRadius = this.lightRadius;

        if (targetRadius !== this.lastLightMaskRadius) {
            if (typeof this.lightMaskStamp.setRadius === 'function') {
                this.lightMaskStamp.setRadius(targetRadius);
            } else if (typeof this.lightMaskStamp.setScale === 'function' && this.lastLightMaskRadius > 0) {
                this.lightMaskStamp.setScale(targetRadius / this.lastLightMaskRadius);
            }
            this.lastLightMaskRadius = targetRadius;
        }

        this.darknessTexture.erase(
            this.lightMaskStamp,
            localPx,
            localPy
        );
    }

    /**
     * Victory over the Strain Heart Boss
     * Phase 6.7: purifies tunnel, grants +20 max scarf, random Neural Skill, and checks 3/3 ending
     */
    private handleBossVictory() {
        console.log('[DungeonScene] STRAIN HEART DESTROYED. Deep-Pulse severed.');
        this.audioSystem?.setDeepPulseProximity(0);
        this.audioSystem?.playSfx('sfx_pickup_pure');
        this.clearedRoomIds.add('room_boss');
        this.setDoorsSealed('room_boss', false);
        this.activeStrainHeart?.onEncounterExit();

        // 1. Purify Artery (Radius 6) — sets pendingBlightNight in WorldState when !allPurified
        const { allPurified } = this.worldState.purifyArtery(this.artery.r, this.artery.c, 6);
        if (!allPurified) {
            this.game?.events?.emit?.(Events.BLIGHT_NIGHT_WARNING, { pending: true, active: false, remainingMs: 0 });
        }

        // 2. Grant +20 Permanent Max Scarf
        this.player.expandScarf(20);
        const profile = this.worldState.getPlayerProfile();
        if (profile) {
            profile.currentMaxScarf = this.player.getMaxHealth();
            profile.maxScarf = this.player.getMaxHealth();
            profile.scarf = this.player.getHealth();

            // 3. Grant random unlearned Neural Skill
            const potentialSkills: NeuralSkill[] = ['momentum', 'silentThread'];
            const unlearned = potentialSkills.filter(s => !profile.neuralSkills.includes(s));
            if (unlearned.length > 0) {
                const newSkill = unlearned[Math.floor(Math.random() * unlearned.length)];
                this.player.learnSkill(newSkill);
                profile.neuralSkills.push(newSkill);
                console.log(`[DungeonScene] Neural Skill acquired: ${newSkill}!`);
            }
        }

        // Camera celebratory flash
        this.cameras.main.flash(1500, 200, 100, 255);

        // 4. Check if all 3 arteries purified -> EndingScene
        this.time.delayedCall(2200, () => {
            this.chargeReticle?.hideAndRestoreCursor();
            if (allPurified) {
                this.scene.stop('DungeonScene');
                this.scene.start('EndingScene', { worldState: this.worldState });
            } else {
                this.returnToOverworld(false);
            }
        });
    }

    /**
     * Reclaim Hollow Haven Base (6.8)
     */
    private handleBaseReclaimVictory() {
        console.log('[DungeonScene] Hollow Haven reclaimed! The Heart-Stone breathes again.');

        this.worldState.setHeartStoneHp(50);
        this.worldState.setIsHeartStoneFallen(false);

        const center = Math.floor(WorldState.GRID_SIZE / 2);
        for (let r = center - 2; r <= center + 1; r++) {
            for (let c = center - 2; c <= center + 1; c++) {
                this.worldState.updateCell(r, c, Owner.HUMAN);
            }
        }

        this.cameras.main.flash(1000, 100, 200, 255);
        this.time.delayedCall(1500, () => {
            this.returnToOverworld(false);
        });
    }

    private handlePlayerWipe(data: { x: number; y: number }) {
        this.vesselRegenStartedAt = Date.now();
        this.activeStrainHeart?.startRegen(this.vesselRegenStartedAt);
        this.activeStrainHeart?.onEncounterExit();

        // Drop fragment inside dungeon with tunnel scope
        const profile = this.worldState?.getPlayerProfile();
        if (profile) {
            profile.fragment = { x: data.x, y: data.y };
        }

        this.time.delayedCall(1500, () => {
            this.returnToOverworld(true, data.x, data.y);
        });
    }

    private returnToOverworld(isWipe: boolean, wipeX?: number, wipeY?: number) {
        this.spiderBot?.setBehaviorMode?.('follow');
        const profile = this.worldState?.getPlayerProfile();
        if (profile && this.player) {
            profile.maxScarf = this.player.getBaseMaxHealth();
            profile.currentMaxScarf = this.player.getMaxHealth();
            profile.scarf = this.player.getHealth();
            profile.trackingArrows = this.player.getTrackingArrows();
            profile.neuralSkills = Array.from(this.player.neuralSkills);
            if (this.spiderBot) {
                profile.sparky = this.spiderBot.serialize();
            }
            this.worldState.setPlayerProfile(profile);
        }
        this.scene.stop('DungeonScene');
        this.scene.resume('MainScene');
        const mainScene = this.scene.get('MainScene') as any;
        if (mainScene?.syncPlayer) {
            mainScene.syncPlayer(wipeX ?? this.player?.x ?? 400, wipeY ?? this.player?.y ?? 300, isWipe);
        }
    }

    public getSelectedTrap(): TrapType {
        return this.trapSystem ? this.trapSystem.getSelectedTrap() : 'vineSnare';
    }

    public getTrapSystem(): TrapSystem | undefined {
        return this.trapSystem;
    }

    public getDungeonSession() {
        return this.dungeonSession;
    }

    public getVesselRegenStartedAt() {
        return this.vesselRegenStartedAt;
    }

    public getActiveStrainHeart() {
        return this.activeStrainHeart;
    }

    public getLayout() {
        return this.layout;
    }
}
