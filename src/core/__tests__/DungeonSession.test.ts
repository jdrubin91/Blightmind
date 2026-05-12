import { describe, expect, it } from 'vitest';
import { DungeonSession } from '../../dungeons/DungeonSession';
import { BlightArtery } from '../../dungeons/BlightArtery';
import { WorldState } from '../WorldState';

describe('DungeonSession', () => {
    it('activates stealth routes for solo sessions', () => {
        const session = new DungeonSession(1);

        expect(session.isStealthRoutesActive()).toBe(true);
        expect(session.isSynchroCoordinationActive()).toBe(false);
        expect(session.loadLayout().mode).toBe('solo');
    });

    it('activates synchro coordination for multiplayer sessions', () => {
        const session = new DungeonSession(3);

        expect(session.isStealthRoutesActive()).toBe(false);
        expect(session.isSynchroCoordinationActive()).toBe(true);
        expect(session.loadLayout().mode).toBe('group');
    });

    it('can assign Sparky to a pressure plate', () => {
        const session = new DungeonSession(1);
        session.assignSparkyToPressurePlate('plate-a');

        expect(session.getPlateAssignments()).toEqual([{ plateId: 'plate-a', assignedTo: 'sparky' }]);
    });
});

describe('BlightArtery', () => {
    it('launches DungeonScene with entry metadata', () => {
        const artery = new BlightArtery(new WorldState(), 55, 55);

        expect(artery.launchDungeonScene()).toEqual(
            expect.objectContaining({
                sceneKey: 'DungeonScene',
                entry: { r: 55, c: 55 }
            })
        );
    });

    it('tracks broken StrainHeart vessels as checkpoints', () => {
        const artery = new BlightArtery(new WorldState(), 55, 55);
        artery.recordBrokenVessel('vessel-1', 1234);

        expect(artery.getBrokenVessel('vessel-1')).toEqual({ vesselId: 'vessel-1', brokenAt: 1234 });
        expect(artery.getAllBrokenVessels()).toHaveLength(1);
    });
});
