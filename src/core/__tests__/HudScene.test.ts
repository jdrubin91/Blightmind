import { describe, it, expect, vi, afterEach } from 'vitest';
import { HudScene } from '../../scenes/HudScene';
import { WorldState } from '../WorldState';
import { Events } from '../../config/Events';
import { DebugFlags } from '../../config/DebugFlags';
import { GameConfig } from '../../config/GameConfig';

function makeMockText(initialText: string = '') {
    const obj: any = {
        text: initialText,
        x: 0,
        y: 0,
        originX: 0,
        originY: 0,
        visible: true,
        alpha: 1,
        depth: 0,
        setOrigin: vi.fn().mockImplementation(function (this: any, ox: number = 0.5, oy?: number) {
            this.originX = ox;
            this.originY = oy ?? ox;
            return this;
        }),
        setPosition: vi.fn().mockImplementation(function (this: any, x: number, y: number) {
            this.x = x;
            this.y = y;
            return this;
        }),
        setDepth: vi.fn().mockImplementation(function (this: any, d: number) { this.depth = d; return this; }),
        setVisible: vi.fn().mockImplementation(function (this: any, v: boolean) { this.visible = v; return this; }),
        setAlpha: vi.fn().mockImplementation(function (this: any, a: number) { this.alpha = a; return this; }),
        setText: vi.fn().mockImplementation(function (this: any, t: string) { this.text = t; return this; }),
        setColor: vi.fn().mockImplementation(function (this: any) { return this; }),
        setScrollFactor: vi.fn().mockImplementation(function (this: any) { return this; }),
        destroy: vi.fn()
    };
    return obj;
}

function buildHudHarness(worldState: WorldState) {
    const gameListeners = new Map<string, Set<Function>>();
    const sceneListeners = new Map<string, Set<Function>>();
    const delayedCalls: Array<{ delay: number; cb: Function; removed: boolean }> = [];

    const hud = new HudScene() as any;
    hud.cameras = {
        main: {
            width: 1280,
            height: 720,
            setZoom: vi.fn()
        }
    };
    hud.registry = {
        get: (key: string) => (key === 'worldState' ? worldState : null)
    };
    hud.game = {
        loop: { actualFps: 60 },
        events: {
            on: vi.fn((event: string, fn: Function) => {
                if (!gameListeners.has(event)) gameListeners.set(event, new Set());
                gameListeners.get(event)!.add(fn);
            }),
            off: vi.fn((event: string, fn: Function) => {
                gameListeners.get(event)?.delete(fn);
            }),
            emit: vi.fn((event: string, ...args: any[]) => {
                gameListeners.get(event)?.forEach(fn => fn(...args));
            })
        }
    };
    hud.events = {
        on: vi.fn((event: string, fn: Function) => {
            if (!sceneListeners.has(event)) sceneListeners.set(event, new Set());
            sceneListeners.get(event)!.add(fn);
        }),
        emit: vi.fn((event: string, ...args: any[]) => {
            sceneListeners.get(event)?.forEach(fn => fn(...args));
        })
    };
    hud.time = {
        delayedCall: vi.fn((delay: number, cb: Function) => {
            const entry = { delay, cb, removed: false };
            delayedCalls.push(entry);
            return {
                remove: vi.fn(() => {
                    entry.removed = true;
                })
            };
        })
    };
    hud.tweens = {
        killTweensOf: vi.fn(),
        add: vi.fn((cfg: any) => {
            cfg.onComplete?.();
        })
    };
    hud.add = {
        existing: vi.fn(),
        text: vi.fn((x: number, y: number, txt: string) => {
            const t = makeMockText(txt);
            t.x = x;
            t.y = y;
            return t;
        }),
        rectangle: vi.fn(() => ({
            setStrokeStyle: vi.fn().mockReturnThis()
        })),
        graphics: vi.fn(() => ({
            clear: vi.fn(),
            fillStyle: vi.fn(),
            fillRect: vi.fn()
        }))
    };

    return { hud, delayedCalls, gameListeners };
}

