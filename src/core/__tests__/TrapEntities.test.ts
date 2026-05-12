import { describe, expect, it, vi } from 'vitest';
import { Stalker } from '../../entities/Stalker';
import { GlassSpikes } from '../../traps/GlassSpikes';
import { Noisemaker } from '../../traps/Noisemaker';
import { VineSnare } from '../../traps/VineSnare';

function buildScene() {
    return {
        add: { existing: vi.fn() },
        physics: { add: { existing: vi.fn() } },
        events: { emit: vi.fn() },
        time: { delayedCall: vi.fn() }
    } as any;
}

describe('Trap entities', () => {
    it('VineSnare roots an enemy for 5 seconds and is one-use', () => {
        const scene = buildScene();
        const enemy = { stun: vi.fn() };
        const trap = new VineSnare(scene, 10, 20);

        expect(trap.trigger(enemy)).toBe(true);
        expect(trap.trigger(enemy)).toBe(false);
        expect(enemy.stun).toHaveBeenCalledWith(5000);
        expect(trap.active).toBe(false);
    });

    it('GlassSpikes applies a permanent 40% speed reduction and is one-use', () => {
        const scene = buildScene();
        const target = { x: 100, y: 100, active: true, body: { velocity: { x: 0, y: 0 } } } as any;
        const enemy = new Stalker(scene, 0, 0, target, {});
        const trap = new GlassSpikes(scene, 10, 20);

        trap.trigger(enemy);

        expect(enemy.getEffectiveSpeed()).toBeCloseTo(enemy.getSpeed() * 0.6);
        expect(trap.active).toBe(false);
    });

    it('Noisemaker lures only enemies within radius for 8 seconds', () => {
        const scene = buildScene();
        const trap = new Noisemaker(scene, 0, 0, 100, 8000);
        const near = { x: 10, y: 10, lureTo: vi.fn() };
        const far = { x: 300, y: 300, lureTo: vi.fn() };

        trap.lureEnemies([near, far], 1000);

        expect(near.lureTo).toHaveBeenCalledWith(0, 0, 8000, 1000);
        expect(far.lureTo).not.toHaveBeenCalled();
    });

    it('Stalker lure state expires and glass-spike penalty persists after stun recovery', () => {
        const scene = buildScene();
        let delayedCallback: (() => void) | undefined;
        scene.time.delayedCall = vi.fn((_duration: number, cb: () => void) => {
            delayedCallback = cb;
        });

        const target = { x: 100, y: 100, active: true, body: { velocity: { x: 0, y: 0 } } } as any;
        const enemy = new Stalker(scene, 0, 0, target, {});
        const baseSpeed = enemy.getEffectiveSpeed();

        enemy.applyPermanentSpeedPenalty(0.6);
        enemy.lureTo(50, 50, 1000, 0);
        expect(enemy.isLured(500)).toBe(true);
        expect(enemy.isLured(1500)).toBe(false);

        enemy.stun(1000);
        delayedCallback?.();

        expect(enemy.getEffectiveSpeed()).toBeCloseTo(baseSpeed * 0.6);
    });
});
