import { describe, expect, it } from 'vitest';
import { HostManager } from '../HostManager';
import { WorldState } from '../WorldState';
import { Pit, SentryTurret, SpikePit, Wall } from '../../entities/Fortification';

describe('HostManager', () => {
    it('uses a deterministic weekly Blight Night epoch', () => {
        const manager = new HostManager(new WorldState());
        const weekMs = 7 * 24 * 3600 * 1000;

        expect(manager.getBlightNightEpoch(weekMs - 1)).toBe(0);
        expect(manager.getBlightNightEpoch(weekMs)).toBe(1);
    });

    it('detects Friday evening in UTC', () => {
        const manager = new HostManager(new WorldState());
        const fridayEveningUtc = Date.UTC(2026, 4, 8, 19, 0, 0);
        const fridayMorningUtc = Date.UTC(2026, 4, 8, 10, 0, 0);

        expect(manager.shouldTriggerBlightNight(fridayEveningUtc)).toBe(true);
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
});
