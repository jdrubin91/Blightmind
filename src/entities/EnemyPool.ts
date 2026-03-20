import Phaser from 'phaser';
import { Stalker } from './Stalker';
import { Player } from './Player';

/**
 * EnemyPool (Performance Optimization)
 * 
 * Manages 100 Stalker instances to prevent GC stutters.
 * Pre-allocates enemies and recycles them using getFirstDead().
 */
export class EnemyPool extends Phaser.Physics.Arcade.Group {
    constructor(scene: Phaser.Scene, player: Player, resistanceProfile: any) {
        super(scene.physics.world, scene);

        // Pre-allocate 100 Stalkers
        for (let i = 0; i < 100; i++) {
            const stalker = new Stalker(scene, 0, 0, player, resistanceProfile);
            stalker.setActive(false);
            stalker.setVisible(false);
            (stalker.body as Phaser.Physics.Arcade.Body).setEnable(false);
            this.add(stalker);
        }
    }

    public spawn(x: number, y: number, difficultyMultiplier: number) {
        const stalker = this.getFirstDead(false) as Stalker;
        
        if (stalker) {
            stalker.setActive(true);
            stalker.setVisible(true);
            stalker.setPosition(x, y);
            (stalker.body as Phaser.Physics.Arcade.Body).setEnable(true);
            
            // Adjust stats based on local difficulty
            (stalker as any).speed = 100 * difficultyMultiplier;
            return stalker;
        }
        return null; // Pool exhausted
    }
}
