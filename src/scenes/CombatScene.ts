import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { Squire } from '../entities/Squire';
import { EnemyPool } from '../entities/EnemyPool';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { WorldState } from '../core/WorldState';
import { Owner, DamageType } from '../types';

/**
 * CombatScene (Heroic Action)
 * 
 * Active gameplay arena where the player & squire fight off Stalkers
 * to capture cells from the Blightmind.
 */
export class CombatScene extends Phaser.Scene {
    private player!: Player;
    private squire!: Squire;
    private enemies!: EnemyPool;
    private combatEngine!: CombatEngine;
    private inputManager!: InputManager;
    private telemetryBuffer!: TelemetryBuffer;
    private currentCell: any;

    private spawnCoords: { x: number, y: number } = { x: 0, y: 0 };

    constructor() {
        super('CombatScene');
    }

    public init(data: { cell: any, spawnX: number, spawnY: number }) {
        this.currentCell = data.cell;
        this.spawnCoords = { x: data.spawnX, y: data.spawnY };
        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this);
        const worldState = this.registry.get('worldState');
        this.telemetryBuffer = new TelemetryBuffer(worldState.getTelemetry());
    }

    public create() {
        const { width, height } = this.scale;
        
        // 1. Zoom Sync: Match the world map scale (Zoom 1.0)
        this.cameras.main.setZoom(1);
        this.cameras.main.centerOn(this.spawnCoords.x, this.spawnCoords.y);

        // Economic/Difficulty Context: Distance from Center
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        const dist = Math.sqrt(Math.pow(this.currentCell.row - center, 2) + Math.pow(this.currentCell.col - center, 2));
        
        // Lethality Scaling (Data Science: Linear growth with distance)
        const enemyCount = Math.min(8, Math.max(2, Math.floor(dist / 3)));
        const difficultyMultiplier = 1 + (dist / 20);

        // Visual Environment (Arena) OVERLAY
        let bgColor = 0x000000;
        if (this.currentCell.owner === Owner.MOUNTAIN) bgColor = 0x333333;
        else if (this.currentCell.owner === Owner.WATER) bgColor = 0x001133;
        
        // 2. Global Shroud: Fixed to the camera so it covers the entire visible area
        this.add.rectangle(width/2, height/2, width, height, bgColor)
            .setAlpha(0.6).setDepth(-1).setScrollFactor(0);
        
        this.add.text(20, 20, `SECTOR ENGAGEMENT ${this.currentCell.row}:${this.currentCell.col}`, { fontSize: '18px', color: '#00ff00', fontStyle: 'bold' })
            .setScrollFactor(0).setDepth(10);

        // Entities - SPAWN AT WORLD COORDS
        this.player = new Player(this, this.spawnCoords.x, this.spawnCoords.y, this.combatEngine, this.inputManager);
        this.squire = new Squire(this, this.spawnCoords.x - 40, this.spawnCoords.y + 20, this.player);

        this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

        // Spawn adaptive Stalkers using Pooling
        const resistanceProfile = this.telemetryBuffer.getResistanceProfile();
        this.enemies = new EnemyPool(this, this.player, resistanceProfile);
        
        for (let i = 0; i < enemyCount; i++) {
            const rx = this.spawnCoords.x + Phaser.Math.Between(-200, 200);
            const ry = this.spawnCoords.y + Phaser.Math.Between(-200, 100);
            this.enemies.spawn(rx, ry, difficultyMultiplier);
        }

        // Logic Listeners
        this.physics.add.overlap(this.player, this.enemies, () => {
            this.player.takeDamage(0.05 * difficultyMultiplier);
        });


        this.setupEventListeners();
    }


    private setupEventListeners() {
        // Player Attack Hit Check
        this.events.on('player_attack', (hitbox: any) => {
            this.enemies?.getChildren().forEach((enemy: any) => {
                if (this.combatEngine.checkHitbox(hitbox, enemy)) {
                    // Record Slash damage for telemetry
                    enemy.takeDamage(15, DamageType.SLASH);
                    this.telemetryBuffer.logDamage(DamageType.SLASH, 15);
                }
            });
        });

        // Stalker Defeat logic
        this.events.on('stalker_defeated', (enemy: any) => {
            // Random chance for Squire to take a swing if near (Visual only for now)
            console.log(`[Combat] Stalker ${enemy.id} neutralized.`);
            if (this.enemies?.countActive() === 0) {
                this.victory();
            }
        });

        // Squire Requesting Target
        this.events.on('squire_request_target', (s: Squire) => {
            const nearest = this.physics.closest(s, this.enemies?.getChildren() as any);
            if (nearest) s.performAttack(nearest, this.time.now);
        });
    }

    private victory() {
        console.log('[Combat] Sector Secured! Returning to Strategic Command.');
        const worldState = this.registry.get('worldState');
        const hostManager = this.registry.get('hostManager');
        
        worldState.updateCell(this.currentCell.row, this.currentCell.col, Owner.HUMAN);
        hostManager.saveState();

        // Sync final combat position back to main world player
        const mainScene = this.scene.get('MainScene') as any;
        if (mainScene && mainScene.syncPlayer) {
            mainScene.syncPlayer(this.player.x, this.player.y);
        }

        // Close combat overlay
        this.scene.stop('CombatScene');
    }

    public update(time: number, delta: number) {
        this.player.update();
        this.squire.update(time, delta);
        this.enemies?.getChildren().forEach((e: any) => e.update(time, delta));

        // CAMERA SYNC: Ensure the World Map (MainScene) background follows the active combat engagement
        const mainScene = this.scene.get('MainScene') as any;
        if (mainScene && mainScene.cameras.main) {
            // Calculate the relative movement in the CombatScene and apply it to the MainScene
            // Since the player is centered, we can just mirror the combat camera's scroll
            // but we need an offset based on where we started the battle.
            const cam = this.cameras.main;
            const mainCam = mainScene.cameras.main;

            // Simple 1:1 world coordinate sync
            // Note: We use the player's world delta to push the background
            mainCam.scrollX = cam.scrollX;
            mainCam.scrollY = cam.scrollY;
        }
    }
}
