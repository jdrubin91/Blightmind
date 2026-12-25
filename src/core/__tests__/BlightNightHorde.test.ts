import { describe, expect, it, vi } from 'vitest';
import { BlightNightHorde } from '../../entities/BlightNightHorde';
import { SignalAlpha } from '../../entities/SignalAlpha';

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

    it('ART-05: uses horde and signal_alpha spritesheets untinted by default, plays directional float anims, and preserves tagged tint', () => {
        const delayedCallbacks: Array<{ delay: number; cb: Function }> = [];
        const animPlays: string[] = [];
        const auraCircle: any = {
            setDepth: vi.fn().mockReturnThis(),
            setStrokeStyle: vi.fn().mockReturnThis(),
            setVisible: vi.fn().mockReturnThis(),
            setPosition: vi.fn().mockReturnThis(),
            setAlpha: vi.fn().mockReturnThis(),
            destroy: vi.fn()
        };
        const scene: any = {
            textures: { exists: (k: string) => k === 'horde' || k === 'signal_alpha' },
            anims: { exists: (k: string) => k.startsWith('horde_float_') || k.startsWith('signal_alpha_float_') },
            add: {
                existing: vi.fn(),
                circle: vi.fn(() => auraCircle)
            },
            physics: { add: { existing: vi.fn() } },
            events: { emit: vi.fn() },
            time: {
                now: 1000,
                delayedCall: vi.fn((delay: number, cb: Function) => {
                    delayedCallbacks.push({ delay, cb });
                })
            }
        };

        const horde = new BlightNightHorde(scene, 0, 0, { x: 100, y: 0 });
        const hordeClearTint = vi.spyOn(horde, 'clearTint');
        const hordeSetTint = vi.spyOn(horde, 'setTint');
        (horde as any).setTintFill = vi.fn();
        horde.anims = { play: vi.fn((k: string) => animPlays.push(k)) } as any;

        horde.update(1000);
        expect(animPlays).toContain('horde_float_east');

        // Hit-flash restores untinted state when not tagged
        horde.takeDamage(5);
        delayedCallbacks[0].cb();
        expect(hordeClearTint).toHaveBeenCalled();

        // Tagged horde restores 0x88ffff tint after hit-flash
        delayedCallbacks.length = 0;
        horde.tag();
        expect(hordeSetTint).toHaveBeenCalledWith(0x88ffff);
        hordeSetTint.mockClear();
        horde.takeDamage(5);
        delayedCallbacks[0].cb();
        expect(hordeSetTint).toHaveBeenCalledWith(0x88ffff);

        // SignalAlpha uses signal_alpha texture, spawns pulsing aura ring, plays signal_alpha_float_*, and preserves tagged tint
        delayedCallbacks.length = 0;
        animPlays.length = 0;
        const alpha = new SignalAlpha(scene, 10, 20, { x: 10, y: 120 });
        const alphaClearTint = vi.spyOn(alpha, 'clearTint');
        const alphaSetTint = vi.spyOn(alpha, 'setTint');
        (alpha as any).setTintFill = vi.fn();
        alpha.anims = { play: vi.fn((k: string) => animPlays.push(k)) } as any;

        expect(scene.add.circle).toHaveBeenCalledWith(10, 20, SignalAlpha.AURA_RADIUS, 0xd440b8, 0.08);
        alpha.flowDirection = { x: 0, y: 1 };
        alpha.update(1000);
        expect(animPlays).toContain('signal_alpha_float_south');
        expect(auraCircle.setPosition).toHaveBeenCalledWith(10, 20);

        alpha.takeDamage(10);
        delayedCallbacks[0].cb();
        expect(alphaClearTint).toHaveBeenCalled();

        delayedCallbacks.length = 0;
        alpha.tag();
        expect(alphaSetTint).toHaveBeenCalledWith(0x88ffff);
        alphaSetTint.mockClear();
        alpha.takeDamage(10);
        delayedCallbacks[0].cb();
        expect(alphaSetTint).toHaveBeenCalledWith(0x88ffff);

        alpha.destroy();
        expect(auraCircle.destroy).toHaveBeenCalled();
    });
});
