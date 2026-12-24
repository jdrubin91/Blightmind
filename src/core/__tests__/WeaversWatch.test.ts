import { describe, expect, it, vi, beforeEach } from 'vitest';
import { WeaversWatch } from '../../ui/WeaversWatch';
import { WorldState } from '../WorldState';
import { TrapInventory } from '../../traps/TrapInventory';
import { Events } from '../../config/Events';

describe('WeaversWatch', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    function buildScene(worldState: WorldState = new WorldState()) {
        const scene = new WeaversWatch() as any;
        const listeners = new Map<string, Function>();
        const gameEmit = vi.fn();
        scene.registry = { get: vi.fn(() => worldState) };
        scene.scale = { width: 800, height: 600 };
        scene.game = { events: { emit: gameEmit } };

        const createdTextMap = new Map<string, any>();
        const mockText = (x: number, y: number, txt: string) => {
            const obj: any = {
                x,
                y,
                originX: 0,
                originY: 0,
                _text: txt,
                handlers: new Map<string, Function>(),
                setOrigin: vi.fn(function (this: any, ox: number = 0.5, oy?: number) {
                    this.originX = ox;
                    this.originY = oy ?? ox;
                    return this;
                }),
                setScrollFactor: vi.fn().mockReturnValue(null as any),
                setInteractive: vi.fn().mockReturnValue(null as any),
                setVisible: vi.fn().mockReturnValue(null as any),
                setColor: vi.fn().mockReturnValue(null as any),
                setDepth: vi.fn().mockReturnValue(null as any),
                setText: vi.fn(function (this: any, next: string) { this._text = next; return this; }),
                on: vi.fn(function (this: any, ev: string, fn: Function) { this.handlers.set(ev, fn); return this; }),
            };
            for (const key of Object.keys(obj)) {
                if (key !== 'on' && key !== 'setText' && key !== 'setOrigin' && typeof obj[key]?.mockReturnValue === 'function') {
                    obj[key].mockReturnValue(obj);
                }
            }
            createdTextMap.set(txt, obj);
            return obj;
        };

        const fillCircleCalls: Array<{ x: number; y: number; r: number }> = [];
        scene.add = {
            rectangle: vi.fn(() => ({
                setScrollFactor: vi.fn().mockReturnThis(),
                setOrigin: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setFillStyle: vi.fn().mockReturnThis(),
                setStrokeStyle: vi.fn().mockReturnThis()
            })),
            text: vi.fn((x: number, y: number, txt: string) => mockText(x, y, Array.isArray(txt) ? txt.join('\n') : txt)),
            graphics: vi.fn(() => ({
                setScrollFactor: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                lineStyle: vi.fn(),
                strokeRect: vi.fn(),
                fillStyle: vi.fn(),
                fillRect: vi.fn(),
                fillCircle: vi.fn((x: number, y: number, r: number) => fillCircleCalls.push({ x, y, r })),
                clear: vi.fn()
            }))
        };
        scene.input = {
            keyboard: {
                on: vi.fn((ev: string, fn: Function) => listeners.set(ev, fn))
            }
        };
        scene.cameras = {
            main: { flash: vi.fn() }
        };
        scene.scene = { stop: vi.fn() };
        return { scene, worldState, createdTextMap, fillCircleCalls, gameEmit, listeners };
    }

    it('renders panel scaffolding with trap and sparky data', () => {
        const { scene } = buildScene();
        scene.init({
            spiderBot: {
                isDetached: false,
                upgrades: { legServos: 1, capacitorTweak: 2, deepScan: true },
                getCooldownRemainingMs: () => 0
            }
        });

        scene.create();

        expect(scene.add.text).toHaveBeenCalled();
        expect(scene.input.keyboard.on).toHaveBeenCalledWith('keydown-ESC', expect.any(Function));
    });

    it('Phase 4.5: renders Map Table blurred heat zones at real taggedLocations cells (not hashed IDs)', () => {
        const ws = new WorldState(7);
        ws.tagEnemy('enemy_real_1', 25, 40);
        ws.tagEnemy('enemy_no_coords'); // no r/c -> never rendered at random hashed coords

        const { scene, fillCircleCalls } = buildScene(ws);
        scene.init({
            spiderBot: {
                isDetached: false,
                upgrades: { legServos: 0, capacitorTweak: 0, deepScan: false },
                getCooldownRemainingMs: () => 0
            }
        });
        scene.create();
        scene.setActiveTab(2); // [3] MAP TABLE
        fillCircleCalls.length = 0;

        scene.update(1000);

        // At 800x600: mapX = 56, mapY = 154, cellSize = 3 -> [25, 40] maps to x = 56 + 40*3 + 1.5 = 177.5, y = 154 + 25*3 + 1.5 = 230.5
        expect(fillCircleCalls.length).toBe(3); // 3 layered blur circles for the 1 real-cell tagged enemy
        expect(fillCircleCalls.every(c => c.x === 177.5 && c.y === 230.5)).toBe(true);
    });

    it('M2 5-Tab Navigation: switches across all 5 tabs via clicks, 1-5 keys, and LEFT/RIGHT arrows with non-overlapping tab bar', () => {
        const { scene, listeners } = buildScene();
        scene.scale = { width: 1280, height: 720 };
        scene.init({
            spiderBot: {
                isDetached: false,
                upgrades: { legServos: 0, capacitorTweak: 0, deepScan: false },
                getCooldownRemainingMs: () => 0
            }
        });
        scene.create();

        expect(scene.getTabCount()).toBe(5);
        expect(scene.getActiveTab()).toBe(0);

        // Verify 5 tab buttons are strictly horizontal and non-overlapping
        const tabs = scene.getTabButtons();
        expect(tabs.length).toBe(5);
        for (let i = 1; i < tabs.length; i++) {
            expect(tabs[i].x).toBeGreaterThan(tabs[i - 1].x + 140);
            expect(tabs[i].y).toBe(tabs[i - 1].y);
        }

        // Switch via 1-5 hotkeys
        listeners.get('keydown-FOUR')?.();
        expect(scene.getActiveTab()).toBe(3);
        listeners.get('keydown-TWO')?.();
        expect(scene.getActiveTab()).toBe(1);

        // Switch via LEFT/RIGHT with wrap-around
        listeners.get('keydown-LEFT')?.();
        expect(scene.getActiveTab()).toBe(0);
        listeners.get('keydown-LEFT')?.();
        expect(scene.getActiveTab()).toBe(4);
        listeners.get('keydown-RIGHT')?.();
        expect(scene.getActiveTab()).toBe(0);

        // Switch via tab click
        tabs[2].handlers.get('pointerdown')?.();
        expect(scene.getActiveTab()).toBe(2);
    });

    it('Phase 4.4 & D14 & D15: toggles autoLootFilter, mends Scarf at Heart-Stone, and shows Echo-Mind adaptation', () => {
        const ws = new WorldState(7);
        ws.getInventory().threads = 100;
        ws.recordDamage('pierce', 80);
        ws.recordDamage('slash', 20);
        const prof = ws.getPlayerProfile();
        prof.maxScarf = 100;
        prof.currentMaxScarf = 60;
        prof.scarf = 60;
        ws.setPlayerProfile(prof);

        const { scene, createdTextMap, gameEmit } = buildScene(ws);
        scene.init({
            nearHeartStone: true,
            spiderBot: {
                isDetached: false,
                upgrades: { legServos: 0, capacitorTweak: 0, deepScan: false },
                getCooldownRemainingMs: () => 0
            }
        });
        scene.create();

        // D15 Echo-Mind readout + counters
        expect(createdTextMap.has('ECHO-MIND: ADAPTING TO PIERCE (35%)')).toBe(true);

        // Phase 4.4 Auto-loot filter toggle for Scrap
        const scrapBtn = createdTextMap.get('[ON ] Scrap');
        expect(scrapBtn).toBeDefined();
        scrapBtn.handlers.get('pointerdown')();
        expect(ws.getAutoLootFilter().scrap).toBe(false);

        // D14 Heart-Stone Scarf Mending inside Watch
        const mended = scene.tryMendScarfFromWatch();
        expect(mended).toBe(true);
        expect(ws.getPlayerProfile().currentMaxScarf).toBe(80);
        expect(ws.getInventory().threads).toBe(60);
        expect(gameEmit).toHaveBeenCalledWith(Events.SCARF_MENDED, { currentMaxScarf: 80, scarf: 80 });
    });

    it('P2-9: avoids overlaps on [ X ] vs HudScene THREADS, Capacitor Tweak vs Lv 0/3, and header vs toast at 1280x720 and 800x600', () => {
        for (const viewport of [{ width: 1280, height: 720 }, { width: 800, height: 600 }]) {
            const { scene, createdTextMap } = buildScene();
            scene.scale = viewport;
            scene.init({
                spiderBot: {
                    isDetached: false,
                    upgrades: { legServos: 0, capacitorTweak: 0, deepScan: false },
                    getCooldownRemainingMs: () => 0
                }
            });
            scene.create();

            // 1. [ X ] close button clears HudScene top-right THREADS: readout (width - 150 .. width - 20, y = 20..46)
            const closeBtn = createdTextMap.get('[ X ]');
            expect(closeBtn).toBeDefined();
            expect(closeBtn.originX).toBe(1);
            const overlapsThreads =
                closeBtn.x > viewport.width - 150 &&
                closeBtn.y < 52;
            expect(overlapsThreads).toBe(false);

            // 2. [ Capacitor Tweak +1 — 150 threads ] button (~320px wide) clears right-aligned Lv 0/3 column
            const capBtn = createdTextMap.get('[ Capacitor Tweak +1 — 150 threads ]');
            const capStatus = createdTextMap.get('Lv 0/3');
            expect(capBtn).toBeDefined();
            expect(capStatus).toBeDefined();
            expect(capStatus.originX).toBe(1);
            const approxBtnRight = capBtn.x + 320;
            const approxStatusLeft = capStatus.x - 56;
            expect(approxStatusLeft).toBeGreaterThan(approxBtnRight + 20);

            // 3. On 1280x720, WEAVER'S WATCH header sits below HudScene top-center toast band (y = 36..64)
            const header = createdTextMap.get("WEAVER'S WATCH");
            expect(header).toBeDefined();
            if (viewport.height >= 720) {
                expect(header.y).toBeGreaterThanOrEqual(80);
            }
        }
    });
});
