import { describe, it, expect, vi } from 'vitest';
import { Events } from '../../config/Events';
import { V3InputController } from '../V3InputController';
import { PlayScene } from '../../scenes/PlayScene';
import { DialogueOverlay } from '../../ui/DialogueOverlay';

function makeKeyboardBus() {
    const handlers = new Map<string, Array<(ev?: any) => void>>();
    return {
        on: vi.fn((event: string, fn: (ev?: any) => void) => {
            const list = handlers.get(event) ?? [];
            list.push(fn);
            handlers.set(event, list);
        }),
        off: vi.fn((event: string, fn: (ev?: any) => void) => {
            const list = handlers.get(event) ?? [];
            handlers.set(event, list.filter((f) => f !== fn));
        }),
        createCursorKeys: vi.fn(() => ({})),
        addKeys: vi.fn(() => ({})),
        emitKey(event: string) {
            for (const fn of handlers.get(event) ?? []) {
                fn({});
            }
        }
    };
}

function makeEventBus() {
    const handlers = new Map<string, Array<(...args: any[]) => void>>();
    return {
        on: vi.fn((ev: string, fn: (...args: any[]) => void) => {
            const list = handlers.get(ev) ?? [];
            list.push(fn);
            handlers.set(ev, list);
        }),
        off: vi.fn(),
        emit: vi.fn((ev: string, ...args: any[]) => {
            for (const fn of handlers.get(ev) ?? []) {
                fn(...args);
            }
        })
    };
}

