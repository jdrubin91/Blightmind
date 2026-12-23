import Phaser from 'phaser';
import { DamageType } from '../types';
import { GameConfig } from '../config/GameConfig';

export interface ProjectileSprite extends Phaser.Physics.Arcade.Sprite {
    arrowType: 'damage' | 'tracking' | 'turret_bolt';
    damage: number;
    damageType: DamageType;
    pierceCount: number;
    isFullDraw?: boolean;
    hitTargets?: Set<unknown>;
    decayTimer?: Phaser.Time.TimerEvent;
}

export type ArrowProjectile = ProjectileSprite;

/**
 * ProjectileSystem (Pooled Arrow & Bolt Management)
 *
 * Manages pools of Damage Arrows, Tracking Arrows, and Turret Bolts.
 * Projectiles rotate with velocity direction and automatically recycle.
 */
export class ProjectileSystem {
    private scene: Phaser.Scene;
    public damageArrows: Phaser.Physics.Arcade.Group;
    public trackingArrows: Phaser.Physics.Arcade.Group;
    public turretBolts: Phaser.Physics.Arcade.Group;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;

        this.damageArrows = scene.physics.add.group({
            defaultKey: 'damage_arrow',
            maxSize: 40,
            runChildUpdate: false
        });

        this.trackingArrows = scene.physics.add.group({
            defaultKey: 'tracking_arrow',
            maxSize: 10,
            runChildUpdate: false
        });

        this.turretBolts = scene.physics.add.group({
            defaultKey: 'turret_bolt',
            maxSize: 30,
            runChildUpdate: false
        });
    }

    public fire(
        type: 'damage' | 'tracking',
        x: number,
        y: number,
        aimX: number,
        aimY: number,
        charge01: number = 0
    ): ProjectileSprite | null {
        const pool = type === 'damage' ? this.damageArrows : this.trackingArrows;
        let arrow = pool.get(x, y) as ProjectileSprite | null;
        if (!arrow) return null;

        const len = Math.sqrt(aimX * aimX + aimY * aimY) || 1;
        const dirX = aimX / len;
        const dirY = aimY / len;

        arrow.arrowType = type;
        if (arrow.hitTargets) {
            arrow.hitTargets.clear();
        } else {
            arrow.hitTargets = new Set<unknown>();
        }
        arrow.setActive(true);
        arrow.setVisible(true);
        arrow.setPosition(x, y);

        let speed: number = GameConfig.bow.arrowSpeed;
        if (type === 'damage') {
            const clampedCharge = Math.max(0, Math.min(1, charge01));
            const dmg = GameConfig.bow.damageMin + (GameConfig.bow.damageMax - GameConfig.bow.damageMin) * clampedCharge;
            arrow.damage = Math.round(dmg);
            speed = 380 + (720 - 380) * clampedCharge;
            arrow.isFullDraw = clampedCharge >= 1.0;

            if (arrow.isFullDraw) {
                arrow.damageType = DamageType.HOLY;
                arrow.pierceCount = 1;
                if (typeof (arrow as any).setTint === 'function') arrow.setTint(0xffffff);
            } else {
                arrow.damageType = DamageType.PIERCE;
                arrow.pierceCount = 0;
                if (typeof (arrow as any).clearTint === 'function') arrow.clearTint();
            }
        } else {
            arrow.damage = GameConfig.bow.trackingDamage;
            arrow.damageType = DamageType.PIERCE;
            arrow.pierceCount = 0;
            arrow.isFullDraw = false;
            speed = GameConfig.bow.arrowSpeed;
            if (typeof (arrow as any).setTint === 'function') arrow.setTint(0x88ffff);
        }

        const vx = dirX * speed;
        const vy = dirY * speed;

        if (arrow.body) {
            arrow.body.reset(x, y);
            arrow.body.enable = true;
            if (typeof (arrow.body as any).setVelocity === 'function') {
                (arrow.body as Phaser.Physics.Arcade.Body).setVelocity(vx, vy);
            }
        }

        if (typeof (arrow as any).setRotation === 'function') {
            arrow.setRotation(Math.atan2(vy, vx));
        }
        if (typeof (arrow as any).setDepth === 'function') {
            arrow.setDepth(6);
        }

        if (arrow.decayTimer) {
            arrow.decayTimer.remove();
        }
        if (this.scene.time && typeof this.scene.time.delayedCall === 'function') {
            arrow.decayTimer = this.scene.time.delayedCall(900, () => {
                this.recycle(arrow!);
            });
        }

        return arrow;
    }

    public fireTurretBolt(
        x: number,
        y: number,
        aimX: number,
        aimY: number,
        damage: number = GameConfig.structures.sentryDamage
    ): ProjectileSprite | null {
        let bolt = this.turretBolts.get(x, y) as ProjectileSprite | null;
        if (!bolt) return null;

        const len = Math.sqrt(aimX * aimX + aimY * aimY) || 1;
        const dirX = aimX / len;
        const dirY = aimY / len;

        bolt.arrowType = 'turret_bolt';
        if (bolt.hitTargets) {
            bolt.hitTargets.clear();
        } else {
            bolt.hitTargets = new Set<unknown>();
        }
        bolt.damage = damage;
        bolt.damageType = DamageType.FIRE;
        bolt.pierceCount = 0;
        bolt.isFullDraw = false;
        bolt.setActive(true);
        bolt.setVisible(true);
        bolt.setPosition(x, y);

        const speed = 420;
        const vx = dirX * speed;
        const vy = dirY * speed;

        if (bolt.body) {
            bolt.body.reset(x, y);
            bolt.body.enable = true;
            if (typeof (bolt.body as any).setVelocity === 'function') {
                (bolt.body as Phaser.Physics.Arcade.Body).setVelocity(vx, vy);
            }
        }

        if (typeof (bolt as any).setRotation === 'function') {
            bolt.setRotation(Math.atan2(vy, vx));
        }
        if (typeof (bolt as any).setDepth === 'function') {
            bolt.setDepth(6);
        }

        if (bolt.decayTimer) {
            bolt.decayTimer.remove();
        }
        if (this.scene.time && typeof this.scene.time.delayedCall === 'function') {
            bolt.decayTimer = this.scene.time.delayedCall(800, () => {
                this.recycle(bolt!);
            });
        }

        return bolt;
    }

    public recycle(arrow: ProjectileSprite): void {
        if (!arrow) return;
        arrow.hitTargets?.clear();
        if (arrow.decayTimer) {
            arrow.decayTimer.remove();
            arrow.decayTimer = undefined;
        }
        if (typeof arrow.setActive === 'function') arrow.setActive(false);
        if (typeof arrow.setVisible === 'function') arrow.setVisible(false);
        if (arrow.body) {
            if (typeof (arrow.body as any).stop === 'function') {
                (arrow.body as Phaser.Physics.Arcade.Body).stop();
            }
            arrow.body.enable = false;
        }
    }
}
