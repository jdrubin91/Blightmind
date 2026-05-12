import Phaser from 'phaser';

/**
 * Squire (Friendly Follower)
 * 
 * Follows the player and provides automated attacks against Blight entities.
 */
export class Squire extends Phaser.Physics.Arcade.Sprite {
    private target: Phaser.GameObjects.Sprite;
    private followDistance: number = 60;
    private speed: number = 140;
    private lastAttackTime: number = 0;

    constructor(scene: Phaser.Scene, x: number, y: number, target: Phaser.GameObjects.Sprite) {
        super(scene, x, y, 'squire');
        this.target = target;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(32, 32);
        this.setDisplaySize(32, 32);
        this.setTint(0xaaaaff); // Squire light blue
    }

    public update(_time: number, _delta: number) {
        if (!this.active || !this.target.active) return;

        const distance = Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y);

        if (distance > this.followDistance) {
            const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
            const vx = Math.cos(angle) * this.speed;
            const vy = Math.sin(angle) * this.speed;
            this.setVelocity(vx, vy);
        } else {
            this.setVelocity(0, 0);
        }

        // Search for nearest enemy in combat scene
        this.scene.events.emit('squire_request_target', this);
    }

    public performAttack(enemy: any, time: number) {
        if (time - this.lastAttackTime > 1000) {
            this.scene.events.emit('squire_attack', enemy);
            this.lastAttackTime = time;
            this.setTint(0xffffff);
            this.scene.time.delayedCall(100, () => this.setTint(0xaaaaff));
        }
    }
}
