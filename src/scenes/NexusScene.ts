import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { WeepingMass } from '../entities/WeepingMass';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { WorldState } from '../core/WorldState';
import { DamageType } from '../types';

/**
 * NexusScene (The Throat of the World) — Defensive Build
 */
export class NexusScene extends Phaser.Scene {
    private player!: Player;
    private spiderBot!: SpiderBot;
    private enemies!: EnemyPool;
    private boss!: WeepingMass;
    private combatEngine!: CombatEngine;
    private inputManager!: InputManager;
    private telemetryBuffer!: TelemetryBuffer;
    private worldState!: WorldState;
    private hud!: Phaser.GameObjects.Text;
    private tunnel: { r: number, c: number } = { r: 55, c: 55 };
    
    private nextDrainTime: number = 0;

    constructor() {
        super('NexusScene');
    }

    public init(data: any) {
        console.log('[NexusScene] TactData Received:', data);
        if (data && data.tunnel) {
            this.tunnel = data.tunnel;
        } else {
            console.warn('[NexusScene] MISSING TUNNEL DATA. Reverting to testing anchor [55,55].');
        }

        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this);
        this.worldState = this.registry.get('worldState');
        
        if (!this.worldState) {
            console.error('[NexusScene] CRITICAL: WorldState registry is EMPTY.');
            return;
        }

