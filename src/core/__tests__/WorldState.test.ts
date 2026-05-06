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

    it('should flip 3 random one to BlIGHT during a Blight Surge', () => {
        const grid = ws.getGrid();
        for (let r = 0; r < 100; r++) {
            for (let c = 0; c < 100; c++) {
                grid[r][c].owner = Owner.HUMAN;
            }
        }
        ws.blightSurge();
        const finalBlightCount = ws.getGrid().flat().filter(c => c.owner === Owner.BLIGHT).length;
        expect(finalBlightCount).toBe(3);
    });

    it('BUG FIX: should permanently purify a 5x5 zone and report as purified', () => {
        ws.purifyNexus(20, 20);
        expect(ws.isPurified(20, 20)).toBe(true);
        expect(ws.isPurified(22, 22)).toBe(true);
        expect(ws.isPurified(23, 23)).toBe(false); // Outside 5x5

        const cell = ws.getCell(20, 20);
        expect(cell?.owner).toBe(Owner.HUMAN);
        expect(cell?.discovered).toBe(true);

        const cornerCell = ws.getCell(22, 22);
        expect(cornerCell?.owner).toBe(Owner.HUMAN);
    });
});
