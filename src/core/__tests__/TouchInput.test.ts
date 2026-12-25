import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    TouchInput,
    isTouchCapabilityDetected,
    isCompactPortraitViewport,
    getRightArcButtons
} from '../TouchInput';
import { InputState } from '../../types';
import { saveGameSettings } from '../GameSettings';
import { GameConfig } from '../../config/GameConfig';

function emptyState(): InputState {
    return {
        moveX: 0,
        moveY: 0,
        aimX: 0,
        aimY: 0,
        drawHeld: false,
        drawRelease: false,
        dodge: false,
        interact: false,
        watch: false,
        map: false,
        switchArrow: false,
        selectTrap: null,
        placeTrap: false
    };
}

function makeMockScene(width = 1280, height = 720, registrySettings?: any) {
    const inputHandlers = new Map<string, Function>();
    const reg = new Map<string, any>();
    if (registrySettings) reg.set('settings', registrySettings);

    const scene: any = {
        scale: { width, height },
        cameras: { main: { width, height } },
        registry: {
            get: (k: string) => reg.get(k),
            set: (k: string, v: any) => reg.set(k, v)
        },
        input: {
            on: vi.fn((ev: string, fn: Function) => inputHandlers.set(ev, fn)),
            off: vi.fn((ev: string) => inputHandlers.delete(ev))
        }
    };
    return { scene, inputHandlers };
}

