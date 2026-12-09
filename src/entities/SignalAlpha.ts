import Phaser from 'phaser';
import { BlightNightHorde } from './BlightNightHorde';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';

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

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: { x: number; y: number }
    ) {
        super(scene, x, y, target, SignalAlpha.SIGNAL_SPEED);

        // Visual distinction: brighter, pulsing tint
        this.setTint(0xff4400);
        this.setDisplaySize(48, 48);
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
        if (typeof this.setTint === 'function') {
            this.setTint(0xffff00);
            if (this.scene?.time?.delayedCall) {
                this.scene.time.delayedCall(80, () => {
                    if (this.active && typeof this.setTint === 'function') {
                        this.setTint(this.isTagged ? 0x88ffff : 0xff4400);
                    }
                });
            }
        }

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