describe('P0 Regression — Dialogue Close Guard & V3InputController Latch Flush', () => {
    it('flushActionLatches clears queued interact/pause/melee/dash/heal latches immediately', () => {
        const kb = makeKeyboardBus();
        const mockScene: any = {
            scale: { width: 1280, height: 720 },
            cameras: { main: { width: 1280, height: 720, getWorldPoint: () => ({ x: 100, y: 100 }) } },
            input: {
                keyboard: kb,
                mouse: { disableContextMenu: vi.fn() },
                activePointer: { x: 100, y: 100, leftButtonDown: () => false, rightButtonDown: () => false },
                gamepad: { gamepads: [] },
                on: vi.fn(),
                off: vi.fn()
            }
        };

        const controller = new V3InputController(mockScene, false);
        kb.emitKey('keydown-E');
        kb.emitKey('keydown-ESC');
        kb.emitKey('keydown-Q');
        kb.emitKey('keydown-TWO');
        kb.emitKey('keydown-SPACE');
        kb.emitKey('keydown-R');

        controller.flushActionLatches();

        const frame = controller.poll({ x: 100, y: 100 });
        expect(frame.interactPressed).toBe(false);
        expect(frame.pausePressed).toBe(false);
        expect(frame.cycleArrowDelta).toBe(0);
        expect(frame.selectArrowIndex).toBeNull();
        expect(frame.dashPressed).toBe(false);
        expect(frame.healPressed).toBe(false);
    });

    it('closing DialogueOverlay with E or ESC never re-opens Lore Terminal or triggers Pause in PlayScene', () => {
        const kb = makeKeyboardBus();
        const gameEvents = makeEventBus();
        const simTime = { now: 1000 };

        // 1. Build DialogueOverlay sharing the same keyboard + gameEvents bus
        const hudScene: any = {
            time: simTime,
            cameras: { main: { width: 1280, height: 720 } },
            game: { events: gameEvents },
            input: { keyboard: kb },
            add: {
                graphics: vi.fn(() => ({
                    fillStyle: vi.fn().mockReturnThis(),
                    fillRoundedRect: vi.fn().mockReturnThis(),
                    lineStyle: vi.fn().mockReturnThis(),
                    strokeRoundedRect: vi.fn().mockReturnThis()
                })),
                text: vi.fn(() => ({
                    setOrigin: vi.fn().mockReturnThis(),
                    setText: vi.fn().mockReturnThis()
                })),
                rectangle: vi.fn(() => ({
                    setInteractive: vi.fn().mockReturnThis(),
                    on: vi.fn().mockReturnThis()
                })),
                container: vi.fn(() => ({
                    setDepth: vi.fn().mockReturnThis(),
                    setVisible: vi.fn().mockReturnThis(),
                    destroy: vi.fn()
                }))
            }
        };
        const overlay = new DialogueOverlay(hudScene);

        // 2. Wire headless PlayScene with real V3InputController sharing the same keyboard bus
        const play = new PlayScene() as any;
        play.time = simTime;
        play.game = { events: gameEvents };
        play.scale = { width: 1280, height: 720 };
        play.cameras = { main: { width: 1280, height: 720, getWorldPoint: () => ({ x: 100, y: 100 }) } };
        play.input = {
            keyboard: kb,
            mouse: { disableContextMenu: vi.fn() },
            activePointer: { x: 100, y: 100, leftButtonDown: () => false, rightButtonDown: () => false },
            gamepad: { gamepads: [] },
            on: vi.fn(),
            off: vi.fn()
        };
        play.physics = { pause: vi.fn(), resume: vi.fn() };
        play.inputController = new V3InputController(play, false);
        play.saveData = { playTimeMs: 0, threads: 0, relics: [], flags: {} };
        play.enemies = [];
        play.arrows = [];
        play.mortars = [];
        play.hazards = [];
        play.pickups = [];
        play.ambientMotes = [];
        play.player = {
            x: 100,
            y: 100,
            setVelocity: vi.fn(),
            setSparkyOverrideTarget: vi.fn(),
            sparkySprite: { x: 80, y: 90, setPosition: vi.fn() },
            stepPlayer: vi.fn(() => ({
                state: 'idle',
                velocityX: 0,
                velocityY: 0,
                speedRatio01: 0,
                facingX: 0,
                facingY: 1,
                activeArrowType: 'white_root',
                switchedArrow: false,
                bowCharge01: 0,
                bowReleaseProgress01: 0,
                dashProgress01: 0,
                healProgress01: 0,
                startedDash: false,
                startedBowDraw: false,
                emittedArrow: null,
                completedHeal: false,
                triggeredSparkyPulse: false
            })),
            fsm: {
                state: 'idle',
                activeArrowType: 'white_root',
                hp: 100,
                maxHp: 100,
                threadEnergy: 40,
                maxThreadEnergy: 100,
                spoolCharges: 3,
                maxSpoolCharges: 3,
                dashCharges: 2,
                maxDashCharges: 2,
                isSparkyReady: () => false,
                getSparkyCooldown01: () => 0
            }
        };
        play.cameraRig = { update: vi.fn() };
        play.loadedZone = { collisionGrid: [[false]], getRegionAt: () => null, interactables: [], swayingGrass: [], lanternHalos: [] };
        play.aimGuideGraphics = { clear: vi.fn() };
        play.hoverHighlightGraphics = { clear: vi.fn() };
        play.interactPromptContainer = { setVisible: vi.fn(), setPosition: vi.fn() };
        play.interactPromptBg = { clear: vi.fn(), fillStyle: vi.fn(), fillRoundedRect: vi.fn(), lineStyle: vi.fn(), strokeRoundedRect: vi.fn() };
        play.interactPromptText = { setText: vi.fn(), width: 80 };

        const fakeTerminal = {
            def: { id: 'haven_lore_terminal', kind: 'lore_terminal', promptLabel: 'Read Engineer Log', dialoguePages: ['Line 1'] },
            x: 100,
            y: 100,
            used: false
        };
        play.findNearestInteractable = vi.fn(() => fakeTerminal);
        const triggerSpy = vi.fn();
        play.triggerInteractable = triggerSpy;

        // Bind exact same close listener as PlayScene.create()
        gameEvents.on(Events.V3_DIALOGUE_CLOSE, () => {
            play.isDialogueOpen = false;
            play.inputController.flushActionLatches();
            play.dialogueCloseGuardUntilMs = play.time.now + 220;
        });

        // ── Scenario A: Close final dialogue page with E -> MUST NOT re-open terminal! ──
        play.isDialogueOpen = true;
        overlay.open({ speaker: 'OLD ENGINEER', pages: ['Single page test.'] });
        simTime.now = 1200;
        overlay.advance(); // reveal full text
        simTime.now = 1300;
        // Player presses E to close dialogue -> fires BOTH V3InputController and DialogueOverlay listeners!
        kb.emitKey('keydown-E');
        expect(overlay.isOpen()).toBe(false);
        expect(play.isDialogueOpen).toBe(false);

        // Immediately step PlayScene.update() on the next frame -> triggerInteractable MUST NOT be called!
        play.update(1316, 16);
        expect(triggerSpy).not.toHaveBeenCalled();

        // Even another E tap inside the 220ms guard window is safely suppressed
        kb.emitKey('keydown-E');
        play.update(1400, 16);
        expect(triggerSpy).not.toHaveBeenCalled();

        // After the 220ms guard expires, pressing E cleanly interacts again
        kb.emitKey('keydown-E');
        play.update(1600, 16);
        expect(triggerSpy).toHaveBeenCalledTimes(1);

        // ── Scenario B: Close dialogue with ESC -> MUST NOT double-fire Pause menu! ──
        triggerSpy.mockClear();
        simTime.now = 2000;
        play.isDialogueOpen = true;
        play.isPaused = false;
        overlay.open({ speaker: 'OLD ENGINEER', pages: ['Page 1', 'Page 2'] });
        simTime.now = 2200;

        // Player presses ESC -> closes dialogue, MUST NOT pause PlayScene!
        kb.emitKey('keydown-ESC');
        expect(overlay.isOpen()).toBe(false);
        expect(play.isDialogueOpen).toBe(false);

        play.update(2216, 16);
        expect(play.isPaused).toBe(false);
    });

    it('V3-M1E: left-half touch tap (e.g. Heart-Stone at 37.5% screen X) emits worldClickScreenPos instead of being swallowed by virtual move stick', () => {
        const kb = makeKeyboardBus();
        const pointerHandlers = new Map<string, (p: any) => void>();
        const simTime = { now: 3000 };
        const mockScene: any = {
            time: simTime,
            scale: { width: 1280, height: 720 },
            cameras: { main: { width: 1280, height: 720, getWorldPoint: (x: number, y: number) => ({ x, y }) } },
            input: {
                keyboard: kb,
                mouse: { disableContextMenu: vi.fn() },
                activePointer: { x: 480, y: 260, wasTouch: true },
                gamepad: { gamepads: [] },
                on: vi.fn((ev: string, fn: (p: any) => void) => pointerHandlers.set(ev, fn)),
                off: vi.fn()
            }
        };

        const controller = new V3InputController(mockScene, true);
        const onDown = pointerHandlers.get('pointerdown')!;
        const onMove = pointerHandlers.get('pointermove')!;
        const onUp = pointerHandlers.get('pointerup')!;

        // 1. Short tap on left side (x = 480 = 37.5% of 1280px, slight 12px finger wobble, 110ms)
        onDown({ id: 1, x: 480, y: 260, wasTouch: true });
        simTime.now = 3060;
        onMove({ id: 1, x: 488, y: 269, wasTouch: true });
        simTime.now = 3110;
        onUp({ id: 1, x: 488, y: 269, wasTouch: true });

        const tapFrame = controller.poll({ x: 240, y: 780 });
        expect(tapFrame.worldClickScreenPos).toEqual({ x: 488, y: 269 });

        // 2. Actual move-stick drag on left side (drag 56px right) -> moves without emitting worldClick!
        simTime.now = 3200;
        onDown({ id: 2, x: 200, y: 500, wasTouch: true });
        simTime.now = 3300;
        onMove({ id: 2, x: 256, y: 500, wasTouch: true });
        const dragFrame = controller.poll({ x: 240, y: 780 });
        expect(dragFrame.moveX).toBeGreaterThan(0.5);

        simTime.now = 3400;
        onUp({ id: 2, x: 256, y: 500, wasTouch: true });
        const releaseFrame = controller.poll({ x: 240, y: 780 });
        expect(releaseFrame.worldClickScreenPos).toBeNull();
        expect(releaseFrame.dashPressed).toBe(false);
    });

    it('V3-M1E-Flick: triggers 0ms instant roll mid-swipe on pointermove, survives canvas-edge pointercancel, supports left-half sharp flick, and keeps slow bow drag clean', () => {
        const kb = makeKeyboardBus();
        const pointerHandlers = new Map<string, (p: any) => void>();
        const simTime = { now: 5000 };
        const mockScene: any = {
            time: simTime,
            scale: { width: 1280, height: 720 },
            cameras: { main: { width: 1280, height: 720, getWorldPoint: (x: number, y: number) => ({ x, y }) } },
            input: {
                keyboard: kb,
                mouse: { disableContextMenu: vi.fn() },
                activePointer: { x: 900, y: 360, wasTouch: true },
                gamepad: { gamepads: [] },
                on: vi.fn((ev: string, fn: (p: any) => void) => pointerHandlers.set(ev, fn)),
                off: vi.fn()
            }
        };

        const controller = new V3InputController(mockScene, true);
        const onDown = pointerHandlers.get('pointerdown')!;
        const onMove = pointerHandlers.get('pointermove')!;
        const onUp = pointerHandlers.get('pointerup')!;
        const onCancel = pointerHandlers.get('pointercancel')!;

        // 1. Instant mid-swipe velocity flick on right half (60px in 80ms = 0.75 px/ms >= 0.52) -> rolls BEFORE pointerup!
        onDown({ id: 10, x: 800, y: 360, wasTouch: true });
        simTime.now = 5080;
        onMove({ id: 10, x: 848, y: 324, wasTouch: true }); // dx=+48, dy=-36, dist=60

        const midSwipeFrame = controller.poll({ x: 240, y: 780 });
        expect(midSwipeFrame.dashPressed).toBe(true);
        expect(midSwipeFrame.bowHeld).toBe(false);
        expect(midSwipeFrame.rollDir?.x).toBeCloseTo(0.8, 3);
        expect(midSwipeFrame.rollDir?.y).toBeCloseTo(-0.6, 3);

        // Trailing move & lift for consumed pointer must NOT fire bow or click!
        simTime.now = 5140;
        onMove({ id: 10, x: 880, y: 300, wasTouch: true });
        simTime.now = 5160;
        onUp({ id: 10, x: 880, y: 300, wasTouch: true });
        const afterLiftFrame = controller.poll({ x: 240, y: 780 });
        expect(afterLiftFrame.bowReleased).toBe(false);
        expect(afterLiftFrame.worldClickScreenPos).toBeNull();
        expect(afterLiftFrame.dashPressed).toBe(false);

        // 2. Canvas-edge pointercancel with (0, 0) preserves last dragCurrent and still fires release flick!
        simTime.now = 6000;
        onDown({ id: 11, x: 900, y: 360, wasTouch: true });
        simTime.now = 6120;
        onMove({ id: 11, x: 938, y: 360, wasTouch: true }); // dist=38 (< 42 instant, >= 26 release)
        simTime.now = 6160;
        onCancel({ id: 11, x: 0, y: 0, wasTouch: true });
        const cancelFlickFrame = controller.poll({ x: 240, y: 780 });
        expect(cancelFlickFrame.dashPressed).toBe(true);
        expect(cancelFlickFrame.rollDir?.x).toBeCloseTo(1, 3);
        expect(cancelFlickFrame.rollDir?.y).toBeCloseTo(0, 3);

        // 3. Deliberate slow Slingshot Bow hold-drag on right half draws and shoots cleanly without rolling!
        simTime.now = 7000;
        onDown({ id: 12, x: 900, y: 360, wasTouch: true });
        simTime.now = 7160;
        onMove({ id: 12, x: 880, y: 360, wasTouch: true }); // gentle 20px pull
        simTime.now = 7360;
        onMove({ id: 12, x: 836, y: 360, wasTouch: true }); // deliberate 64px pull back -> aims East (+1, 0)
        const bowHoldFrame = controller.poll({ x: 240, y: 780 });
        expect(bowHoldFrame.dashPressed).toBe(false);
        expect(bowHoldFrame.bowHeld).toBe(true);
        expect(bowHoldFrame.aimX).toBeCloseTo(1, 3);

        simTime.now = 7420;
        onUp({ id: 12, x: 836, y: 360, wasTouch: true });
        const bowShotFrame = controller.poll({ x: 240, y: 780 });
        expect(bowShotFrame.dashPressed).toBe(false);
        expect(bowShotFrame.bowReleased).toBe(true);
        expect(bowShotFrame.aimX).toBeCloseTo(1, 3);

        // 4. Left-half quick sharp flick (60px in 100ms = 0.60 px/ms >= 0.35) triggers fallback Roll!
        simTime.now = 8000;
        onDown({ id: 13, x: 200, y: 400, wasTouch: true });
        simTime.now = 8100;
        onUp({ id: 13, x: 200, y: 340, wasTouch: true }); // sharp upward flick
        const leftFlickFrame = controller.poll({ x: 240, y: 780 });
        expect(leftFlickFrame.dashPressed).toBe(true);
        expect(leftFlickFrame.rollDir?.x).toBeCloseTo(0, 3);
        expect(leftFlickFrame.rollDir?.y).toBeCloseTo(-1, 3);
    });
});
