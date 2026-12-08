import Phaser from 'phaser';
import { Player, NeuralSkill } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { WorldState } from '../core/WorldState';
import { DungeonSession } from '../dungeons/DungeonSession';
import { BlightArtery } from '../dungeons/BlightArtery';
import { StrainHeart } from '../dungeons/StrainHeart';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { DungeonGenerator, DungeonLayout, DungeonTileType, DungeonRoom } from '../dungeons/DungeonGenerator';
import { StrainHeartBoss } from '../entities/StrainHeartBoss';
import { Owner } from '../types';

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

    private layout!: DungeonLayout;
    private wallsGroup!: Phaser.Physics.Arcade.StaticGroup;
    private doorEntities: DoorEntity[] = [];
    private plateEntities: PlateEntity[] = [];
    private bossInstance: StrainHeartBoss | null = null;

    private darknessTexture!: Phaser.GameObjects.RenderTexture;
    private darknessAlpha: number = 0.94;
    private lightRadius: number = 140;
    private isBlightFogActive: boolean = false;
    private fogSprite: Phaser.GameObjects.TileSprite | null = null;

    private clearedRoomIds = new Set<string>();
    private activeRoomId: string | null = null;
    private restShrineUsed: boolean = false;
    private corruptedHeartStoneHp: number = 10;
    private corruptedHeartStoneSprite: Phaser.GameObjects.Sprite | null = null;

    constructor() {
        super('DungeonScene');
    }

    public init(data: DungeonSceneInitData = {}) {
        this.artery = data.artery ?? data.tunnel ?? this.artery;
        this.isBaseReclaim = data.isBaseReclaim ?? false;

        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this);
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
        // 1. Build Dungeon Tilemap and Walls
        this.buildDungeonWorld();

        // 2. Systems & Entities
        this.projectileSystem = new ProjectileSystem(this);
        this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y, this.combatEngine, this.inputManager, this.projectileSystem);
        this.spiderBot = new SpiderBot(this, this.spawnPoint.x - 30, this.spawnPoint.y + 20, this.player);

        // Physics Colliders with Walls
        if (this.wallsGroup && this.physics?.add?.collider) {
            this.physics.add.collider(this.player, this.wallsGroup);
            this.physics.add.collider(this.spiderBot, this.wallsGroup);
        }

        // 3. Enemy Pool & Combat System
        this.enemies = new EnemyPool(this, this.player, this.telemetryBuffer.getResistanceProfile());
        this.combatSystem = new CombatSystem(this, this.player, this.spiderBot, this.projectileSystem, this.telemetryBuffer);
        this.combatSystem.registerEnemyGroup(this.enemies);

        // 4. Artery / Boss encounter state
        if (!this.isBaseReclaim) {
            const arteryObj = new BlightArtery(this.worldState, this.artery.r, this.artery.c);
            this.activeStrainHeart = new StrainHeart(arteryObj);
            this.activeStrainHeart.bindSpiderBot(this.spiderBot);
            this.activeStrainHeart.onEncounterEnter();
        }

        // 5. Camera (Zoom 2 per VERTICAL_SLICE_PLAN.md 6.2)
        if (typeof this.cameras?.main?.setZoom === 'function') {
            this.cameras.main.setZoom(2);
        }
        if (typeof this.cameras?.main?.startFollow === 'function') {
            this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
        }

        // 6. Darkness & Lighting Layer (6.2)
        this.setupDarknessLayer();

        // 7. Event Listeners
        this.setupEventListeners();

        // UI Header notification
        const titleText = this.isBaseReclaim ? 'RECLAIM BLUE HERON ESTATES' : 'BLIGHT ARTERY — THE THROAT OF THE WORLD';
        if (typeof this.add?.text === 'function') {
            this.add.text(this.spawnPoint.x, this.spawnPoint.y - 120, titleText, {
                fontSize: '14px',
                color: this.isBaseReclaim ? '#ff9a3c' : '#c95ad6',
                fontStyle: 'bold',
                stroke: '#120c18',
                strokeThickness: 3
            }).setOrigin(0.5).setDepth(25);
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
                    const doorSprite = this.add.sprite(wx, wy, 'dungeon_tiles', isSealed ? 18 : 20).setDepth(3);
                    const collider = this.physics.add.staticSprite(wx, wy, 'dungeon_tiles', isSealed ? 18 : 20);
                    collider.setVisible(false);
                    collider.body.enable = isSealed;

                    this.doorEntities.push({
                        id: `door_${x}_${y}`,
                        sprite: doorSprite,
                        collider,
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
     * Darkness layer via full-screen RenderTexture with light cutout
     */
    private setupDarknessLayer() {
        if (!this.scale || typeof this.add?.renderTexture !== 'function') return;

        const { width, height } = this.scale;
        this.darknessTexture = this.add.renderTexture(0, 0, width, height);
        this.darknessTexture.setScrollFactor(0);
        this.darknessTexture.setDepth(40);

        // Blight-Fog background layer (invisible until 2nd vessel breaks)
        if (typeof this.add?.tileSprite === 'function') {
            this.fogSprite = this.add.tileSprite(0, 0, width, height, 'blight_fog');
            this.fogSprite.setScrollFactor(0);
            this.fogSprite.setDepth(39);
            this.fogSprite.setAlpha(0);
        }
    }

    private setupEventListeners() {
        this.events.on('player_death', (data: { x: number; y: number }) => {
            this.handlePlayerWipe(data);
        });

        this.events.on('boss_summon', (data: { count: number; x1: number; y1: number; x2: number; y2: number }) => {
            if (this.enemies) {
                this.enemies.spawn(data.x1, data.y1, 1.2);
                this.enemies.spawn(data.x2, data.y2, 1.2);
            }
        });

        this.events.on('blight_fog_active', () => {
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

        this.events.on('boss_defeated', () => {
            this.handleBossVictory();
        });
    }

    public update(time: number, delta: number) {
        if (!this.player || !this.player.active) return;

        this.player.update();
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

        // Check Puzzle Room Pressure Plates
        this.updatePressurePlates();

        // Check Interactive Keypresses (Vents, Rest Shrine, Sparky Plate command)
        this.handleInteractions();

        // Update Darkness Layer Visuals
        this.renderDarknessLayer();

        // Scroll Blight-Fog
        if (this.fogSprite && this.isBlightFogActive) {
            this.fogSprite.tilePositionX += delta * 0.02;
            this.fogSprite.tilePositionY += delta * 0.01;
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

        if (room.type === 'pack_room' && !this.clearedRoomIds.has(room.id)) {
            // Seal entry and exit doors
            this.setDoorsSealed(room.id, true);

            // Spawn pack enemies
            if (room.packSpawns && this.enemies) {
                for (const spawn of room.packSpawns) {
                    this.enemies.spawn(spawn.x, spawn.y, 1.2);
                }
            }
        } else if (room.type === 'boss_arena' && !this.bossInstance && !this.clearedRoomIds.has(room.id)) {
            // Seal boss arena door
            this.setDoorsSealed(room.id, true);

            // Instantiate StrainHeartBoss
            if (room.bossHeart && room.vessels && this.activeStrainHeart) {
                this.bossInstance = new StrainHeartBoss(
                    this,
                    room.bossHeart.x,
                    room.bossHeart.y,
                    room.vessels,
                    this.activeStrainHeart,
                    this.player
                );
            }
        }
    }

    private setDoorsSealed(_roomId: string, sealed: boolean) {
        for (const door of this.doorEntities) {
            // Seal or open door
            door.sealed = sealed;
            door.sprite.setFrame(sealed ? 18 : 20);
            if (door.collider.body) {
                door.collider.body.enable = sealed;
            }
        }
    }

    /**
     * Puzzle Room: checks whether Player or Sparky are standing on pressure plates
     */
    private updatePressurePlates() {
        let platesHeldCount = 0;

        for (const plate of this.plateEntities) {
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
        }

        // If both plates held: open puzzle exit door
        if (this.plateEntities.length >= 2) {
            const bothHeld = platesHeldCount >= 2;
            const puzzleRoom = this.layout.rooms.find(r => r.type === 'puzzle_room');
            if (puzzleRoom) {
                for (const door of this.doorEntities) {
                    if (door.id.includes('puzzle') || Math.abs(door.sprite.y - puzzleRoom.y * 32) < 32) {
                        door.sealed = !bothHeld;
                        door.sprite.setFrame(bothHeld ? 20 : 18);
                        if (door.collider.body) {
                            door.collider.body.enable = !bothHeld;
                        }
                    }
                }
            }
        }
    }

    /**
     * Contextual interactions on key E (Vents, Shrine, Sparky Plate command, Portal)
     */
    private handleInteractions() {
        const input = this.inputManager.poll();
        if (!input.interact) return;

        const px = this.player.x;
        const py = this.player.y;

        // 1. Exit Portal Check
        const exitDist = Phaser.Math.Distance.Between(px, py, this.layout.exitPoint.x, this.layout.exitPoint.y);
        if (exitDist < 36) {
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
                console.log('[DungeonScene] White-Root rest shrine touched. Health and tracking threads restored.');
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
                console.log('[DungeonScene] The Weaver slips through the crawlspace vent, bypassing the pack.');
                return;
            } else if (distOut < 36) {
                this.player.setPosition(ventIn.x, ventIn.y);
                return;
            }
        }

        // 4. Command Sparky to Pressure Plate
        for (const plate of this.plateEntities) {
            const dist = Phaser.Math.Distance.Between(px, py, plate.x, plate.y);
            if (dist < 40 && plate.heldBy !== 'player') {
                this.dungeonSession.assignSparkyToPressurePlate(plate.id);
                this.spiderBot.setPosition(plate.x, plate.y);
                console.log(`[DungeonScene] Sparky assigned to hold pressure plate [${plate.id}].`);
                return;
            }
        }

        // 5. Corrupted Heart-Stone in Base Reclaim Mode
        if (this.isBaseReclaim && this.corruptedHeartStoneSprite) {
            const dist = Phaser.Math.Distance.Between(px, py, this.corruptedHeartStoneSprite.x, this.corruptedHeartStoneSprite.y);
            if (dist < 48) {
                this.corruptedHeartStoneHp--;
                this.cameras.main.shake(100, 0.01);
                console.log(`[DungeonScene] Corrupted Heart-Stone struck! Remaining resilience: ${this.corruptedHeartStoneHp}`);
                if (this.corruptedHeartStoneHp <= 0) {
                    this.handleBaseReclaimVictory();
                }
            }
        }
    }

    /**
     * Renders dark shroud with circular vision hole around player and key nodes
     */
    private renderDarknessLayer() {
        if (!this.darknessTexture) return;

        this.darknessTexture.clear();

        // Dark background
        this.darknessTexture.fill(0x060309, this.darknessAlpha);

        // Erase circle around player (radius 140 -> 90 during Blight-Fog)
        const cam = this.cameras.main;
        const screenPx = (this.player.x - cam.worldView.x) * cam.zoom;
        const screenPy = (this.player.y - cam.worldView.y) * cam.zoom;
        const scaledRadius = this.lightRadius * cam.zoom;

        this.darknessTexture.erase(
            this.add.circle(0, 0, scaledRadius, 0xffffff).setVisible(false),
            screenPx,
            screenPy
        );
    }

    /**
     * Victory over the Strain Heart Boss
     * Phase 6.7: purifies tunnel, grants +20 max scarf, random Neural Skill, and checks 3/3 ending
     */
    private handleBossVictory() {
        console.log('[DungeonScene] STRAIN HEART DESTROYED. Deep-Pulse severed.');

        // 1. Purify Artery (Radius 6)
        const { allPurified } = this.worldState.purifyArtery(this.artery.r, this.artery.c, 6);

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
            if (allPurified) {
                this.scene.stop('DungeonScene');
                this.scene.start('EndingScene', { worldState: this.worldState });
            } else {
                this.returnToOverworld(false);
            }
        });
    }

    /**
     * Reclaim Blue Heron Estates Base (6.8)
     */
    private handleBaseReclaimVictory() {
        console.log('[DungeonScene] Blue Heron Estates reclaimed! The Heart-Stone breathes again.');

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
        this.scene.stop('DungeonScene');
        this.scene.resume('MainScene');
        const mainScene = this.scene.get('MainScene') as any;
        if (mainScene?.syncPlayer) {
            mainScene.syncPlayer(wipeX ?? this.player?.x ?? 400, wipeY ?? this.player?.y ?? 300, isWipe);
        }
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
