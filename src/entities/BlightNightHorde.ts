import Phaser from 'phaser';

export class BlightNightHorde extends Phaser.Physics.Arcade.Sprite {
    public static readonly BASE_SPEED = 60;
    protected target: { x: number; y: number };
    private speed: number;
    private luredTo: { x: number; y: number; until: number } | null = null;
    public flowDirection: { x: number; y: number } | null = null;
    public lastAttackTime: number = 0;
    protected hp: number = 25;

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

    public lureTo(x: number, y: number, durationMs: number, now: number = Date.now()) {
        this.luredTo = { x, y, until: now + durationMs };
    }

    public isLured(now: number = Date.now()): boolean {
        if (!this.luredTo) return false;
        if (now >= this.luredTo.until) {
            this.luredTo = null;
            return false;
        }
        return true;
    }

    public update(time: number = Date.now()) {
        if (!this.active) return;

        if (this.isLured(time) && this.luredTo) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, this.luredTo.x, this.luredTo.y);
            this.setVelocity(Math.cos(angle) * this.speed, Math.sin(angle) * this.speed);
        } else if (this.flowDirection && (this.flowDirection.x !== 0 || this.flowDirection.y !== 0)) {
            this.setVelocity(this.flowDirection.x * this.speed, this.flowDirection.y * this.speed);
        } else {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
            this.setVelocity(Math.cos(angle) * this.speed, Math.sin(angle) * this.speed);
        }
    }

    public takeDamage(amount: number): number {
        if (!this.active) return 0;
        this.hp -= amount;
        if (typeof this.setTint === 'function') {
            this.setTint(0xffffff);
            if (this.scene?.time?.delayedCall) {
                this.scene.time.delayedCall(80, () => {
                    if (this.active && typeof this.setTint === 'function') {
                        this.setTint(0x553322);
                    }
                });
            }
        }
        if (this.hp <= 0) {
            this.setActive(false);
            this.setVisible(false);
            if (this.scene?.events) {
                this.scene.events.emit('horde_defeated', this);
            }
            this.destroy();
        }
        return this.hp;
    }

    public getHp(): number {
        return this.hp;
    }

    public getSpeed() {
        return this.speed;
    }
}

