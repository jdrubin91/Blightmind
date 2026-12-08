import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { SaveSystem } from '../../systems/SaveSystem';
import { Owner, PlayerProfile } from '../../types';

describe('SaveSystem & Persistence (Phase 1.1 / B3)', () => {
    let mockStorage: Record<string, string> = {};

    beforeEach(() => {
        mockStorage = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((key: string) => mockStorage[key] ?? null),
            setItem: vi.fn((key: string, val: string) => { mockStorage[key] = val; }),
            removeItem: vi.fn((key: string) => { delete mockStorage[key]; }),
            clear: vi.fn(() => { mockStorage = {}; })
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('round-trips PlayerProfile cleanly through WorldState and HostManager', async () => {
        const state1 = new WorldState();
        const profile1: PlayerProfile = {
            maxScarf: 120,
            currentMaxScarf: 80,
            scarf: 65,
            neuralSkills: ['momentum', 'deep_thread'],
            sparky: {
                lastStunTriggeredAt: 123456789,
                upgrades: {
                    legServos: 2,
                    capacitorTweak: 1,
                    deepScan: true
                }
            },
            traps: {
                vineSnare: 5,
                glassSpikes: 2,
                noisemaker: 4
            },
            trackingArrows: 1,
            fragment: { x: 300, y: 400 },
            lastPos: { x: 250, y: 350 },
            stats: {
                kills: 14,
                deaths: 2,
                tunnelsPurified: 1,
                playTimeMs: 45000
            }
        };

        state1.setPlayerProfile(profile1);
        const host1 = new HostManager(state1);
        host1.saveState();

        expect(host1.hasSave()).toBe(true);

        // Rehydrate in fresh instance
        const state2 = new WorldState();
        const host2 = new HostManager(state2);
        await host2.initialize();

        const loadedProfile = state2.getPlayerProfile();
        expect(loadedProfile.maxScarf).toBe(120);
        expect(loadedProfile.currentMaxScarf).toBe(80);
        expect(loadedProfile.scarf).toBe(65);
        expect(loadedProfile.neuralSkills).toEqual(['momentum', 'deep_thread']);
        expect(loadedProfile.sparky.lastStunTriggeredAt).toBe(123456789);
        expect(loadedProfile.sparky.upgrades.legServos).toBe(2);
        expect(loadedProfile.sparky.upgrades.deepScan).toBe(true);
        expect(loadedProfile.traps.vineSnare).toBe(5);
        expect(loadedProfile.trackingArrows).toBe(1);
        expect(loadedProfile.fragment).toEqual({ x: 300, y: 400 });
        expect(loadedProfile.lastPos).toEqual({ x: 250, y: 350 });
        expect(loadedProfile.stats.kills).toBe(14);
    });

    it('B3 REGRESSION: boot with existing save preserves saved territory and does not reload mapGrid', async () => {
        const state = new WorldState();
        // Mark cell (70, 70) as HUMAN (e.g. conquered during run)
        state.updateCell(70, 70, Owner.HUMAN);
        const host = new HostManager(state);
        host.saveState();

        // Simulate boot sequence:
        const bootState = new WorldState();
        const bootHost = new HostManager(bootState);
        const hadSave = bootHost.hasSave();
        expect(hadSave).toBe(true);

        const mockMapGrid: string[][] = Array.from({ length: 100 }, () =>
            Array.from({ length: 100 }, () => 'B')
        );

        // If save exists, we do NOT call loadFromMapGrid
        if (!hadSave) {
            bootState.loadFromMapGrid(mockMapGrid);
            bootState.initializeBaseZone();
            await bootHost.initialize();
        } else {
            await bootHost.initialize();
        }

        // Cell (70, 70) should still be HUMAN, not overwritten by mapGrid 'blight'
        expect(bootState.getGrid()[70][70].owner).toBe(Owner.HUMAN);
    });

    it('triggers save via syncCallback, autosave timer, and lifecycle events', () => {
        vi.useFakeTimers();

        const windowListeners: Record<string, EventListener> = {};
        const documentListeners: Record<string, EventListener> = {};

        vi.stubGlobal('window', {
            addEventListener: vi.fn((event: string, handler: any) => {
                windowListeners[event] = handler;
            }),
            removeEventListener: vi.fn((event: string) => {
                delete windowListeners[event];
            })
        });

        vi.stubGlobal('document', {
            visibilityState: 'visible',
            addEventListener: vi.fn((event: string, handler: any) => {
                documentListeners[event] = handler;
            }),
            removeEventListener: vi.fn((event: string) => {
                delete documentListeners[event];
            })
        });

        const state = new WorldState();
        const host = new HostManager(state);
        const saveSpy = vi.spyOn(host, 'saveState');

        const saveSystem = new SaveSystem(host, state);
        const syncMock = vi.fn();
        saveSystem.setSyncCallback(syncMock);

        saveSystem.startAutosave(30000);

        // 1. Autosave interval tick
        vi.advanceTimersByTime(30000);
        expect(syncMock).toHaveBeenCalledTimes(1);
        expect(saveSpy).toHaveBeenCalledTimes(1);

        // 2. Visibility change: hidden
        (document as any).visibilityState = 'hidden';
        documentListeners['visibilitychange']?.(new Event('visibilitychange'));
        expect(syncMock).toHaveBeenCalledTimes(2);
        expect(saveSpy).toHaveBeenCalledTimes(2);

        // 3. Beforeunload
        windowListeners['beforeunload']?.(new Event('beforeunload'));
        expect(syncMock).toHaveBeenCalledTimes(3);
        expect(saveSpy).toHaveBeenCalledTimes(3);

        saveSystem.destroy();
        vi.useRealTimers();
    });
});
