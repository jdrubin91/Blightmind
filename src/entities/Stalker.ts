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

    private isStunned: boolean = false;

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
        if (!this.active || this.isStunned) return;
        
        const cam = this.scene?.cameras?.main;
        if (!cam || !cam.worldView.contains(this.x, this.y)) {
            this.setVelocity(0, 0);
            return;
        }

        if (!this.target.active) return;
        
        const distance = Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y);
        
        if (distance < 450) {
            this.predictivePathing(time);
        } else {
            this.setVelocity(0, 0);
        }
    }

    private predictivePathing(time: number) {
        // Calculate intercept: Target player's future position based on velocity
        const tPlayer = this.target as any;
        const pBody = tPlayer.body as Phaser.Physics.Arcade.Body;
        const pVel = pBody?.velocity || { x: 0, y: 0 };
        
        // Aim 1.0 second ahead
        const targetX = this.target.x + (pVel.x * 1.0);
        const targetY = this.target.y + (pVel.y * 1.0);

        const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
        const flankShift = Math.sin(time / 500) * 0.4; // Subtle lateral shift

        const vx = Math.cos(angle + flankShift) * this.speed;
        const vy = Math.sin(angle + flankShift) * this.speed;

        this.setVelocity(vx, vy);

        // Attack if close enough to REAL player position
        if (Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 45) {
            if (time - this.lastAttackTime > 1500) {
                this.performAttack();
                this.lastAttackTime = time;
            }
        }
    }

    public stun(duration: number) {
        this.isStunned = true;
        this.setVelocity(0, 0);
        this.setTint(0x00ffff);
        this.scene.time.delayedCall(duration, () => {
            if (this.active) {
                this.isStunned = false;
                this.setTint(0x660066);
            }
        });
    }

    private performAttack() {
        if (!this.scene) return;
        this.scene.events.emit('stalker_attack', this);
    }

    public takeDamage(amount: number, type: string) {
        const res = this.resistances[type] || 0;
        const finalDmg = amount * (1 - res);

        this.health -= finalDmg;
        this.setTint(0xffffff); // Blink white
        this.scene.time.delayedCall(100, () => {
             if (this.active) this.setTint(0x660066);
        });

        if (this.health <= 0) {
            // CRITICAL FIX: Emit BEFORE deactivating to notify listeners
            this.scene.events.emit('stalker_defeated', this);
            
            // Safety: Instead of destroy(), we deactivate for Pool recycling
            this.setActive(false);
            this.setVisible(false);
            if (this.body) (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
        }
    }

    public rejuvenate() {
        this.health = 30;
        this.setActive(true);
        this.setVisible(true);
        if (this.body) (this.body as Phaser.Physics.Arcade.Body).setEnable(true);
        this.isStunned = false;
        this.setTint(0x660066);
    }

    public getResistances() { return this.resistances; }
}
