import Phaser from 'phaser';

/**
 * CombatEngine (Tactical Logic)
 * 
 * Handles hitbox detection, high-lethality damage, and fundamental
 * top-down collision physics. Optimized for a smooth experience!
 */
export class CombatEngine {
    private scene: Phaser.Scene;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
    }

    /**
     * Movement Physics (Normalized 8-way movement)
     */
    public applyVelocity(sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody, x: number, y: number, speed: number) {
        let vx = x;
        let vy = y;

        // Diagonal normalization (keep same speed when moving at 45 degrees)
        if (vx !== 0 && vy !== 0) {
            const length = Math.sqrt(vx * vx + vy * vy);
            vx /= length;
            vy /= length;
        }

        sprite.setVelocity(vx * speed, vy * speed);
    }

    /**
     * Hitbox Check (AABB Overlap)
     */
    public checkHitbox(attacker: Phaser.GameObjects.Rectangle, target: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image): boolean {
        const attackerBounds = attacker.getBounds();
        const targetBounds = target.getBounds();
        return Phaser.Geom.Intersects.RectangleToRectangle(attackerBounds, targetBounds);
    }

    /**
     * High-Lethality Combat Logic
     * 
     * Typical enemy/player should die in 2-3 hits.
     */
    public calculateDamage(baseDamage: number, resistance: number = 0): number {
        // High-lethality model: Minimal rounding, direct reduction.
        const dmg = baseDamage * (1 - resistance);
        return Math.max(0, dmg);
    }
}
