import Phaser from 'phaser';

export class GlassSpikes extends Phaser.Physics.Arcade.Image {
    private triggered: boolean = false;

    constructor(scene: Phaser.Scene, x: number, y: number) {
        super(scene, x, y, 'stalker');
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.setDepth(3);
        (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    }

    public trigger(enemy: { applyPermanentSpeedPenalty?: (multiplier: number) => void }) {
        if (this.triggered) return false;
        this.triggered = true;
        enemy.applyPermanentSpeedPenalty?.(0.6);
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
