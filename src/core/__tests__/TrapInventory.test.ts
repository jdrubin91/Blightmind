import { beforeEach, describe, expect, it } from 'vitest';
import { TrapInventory } from '../../traps/TrapInventory';
import { WorldState } from '../WorldState';
import { GameConfig } from '../../config/GameConfig';

describe('TrapInventory', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    it('is a singleton per player and starts with unified GameConfig counts (3/3/3)', () => {
        const a = TrapInventory.forPlayer('weaver-a');
        const b = TrapInventory.forPlayer('weaver-a');

        expect(a).toBe(b);
        expect(a.getCounts()).toEqual({
            vineSnare: GameConfig.traps.startingCounts.vineSnare,
            glassSpikes: GameConfig.traps.startingCounts.glassSpikes,
            noisemaker: GameConfig.traps.startingCounts.noisemaker
        });
    });

    it('depletes a trap when placed and never goes below zero', () => {
        const inventory = TrapInventory.forPlayer('weaver-a');
        const startCount = GameConfig.traps.startingCounts.vineSnare;

        let lastPlaced = null;
        for (let i = 0; i < startCount; i++) {
            lastPlaced = inventory.placeTrap('vineSnare', 10 * (i + 1), 20 * (i + 1));
            expect(lastPlaced).not.toBeNull();
        }
        const depleted = inventory.placeTrap('vineSnare', 99, 99);

        expect(lastPlaced).toMatchObject({ type: 'vineSnare' });
        expect(depleted).toBeNull();
        expect(inventory.getCounts().vineSnare).toBe(0);
        expect(inventory.getPlacedTraps()).toHaveLength(startCount);
    });

    it('restocks only when not in dungeon mode', () => {
        const inventory = TrapInventory.forPlayer('weaver-a');
        const startCount = GameConfig.traps.startingCounts.glassSpikes;
        inventory.placeTrap('glassSpikes', 1, 1);

        expect(inventory.needsRestock()).toBe(true);
        expect(inventory.restock(true)).toBe(false);
        expect(inventory.getCounts().glassSpikes).toBe(startCount - 1);

        expect(inventory.restock(false)).toBe(true);
        expect(inventory.needsRestock()).toBe(false);
        expect(inventory.getCounts()).toEqual({
            vineSnare: GameConfig.traps.startingCounts.vineSnare,
            glassSpikes: GameConfig.traps.startingCounts.glassSpikes,
            noisemaker: GameConfig.traps.startingCounts.noisemaker
        });
    });

    it('P0-2: uses WorldState PlayerProfile.traps as single source of truth when bound', () => {
        const worldState = new WorldState();
        const inv = TrapInventory.forPlayer('local-weaver', worldState);

        expect(inv.getCounts()).toEqual(worldState.getPlayerProfile().traps);

        inv.placeTrap('vineSnare', 120, 240);
        inv.placeTrap('noisemaker', 140, 260);

        expect(worldState.getPlayerProfile().traps).toEqual({
            vineSnare: 2,
            glassSpikes: 3,
            noisemaker: 2
        });
        expect(inv.getCounts()).toEqual(worldState.getPlayerProfile().traps);

        // Restock updates WorldState profile directly
        expect(inv.restock(false)).toBe(true);
        expect(worldState.getPlayerProfile().traps).toEqual({
            vineSnare: 3,
            glassSpikes: 3,
            noisemaker: 3
        });
    });
});
