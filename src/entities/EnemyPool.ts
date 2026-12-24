import Phaser from 'phaser';
import { Stalker } from './Stalker';
import { Player } from './Player';
import { GameConfig } from '../config/GameConfig';

/**
 * EnemyPool (Performance Optimization)
 * 
 * Manages 100 Stalker instances to prevent GC stutters.
 * Pre-allocates enemies and recycles them using getFirstDead().
 */
export class EnemyPool extends Phaser.Physics.Arcade.Group {
    private resistanceProfile: any;

    constructor(scene: Phaser.Scene, player: Player, resistanceProfile: any) {
        super(scene.physics.world, scene);
        this.resistanceProfile = resistanceProfile;

        // Pre-allocate pooled Stalkers
        for (let i = 0; i < GameConfig.enemies.poolSize; i++) {
            const stalker = new Stalker(scene, 0, 0, player, resistanceProfile);
            stalker.setActive(false);
            stalker.setVisible(false);
            (stalker.body as Phaser.Physics.Arcade.Body).setEnable(false);
            this.add(stalker);
        }
    }

    public getResistanceProfile(): any {
        return this.resistanceProfile;
    }

    public updateResistanceProfile(profile: { [key: string]: number }): void {
        this.resistanceProfile = profile;
        const children = this.getChildren() as Stalker[];
        for (const enemy of children) {
            if (typeof enemy.setResistances === 'function') {
                enemy.setResistances(profile);
            }
        }
    }

    public spawn(x: number, y: number, difficultyMultiplier: number) {
        const children = this.getChildren() as Stalker[];
        const stalker = children.find(e => !e.active && !e.isAlpha) ?? null;
        
        if (stalker) {
            stalker.rejuvenate();
            stalker.setPosition(x, y);
            stalker.setResistances(this.resistanceProfile);
            
            // Adjust stats based on local difficulty
            stalker.setSpeed(GameConfig.enemies.stalkerBaseSpeed * difficultyMultiplier);
            return stalker;
        }
        return null; // Pool exhausted
    }
}
