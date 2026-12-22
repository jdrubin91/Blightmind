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
        const mockText = (txt: string) => {
            const obj: any = {
                _text: txt,
                handlers: new Map<string, Function>(),
                setOrigin: vi.fn().mockReturnValue(null as any),
                setScrollFactor: vi.fn().mockReturnValue(null as any),
                setInteractive: vi.fn().mockReturnValue(null as any),
                setVisible: vi.fn().mockReturnValue(null as any),
                setColor: vi.fn().mockReturnValue(null as any),
                setDepth: vi.fn().mockReturnValue(null as any),
                setText: vi.fn(function (this: any, next: string) { this._text = next; return this; }),
                on: vi.fn(function (this: any, ev: string, fn: Function) { this.handlers.set(ev, fn); return this; }),
            };
            for (const key of Object.keys(obj)) {
                if (key !== 'on' && key !== 'setText' && typeof obj[key]?.mockReturnValue === 'function') {
                    obj[key].mockReturnValue(obj);
                }
            }
            createdTextMap.set(txt, obj);
            return obj;
        };

        const fillCircleCalls: Array<{ x: number; y: number; r: number }> = [];
        scene.add = {
            rectangle: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis() })),
            text: vi.fn((_x: number, _y: number, txt: string) => mockText(Array.isArray(txt) ? txt.join('\n') : txt)),
            graphics: vi.fn(() => ({
                setScrollFactor: vi.fn().mockReturnThis(),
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
        return { scene, worldState, createdTextMap, fillCircleCalls, gameEmit };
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
        fillCircleCalls.length = 0;

        scene.update(1000);

        // mapX = 516, mapY = 104, cellSize = 2 -> [25, 40] maps to x = 516 + 40*2 + 1 = 597, y = 104 + 25*2 + 1 = 155
        expect(fillCircleCalls.length).toBe(3); // 3 layered blur circles for the 1 real-cell tagged enemy
        expect(fillCircleCalls.every(c => c.x === 597 && c.y === 155)).toBe(true);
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
});
