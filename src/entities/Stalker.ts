import Phaser from 'phaser';

/**
 * Stalker (Blight Enemy)
 * 
 * Adaptive flanking AI. Tracks the player's position and attempts
 * to move to a flank position before attacking.
 * 
 * Data Science Background: Uses a steering vector logic where 
 * the target position is the player's position plus a lateral offset.
 */
export class Stalker extends Phaser.Physics.Arcade.Sprite {
    private target: Phaser.GameObjects.Sprite;
    private resistances: { [key: string]: number } = {};
    private health: number = 30; // 2-3 hits to kill
    private lastAttackTime: number = 0;
    private speed: number = 80;

    constructor(scene: Phaser.Scene, x: number, y: number, target: Phaser.GameObjects.Sprite, resistanceProfile: any) {
        super(scene, x, y, 'stalker');
        this.target = target;
        this.resistances = resistanceProfile;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(32, 32);
        this.setDisplaySize(32, 32);
        this.setTint(0x660066); // Blight purple
    }

    public update(time: number) {
        if (!this.active) return;
        
        // Frustum Culler: Skip AI logic if off-screen
        const cam = this.scene.cameras.main;
        if (!cam.worldView.contains(this.x, this.y)) {
            this.setVelocity(0, 0);
            return;
        }

        if (!this.target.active) return; // Ensure target is active after culling check

        const distance = Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y);

        if (distance < 300) {
            this.flankLogic(time);
        } else {
            this.setVelocity(0, 0);
        }
    }

    private flankLogic(time: number) {
        // Calculate lateral offset (flank)
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const angle = Math.atan2(dy, dx);

        // Flank shift (e.g., angle + 45 degrees offset)
        const flankAngle = angle + (Math.sin(time / 500) * 0.5);

        const vx = Math.cos(flankAngle) * this.speed;
        const vy = Math.sin(flankAngle) * this.speed;

        this.setVelocity(vx, vy);

        // Attack if close enough
        if (Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 40) {
            if (time - this.lastAttackTime > 1500) {
                this.performAttack();
                this.lastAttackTime = time;
            }
        }
    }

    private performAttack() {
        this.scene.events.emit('stalker_attack', this);
    }

    public takeDamage(amount: number, type: string) {
        const res = this.resistances[type] || 0;
        const finalDmg = amount * (1 - res);

        this.health -= finalDmg;
        this.setTint(0xffffff); // Blink white
        this.scene.time.delayedCall(100, () => this.setTint(0x660066));

        if (this.health <= 0) {
            this.destroy();
            this.scene.events.emit('stalker_defeated', this);
        }
    }

    public getResistances() { return this.resistances; }
}
