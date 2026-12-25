import Phaser from 'phaser';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { snapDirectionName } from '../core/DirectionSnap';
import {
    triggerWhiteHitFlash,
    stepEntityKnockback,
    clearEntityKnockback
} from '../utils/GameFeel';

export class BlightNightHorde extends Phaser.Physics.Arcade.Sprite {
    public static readonly BASE_SPEED = GameConfig.enemies.hordeBaseSpeed;
    protected target: { x: number; y: number };
    private speed: number;
    private speedMultiplier: number = 1;
    private luredTo: { x: number; y: number; until: number } | null = null;
    private stunnedUntil: number = 0;
    private rootedUntil: number = 0;
    public flowDirection: { x: number; y: number } | null = null;
    public lastAttackTime: number = 0;
    protected hp: number = 25;
    public readonly isHordeUnit: boolean = true;
    public id: string;
    public isTagged: boolean = false;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: { x: number; y: number },
        speed: number = BlightNightHorde.BASE_SPEED,
        textureOverride?: string
    ) {
        const preferredKey = textureOverride ?? 'horde';
        const hasArtTex = Boolean(scene.textures?.exists?.(preferredKey));
        const textureKey = hasArtTex ? preferredKey : 'stalker';
        super(scene, x, y, textureKey);
        this.target = target;
        this.speed = speed;
        this.id = 'horde_' + Math.random().toString(36).substring(2, 9);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setBodySize(36, 36);
        this.setDisplaySize(hasArtTex ? 64 : 40, hasArtTex ? 64 : 40);
        this.applyBaseTint();
    }

    protected getBaseTextureKey(): string {
        return 'horde';
    }

    protected getAnimPrefix(): string {
        return 'horde_float';
    }

    protected applyBaseTint(): void {
        if (this.isTagged) {
            this.setTint?.(0x88ffff);
            return;
        }
        const texKey = this.getBaseTextureKey();
        if (this.scene?.textures?.exists?.(texKey)) {
            this.clearTint?.();
        } else {
            this.setTint?.(0x553322);
        }
    }

    public lureTo(x: number, y: number, durationMs: number, now: number = this.scene?.time?.now ?? Date.now()) {
        this.luredTo = { x, y, until: now + durationMs };
    }

    public isLured(now: number = this.scene?.time?.now ?? Date.now()): boolean {
        if (!this.luredTo) return false;
        if (now >= this.luredTo.until) {
            this.luredTo = null;
            return false;
        }
        return true;
    }

    public tag(): void {
        if (this.isTagged) return;
        this.isTagged = true;
        if (typeof this.setTint === 'function') {
            this.setTint(0x88ffff);
        }
        this.scene?.events?.emit(Events.ENEMY_TAGGED, { enemyId: this.id, x: this.x, y: this.y });
    }

    public stun(durationMs: number, now: number = this.scene?.time?.now ?? Date.now()): void {
        this.stunnedUntil = Math.max(this.stunnedUntil, now + durationMs);
        clearEntityKnockback(this);
        this.setVelocity(0, 0);
        if (typeof this.setTint === 'function') {
            this.setTint(0x3fb6b0);
        }
    }

    public root(durationMs: number, now: number = this.scene?.time?.now ?? Date.now()): void {
        this.rootedUntil = Math.max(this.rootedUntil, now + durationMs);
        clearEntityKnockback(this);
        this.setVelocity(0, 0);
    }

    public getIsStunned(now: number = this.scene?.time?.now ?? Date.now()): boolean {
        return now < this.stunnedUntil;
    }

    public getIsRooted(now: number = this.scene?.time?.now ?? Date.now()): boolean {
        return now < this.rootedUntil;
    }

    public applySpeedModifier(multiplier: number): void {
        this.speedMultiplier = Math.min(this.speedMultiplier, Math.max(0.1, multiplier));
    }

    public applyPermanentSpeedPenalty(multiplier: number): void {
        this.speedMultiplier = Math.max(0.1, this.speedMultiplier * Math.max(0, multiplier));
    }

    public setSpeed(speed: number): void {
        this.speed = speed;
    }

    public getEffectiveSpeed(): number {
        return this.speed * this.speedMultiplier;
    }

    public update(time: number = this.scene?.time?.now ?? Date.now()) {
        if (!this.active) return;
        this.setDepth?.(this.y);

        if (time < this.stunnedUntil || time < this.rootedUntil) {
            this.setVelocity(0, 0);
            return;
        }

        if (stepEntityKnockback(this)) {
            return;
        }

        const effectiveSpeed = this.getEffectiveSpeed();
        if (this.isLured(time) && this.luredTo) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, this.luredTo.x, this.luredTo.y);
            this.setVelocity(Math.cos(angle) * effectiveSpeed, Math.sin(angle) * effectiveSpeed);
        } else if (this.flowDirection && (this.flowDirection.x !== 0 || this.flowDirection.y !== 0)) {
            this.setVelocity(this.flowDirection.x * effectiveSpeed, this.flowDirection.y * effectiveSpeed);
        } else {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
            this.setVelocity(Math.cos(angle) * effectiveSpeed, Math.sin(angle) * effectiveSpeed);
        }

        this.updateDirectionAnimation();
    }

    private updateDirectionAnimation(): void {
        const body = this.body as Phaser.Physics.Arcade.Body | undefined;
        const vx = body?.velocity?.x ?? 0;
        const vy = body?.velocity?.y ?? 0;

        let angle = 0;
        if (vx !== 0 || vy !== 0) {
            angle = Math.atan2(vy, vx);
        } else if (this.target) {
            angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
        }

        const dir = snapDirectionName(angle);
        const animKey = `${this.getAnimPrefix()}_${dir}`;
        if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists?.(animKey)) {
            this.anims.play(animKey, true);
        }
    }

    public takeDamage(amount: number, _type?: string): number {
        if (!this.active) return 0;
        const armored = (this as any)._signalArmored === true;
        const effectiveDamage = armored
            ? Math.max(1, Math.round(amount * (1 - GameConfig.enemies.signalAlphaDamageReduction)))
            : amount;
        this.hp -= effectiveDamage;
        triggerWhiteHitFlash(
            this,
            this.scene,
            () => {
                if (this.active) {
                    this.applyBaseTint();
                }
            },
            GameConfig.juice.hitFlashMs
        );
        if (this.hp <= 0) {
            this.setActive(false);
            this.setVisible(false);
            if (this.body && typeof (this.body as Phaser.Physics.Arcade.Body).setEnable === 'function') {
                (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
            }
            if (this.scene?.events) {
                this.scene.events.emit(Events.HORDE_DEFEATED, this);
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

