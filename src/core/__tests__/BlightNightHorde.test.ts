import { describe, expect, it, vi } from 'vitest';
import { BlightNightHorde } from '../../entities/BlightNightHorde';

describe('BlightNightHorde', () => {
    it('uses a slower base speed than the Weaver to preserve the kiting loop', () => {
        expect(BlightNightHorde.BASE_SPEED).toBeLessThan(160);
    });

    it('moves toward the Heart-Stone target', () => {
        const scene: any = {
            add: { existing: vi.fn() },
            physics: { add: { existing: vi.fn() } }
        };

        const horde = new BlightNightHorde(scene, 0, 0, { x: 100, y: 0 });
        horde.update();

        expect((horde.body as any).velocity.x).toBeGreaterThan(0);
        expect(horde.getSpeed()).toBe(BlightNightHorde.BASE_SPEED);
    });
});
