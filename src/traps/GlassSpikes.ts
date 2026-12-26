import Phaser from 'phaser';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';

export class GlassSpikes extends Phaser.Physics.Arcade.Image {
    private triggered: boolean = false;

    constructor(scene: Phaser.Scene, x: number, y: number) {
        super(scene, x, y, 'trap_glass');
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.setDepth(3);
        (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    }

    public trigger(enemy: { applyPermanentSpeedPenalty?: (multiplier: number) => void }) {
        if (this.triggered) return false;
        this.triggered = true;
        const speedMultiplier = Math.max(0, 1 - GameConfig.traps.glassSpikesSpeedPenalty);
        enemy.applyPermanentSpeedPenalty?.(speedMultiplier);
        this.scene?.events?.emit(Events.TRAP_TRIGGERED, { type: 'glassSpikes', x: this.x, y: this.y });
        this.consume();
        return true;
    }

    private consume() {
        this.setActive(false);
        this.setVisible(false);
        if (this.body) {
            (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
        }
    }
}
