import { describe, it, expect, beforeEach } from 'vitest';
import { WorldState } from '../WorldState';
import { Owner } from '../../types';

describe('WorldState', () => {
    let ws: WorldState;

    beforeEach(() => {
        ws = new WorldState();
    });

    it('should initialize a 100x100 grid', () => {
        const grid = ws.getGrid();
        expect(grid.length).toBe(100);
        expect(grid[0].length).toBe(100);
    });

    it('should have a human safe zone in the center', () => {
        const center = 50;
        const cell = ws.getCell(center, center);
        expect(cell?.owner).toBe(Owner.HUMAN);
        expect(cell?.discovered).toBe(true);
    });

    it('should generate 3 Blightmind tunnels deep in the grid', () => {
        const tunnels = ws.getTunnels();
        expect(tunnels.length).toBe(3);
        tunnels.forEach(t => {
            expect(t.r).toBeGreaterThanOrEqual(0);
            expect(t.r).toBeLessThan(100);
        });
    });

    it('should allow building and retrieving Heart-Beacons', () => {
        ws.addBeacon(45, 45);
        const beacons = ws.getBeacons();
        expect(beacons).toContainEqual({ r: 45, c: 45 });
    });

    it('should correctly capture cells for humans and grant threads', () => {
        const initialThreads = ws.getInventory().threads;
        ws.updateCell(10, 10, Owner.HUMAN);
        expect(ws.getCell(10, 10)?.owner).toBe(Owner.HUMAN);
        expect(ws.getInventory().threads).toBe(initialThreads + 10);
    });

    it('should trigger a Blight Surge and flip 3 human cells on death', () => {
        // Ensure we have some captive cells
        ws.updateCell(5, 5, Owner.HUMAN);
        ws.updateCell(5, 6, Owner.HUMAN);
        ws.updateCell(5, 7, Owner.HUMAN);
        
        const initialBlightCount = ws.getGrid().flat().filter(c => c.owner === Owner.BLIGHT).length;
        ws.blightSurge();
        const finalBlightCount = ws.getGrid().flat().filter(c => c.owner === Owner.BLIGHT).length;
        
        expect(finalBlightCount).toBe(initialBlightCount + 3);
    });
});
