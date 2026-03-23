import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { WorldState } from '../core/WorldState';
import { Owner, DamageType } from '../types';

/**
 * CombatScene (Heroic Action)
 * 
 * Active gameplay arena where the child & spider-bot fight off Stalkers.
 */
export class CombatScene extends Phaser.Scene {
    private player!: Player;
    private spiderBot!: SpiderBot;
    private enemies!: EnemyPool;
    private combatEngine!: CombatEngine;
    private inputManager!: InputManager;
    private telemetryBuffer!: TelemetryBuffer;
    private worldState!: WorldState;
    private currentCell: any;
    private hud!: Phaser.GameObjects.Text;

    private spawnCoords: { x: number, y: number } = { x: 0, y: 0 };

    constructor() {
        super('CombatScene');
    }

    public init(data: { cell: any, spawnX: number, spawnY: number }) {
        this.currentCell = data.cell;
        this.spawnCoords = { x: data.spawnX, y: data.spawnY };
        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this);
        this.worldState = this.registry.get('worldState');
        this.telemetryBuffer = new TelemetryBuffer(this.worldState.getTelemetry());
    }

    public create() {
        const { width, height } = this.scale;
        this.cameras.main.setZoom(1);
        this.cameras.main.centerOn(this.spawnCoords.x, this.spawnCoords.y);

        // Difficulty Context
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        const dist = Math.sqrt(Math.pow(this.currentCell.row-center, 2) + Math.pow(this.currentCell.col-center, 2));
        const enemyCount = Math.min(10, Math.max(2, Math.floor(dist / 3)));
        const difficultyMultiplier = 1 + (dist / 15);

        // Environment
        let bgColor = 0x000000;
        if (this.currentCell.owner === Owner.MOUNTAIN) bgColor = 0x222222;
        this.add.rectangle(width/2, height/2, width, height, bgColor).setAlpha(0.6).setDepth(-1).setScrollFactor(0);
        
        this.hud = this.add.text(20, 20, '', { fontSize: '18px', color: '#00ff00', fontStyle: 'bold' })
            .setScrollFactor(0).setDepth(20);

        // Entities
        this.player = new Player(this, this.spawnCoords.x, this.spawnCoords.y, this.combatEngine, this.inputManager);
        this.spiderBot = new SpiderBot(this, this.spawnCoords.x - 40, this.spawnCoords.y + 20, this.player);

        this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

        const resistanceProfile = this.telemetryBuffer.getResistanceProfile();
        this.enemies = new EnemyPool(this, this.player, resistanceProfile);
        
        for (let i = 0; i < enemyCount; i++) {
            const rx = this.spawnCoords.x + Phaser.Math.Between(-250, 250);
            const ry = this.spawnCoords.y + Phaser.Math.Between(-200, 200);
            this.enemies.spawn(rx, ry, difficultyMultiplier);
        }

        // Logic Listeners
        this.physics.add.overlap(this.player, this.enemies, () => {
            if (this.player.active) this.player.takeDamage(0.1 * difficultyMultiplier);
        });

        this.setupEventListeners();
    }

    private setupEventListeners() {
        this.events.on('player_attack', (hitbox: any) => {
            this.enemies?.getChildren().forEach((enemy: any) => {
                if (this.combatEngine.checkHitbox(hitbox, enemy)) {
                    enemy.takeDamage(15, DamageType.SLASH);
                    this.telemetryBuffer.logDamage(DamageType.SLASH, 15);
                }
            });
        });

        this.events.on('player_request_stun', (time: number) => {
            if (this.spiderBot.triggerPanicStun(time)) {
                console.log('[Combat] PANIC STUN TRIGGERED.');
            }
        });

        this.events.on('panic_stun', (data: { x: number, y: number, radius: number }) => {
            this.enemies?.getChildren().forEach((enemy: any) => {
                const dist = Phaser.Math.Distance.Between(data.x, data.y, enemy.x, enemy.y);
                if (dist <= data.radius) {
                    (enemy as any).stun(3000);
                }
            });
        });

        this.events.on('spider_bot_request_target', (s: SpiderBot) => {
            const nearest = this.physics.closest(s, this.enemies?.getChildren() as any);
            if (nearest) s.performAttack(nearest, this.time.now);
        });

        this.events.on('spider_bot_attack', (enemy: any) => {
             // Rebalancing: Sparky no longer deals direct damage. 
             // This is to prevent confusion about 'disappearing' enemies.
             // Sparky remains vital for the Panic Stun and Thread harvesting.
             if (enemy && enemy.active) {
                enemy.setTint(0xffcc00); // Visual targeting feedback only
                this.time.delayedCall(100, () => { if (enemy.active) enemy.setTint(0x660066); });
             }
        });

        this.events.on('stalker_defeated', () => {
            if (this.enemies?.countActive() === 0) this.victory();
        });

        this.events.on('player_death', (data: { x: number, y: number }) => {
            this.handlePlayerDeath(data);
        });
    }

    private handlePlayerDeath(data: { x: number, y: number }) {
        this.worldState.blightSurge(); // Re-infect world
        const hostManager = this.registry.get('hostManager');
        hostManager.saveState();
        
        // Visual feedback
        this.add.text(this.player.x, this.player.y - 40, 'SCARF TORN - RETREAT', { fontSize: '20px', color: '#ff0000' })
            .setOrigin(0.5).setDepth(20);

        this.time.delayedCall(2000, () => {
            this.scene.stop('CombatScene');
            const mainScene = this.scene.get('MainScene') as any;
            if (mainScene) mainScene.syncPlayer(data.x, data.y, true);
        });
    }

    private victory() {
        this.worldState.updateCell(this.currentCell.row, this.currentCell.col, Owner.HUMAN);
        const hostManager = this.registry.get('hostManager');
        hostManager.saveState();

        const mainScene = this.scene.get('MainScene') as any;
        if (mainScene && mainScene.syncPlayer) {
            mainScene.syncPlayer(this.player.x, this.player.y);
        }
        this.scene.stop('CombatScene');
    }

    public update(time: number, delta: number) {
        if (!this.scene.isActive('CombatScene')) return;

        if (this.player.active) this.player.update();
        if (this.spiderBot.active) this.spiderBot.update(time, delta);
        
        // Safety: Iterate a COPY of the children to avoid mutation crashes during destroy()
        this.enemies?.getChildren().slice().forEach((e: any) => {
            if (e.active) e.update(time, delta);
        });

        // Background update for main scene
        const mainScene = this.scene.get('MainScene') as any;
        if (mainScene && mainScene.cameras && mainScene.cameras.main) {
            mainScene.cameras.main.scrollX = this.cameras.main.scrollX;
            mainScene.cameras.main.scrollY = this.cameras.main.scrollY;
        }

        // HUD Update
        const cd = Math.ceil(this.spiderBot.getCooldownRemaining(time) / 1000);
        const hp = Math.ceil(this.player.getHealth());
        const mhp = this.player.getMaxHealth();
        const threads = this.worldState.getInventory().threads;
        this.hud.setText(`SCARF: ${hp}/${mhp} | STUN: ${cd > 0 ? cd + 's' : 'READY'} | THREADS: ${threads}`);
    }
}