describe('TouchInput (D8 / D23 Twin-Stick)', () => {
    let mockStorage: Record<string, string> = {};

    beforeEach(() => {
        mockStorage = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => mockStorage[k] ?? null),
            setItem: vi.fn((k: string, v: string) => { mockStorage[k] = v; }),
            removeItem: vi.fn((k: string) => { delete mockStorage[k]; }),
            clear: vi.fn(() => { mockStorage = {}; })
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('detects touch capability from ?touch=1 query or compact < 900px viewport', () => {
        expect(isTouchCapabilityDetected('?touch=1', 1280)).toBe(true);
        expect(isTouchCapabilityDetected('?touch=0', 1280)).toBe(false);
        expect(isTouchCapabilityDetected('', 844)).toBe(true);
        expect(isTouchCapabilityDetected('', 1280)).toBe(false);
    });

    it('tracks independent multi-pointer left move and right drag-to-aim/charge with release-to-fire latch', () => {
        const { scene, inputHandlers } = makeMockScene(1280, 720, { mobileAimSnap: false });
        const touch = new TouchInput(scene, true);

        // Pointer 1 down on left half (move stick origin 200, 500)
        inputHandlers.get('pointerdown')?.({ id: 1, x: 200, y: 500 });
        // Pointer 2 down on right half (aim stick origin 1000, 500)
        inputHandlers.get('pointerdown')?.({ id: 2, x: 1000, y: 500 });

        // Drag both sticks independently
        inputHandlers.get('pointermove')?.({ id: 1, x: 254, y: 500 }); // +54px right
        inputHandlers.get('pointermove')?.({ id: 2, x: 1000, y: 450 }); // -50px up (north)

        const heldState = touch.poll(emptyState());
        expect(heldState.moveX).toBeCloseTo(1, 2);
        expect(heldState.moveY).toBeCloseTo(0, 2);
        expect(heldState.aimX).toBeCloseTo(0, 2);
        expect(heldState.aimY).toBeCloseTo(-1, 2);
        expect(heldState.drawHeld).toBe(true);
        expect(heldState.drawRelease).toBe(false);

        // Release right pointer outside deadzone -> latches drawRelease on next poll while left pointer still moves!
        inputHandlers.get('pointerup')?.({ id: 2, x: 1000, y: 450 });
        const releaseState = touch.poll(emptyState());
        expect(releaseState.drawHeld).toBe(false);
        expect(releaseState.drawRelease).toBe(true);
        expect(releaseState.aimY).toBeCloseTo(-1, 2);
        expect(releaseState.moveX).toBeCloseTo(1, 2);

        // Subsequent poll clears release latch
        const afterState = touch.poll(emptyState());
        expect(afterState.drawRelease).toBe(false);
    });

    it('cancels bow charge cleanly when dragged back inside or released within center deadzone', () => {
        const { scene, inputHandlers } = makeMockScene(1280, 720, { mobileAimSnap: false });
        const touch = new TouchInput(scene, true);

        inputHandlers.get('pointerdown')?.({ id: 7, x: 1000, y: 400 });
        inputHandlers.get('pointermove')?.({ id: 7, x: 1040, y: 400 });
        expect(touch.poll(emptyState()).drawHeld).toBe(true);

        // Drag back inside center deadzone (<= 14px) and release -> cancelled, never fires!
        inputHandlers.get('pointermove')?.({ id: 7, x: 1005, y: 403 });
        expect(touch.poll(emptyState()).drawHeld).toBe(false);

        inputHandlers.get('pointerup')?.({ id: 7, x: 1005, y: 403 });
        const stateAfterCancel = touch.poll(emptyState());
        expect(stateAfterCancel.drawHeld).toBe(false);
        expect(stateAfterCancel.drawRelease).toBe(false);
    });

    it('triggers right-arc action buttons (dodge, interact, trap, arrowToggle) without claiming aim stick', () => {
        const { scene, inputHandlers } = makeMockScene(1280, 720);
        const touch = new TouchInput(scene, true);
        const buttons = getRightArcButtons(1280, 720);

        for (const btn of buttons) {
            inputHandlers.get('pointerdown')?.({ id: 10, x: btn.x, y: btn.y });
            inputHandlers.get('pointerup')?.({ id: 10, x: btn.x, y: btn.y });
        }

        const state = touch.poll(emptyState());
        expect(state.dodge).toBe(true);
        expect(state.interact).toBe(true);
        expect(state.placeTrap).toBe(true);
        expect(state.switchArrow).toBe(true);
        expect(state.drawHeld).toBe(false);
    });

    it('supports mobileAimSnap toggle from Settings toward nearby enemy within aim cone', () => {
        const { scene, inputHandlers } = makeMockScene(1280, 720);
        scene.player = { x: 100, y: 100 };
        // Enemy slightly below East (at ~10 degrees)
        scene.enemies = {
            getChildren: () => [{ active: true, x: 300, y: 135 }]
        };
        saveGameSettings({ mobileAimSnap: true }, scene.registry);

        const touch = new TouchInput(scene, true);
        inputHandlers.get('pointerdown')?.({ id: 3, x: 1000, y: 400 });
        inputHandlers.get('pointermove')?.({ id: 3, x: 1050, y: 400 }); // Drag pure East

        const snappedState = touch.poll(emptyState());
        const expectedLen = Math.hypot(200, 35);
        expect(snappedState.aimX).toBeCloseTo(200 / expectedLen, 2);
        expect(snappedState.aimY).toBeCloseTo(35 / expectedLen, 2);

        // Disable mobileAimSnap -> raw pure East vector (1, 0)
        saveGameSettings({ mobileAimSnap: false }, scene.registry);
        const rawState = touch.poll(emptyState());
        expect(rawState.aimX).toBeCloseTo(1, 3);
        expect(rawState.aimY).toBeCloseTo(0, 3);
    });

    it('P1-Touch: allocates extra Phaser pointers via addPointer so simultaneous multi-touch twin-stick works', () => {
        const { scene } = makeMockScene(1280, 720);
        scene.input.manager = { pointers: [{}, {}] }; // default 2 pointers
        scene.input.addPointer = vi.fn();

        new TouchInput(scene, true);
        expect(scene.input.addPointer).toHaveBeenCalledWith(2);
    });

    it('P2-12: scales right-arc buttons and stick metrics cleanly on compact 390x844 portrait viewports', () => {
        expect(isCompactPortraitViewport(390, 844)).toBe(true);
        expect(isCompactPortraitViewport(1280, 720)).toBe(false);
        expect(isCompactPortraitViewport(844, 390)).toBe(false);

        const compactButtons = getRightArcButtons(1280, 720, true);
        const normalButtons = getRightArcButtons(1280, 720, false);
        expect(compactButtons[0].radius).toBe(Math.round(GameConfig.touch.buttonRadiusPx * GameConfig.touch.compactPortraitScale));
        expect(compactButtons[0].radius).toBeGreaterThan(normalButtons[0].radius);

        // Verify zero pairwise overlap and safe 1280x720 containment
        for (let i = 0; i < compactButtons.length; i++) {
            const b = compactButtons[i];
            expect(b.x - b.radius).toBeGreaterThanOrEqual(0);
            expect(b.x + b.radius).toBeLessThanOrEqual(1280);
            expect(b.y - b.radius).toBeGreaterThanOrEqual(0);
            expect(b.y + b.radius).toBeLessThanOrEqual(720);
            for (let j = i + 1; j < compactButtons.length; j++) {
                const other = compactButtons[j];
                const dist = Math.hypot(b.x - other.x, b.y - other.y);
                expect(dist).toBeGreaterThanOrEqual(b.radius + other.radius);
            }
        }

        // Stub 390x844 portrait window and verify TouchInput snapshot + button tap
        vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844, location: { search: '?touch=1' } });
        const { scene, inputHandlers } = makeMockScene(1280, 720);
        const touch = new TouchInput(scene);
        const snap = touch.getOverlaySnapshot();
        expect(snap.enabled).toBe(true);
        expect(snap.compactPortrait).toBe(true);
        expect(snap.stickMaxRadius).toBeGreaterThan(GameConfig.touch.stickMaxRadiusPx);

        // Tap edge of enlarged TRAP button (outside normal 26px radius, inside 43px compact radius)
        const trapBtn = snap.buttons.find(b => b.id === 'trap')!;
        inputHandlers.get('pointerdown')?.({ id: 5, x: trapBtn.x + 36, y: trapBtn.y });
        inputHandlers.get('pointerup')?.({ id: 5, x: trapBtn.x + 36, y: trapBtn.y });
        expect(touch.poll(emptyState()).placeTrap).toBe(true);
    });
});
