import { describe, it, expect } from 'vitest';
import { computeBoidSeparation, computeWhiskerDirection, hasLineOfSight } from '../../ai/Steering';
import { EncounterDirector } from '../../ai/EncounterDirector';

function makeOpenGrid(cols: number, rows: number): boolean[][] {
    return Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
}

describe('Steering & EncounterDirector (V3-M1 AI)', () => {
    it('Bresenham LOS raycast returns true across open space and false when blocked by a wall', () => {
        const grid = makeOpenGrid(12, 12);
        // Solid wall column at col 5, rows 2..8
        for (let r = 2; r <= 8; r++) {
            grid[r][5] = true;
        }

        // Blocked across the wall (col 2 -> col 8 at row 5)
        expect(hasLineOfSight(grid, 2 * 32 + 16, 5 * 32 + 16, 8 * 32 + 16, 5 * 32 + 16, 32)).toBe(false);
        // Clear along row 1 (above the wall)
        expect(hasLineOfSight(grid, 2 * 32 + 16, 1 * 32 + 16, 8 * 32 + 16, 1 * 32 + 16, 32)).toBe(true);
    });

    it('boid separation pushes overlapping enemies apart cleanly', () => {
        const sep = computeBoidSeparation(
            'e1',
            100,
            100,
            [
                { id: 'e1', x: 100, y: 100 },
                { id: 'e2', x: 108, y: 100 }
            ],
            34
        );

        expect(sep.x).toBeLessThan(0); // pushed west away from e2
        expect(Math.abs(sep.y)).toBeLessThan(0.001);
    });

    it('8-ray whisker steering deflects smoothly around a wall directly ahead', () => {
        const grid = makeOpenGrid(10, 10);
        // Place solid obstacle tile directly east of (3, 5) at (4, 5)
        grid[5][4] = true;

        const steered = computeWhiskerDirection(grid, 3 * 32 + 22, 5 * 32 + 16, 1, 0, 32, 34);
        // Should steer diagonally/vertically around the blocked east ray rather than ramming straight into (1, 0)
        expect(Math.abs(steered.y)).toBeGreaterThan(0.15);
    });

    it('EncounterDirector caps simultaneous melee tokens at 2 and computes spaced flank orbit targets', () => {
        const director = new EncounterDirector(2);

        expect(director.requestMeleeToken('lunger_1', 1000)).toBe(true);
        expect(director.requestMeleeToken('lunger_2', 1000)).toBe(true);
        expect(director.requestMeleeToken('lunger_3', 1000)).toBe(false);
        expect(director.getActiveTokenCount()).toBe(2);

        // Releasing a token lets the 3rd enemy claim it
        director.releaseMeleeToken('lunger_1');
        expect(director.requestMeleeToken('lunger_3', 1100)).toBe(true);
        expect(director.hasMeleeToken('lunger_3')).toBe(true);

        // Pruning inactive enemies frees their tokens automatically
        director.pruneInactive(new Set(['lunger_2']));
        expect(director.getActiveTokenCount()).toBe(1);
        expect(director.hasMeleeToken('lunger_3')).toBe(false);

        // Flanking orbit positions for 2 non-token enemies are opposite each other around player
        const pA = director.computeFlankTarget('a', ['a', 'b'], 200, 200, 0, 100);
        const pB = director.computeFlankTarget('b', ['a', 'b'], 200, 200, 0, 100);
        const distBetween = Math.hypot(pA.x - pB.x, pA.y - pB.y);
        expect(distBetween).toBeCloseTo(200, 1);
    });
});
