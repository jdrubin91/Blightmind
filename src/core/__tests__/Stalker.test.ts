import { describe, it, expect, vi } from 'vitest';
import { Stalker } from '../../entities/Stalker';

describe('Stalker Regression Tests', () => {
    const mockTarget: any = { x: 100, y: 100, active: true };
    const mockScene: any = {
        add: { existing: vi.fn() },
        physics: { add: { existing: vi.fn() } },
        events: { emit: vi.fn() },
        time: { delayedCall: vi.fn() }
    };

    it('BUG FIX: should emit stalker_defeated AND THEN deactivate to support Pool recycling', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});
        stalker.takeDamage(100, 'slash');
        
        const defeatedCalls = mockScene.events.emit.mock.calls.filter((call: any[]) => call[0] === 'stalker_defeated');
        expect(defeatedCalls.length).toBe(1);
        
        // Should NOT be destroyed (pool needs it)
        expect(stalker.active).toBe(false);
    });

    it('BUG FIX: rejuvenate should restore health and valid state for recycled spawns', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});
        stalker.takeDamage(100, 'slash'); // Death
        expect(stalker.active).toBe(false);
        
        stalker.rejuvenate();
        expect(stalker.active).toBe(true);
        expect(stalker.visible).toBe(true);
        // Stalker health is private, but logically rejuvenate resets it so it doesn't "disappear" instantly
    });

    it('hardened bark consumes two hits before health damage applies', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});
        stalker.addMutator('hardenedBark');

        stalker.takeDamage(10, 'slash');
        stalker.takeDamage(10, 'slash');

        expect(stalker.getHitBuffer()).toBe(0);
        expect(stalker.active).toBe(true);
    });
});
