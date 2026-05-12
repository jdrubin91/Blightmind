import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { WorldState } from '../core/WorldState';
import { DungeonSession } from '../dungeons/DungeonSession';
import { BlightArtery } from '../dungeons/BlightArtery';
import { StrainHeart } from '../dungeons/StrainHeart';

interface DungeonSceneInitData {
    artery?: { r: number; c: number };
    playerCount?: number;
    spawnX?: number;
    spawnY?: number;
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

    constructor() {
        super('DungeonScene');
    }

    public init(data: DungeonSceneInitData = {}) {
        this.artery = data.artery ?? this.artery;
        this.spawnPoint = {
            x: data.spawnX ?? this.spawnPoint.x,
            y: data.spawnY ?? this.spawnPoint.y
        };

        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this);
        this.worldState = this.registry.get('worldState');
        this.telemetryBuffer = new TelemetryBuffer(this.worldState.getTelemetry());
        this.dungeonSession = new DungeonSession(data.playerCount ?? 1);
    }

    public create() {
        this.renderCorridorMap();

        this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y, this.combatEngine, this.inputManager);
        this.spiderBot = new SpiderBot(this, this.spawnPoint.x - 40, this.spawnPoint.y + 20, this.player);
        const artery = new BlightArtery(this.worldState, this.artery.r, this.artery.c);
        this.activeStrainHeart = new StrainHeart(artery);
        this.activeStrainHeart.bindSpiderBot(this.spiderBot);
        this.activeStrainHeart.onEncounterEnter();

        this.enemies = new EnemyPool(this, this.player, this.telemetryBuffer.getResistanceProfile());
        for (let i = 0; i < Math.max(2, this.dungeonSession.loadLayout().corridors); i++) {
            this.enemies.spawn(this.spawnPoint.x + (i * 60), this.spawnPoint.y - 80, 1.2);
        }

        this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
        this.setupEventListeners();
    }

    private renderCorridorMap() {
        const graphics = this.add.graphics().setDepth(-1);
        const startX = this.spawnPoint.x - 240;
        const startY = this.spawnPoint.y - 120;

        graphics.fillStyle(0x120b18, 1);
        for (let corridor = 0; corridor < this.dungeonSession.loadLayout().corridors; corridor++) {
            graphics.fillRect(startX + corridor * 120, startY, 80, 320);
        }
    }

    private setupEventListeners() {
        this.events.on('player_death', (data: { x: number; y: number }) => {
            this.handlePlayerWipe(data);
        });
    }

    private handlePlayerWipe(data: { x: number; y: number }) {
        this.vesselRegenStartedAt = Date.now();
        this.activeStrainHeart?.startRegen(this.vesselRegenStartedAt);
        this.activeStrainHeart?.onEncounterExit();
        this.time.delayedCall(1500, () => {
            this.scene.stop('DungeonScene');
            const mainScene = this.scene.get('MainScene') as any;
            if (mainScene?.syncPlayer) {
                mainScene.syncPlayer(data.x, data.y, true);
            }
        });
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
}
