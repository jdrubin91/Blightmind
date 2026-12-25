import { describe, it, expect, vi, afterEach } from 'vitest';
import { HudScene } from '../../scenes/HudScene';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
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

        // While Watch is closed -> top-center y = 44 (below duskThreatText), originY = 0
        hud.game.events.emit(Events.HUD_PROMPT, 'Test toast');
        expect(hud.toastText.y).toBe(GameConfig.ui.toastY);
        expect(hud.toastText.originY).toBe(0);

        // Open Watch -> shifts toast to bottom (height - 24 = 696, originY = 1)
        watchActive = true;
        hud.update();
        expect(hud.toastText.y).toBe(696);
        expect(hud.toastText.originY).toBe(1);

        // Close Watch -> restores top-center y = 44, originY = 0
        watchActive = false;
        hud.update();
        expect(hud.toastText.y).toBe(GameConfig.ui.toastY);
        expect(hud.toastText.originY).toBe(0);
    });

    it('M2: suppresses promptText while WeaversWatch or Settings modal is open, persists blightmind_settings, and updates Scarf bar threshold', () => {
        const mockStorage: Record<string, string> = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => mockStorage[k] ?? null),
            setItem: vi.fn((k: string, v: string) => { mockStorage[k] = v; }),
            removeItem: vi.fn((k: string) => { delete mockStorage[k]; }),
            clear: vi.fn(() => { for (const k of Object.keys(mockStorage)) delete mockStorage[k]; })
        });
        try {
            const worldState = new WorldState(42);
            const { hud } = buildHudHarness(worldState);

            let watchActive = false;
            const paused: string[] = [];
            const resumed: string[] = [];
            const kbHandlers = new Map<string, Function>();
            const fillStyleCalls: Array<[number, number]> = [];
            const origGraphics = hud.add.graphics;
            hud.add.graphics = vi.fn(() => {
                const g = origGraphics();
                g.fillStyle = vi.fn((color: number, alpha: number) => {
                    fillStyleCalls.push([color, alpha]);
                    return g;
                });
                g.lineStyle = vi.fn().mockReturnValue(g);
                g.strokeRect = vi.fn().mockReturnValue(g);
                g.strokeCircle = vi.fn().mockReturnValue(g);
                g.fillCircle = vi.fn().mockReturnValue(g);
                g.setDepth = vi.fn().mockReturnValue(g);
                g.setScrollFactor = vi.fn().mockReturnValue(g);
                return g;
            });
            const origText = hud.add.text;
            hud.add.text = vi.fn((x: number, y: number, txt: string) => {
                const t = origText(x, y, txt);
                t.setInteractive = vi.fn().mockReturnValue(t);
                t.on = vi.fn().mockReturnValue(t);
                return t;
            });
            const origRect = hud.add.rectangle;
            hud.add.rectangle = vi.fn(() => {
                const r: any = origRect();
                r.setOrigin = vi.fn().mockReturnValue(r);
                r.setDepth = vi.fn().mockReturnValue(r);
                r.setVisible = vi.fn().mockReturnValue(r);
                return r;
            });
            hud.input = {
                keyboard: {
                    on: vi.fn((ev: string, fn: Function) => kbHandlers.set(ev, fn))
                }
            };
            let playerHp = 100;
            hud.scene = {
                isActive: (key: string) => {
                    if (key === 'WeaversWatch') return watchActive;
                    if (key === 'MainScene') return true;
                    return false;
                },
                pause: vi.fn((k: string) => paused.push(k)),
                resume: vi.fn((k: string) => resumed.push(k)),
                get: (key: string) => key === 'MainScene'
                    ? {
                        scene: { isActive: () => true },
                        player: {
                            getHealth: () => playerHp,
                            getMaxHealth: () => 100,
                            getArrowType: () => 'damage',
                            getTrackingArrows: () => 3
                        }
                    }
                    : null
            };

            hud.create();

            // Contextual prompt shows normally
            hud.game.events.emit(Events.HUD_INTERACT_PROMPT, '[E] Descend into the Artery');
            expect(hud.promptText.visible).toBe(true);

            // Prompt hides while WeaversWatch is open
            watchActive = true;
            hud.update();
            expect(hud.promptText.visible).toBe(false);

            // ESC does NOT open Settings while WeaversWatch is open
            kbHandlers.get('keydown-ESC')?.();
            expect(hud.isSettingsOpen()).toBe(false);

            // Watch closes -> prompt restores on update
            watchActive = false;
            hud.update();
            expect(hud.promptText.visible).toBe(true);

            // ESC opens Settings when Watch is closed -> pauses MainScene & hides promptText
            hud.lastWatchClosedAt = 0;
            kbHandlers.get('keydown-ESC')?.();
            expect(hud.isSettingsOpen()).toBe(true);
            expect(paused).toEqual(['MainScene']);
            expect(hud.promptText.visible).toBe(false);

            // Persist settings changes in localStorage under blightmind_settings
            hud.adjustVolume('masterVolume', -0.2);
            hud.toggleSettingFlag('screenShake');
            hud.toggleSettingFlag('mobileAimSnap');
            const persisted = JSON.parse(mockStorage[GameConfig.ui.settingsStorageKey]);
            expect(persisted.masterVolume).toBe(0.6);
            expect(persisted.screenShake).toBe(false);
            expect(persisted.mobileAimSnap).toBe(false);

            // ESC again closes Settings -> resumes MainScene & restores promptText
            kbHandlers.get('keydown-ESC')?.();
            expect(hud.isSettingsOpen()).toBe(false);
            expect(resumed).toEqual(['MainScene']);
            expect(hud.promptText.visible).toBe(true);

            // Scarf bar switches from crimson (>=35%) to slate ash (<35%)
            fillStyleCalls.length = 0;
            playerHp = 25;
            hud.update();
            expect(fillStyleCalls.some(([color]) => color === GameConfig.ui.scarfLowColor)).toBe(true);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('Phase 7: renders Tutorial banner (desktop vs touch), hides under overlays, supports Skip/Restart & Save & Quit to Title', () => {
        const mockStorage: Record<string, string> = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => mockStorage[k] ?? null),
            setItem: vi.fn((k: string, v: string) => { mockStorage[k] = v; }),
            removeItem: vi.fn((k: string) => { delete mockStorage[k]; }),
            clear: vi.fn(() => { for (const k of Object.keys(mockStorage)) delete mockStorage[k]; })
        });
        try {
            const worldState = new WorldState(42);
            const hostManager = new HostManager(worldState);
            const { hud } = buildHudHarness(worldState);
            const syncSpy = vi.fn();
            const stopped: string[] = [];
            const started: string[] = [];
            let touchEnabled = false;
            let watchActive = false;
            let dungeonActive = false;
            const pausedScenes = new Set<string>();
            const canvas = { style: { cursor: 'none' } };

            hud.registry = {
                get: (k: string) => (k === 'worldState' ? worldState : k === 'hostManager' ? hostManager : null),
                set: vi.fn()
            };
            hud.game.canvas = canvas;
            hud.scene = {
                isActive: (key: string) => {
                    if (key === 'WeaversWatch') return watchActive;
                    if (key === 'DungeonScene') return dungeonActive;
                    if (key === 'MainScene') return true;
                    return false;
                },
                isPaused: (key: string) => pausedScenes.has(key),
                pause: vi.fn((k: string) => pausedScenes.add(k)),
                resume: vi.fn((k: string) => pausedScenes.delete(k)),
                stop: vi.fn((k: string) => stopped.push(k)),
                start: vi.fn((k: string) => started.push(k)),
                get: (key: string) => key === 'MainScene'
                    ? {
                        scene: { isActive: () => true },
                        syncProfileToWorldState: syncSpy,
                        getTouchInput: () => ({ isEnabled: () => touchEnabled })
                    }
                    : key === 'DungeonScene'
                        ? { scene: { isActive: () => dungeonActive } }
                        : null
            };

            hud.create();

            // Desktop tutorial banner appears on TUTORIAL_UPDATED
            hud.game.events.emit(Events.TUTORIAL_UPDATED, {
                active: true,
                stepId: 'move',
                stepIndex: 0,
                totalSteps: 8,
                title: 'MOVE WEAVER',
                desktopText: '(1/8) Move Weaver: [WASD] / Left Stick',
                touchText: '(1/8) Move Weaver: Drag Left Thumb Stick',
                completed: false,
                skipped: false
            });
            expect(hud.tutorialText.visible).toBe(true);
            expect(hud.tutorialText.text).toContain('[WASD]');

            // Touch active switches banner copy
            touchEnabled = true;
            hud.update();
            expect(hud.tutorialText.text).toContain('Left Thumb Stick');

            // Hides when Watch or Dungeon or Settings is open
            watchActive = true;
            hud.update();
            expect(hud.tutorialText.visible).toBe(false);
            watchActive = false;

            dungeonActive = true;
            hud.update();
            expect(hud.tutorialText.visible).toBe(false);
            dungeonActive = false;

            hud.update();
            expect(hud.tutorialText.visible).toBe(true);

            // Toggle Skip / Restart tutorial inside Settings modal
            hud.openSettingsModal();
            expect(canvas.style.cursor).toBe('');
            expect(hud.tutorialText.visible).toBe(false);
            expect(hud.tutorialToggleText.text).toBe('[ SKIP TUTORIAL ]');

            hud.toggleTutorialSetting();
            expect(worldState.getTutorialProgress().skipped).toBe(true);
            expect(hud.tutorialToggleText.text).toBe('[ RESTART TUTORIAL ]');

            hud.toggleTutorialSetting();
            expect(worldState.getTutorialProgress().skipped).toBe(false);
            expect(hud.tutorialToggleText.text).toBe('[ SKIP TUTORIAL ]');

            // Save & Quit to Title persists save, restores cursor, stops active & paused scenes, starts TitleScene
            pausedScenes.add('DungeonScene');
            worldState.getInventory().threads = 123;
            hud.saveAndQuitToTitle();
            expect(syncSpy).toHaveBeenCalledTimes(1);
            expect(hostManager.hasSave()).toBe(true);
            expect(hud.isSettingsOpen()).toBe(false);
            expect(stopped).toEqual(['DungeonScene', 'MainScene', 'HudScene']);
            expect(started).toEqual(['TitleScene']);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('P2-12: shows dismissible portrait rotate tip on 390x844 viewports without blocking gameplay', () => {
        vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844, location: { search: '?touch=1' } });
        try {
            const worldState = new WorldState(42);
            const { hud } = buildHudHarness(worldState);
            hud.scene = { isActive: () => false, isPaused: () => false, get: () => null };
            hud.create();
            hud.update();

            expect(hud.isPortraitTipVisible()).toBe(true);
            expect(hud.portraitTipText.y).toBe(148);
            hud.dismissPortraitTip();
            hud.update();
            expect(hud.isPortraitTipVisible()).toBe(false);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
