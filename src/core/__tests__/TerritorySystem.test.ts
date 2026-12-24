import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TerritorySystem } from '../../systems/TerritorySystem';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { Owner, PackRecord } from '../../types';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import { TrapInventory } from '../../traps/TrapInventory';

function buildMockScene() {
    const sceneListeners = new Map<string, Function[]>();
    const gameListeners = new Map<string, Function[]>();

    const makeDisplayObj = () => {
        const obj: any = {
            setDepth: vi.fn(),
            setOrigin: vi.fn(),
            destroy: vi.fn()
        };
        for (const k of Object.keys(obj)) obj[k].mockReturnValue(obj);
        return obj;
    };

    const tweensAdd = vi.fn((cfg: any) => {
        cfg.onComplete?.();
        return cfg;
    });

    const scene: any = {
        events: {
            on: vi.fn((ev: string, fn: Function) => {
                if (!sceneListeners.has(ev)) sceneListeners.set(ev, []);
                sceneListeners.get(ev)!.push(fn);
            }),
            off: vi.fn((ev: string, fn?: Function) => {
                if (!fn) {
                    sceneListeners.delete(ev);
                } else {
                    const list = sceneListeners.get(ev) ?? [];
                    sceneListeners.set(ev, list.filter(f => f !== fn));
                }
            }),
            emit: vi.fn((ev: string, ...args: any[]) => {
                for (const fn of sceneListeners.get(ev) ?? []) fn(...args);
            })
        },
        game: {
            events: {
                on: vi.fn((ev: string, fn: Function) => {
                    if (!gameListeners.has(ev)) gameListeners.set(ev, []);
                    gameListeners.get(ev)!.push(fn);
                }),
                emit: vi.fn((ev: string, ...args: any[]) => {
                    for (const fn of gameListeners.get(ev) ?? []) fn(...args);
                })
            }
        },
        cameras: {
            main: {
                flash: vi.fn(),
                shake: vi.fn()
            }
        },
        time: {
            addEvent: vi.fn(() => ({ remove: vi.fn() }))
        },
        textures: {
            exists: vi.fn(() => false)
        },
        tweens: {
            add: tweensAdd
        },
        add: {
            circle: vi.fn(() => makeDisplayObj()),
            rectangle: vi.fn(() => makeDisplayObj()),
            sprite: vi.fn(() => makeDisplayObj()),
            image: vi.fn(() => makeDisplayObj()),
            text: vi.fn(() => makeDisplayObj())
        }
    };

    return { scene, tweensAdd };
}

function fillEntireGrid(ws: WorldState, owner: Owner): void {
    const grid = ws.getGrid();
    for (let r = 0; r < WorldState.GRID_SIZE; r++) {
        for (let c = 0; c < WorldState.GRID_SIZE; c++) {
            grid[r][c].owner = owner;
        }
    }
}

