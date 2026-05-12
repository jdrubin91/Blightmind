import { describe, expect, it, vi } from 'vitest';
import { Alpha } from '../../entities/Alpha';
import { Stalker } from '../../entities/Stalker';
import { PackManager } from '../PackManager';

function buildScene() {
    return {
        add: { existing: vi.fn() },
        physics: { add: { existing: vi.fn() } },
        events: { emit: vi.fn() },
        time: { delayedCall: vi.fn((_, cb) => cb()) }
    } as any;
}

function buildTarget() {
    return { x: 100, y: 100, active: true, body: { velocity: { x: 0, y: 0 } } } as any;
}

describe('PackManager', () => {
    it('evolves a lone survivor into a new Alpha after the feral timer elapses', () => {
        const scene = buildScene();
        const target = buildTarget();
        const survivor = new Stalker(scene, 10, 10, target, {});
        const alpha = new Alpha(scene, 10, 10, target, {});

        const manager = new PackManager({
            feralEvolutionMinMs: 1000,
            alphaFactory: () => alpha,
            recruitFactory: count => Array.from({ length: count }, (_, index) => new Stalker(scene, index, index, target, {}))
        });

        manager.addPack({ alpha: null, members: [survivor], state: 'hunting' });
        manager.update(1000);

        const pack = manager.getPacks()[0];
        expect(pack.alpha).toBe(alpha);
        expect(pack.members.length).toBeGreaterThanOrEqual(2);
        expect(pack.state).toBe('rebuilding');
    });

    it('alpha death cascades subordinates into basic AI', () => {
        const scene = buildScene();
        const target = buildTarget();
        const alpha = new Alpha(scene, 10, 10, target, {});
        const memberA = new Stalker(scene, 12, 12, target, {});
        const memberB = new Stalker(scene, 14, 14, target, {});

        alpha.setPack([memberA, memberB]);
        alpha.takeDamage(9999, 'slash');

        expect(memberA.isTactical).toBe(false);
        expect(memberB.isTactical).toBe(false);
        expect(scene.events.emit).toHaveBeenCalledWith('alpha_killed', alpha);
    });

    it('assigns engagement slots in 45 degree increments across the pack', () => {
        const scene = buildScene();
        const target = buildTarget();
        const alpha = new Alpha(scene, 10, 10, target, {});
        const members = Array.from({ length: 8 }, (_, index) => new Stalker(scene, index, index, target, {}));

        alpha.setPack(members);
        alpha.assignEngagementSlots();

        expect(members.map(member => member.engagementSlot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    });
});