        this.telemetryBuffer = new TelemetryBuffer(this.worldState.getTelemetry());
    }

    public create() {
        console.log('[NexusScene] Constructing biological heart...');
        
        const margin = 80; const cellSize = 40;
        const cx = margin + this.tunnel.c * cellSize + (cellSize / 2);
        const cy = margin + this.tunnel.r * cellSize + (cellSize / 2);

        this.cameras.main.setZoom(1.5);
        this.cameras.main.centerOn(cx, cy);

        // Dark Atmospheric Background
        this.add.rectangle(cx, cy, 1400, 1400, 0x100010).setDepth(-2);
        
        // HUD
        this.hud = this.add.text(20, 20, 'STABILIZING NEXUS HUD...', { fontSize: '18px', color: '#ff00ff', fontStyle: 'bold' })
            .setScrollFactor(0).setDepth(20);

        // Entities
        try {
            this.player = new Player(this, cx - 100, cy, this.combatEngine, this.inputManager);
            this.spiderBot = new SpiderBot(this, cx - 140, cy + 20, this.player);
            this.boss = new WeepingMass(this, cx + 100, cy);
            
            const resistanceProfile = this.telemetryBuffer.getResistanceProfile();
            this.enemies = new EnemyPool(this, this.player, resistanceProfile);
            
            this.setupEventListeners();

            // Spawn some initial guards
            for (let i = 0; i < 6; i++) {
                this.enemies.spawn(cx + Phaser.Math.Between(-200, 200), cy + Phaser.Math.Between(-200, 200), 1.5);
            }

            this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
            console.log('[NexusScene] Tactical entities deployed.');
        } catch (e) {
            console.error('[NexusScene] DEPLOYMENT FAILURE:', e);
        }
        
        // Local Parasitic Grid (Dungeon Map)
        this.renderLocalGrid(cx, cy);

        // Blight Dust vignette
        this.cameras.main.setBackgroundColor('#000000');
        this.cameras.main.flash(1000, 128, 0, 128);
    }

    private renderLocalGrid(cx: number, cy: number) {
        const gridG = this.add.graphics().setDepth(-1);
        const size = 20; const cs = 40;
        const startX = cx - (size * cs) / 2;
        const startY = cy - (size * cs) / 2;

        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const x = startX + c * cs;
                const y = startY + r * cs;
                
                // Dark, pulsing biological tiles
                gridG.fillStyle(0x1a051a, 1.0);
                gridG.fillRect(x, y, cs - 2, cs - 2);
                
                if (Math.random() > 0.95) {
                    gridG.lineStyle(1, 0x330033, 0.5);
                    gridG.strokeRect(x, y, cs - 2, cs - 2);
                }
            }
        }
        
        // Atmospheric vines (Neural Web)
        for (let i = 0; i < 8; i++) {
            gridG.lineStyle(4, 0x110011, 0.4);
            gridG.lineBetween(
                cx + Phaser.Math.Between(-400, 400), 
                cy + Phaser.Math.Between(-400, 400),
                cx + Phaser.Math.Between(-400, 400), 
                cy + Phaser.Math.Between(-400, 400)
            );
        }
    }

    private setupEventListeners() {
        this.events.on('player_attack', (hitbox: any) => {
            if (this.boss && this.boss.active && this.combatEngine.checkHitbox(hitbox, this.boss)) {
                this.boss.takeDamage(15);
                this.telemetryBuffer.logDamage(DamageType.HOLY, 15);
            }

            this.enemies?.getChildren().forEach((enemy: any) => {
                if (enemy.active && this.combatEngine.checkHitbox(hitbox, enemy)) {
                    enemy.takeDamage(15, DamageType.SLASH);
                    this.telemetryBuffer.logDamage(DamageType.SLASH, 15);
                }
            });
        });

        this.events.on('nexus_mass_defeated', () => this.victory());
        this.events.on('player_death', (data: any) => this.handlePlayerDeath(data));
        this.events.on('player_request_stun', (time: number) => {
            if (this.spiderBot && this.spiderBot.triggerPanicStun(time)) console.log('[Nexus] Stun Triggered.');
        });

        this.events.on('panic_stun', (data: any) => {
            this.enemies?.getChildren().forEach((enemy: any) => {
                const dist = Phaser.Math.Distance.Between(data.x, data.y, enemy.x, enemy.y);
                if (dist <= data.radius) (enemy as any).stun(3000);
            });
            const d = Phaser.Math.Distance.Between(data.x, data.y, this.boss.x, this.boss.y);
            if (d <= data.radius) this.boss.setTint(0x00ffff);
        });

        this.events.on('spider_bot_request_target', (s: SpiderBot) => {
             const nearest = this.physics.closest(s, this.enemies?.getChildren() as any);
             if (nearest) s.performAttack(nearest, this.time.now);
        });

        this.events.on('spider_bot_attack', (enemy: any) => {
             if (enemy && enemy.active) {
                enemy.setTint(0xffcc00);
                this.time.delayedCall(100, () => { if (enemy.active) enemy.setTint(0x660066); });
             }
        });
    }

    private handlePlayerDeath(data: { x: number, y: number }) {
        console.log('[NexusScene] Player defeated in the throat.');
        this.time.delayedCall(2000, () => {
            this.scene.stop('NexusScene');
            const mainScene = this.scene.get('MainScene') as any;
            if (mainScene) mainScene.syncPlayer(data.x, data.y, true);
        });
    }

    private victory() {
        console.log('[Nexus] HEART DESTROYED. PURIFICATION INITIATED.');
        this.player.expandScarf(20);
        this.worldState.purifyNexus(this.tunnel.r, this.tunnel.c);
        
        const hostManager = this.registry.get('hostManager');
        if (hostManager) hostManager.saveState();

        this.cameras.main.flash(1000, 0, 255, 255);
        this.time.delayedCall(1500, () => {
             this.scene.stop('NexusScene');
             const mainScene = this.scene.get('MainScene') as any;
             if (mainScene) mainScene.syncPlayer(this.player.x, this.player.y);
        });
    }

    public update(time: number, delta: number) {
        if (!this.scene.isActive('NexusScene')) return;

        if (this.player && this.player.active) {
            this.player.update();
            if (time > this.nextDrainTime) {
                this.player.takeDamage(1);
                this.nextDrainTime = time + 2000;
            }
        }

        if (this.spiderBot && this.spiderBot.active) this.spiderBot.update(time, delta);
        if (this.boss && this.boss.active) this.boss.update(time, this.enemies);

        this.enemies?.getChildren().slice().forEach((e: any) => {
            if (e.active) e.update(time, delta);
        });

        if (this.hud && this.player && this.boss) {
            const hp = Math.ceil(this.player.getHealth());
            const bHp = Math.ceil(this.boss.getHealth());
            this.hud.setText(`SCARF: ${hp} | NEXUS CORE: ${bHp}/500 | ATMOSPHERE: LEAVE NOW`);
        }
        // Visual Pulse
        const pulse = (Math.sin(time / 400) + 1) / 2;
        this.boss.setScale(1 + pulse * 0.1);

        const intensity = (Math.sin(time / 400) + 1) / 2;
        this.cameras.main.setBackgroundColor(`rgba(40, 0, 40, ${intensity * 0.2})`);
    }
}