describe('TerritorySystem (Phase 4.3 + D11 + D12)', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    it('Phase 4.3: PACK_CLEARED reclaims BLIGHT within radius 4, awards +10 threads per cell, and emits toast + TERRITORY_UPDATED', () => {
        const ws = new WorldState(42);
        fillEntireGrid(ws, Owner.BLIGHT);
        const { scene } = buildMockScene();
        const onGridChanged = vi.fn();

        const sys = new TerritorySystem(scene, ws, { onGridChanged });
        const startThreads = ws.getInventory().threads;

        const pack: PackRecord = {
            id: 'pack_0',
            homeR: 20,
            homeC: 20,
            alive: 0,
            alphaAlive: false,
            crippled: []
        };

        scene.events.emit(Events.PACK_CLEARED, pack);

        // Euclidean radius <= 4 on integer lattice contains 49 cells
        let expectedReclaimed = 0;
        for (let r = 16; r <= 24; r++) {
            for (let c = 16; c <= 24; c++) {
                if (Math.hypot(r - 20, c - 20) <= GameConfig.territory.packClearReclaimRadius) {
                    expectedReclaimed++;
                    expect(ws.getCell(r, c)?.owner).toBe(Owner.HUMAN);
                } else {
                    expect(ws.getCell(r, c)?.owner).toBe(Owner.BLIGHT);
                }
            }
        }

        expect(expectedReclaimed).toBe(49);
        expect(ws.getInventory().threads).toBe(
            startThreads + expectedReclaimed * GameConfig.territory.packClearThreadRewardPerCell
        );
        expect(onGridChanged).toHaveBeenCalledTimes(1);
        expect(scene.cameras.main.flash).toHaveBeenCalled();
        expect(scene.game.events.emit).toHaveBeenCalledWith(Events.TERRITORY_UPDATED, undefined);
        expect(scene.game.events.emit).toHaveBeenCalledWith(Events.HUD_PROMPT, {
            message: 'The Steady Breath falters here.',
            durationMs: 4000
        });

        sys.destroy();
    });

    it('Phase 4.3: 90s Unravelling skips Hollow Haven core, purifiedZones, and radius-3 Heart-Beacon zones, and animates a 1s pulse', () => {
        expect(GameConfig.world.unravellingIntervalMs).toBe(90000);

        const ws = new WorldState(42);
        fillEntireGrid(ws, Owner.BLIGHT);

        // 1. Hollow Haven core (48..52, 48..52) -> protected
        ws.initializeBaseZone();

        // 2. Purified zone at (20, 20) -> 5x5 (18..22, 18..22) is HUMAN and protected
        ws.purifyArtery(20, 20, 2);

        // 3. Heart-Beacon at (75, 75) with radius-3 HUMAN cells (72..78, 72..78) -> protected
        for (let r = 72; r <= 78; r++) {
            for (let c = 72; c <= 78; c++) {
                ws.updateCell(r, c, Owner.HUMAN, false);
            }
        }
        ws.addBeacon(75, 75);

        const { scene, tweensAdd } = buildMockScene();
        const sys = new TerritorySystem(scene, ws);
        sys.startUnravellingTimer();

        expect(scene.time.addEvent).toHaveBeenCalledWith(
            expect.objectContaining({
                delay: 90000,
                loop: true
            })
        );

        // All current HUMAN frontier cells are protected -> Unravelling must skip all of them
        expect(sys.executeUnravelling()).toBeNull();

        // Add one unprotected HUMAN frontier cell at (10, 10) surrounded by BLIGHT
        ws.updateCell(10, 10, Owner.HUMAN, false);
        const flipped = sys.executeUnravelling();

        expect(flipped).toEqual({ r: 10, c: 10 });
        expect(ws.getCell(10, 10)?.owner).toBe(Owner.BLIGHT);
        expect(scene.game.events.emit).toHaveBeenCalledWith(Events.TERRITORY_UPDATED, undefined);
        expect(tweensAdd).toHaveBeenCalledWith(
            expect.objectContaining({
                alpha: 0,
                duration: 1000
            })
        );

        sys.destroy();
    });

    it('D11: enforces max 8 Heart-Beacons, HUMAN-only placement, 50T cost, and acts as forward outpost (free Tracking + trap restock)', () => {
        const ws = new WorldState(42);
        fillEntireGrid(ws, Owner.HUMAN);
        ws.updateCell(5, 5, Owner.BLIGHT, false);

        const { scene } = buildMockScene();
        const sys = new TerritorySystem(scene, ws);

        // Cannot place on BLIGHT
        ws.getInventory().threads = 500;
        expect(sys.placeBeacon(5, 5)).toBe(false);
        expect(ws.getInventory().threads).toBe(500);

        // Place up to maxBeacons (8)
        for (let i = 0; i < GameConfig.territory.maxBeacons; i++) {
            expect(sys.placeBeacon(30, 30 + i)).toBe(true);
        }
        expect(ws.getBeacons().length).toBe(8);
        expect(ws.getInventory().threads).toBe(500 - 8 * 50); // 100 threads remaining

        // 9th beacon blocked by cap
        expect(sys.placeBeacon(31, 30)).toBe(false);
        expect(scene.game.events.emit).toHaveBeenCalledWith(
            Events.HUD_PROMPT,
            `Maximum ${GameConfig.territory.maxBeacons} Beacons deployed.`
        );

        // D11 Forward Outpost near beacon at (30, 30)
        const beaconWorldX = GameConfig.world.margin + 30 * GameConfig.world.cellSize + GameConfig.world.cellSize / 2;
        const beaconWorldY = GameConfig.world.margin + 30 * GameConfig.world.cellSize + GameConfig.world.cellSize / 2;

        let tracking = 1;
        const player: any = {
            x: beaconWorldX + 20,
            y: beaconWorldY,
            getTrackingArrows: () => tracking,
            restockTrackingArrows: vi.fn((count: number = GameConfig.bow.trackingCharges) => {
                tracking = Math.min(GameConfig.bow.trackingCharges, count);
            })
        };

        const trapInv = TrapInventory.forPlayer('test-player', ws);
        // Spend 2 traps (1 vineSnare, 1 glassSpikes) -> missing 2 traps = 30T
        trapInv.placeTrap('vineSnare', 100, 100);
        trapInv.placeTrap('glassSpikes', 100, 100);

        const interact = sys.resolveForwardOutpostInteract(player, trapInv);
        expect(interact).not.toBeNull();
        expect(interact!.prompt).toContain('[E]');
        expect(interact!.prompt).toContain('Free');

        const threadsBeforeOutpost = ws.getInventory().threads; // 100
        interact!.execute();

        // Tracking Arrows recharged to 3 for FREE; 2 missing traps restocked for 2 * 15 = 30 threads
        expect(tracking).toBe(GameConfig.bow.trackingCharges);
        expect(trapInv.getMissingTrapCount()).toBe(0);
        expect(ws.getInventory().threads).toBe(threadsBeforeOutpost - 30);
        expect(scene.game.events.emit).toHaveBeenCalledWith(
            Events.HUD_PROMPT,
            expect.stringContaining('Tracking Arrows recharged')
        );

        sys.destroy();
    });

    it('D12: caps offline drift at <= 8 unprotected frontier cells after 1000+ hours and never damages Heart-Stone', async () => {
        const storage: Record<string, string> = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => storage[k] ?? null),
            setItem: vi.fn((k: string, v: string) => { storage[k] = v; }),
            removeItem: vi.fn((k: string) => { delete storage[k]; })
        });

        try {
            const ws = new WorldState(42);
            fillEntireGrid(ws, Owner.BLIGHT);
            ws.initializeBaseZone(); // protected base core (48..52)
            ws.purifyArtery(20, 20, 2); // protected purified zone

            // Add 20 unprotected HUMAN frontier cells around (80, 10..29) adjacent to BLIGHT
            for (let c = 10; c < 30; c++) {
                ws.updateCell(80, c, Owner.HUMAN, false);
            }

            // Place a Heart-Beacon protecting (80, 10..13)
            ws.addBeacon(80, 10);

            const host = new HostManager(ws);
            host.saveState();

            // Simulate 1,500 hours offline
            const saved = JSON.parse(storage[GameConfig.save.storageKey]);
            saved.lastSaved = Date.now() - 1500 * 3600 * 1000;
            storage[GameConfig.save.storageKey] = JSON.stringify(saved);

            const restored = new WorldState(42);
            const restoredHost = new HostManager(restored);
            await restoredHost.initialize();

            // Count how many of the unprotected frontier cells flipped to BLIGHT
            let corruptedCount = 0;
            for (let c = 10; c < 30; c++) {
                if (restored.getCell(80, c)?.owner === Owner.BLIGHT) {
                    corruptedCount++;
                }
            }

            expect(corruptedCount).toBe(GameConfig.territory.offlineDriftMaxCells); // 8
            expect(corruptedCount).toBeLessThanOrEqual(8);

            // Protected cells (base, purified zone, beacon radius 3) remain HUMAN
            expect(restored.getCell(50, 50)?.owner).toBe(Owner.HUMAN);
            expect(restored.getCell(20, 20)?.owner).toBe(Owner.HUMAN);
            for (let c = 10; c <= 13; c++) {
                expect(restored.getCell(80, c)?.owner).toBe(Owner.HUMAN);
            }

            // Zero offline Heart-Stone damage
            expect(restored.getHeartStoneHp()).toBe(100);
            expect(restored.getIsHeartStoneFallen()).toBe(false);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('ART-04: grounds animated beacon sprite with origin (0.5, 0.85) and beacon_lit anim when texture exists', () => {
        const ws = new WorldState(42);
        fillEntireGrid(ws, Owner.HUMAN);
        ws.getInventory().threads = 100;
        const { scene } = buildMockScene();
        const beaconPlay = vi.fn();
        scene.textures = { exists: vi.fn((k: string) => k === 'beacon') };
        scene.anims = { exists: vi.fn((k: string) => k === 'beacon_lit') };
        scene.add.sprite = vi.fn(() => ({
            setDepth: vi.fn().mockReturnThis(),
            setOrigin: vi.fn().mockReturnThis(),
            play: beaconPlay,
            destroy: vi.fn()
        }));

        const sys = new TerritorySystem(scene, ws);
        expect(sys.placeBeacon(40, 40)).toBe(true);

        const handle = sys.getBeaconVisuals().get('40_40');
        expect(handle).toBeDefined();
        expect(scene.add.sprite).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'beacon');
        expect((handle!.core as any).setOrigin).toHaveBeenCalledWith(0.5, 0.85);
        expect(beaconPlay).toHaveBeenCalledWith('beacon_lit');
        expect(handle!.ring).toBeUndefined();
    });
});
