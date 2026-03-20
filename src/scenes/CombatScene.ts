import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { Squire } from '../entities/Squire';
import { Stalker } from '../entities/Stalker';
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
    private enemies: Phaser.GameObjects.Group | null = null;
    private combatEngine!: CombatEngine;
    private inputManager!: InputManager;
    private telemetryBuffer!: TelemetryBuffer;
    private currentCell: any;

    constructor() {
        super('CombatScene');
    }

    public init(data: { cell: any }) {
        this.currentCell = data.cell;
        this.combatEngine = new CombatEngine(this);
        this.inputManager = new InputManager(this);
        const worldState = this.registry.get('worldState');
        this.telemetryBuffer = new TelemetryBuffer(worldState.getTelemetry());
    }

    public create() {
        const { width, height } = this.scale;
        this.cameras.main.setZoom(2);

        // Economic/Difficulty Context: Distance from Center
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        const dist = Math.sqrt(Math.pow(this.currentCell.row - center, 2) + Math.pow(this.currentCell.col - center, 2));
        
        // Lethality Scaling (Data Science: Linear growth with distance)
        const enemyCount = Math.min(8, Math.max(2, Math.floor(dist / 3)));
        const difficultyMultiplier = 1 + (dist / 20);

        // Visual Environment (Arena) based on cell owner/biome
        let bgColor = 0x111111;
        if (this.currentCell.owner === Owner.MOUNTAIN) bgColor = 0x222222;
        else if (this.currentCell.owner === Owner.WATER) bgColor = 0x000022;
        
        this.add.rectangle(width/2, height/2, width, height, bgColor);
        this.add.text(20, 20, `SECTOR ${this.currentCell.row}:${this.currentCell.col} (DIFF: ${difficultyMultiplier.toFixed(1)})`, { fontSize: '18px', color: '#fff' });

        // Entities
        this.player = new Player(this, width / 2, height / 2 + 100, this.combatEngine, this.inputManager);
        this.squire = new Squire(this, width / 2 - 40, height / 2 + 120, this.player);
        this.enemies = this.physics.add.group();

        // Spawn adaptive Stalkers
        const resistanceProfile = this.telemetryBuffer.getResistanceProfile();
        for (let i = 0; i < enemyCount; i++) {
            const rx = Phaser.Math.Between(50, width - 50);
            const ry = Phaser.Math.Between(50, height / 2);
            const stalker = new Stalker(this, rx, ry, this.player, resistanceProfile);
            
            // Apply difficulty scaling to stalker base stats
            (stalker as any).speed *= difficultyMultiplier;
            this.enemies.add(stalker);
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

        this.scene.start('MainScene');
    }

    public update(time: number, delta: number) {
        this.player.update();
        this.squire.update(time, delta);
        this.enemies?.getChildren().forEach((e: any) => e.update(time, delta));
    }
}