describe('HudScene Regression Tests (P1-1, P1-2, P1-3)', () => {
    afterEach(() => {
        DebugFlags.setDebugOverride(null);
        DebugFlags.isGodMode = false;
    });

    it('P1-1: mounts Minimap inside HudScene at zoom 1.0 in top-right 1280x720 bounds and refreshes on TERRITORY_UPDATED', () => {
        const worldState = new WorldState(42);
        const { hud } = buildHudHarness(worldState);

        hud.create();

        expect(hud.cameras.main.setZoom).toHaveBeenCalledWith(1);
        const minimap = hud.getMinimap();
        expect(minimap).toBeDefined();

        // Positioned inside 1280x720 top-right corner with 52px half-size (104x104 bordered box)
        expect(minimap!.x).toBeGreaterThan(1000);
        expect(minimap!.x + 52).toBeLessThanOrEqual(1280);
        expect(minimap!.y - 52).toBeGreaterThanOrEqual(0);
        expect(minimap!.y + 52).toBeLessThan(720);

        const updateSpy = vi.spyOn(minimap!, 'updateMap');
        hud.game.events.emit(Events.TERRITORY_UPDATED);
        expect(updateSpy).toHaveBeenCalledTimes(1);

        // Minimap hides when DungeonScene is active and restores when back in MainScene
        hud.scene = {
            get: (key: string) => {
                if (key === 'DungeonScene') return { scene: { isActive: () => true } };
                if (key === 'MainScene') return { scene: { isActive: () => false } };
                return null;
            }
        };
        const visSpy = vi.spyOn(minimap!, 'setVisible');
        hud.update();
        expect(visSpy).toHaveBeenCalledWith(false);
    });

    it('P1-2: clearing contextual HUD_INTERACT_PROMPT never wipes active timed HUD_PROMPT toast', () => {
        const worldState = new WorldState(42);
        const { hud, delayedCalls } = buildHudHarness(worldState);

        hud.create();

        // 1. Emit a timed toast
        hud.game.events.emit(Events.HUD_PROMPT, {
            message: 'The Steady Breath falters here.',
            durationMs: 4000
        });
        expect(hud.toastText.visible).toBe(true);
        expect(hud.toastText.text).toBe('The Steady Breath falters here.');

        // 2. MainScene clears interaction prompt when player walks away from an interactable
        hud.game.events.emit(Events.HUD_INTERACT_PROMPT, '[E] Descend into the Artery');
        expect(hud.promptText.visible).toBe(true);
        hud.game.events.emit(Events.HUD_INTERACT_PROMPT, '');
        expect(hud.promptText.visible).toBe(false);

        // Active timed toast MUST remain visible!
        expect(hud.toastText.visible).toBe(true);
        expect(hud.toastText.text).toBe('The Steady Breath falters here.');

        // 3. Toast fades/hides only when its timer fires
        expect(delayedCalls.length).toBe(1);
        expect(delayedCalls[0].delay).toBe(4000);
        delayedCalls[0].cb();
        expect(hud.toastText.visible).toBe(false);
    });

    it('P1-3: debug POS accounts for world margin so spawn center [2080, 2080] displays [50:50]', () => {
        DebugFlags.setDebugOverride(true);
        const worldState = new WorldState(42);
        const { hud } = buildHudHarness(worldState);

        hud.create();

        const spawnCenter = GameConfig.world.margin + GameConfig.world.baseCenterCell * GameConfig.world.cellSize; // 2080
        hud.scene = {
            get: (key: string) => {
                if (key === 'MainScene') {
                    return {
                        scene: { isActive: () => true },
                        player: { x: spawnCenter, y: spawnCenter }
                    };
                }
                return null;
            }
        };

        hud.update();

        expect(hud.debugText.text).toContain('POS: [50:50]');
        expect(hud.debugText.text).not.toContain('[52:52]');
    });

    it('D15 & D11 & D13: renders Echo-Mind adaptation chip, Sparky 300px tracking ping, and Dusk Threat countdown', () => {
        const worldState = new WorldState(42);
        const { hud } = buildHudHarness(worldState);
        hud.scene = { get: () => null };
        hud.create();

        // Unadapted initially -> chip hidden
        hud.update();
        expect(hud.echoMindText.visible).toBe(false);

        // Record dominant PIERCE damage (28% resistance >= 10% threshold)
        worldState.recordDamage('pierce', 28);
        worldState.recordDamage('blunt', 25);
        worldState.recordDamage('slash', 25);
        worldState.recordDamage('fire', 22);
        hud.update();
        expect(hud.echoMindText.visible).toBe(true);
        expect(hud.echoMindText.text).toBe('ECHO-MIND: ADAPTING TO PIERCE (28%)');

        // D11: Sparky 300px pulse indicator
        hud.game.events.emit(Events.TAGGED_ENEMY_PULSE, { active: true, count: 2, nearestDist: 180 });
        expect(hud.trackingPulseText.visible).toBe(true);
        expect(hud.trackingPulseText.text).toContain('TAGGED PREY (2)');
        expect(hud.trackingPulseText.text).toContain('180px');

        hud.game.events.emit(Events.TAGGED_ENEMY_PULSE, { active: false, count: 0, nearestDist: null });
        expect(hud.trackingPulseText.visible).toBe(false);

        // D13: Dusk Threat pending -> active countdown
        hud.game.events.emit(Events.BLIGHT_NIGHT_WARNING, { pending: true, active: false, remainingMs: 0 });
        expect(hud.duskThreatText.visible).toBe(true);
        expect(hud.duskThreatText.text).toContain('RETURN TO HOLLOW HAVEN');

        hud.game.events.emit(Events.BLIGHT_NIGHT_WARNING, { pending: false, active: true, remainingMs: 240_000 });
        expect(hud.duskThreatText.text).toContain('4m 00s');
    });

    it('P2-9: shifts HUD_PROMPT toast clear of WeaversWatch header while Watch is active and restores afterward', () => {
        const worldState = new WorldState(42);
        const { hud } = buildHudHarness(worldState);
        let watchActive = false;
        hud.scene = {
            isActive: (key: string) => key === 'WeaversWatch' && watchActive,
            get: () => null
        };
        hud.create();

        // While Watch is closed -> top-center y = 36, originY = 0
        hud.game.events.emit(Events.HUD_PROMPT, 'Test toast');
        expect(hud.toastText.y).toBe(36);
        expect(hud.toastText.originY).toBe(0);

        // Open Watch -> shifts toast to bottom (height - 24 = 696, originY = 1)
        watchActive = true;
        hud.update();
        expect(hud.toastText.y).toBe(696);
        expect(hud.toastText.originY).toBe(1);

        // Close Watch -> restores top-center y = 36, originY = 0
        watchActive = false;
        hud.update();
        expect(hud.toastText.y).toBe(36);
        expect(hud.toastText.originY).toBe(0);
    });
});
