import Phaser from 'phaser';

export type StalkerMutator = 'hardenedBark' | 'shadowStep';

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
    protected target: Phaser.GameObjects.Sprite;
    private resistances: { [key: string]: number } = {};
    protected health: number = 30; // 2-3 hits to kill
    private lastAttackTime: number = 0;
    protected speed: number = 80;

    private isStunned: boolean = false;
    public isTactical: boolean = true;
    public isAlpha: boolean = false;
    public engagementSlot: number | null = null;
    protected mutatorAbilities: Set<StalkerMutator> = new Set();
    protected hitBuffer: number = 0;
    private speedMultiplier: number = 1;
    private luredTo: { x: number; y: number; until: number } | null = null;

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
        
        const activeTarget = this.getMovementTarget(time);
        const distance = Phaser.Math.Distance.Between(this.x, this.y, activeTarget.x, activeTarget.y);
        
        if (distance < 450) {
            if (this.isTactical) {
                this.predictivePathing(time);
            } else {
                this.simpleChase(time);
            }
        } else {
            this.setVelocity(0, 0);
        }
    }

    private predictivePathing(time: number) {
        if (this.isLured(time)) {
            this.moveTowardPoint(this.luredTo!.x, this.luredTo!.y, time);
            return;
        }

        // Calculate intercept: Target player's future position based on velocity
        const tPlayer = this.target as any;
        const pBody = tPlayer.body as Phaser.Physics.Arcade.Body;
        const pVel = pBody?.velocity || { x: 0, y: 0 };

        let targetX = this.target.x + (pVel.x * 1.0);
        let targetY = this.target.y + (pVel.y * 1.0);

        if (this.engagementSlot !== null) {
            const slotAngle = (this.engagementSlot * Math.PI) / 4;
            const slotRadius = 72;
            targetX = this.target.x + Math.cos(slotAngle) * slotRadius;
            targetY = this.target.y + Math.sin(slotAngle) * slotRadius;
        }

        const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
        const flankShift = Math.sin(time / 500) * 0.4; // Subtle lateral shift

        const vx = Math.cos(angle + flankShift) * this.getEffectiveSpeed();
        const vy = Math.sin(angle + flankShift) * this.getEffectiveSpeed();

        this.setVelocity(vx, vy);

        // Attack if close enough to REAL player position
        if (Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 45) {
            if (time - this.lastAttackTime > 1500) {
                this.performAttack();
                this.lastAttackTime = time;
            }
        }
    }

    private simpleChase(time: number) {
        const activeTarget = this.getMovementTarget(time);
        const angle = Phaser.Math.Angle.Between(this.x, this.y, activeTarget.x, activeTarget.y);
        this.setVelocity(Math.cos(angle) * this.getEffectiveSpeed(), Math.sin(angle) * this.getEffectiveSpeed());

        if (!this.isLured(time) && Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 45) {
            if (time - this.lastAttackTime > 1500) {
                this.performAttack();
                this.lastAttackTime = time;
            }
        }
    }

    private moveTowardPoint(x: number, y: number, time: number) {
        const angle = Phaser.Math.Angle.Between(this.x, this.y, x, y);
        this.setVelocity(Math.cos(angle) * this.getEffectiveSpeed(), Math.sin(angle) * this.getEffectiveSpeed());

        if (this.isLured(time) && Phaser.Math.Distance.Between(this.x, this.y, x, y) < 12) {
            this.setVelocity(0, 0);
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
        if (this.mutatorAbilities.has('hardenedBark') && this.hitBuffer > 0) {
            this.hitBuffer -= 1;
            this.setTint(0xccaa66);
            this.scene.time.delayedCall(100, () => {
                if (this.active) this.setTint(0x660066);
            });
            return;
        }

        const res = this.resistances[type] || 0;
        const finalDmg = amount * (1 - res);

        this.health -= finalDmg;
        this.setTint(0xffffff); // Blink white
        this.scene.time.delayedCall(100, () => {
             if (this.active) this.setTint(0x660066);
        });

        if (this.mutatorAbilities.has('shadowStep')) {
            this.performShadowStep();
        }

        if (this.health <= 0) {
            this.onDeath();
        }
    }

    protected onDeath() {
        this.scene.events.emit('stalker_defeated', this);
        this.setActive(false);
        this.setVisible(false);
        if (this.body) (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
    }

    private performShadowStep() {
        const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
        const sidestepAngle = angle + Math.PI / 2;
        const dashSpeed = this.speed * 1.25;
        this.setVelocity(Math.cos(sidestepAngle) * dashSpeed, Math.sin(sidestepAngle) * dashSpeed);
    }

    public setTactical(isTactical: boolean) {
        this.isTactical = isTactical;
        if (!isTactical) {
            this.engagementSlot = null;
        }
    }

    public addMutator(mutator: StalkerMutator) {
        this.mutatorAbilities.add(mutator);
        if (mutator === 'hardenedBark') {
            this.hitBuffer = Math.max(this.hitBuffer, 2);
        }
    }

    public hasMutator(mutator: StalkerMutator): boolean {
        return this.mutatorAbilities.has(mutator);
    }

    public getHitBuffer(): number {
        return this.hitBuffer;
    }

    public getSpeed(): number {
        return this.speed;
    }

    public setSpeed(speed: number) {
        this.speed = speed;
    }

    public applyPermanentSpeedPenalty(multiplier: number) {
        this.speedMultiplier *= Math.max(0, multiplier);
    }

    public lureTo(x: number, y: number, durationMs: number, now: number = Date.now()) {
        this.luredTo = { x, y, until: now + durationMs };
    }

    public clearLure() {
        this.luredTo = null;
    }

    public isLured(now: number = Date.now()): boolean {
        if (!this.luredTo) return false;
        if (now >= this.luredTo.until) {
            this.luredTo = null;
            return false;
        }
        return true;
    }

    public getEffectiveSpeed(): number {
        return this.speed * this.speedMultiplier;
    }

    private getMovementTarget(now: number = Date.now()) {
        if (this.isLured(now) && this.luredTo) {
            return { x: this.luredTo.x, y: this.luredTo.y };
        }
        return { x: this.target.x, y: this.target.y };
    }

    public rejuvenate() {
        this.health = 30;
        this.setActive(true);
        this.setVisible(true);
        if (this.body) (this.body as Phaser.Physics.Arcade.Body).setEnable(true);
        this.isStunned = false;
        this.isTactical = true;
        this.engagementSlot = null;
        this.mutatorAbilities.clear();
        this.hitBuffer = 0;
        this.speedMultiplier = 1;
        this.luredTo = null;
        this.setTint(0x660066);
    }

    public getResistances() { return this.resistances; }
}
