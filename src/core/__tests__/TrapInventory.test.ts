import { beforeEach, describe, expect, it } from 'vitest';
import { TrapInventory } from '../../traps/TrapInventory';

describe('TrapInventory', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    it('is a singleton per player and starts with one of each trap', () => {
        const a = TrapInventory.forPlayer('weaver-a');
        const b = TrapInventory.forPlayer('weaver-a');

        expect(a).toBe(b);
        expect(a.getCounts()).toEqual({
            vineSnare: 1,
            glassSpikes: 1,
            noisemaker: 1
        });
    });

    it('depletes a trap when placed and never goes below zero', () => {
        const inventory = TrapInventory.forPlayer('weaver-a');

        const placed = inventory.placeTrap('vineSnare', 10, 20);
        const second = inventory.placeTrap('vineSnare', 30, 40);

        expect(placed).toMatchObject({ type: 'vineSnare', x: 10, y: 20 });
        expect(second).toBeNull();
        expect(inventory.getCounts().vineSnare).toBe(0);
        expect(inventory.getPlacedTraps()).toHaveLength(1);
    });

    it('restocks only when not in dungeon mode', () => {
        const inventory = TrapInventory.forPlayer('weaver-a');
        inventory.placeTrap('glassSpikes', 1, 1);

        expect(inventory.restock(true)).toBe(false);
        expect(inventory.getCounts().glassSpikes).toBe(0);

        expect(inventory.restock(false)).toBe(true);
        expect(inventory.getCounts()).toEqual({
            vineSnare: 1,
            glassSpikes: 1,
            noisemaker: 1
        });
    });
});
