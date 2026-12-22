import { describe, expect, it, vi } from 'vitest';
import { HostManager } from '../HostManager';
import { WorldState } from '../WorldState';
import { Pit, SentryTurret, SpikePit, Wall } from '../../entities/Fortification';
import { GameConfig } from '../../config/GameConfig';
import { Owner } from '../../types';

describe('HostManager', () => {
    it('uses a deterministic weekly Blight Night epoch', () => {
        const manager = new HostManager(new WorldState());
        const weekMs = 7 * 24 * 3600 * 1000;

        expect(manager.getBlightNightEpoch(weekMs - 1)).toBe(0);
        expect(manager.getBlightNightEpoch(weekMs)).toBe(1);
    });

    it('D12: disables Friday UTC calendar clock trigger (Blight Night is purely gameplay-driven)', () => {
        const manager = new HostManager(new WorldState());
        const fridayEveningUtc = Date.UTC(2026, 4, 8, 19, 0, 0);
        const fridayMorningUtc = Date.UTC(2026, 4, 8, 10, 0, 0);

        expect(manager.shouldTriggerBlightNight(fridayEveningUtc)).toBe(false);
        expect(manager.shouldTriggerBlightNight(fridayMorningUtc)).toBe(false);
    });

    it('reduces offline damage based on placed fortifications', () => {
        const worldState = new WorldState();
        worldState.addStructure(new Wall().toRecord(47, 50));
        worldState.addStructure(new SentryTurret().toRecord(47, 49));
        worldState.addStructure(new SpikePit().toRecord(47, 51));
        worldState.addStructure(new Pit().toRecord(47, 52));
        const manager = new HostManager(worldState);

        expect(manager.calculateFortificationMitigation(30)).toBe(4);
        expect(manager.calculateFortificationMitigation(10)).toBe(0);
    });

    it('ignores destroyed fortifications when calculating mitigation', () => {
        const worldState = new WorldState();
        const wall = new Wall().toRecord(47, 50);
        worldState.addStructure(wall);
        worldState.damageStructure(wall.id, 999);
        const manager = new HostManager(worldState);

        expect(manager.calculateFortificationMitigation(20)).toBe(20);
    });

    it('D12: caps offline drift to <= offlineDriftMaxCells (8) and skips Heart-Beacons and purified zones', async () => {
        const storage: Record<string, string> = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => storage[k] ?? null),
            setItem: vi.fn((k: string, v: string) => { storage[k] = v; }),
            removeItem: vi.fn((k: string) => { delete storage[k]; })
        });

        try {
            const ws = new WorldState(7);
            const grid = ws.getGrid();
            for (let r = 0; r < WorldState.GRID_SIZE; r++) {
                for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                    grid[r][c].owner = Owner.BLIGHT;
                }
            }
            ws.initializeBaseZone();
            ws.purifyArtery(25, 25, 2);
            for (let c = 40; c < 60; c++) {
                ws.updateCell(15, c, Owner.HUMAN, false);
            }
            ws.addBeacon(15, 42); // protects cols 39..45

            const host = new HostManager(ws);
            host.saveState();
            const parsed = JSON.parse(storage[GameConfig.save.storageKey]);
            parsed.lastSaved = Date.now() - 240 * 3600 * 1000; // 240h -> uncapped would be 40 cells
            storage[GameConfig.save.storageKey] = JSON.stringify(parsed);

            const restored = new WorldState(7);
            await new HostManager(restored).initialize();

            let flipped = 0;
            for (let c = 40; c < 60; c++) {
                if (restored.getCell(15, c)?.owner === Owner.BLIGHT) flipped++;
            }
            expect(flipped).toBeLessThanOrEqual(GameConfig.territory.offlineDriftMaxCells);
            expect(flipped).toBe(GameConfig.territory.offlineDriftMaxCells);
            expect(restored.getCell(15, 42)?.owner).toBe(Owner.HUMAN);
            expect(restored.getCell(25, 25)?.owner).toBe(Owner.HUMAN);
            expect(restored.getHeartStoneHp()).toBe(100);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
