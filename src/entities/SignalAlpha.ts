import Phaser from 'phaser';
import { BlightNightHorde } from './BlightNightHorde';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { triggerWhiteHitFlash } from '../utils/GameFeel';

/**
 * SignalAlpha — Elite siege unit that appears during Blight Night.
 *
 * - Slightly faster than the base horde.
 * - Aura: nearby horde entities gain 30% damage reduction while this unit lives.
 * - Drops PureScarfThread on death (emits `Events.SIGNAL_ALPHA_DEFEATED` event with this instance).
 */
export class SignalAlpha extends BlightNightHorde {
    public static readonly SIGNAL_SPEED = GameConfig.enemies.signalAlphaSpeed; // Faster than base 60
    public static readonly AURA_RADIUS = 120;
    public static readonly AURA_DAMAGE_REDUCTION = GameConfig.enemies.signalAlphaDamageReduction;

    public readonly isSignalAlpha: boolean = true;
    protected override hp: number = GameConfig.enemies.signalAlphaHealth;
    private auraRing: Phaser.GameObjects.Arc | null = null;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: { x: number; y: number }
    ) {
        super(scene, x, y, target, SignalAlpha.SIGNAL_SPEED, 'signal_alpha');

        const hasSignalAlphaTex = Boolean(scene.textures?.exists?.('signal_alpha'));
        if (hasSignalAlphaTex) {
            this.setTexture?.('signal_alpha');
            this.setDisplaySize?.(64, 64);
            this.setBodySize?.(36, 36);
        } else {
            this.setDisplaySize?.(48, 48);
        }
        this.applyBaseTint();

        if (typeof scene.add?.circle === 'function') {
            this.auraRing = scene.add.circle(x, y, SignalAlpha.AURA_RADIUS, 0xd440b8, 0.08);
            this.auraRing.setDepth?.(1);
            this.auraRing.setStrokeStyle?.(1.5, 0xe060d0, 0.35);
        }
    }

    protected override getBaseTextureKey(): string {
        return 'signal_alpha';
    }

    protected override getAnimPrefix(): string {
        return 'signal_alpha_float';
    }

    protected override applyBaseTint(): void {
        if (this.isTagged) {
            this.setTint?.(0x88ffff);
            return;
        }
        if (this.scene?.textures?.exists?.('signal_alpha')) {
            this.clearTint?.();
        } else {
            this.setTint?.(0xff4400);
        }
    }

    public override update(time: number = this.scene?.time?.now ?? Date.now()): void {
        super.update(time);
        if (this.auraRing) {
            if (!this.active || !this.visible) {
                this.auraRing.setVisible?.(false);
            } else {
                this.auraRing.setVisible?.(true);
                this.auraRing.setPosition?.(this.x, this.y);
                const pulse = (Math.sin(time / 240) + 1) / 2;
                this.auraRing.setAlpha?.(0.55 + pulse * 0.45);
            }
        }
    }

    public override destroy(fromScene?: boolean): void {
        if (this.auraRing) {
            this.auraRing.destroy?.();
            this.auraRing = null;
        }
        super.destroy(fromScene);
    }

    /**
     * Apply the aura buff to nearby horde entities.
     * Called by BlightNightSystem each frame during Blight Night.
     */
    public applyAura(hordeEntities: BlightNightHorde[]) {
        if (!this.active) return;

        for (const entity of hordeEntities) {
            if ((entity as any) === this || !entity.active) continue;
            const dist = Phaser.Math.Distance.Between(this.x, this.y, entity.x, entity.y);
            if (dist <= SignalAlpha.AURA_RADIUS) {
                // Mark as armored for this frame (checked by damage logic)
                (entity as any)._signalArmored = true;
            }
        }
    }

    /**
     * Take damage from sentry turrets or player attacks.
     * When HP reaches 0, emit `Events.SIGNAL_ALPHA_DEFEATED` and destroy.
     */
    public override takeDamage(amount: number, _type?: string): number {
        if (!this.active) return 0;

        this.hp -= amount;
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
            console.log('[SignalAlpha] The Bounty falls. Pure Scarf-Thread gleams in the ash.');
            this.scene?.events?.emit(Events.SIGNAL_ALPHA_DEFEATED, this);
            this.setActive(false);
            this.setVisible(false);
            if (this.body && typeof (this.body as Phaser.Physics.Arcade.Body).setEnable === 'function') {
                (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
            }
            this.destroy();
        }
        return this.hp;
    }

    public getHp() {
        return this.hp;
    }

    /**
     * Check if an entity has the signal armor buff this frame.
     */
    public static hasArmor(entity: any): boolean {
        const armored = entity._signalArmored === true;
        // Reset for next frame
        entity._signalArmored = false;
        return armored;
    }

    /**
     * Get the effective damage after applying signal armor reduction.
     */
    public static applyArmorReduction(baseDamage: number, entity: any): number {
        if (SignalAlpha.hasArmor(entity)) {
            return baseDamage * (1 - SignalAlpha.AURA_DAMAGE_REDUCTION);
        }
        return baseDamage;
    }
}
