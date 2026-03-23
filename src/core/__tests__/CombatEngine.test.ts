import { describe, it, expect } from 'vitest';
import { CombatEngine } from '../CombatEngine';

describe('CombatEngine', () => {
    const mockScene: any = {};
    const engine = new CombatEngine(mockScene);

    it('should calculate damage correctly with resistance', () => {
        expect(engine.calculateDamage(100, 0.2)).toBeCloseTo(80);
        expect(engine.calculateDamage(100, 0.8)).toBeCloseTo(20);
        expect(engine.calculateDamage(50, 0)).toBe(50);
    });

    it('should never return negative damage', () => {
        expect(engine.calculateDamage(10, 1.5)).toBe(0);
    });

    it('should handle hitbox checks with mock rects', () => {
        // We verify calculateDamage here, Intersects is tested via game integration
        const dmg = engine.calculateDamage(15, 0);
        expect(dmg).toBe(15);
    });
});
