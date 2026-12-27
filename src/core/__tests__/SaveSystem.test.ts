import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { SaveSystem } from '../../systems/SaveSystem';
import { PreloadScene } from '../../scenes/PreloadScene';
import { TitleScene } from '../../scenes/TitleScene';
import { EndingScene } from '../../scenes/EndingScene';
import { Wall } from '../../entities/Fortification';
import { Owner, PlayerProfile } from '../../types';
import { GameConfig } from '../../config/GameConfig';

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

    it('P0-4: fresh boot with empty localStorage does NOT create a save (hasSave === false and TitleScene disables Continue)', async () => {
        const worldState = new WorldState();
        const hostManager = new HostManager(worldState);

        expect(hostManager.hasSave()).toBe(false);

        // Even calling HostManager.initialize() directly on empty storage does not fabricate a save
        await hostManager.initialize();
        expect(hostManager.hasSave()).toBe(false);

        // Run PreloadScene.create() with empty localStorage
        const preload = new PreloadScene() as any;
        preload.registry = {
            get: (key: string) => key === 'worldState' ? worldState : hostManager
        };
        preload.cache = { json: { get: vi.fn(() => null) } };
        preload.textures = { exists: vi.fn(() => true) };
        preload.anims = { exists: vi.fn(() => true) };
        preload.scene = { start: vi.fn() };

        await preload.create();

        expect(hostManager.hasSave()).toBe(false);
        expect(worldState.getInventory().threads).toBe(0);
        expect(preload.scene.start).toHaveBeenCalledWith('TitleScene');

        // Verify TitleScene detects hasSave === false and leaves CONTINUE VOYAGE non-interactive
        const title = new TitleScene() as any;
        const buttons = new Map<string, { setInteractive: ReturnType<typeof vi.fn> }>();
        title.cameras = { main: { width: 1280, height: 720 } };
        title.registry = {
            get: (key: string) => key === 'worldState' ? worldState : hostManager
        };
        title.textures = { exists: vi.fn(() => false) };
        title.input = { keyboard: { on: vi.fn() } };
        title.add = {
            graphics: () => ({ fillStyle: vi.fn(), fillRect: vi.fn() }),
            text: vi.fn((_x: number, _y: number, label: string) => {
                const btn: any = {
                    setOrigin: vi.fn(),
                    setStroke: vi.fn(),
                    setInteractive: vi.fn(),
                    setColor: vi.fn(),
                    setBackgroundColor: vi.fn(),
                    on: vi.fn()
                };
                for (const k of Object.keys(btn)) btn[k].mockReturnValue(btn);
                buttons.set(label, btn);
                return btn;
            })
        };

        title.create();

        expect(buttons.get('CONTINUE VOYAGE')?.setInteractive).not.toHaveBeenCalled();
        expect(buttons.get('NEW VOYAGE')?.setInteractive).toHaveBeenCalled();
    });

    it('P0-4: New Voyage resets all WorldState fields cleanly and starts with 0 threads (not 500)', () => {
        const worldState = new WorldState();
        const hostManager = new HostManager(worldState);

        // Dirty every persistent field as if mid-campaign
        worldState.getInventory().threads = 777;
        worldState.getInventory().relics = 4;
        worldState.addBeacon(45, 45);
        worldState.addStructure(new Wall().toRecord(47, 50));
        worldState.purifyArtery(55, 55, 4);
        worldState.setArteryProgress('55:55', { brokenVessels: ['v1'], vesselHp: [0, 50, 100], regenStartedAt: 12345 });
        worldState.damageHeartStone(60);
        worldState.recordDamage('pierce', 320);
        worldState.tagEnemy('stalker-99', 48, 48);
        worldState.advanceWorldAge(5 * 3600 * 1000);
        worldState.setPlayerProfile({
            maxScarf: 140,
            currentMaxScarf: 120,
            scarf: 55,
            neuralSkills: ['momentum', 'silentThread'],
            sparky: {
                lastStunTriggeredAt: 999999,
                upgrades: { legServos: 3, capacitorTweak: 2, deepScan: true }
            },
            traps: { vineSnare: 0, glassSpikes: 1, noisemaker: 0 },
            trackingArrows: 0,
            fragment: { x: 900, y: 900 },
            lastPos: { x: 1450, y: 1650 },
            stats: { kills: 42, deaths: 3, tunnelsPurified: 2, playTimeMs: 999000 }
        });
        hostManager.saveState();

        // Trigger TitleScene NEW VOYAGE
        const title = new TitleScene() as any;
        title.registry = {
            get: (key: string) => key === 'worldState' ? worldState : hostManager
        };
        title.cache = { json: { get: vi.fn(() => null) } };
        title.scene = { start: vi.fn(), launch: vi.fn() };

        title['startVoyage'](true);

        expect(worldState.getInventory().threads).toBe(0);
        expect(worldState.getInventory().relics).toBe(0);
        expect(worldState.getBeacons()).toEqual([]);
        expect(worldState.getStructures()).toEqual([]);
        expect(worldState.isPurified(55, 55)).toBe(false);
        expect(worldState.getArteryProgress('55:55')).toBeUndefined();
        expect(worldState.getHeartStoneHp()).toBe(100);
        expect(worldState.getIsHeartStoneFallen()).toBe(false);
        expect(worldState.getTelemetry()).toEqual({ slash: 0, pierce: 0, blunt: 0, fire: 0, holy: 0 });
        expect(worldState.getTaggedEnemyIds().size).toBe(0);
        expect(worldState.getWorldAgeMs()).toBe(0);
        expect(worldState.getPacks().length).toBeGreaterThan(0);
        expect(worldState.getTotalBlightPopulation()).toBeGreaterThan(0);

        const freshProfile = worldState.getPlayerProfile();
        expect(freshProfile.maxScarf).toBe(GameConfig.player.baseMaxHealth);
        expect(freshProfile.currentMaxScarf).toBe(GameConfig.player.baseMaxHealth);
        expect(freshProfile.scarf).toBe(GameConfig.player.baseMaxHealth);
        expect(freshProfile.neuralSkills).toEqual([]);
        expect(freshProfile.sparky.lastStunTriggeredAt).toBe(0);
        expect(freshProfile.sparky.upgrades).toEqual({ legServos: 0, capacitorTweak: 0, deepScan: false });
        expect(freshProfile.traps).toEqual(GameConfig.traps.startingCounts);
        expect(freshProfile.trackingArrows).toBe(GameConfig.bow.trackingCharges);
        expect(freshProfile.fragment).toBeNull();
        expect(freshProfile.lastPos).toBeNull();
        expect(freshProfile.stats).toEqual({ kills: 0, deaths: 0, tunnelsPurified: 0, playTimeMs: 0 });
        expect(freshProfile.autoLootFilter).toEqual({ scrap: true, wood: true, rubble: true });
        expect(hostManager.hasSave()).toBe(true);
    });

    it('migrates legacy saves without autoLootFilter or pendingBlightNight cleanly', async () => {
        const ws = new WorldState(9);
        const raw = ws.serialize() as any;
        delete raw.pendingBlightNight;
        delete raw.taggedLocations;
        delete raw.playerProfile.autoLootFilter;
        mockStorage[GameConfig.save.storageKey] = JSON.stringify(raw);

        const restored = new WorldState(9);
        await new HostManager(restored).initialize();

        expect(restored.isBlightNightPending()).toBe(false);
        expect(restored.getAutoLootFilter()).toEqual({ scrap: true, wood: true, rubble: true });
        expect(restored.getTutorialProgress()).toEqual({ currentStep: 0, completed: false, skipped: false });
    });

    it('TitleScene: prompts overwrite confirmation when a save exists and cancels safely on ESC/Cancel', () => {
        const worldState = new WorldState(7);
        worldState.getInventory().threads = 250;
        const hostManager = new HostManager(worldState);
        hostManager.saveState();

        const createdTexts: string[] = [];
        const createdTextObjs: Array<{ text: string; visible: boolean; setVisible: any }> = [];
        const kbHandlers = new Map<string, Function>();
        const title = new TitleScene() as any;
        title.cameras = { main: { width: 1280, height: 720 } };
        title.registry = {
            get: (key: string) => (key === 'worldState' ? worldState : hostManager)
        };
        title.cache = { json: { get: vi.fn(() => null) } };
        title.scene = { start: vi.fn(), launch: vi.fn() };
        title.textures = { exists: vi.fn(() => false) };
        title.events = { on: vi.fn() };
        title.input = {
            keyboard: {
                on: vi.fn((ev: string, fn: Function) => kbHandlers.set(ev, fn)),
                off: vi.fn()
            }
        };
        title.add = {
            graphics: vi.fn(() => ({
                fillStyle: vi.fn().mockReturnThis(),
                fillRect: vi.fn().mockReturnThis(),
                fillRoundedRect: vi.fn().mockReturnThis(),
                lineStyle: vi.fn().mockReturnThis(),
                strokeRoundedRect: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis()
            })),
            container: vi.fn(() => ({
                visible: true,
                setDepth: vi.fn().mockReturnThis(),
                setVisible: vi.fn(function (this: any, v: boolean) { this.visible = v; return this; })
            })),
            text: vi.fn((_x: number, _y: number, txt: string) => {
                createdTexts.push(txt);
                const obj: any = {
                    text: txt,
                    visible: true,
                    setOrigin: vi.fn(),
                    setStroke: vi.fn(),
                    setDepth: vi.fn(),
                    setInteractive: vi.fn(),
                    setColor: vi.fn(),
                    setBackgroundColor: vi.fn(),
                    setVisible: vi.fn(function (this: any, v: boolean) { this.visible = v; return this; }),
                    on: vi.fn()
                };
                for (const k of Object.keys(obj)) {
                    if (typeof obj[k] === 'function' && k !== 'setVisible') obj[k].mockReturnValue(obj);
                }
                createdTextObjs.push(obj);
                return obj;
            })
        };

        title.create();

        // Clicking NEW VOYAGE with existing save opens confirmation modal instead of wiping
        title.requestNewVoyage();
        expect(title.isConfirmModalOpen()).toBe(true);
        expect(createdTexts).toContain('OVERWRITE EXISTING VOYAGE?');
        expect(worldState.getInventory().threads).toBe(250);
        expect(title.scene.start).not.toHaveBeenCalled();

        // ESC cancels without wiping save and hides modal objects
        kbHandlers.get('keydown-ESC')?.();
        expect(title.isConfirmModalOpen()).toBe(false);
        expect(worldState.getInventory().threads).toBe(250);
        const confirmBtn = createdTextObjs.find(o => o.text === '[ CONFIRM NEW VOYAGE ]')!;
        expect(confirmBtn.visible).toBe(false);

        // P1 regression: Re-opening Overwrite modal re-shows container AND every child object
        title.requestNewVoyage();
        expect(title.isConfirmModalOpen()).toBe(true);
        expect(title.confirmContainer.visible).toBe(true);
        expect(confirmBtn.visible).toBe(true);
        const cancelBtn = createdTextObjs.find(o => o.text === '[ CANCEL ]')!;
        expect(cancelBtn.visible).toBe(true);

        // Confirming starts fresh voyage and overwrites save
        title.confirmNewVoyage();
        expect(title.isConfirmModalOpen()).toBe(false);
        expect(worldState.getInventory().threads).toBe(0);
        expect(title.scene.start).toHaveBeenCalledWith('PlayScene', expect.objectContaining({ isNewVoyage: true }));
    });

    it('EndingScene: includes Cells Reclaimed from WorldState alongside expedition stats', () => {
        const worldState = new WorldState(7);
        worldState.updateCell(10, 10, Owner.HUMAN, false);
        const expectedCells = worldState.getHumanCellCount();
        expect(expectedCells).toBeGreaterThan(16);

        const renderedTexts: string[] = [];
        const ending = new EndingScene() as any;
        ending.scale = { width: 1280, height: 720 };
        ending.registry = { get: () => worldState };
        ending.input = { keyboard: { on: vi.fn() } };
        ending.tweens = { add: vi.fn() };
        ending.add = {
            rectangle: vi.fn(() => ({ setOrigin: vi.fn().mockReturnThis(), setStrokeStyle: vi.fn().mockReturnThis() })),
            circle: vi.fn(() => ({})),
            text: vi.fn((_x: number, _y: number, txt: string) => {
                renderedTexts.push(txt);
                const obj: any = {
                    setOrigin: vi.fn().mockReturnThis(),
                    setInteractive: vi.fn().mockReturnThis(),
                    on: vi.fn().mockReturnThis()
                };
                return obj;
            })
        };

        ending.init({ worldState });
        ending.create();

        expect(renderedTexts.some(t => t.includes('Cells Reclaimed:') && t.includes(String(expectedCells)))).toBe(true);
    });
});
