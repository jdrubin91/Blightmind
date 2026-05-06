import Phaser from 'phaser';

/**
 * SpiderBot (Defensive Follower)
 * 
 * Follows the child and provides automated attacks and the 'Panic Stun' ability.
 */
export class SpiderBot extends Phaser.Physics.Arcade.Sprite {
    private target: Phaser.GameObjects.Sprite;
    private followDistance: number = 50;
    private speed: number = 112; // 0.7x player speed (160 * 0.7 = 112)
    private lastAttackTime: number = 0;
    private lastStunTime: number = -180000; // Ready at start

    constructor(scene: Phaser.Scene, x: number, y: number, target: Phaser.GameObjects.Sprite) {
        super(scene, x, y, 'player_atlas', 32);
        this.target = target;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(64, 64);
        this.setDisplaySize(32, 32);
    }

    public update(time: number, delta: number) {
        if (!this.active || !this.target.active) return;

        const distance = Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y);

        if (distance > this.followDistance) {
            const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
            this.setVelocity(Math.cos(angle) * this.speed, Math.sin(angle) * this.speed);
        } else {
            this.setVelocity(0, 0);
        }

        // Auto-attack remains the same as Squire
        this.scene.events.emit('spider_bot_request_target', this);
    }

    public performAttack(enemy: any, time: number) {
        if (time - this.lastAttackTime > 1000) {
            this.scene.events.emit('spider_bot_attack', enemy);
            this.lastAttackTime = time;
            this.setTint(0x00ffff);
            this.scene.time.delayedCall(100, () => this.clearTint());
        }
    }

    public triggerPanicStun(time: number) {
        const cooldown = 180000; // 180s
        if (time - this.lastStunTime < cooldown) return false;

        this.lastStunTime = time;
        
        // Visual effect for Stun
        const circle = this.scene.add.circle(this.x, this.y, 200, 0x00ffff, 0.3);
        this.scene.tweens.add({
            targets: circle,
            alpha: 0,
            scale: 1.5,
            duration: 500,
            onComplete: () => circle.destroy()
        });

        // Notify scene to stun enemies
        this.scene.events.emit('panic_stun', { x: this.x, y: this.y, radius: 200 });
        return true;
    }

    public getCooldownRemaining(time: number): number {
        return Math.max(0, 180000 - (time - this.lastStunTime));
    }
}
