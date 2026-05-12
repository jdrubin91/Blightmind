import Phaser from 'phaser';

export class BlightNightHorde extends Phaser.Physics.Arcade.Sprite {
    public static readonly BASE_SPEED = 90;
    private target: { x: number; y: number };
    private speed: number;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: { x: number; y: number },
        speed: number = BlightNightHorde.BASE_SPEED
    ) {
        super(scene, x, y, 'stalker');
        this.target = target;
        this.speed = speed;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setTint(0x553322);
        this.setBodySize(36, 36);
        this.setDisplaySize(40, 40);
    }

    public update() {
        if (!this.active) return;

        const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
        this.setVelocity(Math.cos(angle) * this.speed, Math.sin(angle) * this.speed);
    }

    public getSpeed() {
        return this.speed;
    }
}
