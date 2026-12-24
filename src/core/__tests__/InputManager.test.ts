import { describe, it, expect, vi } from 'vitest';
import { InputManager } from '../InputManager';
import { TouchInput } from '../TouchInput';

/**
 * InputManager Tests (V1.2)
 * 
 * Validates that all new action mappings produce the correct InputState.
 * Phaser dependencies are mocked via vi.fn().
 * 
 * Covered:
 *  - WASD movement
 *  - drawHeld (bow charged)
 *  - drawRelease (bow fires on key-up)
 *  - dodge (single-frame Shift press)
 *  - watch (single-frame Tab press)
 *  - interact, map
 *  - stun is NOT present (Panic Stun is passive — no key binding)
 */

function buildMockScene(overrides: Partial<ReturnType<typeof defaultMockWasd>> = {}) {
    const mockWasd = { ...defaultMockWasd(), ...overrides };

    return {
        wasd: mockWasd,
        scene: {
            input: {
                keyboard: {
                    createCursorKeys: () => ({}),
                    addKeys: () => mockWasd
                },
                activePointer: { isDown: false, leftButtonDown: () => false },
                gamepad: { gamepads: [] },
                on: vi.fn()
            }
        } as any
    };
}

function defaultMockWasd() {
    return {
        left:        { isDown: false },
        right:       { isDown: false },
        up:          { isDown: false },
        down:        { isDown: false },
        draw:        { isDown: false },
        dodge:       { isDown: false },
        interact:    { isDown: false },
        watch:       { isDown: false },
        map:         { isDown: false },
        switchArrow: { isDown: false },
        trap1:       { isDown: false },
        trap2:       { isDown: false },
        trap3:       { isDown: false },
        placeTrap:   { isDown: false }
    };
}

// Phaser.Input.Keyboard.JustDown requires a stateful key object.
// We mock it globally so InputManager can call it without a real Phaser instance.
vi.mock('phaser', () => ({
    default: {
        Physics: { Arcade: { Sprite: class {} } },
        Input: {
            Keyboard: {
                KeyCodes: {
                    W: 87, S: 83, A: 65, D: 68,
                    F: 70, SHIFT: 16, E: 69, TAB: 9, M: 77,
                    Q: 81, T: 84, ONE: 49, TWO: 50, THREE: 51, SPACE: 32
                },
                // JustDown returns true if the key's isDown flag is set (simplified for tests)
                JustDown: (key: any) => key?.isDown ?? false
            }
        }
    }
}));

describe('InputManager (V1.2)', () => {
    it('reports correct movement from WASD', () => {
        const { scene } = buildMockScene({ left: { isDown: true }, up: { isDown: true } });
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.moveX).toBe(-1);
        expect(state.moveY).toBe(-1);
    });

    it('reports drawHeld=true while F key is held', () => {
        const { scene } = buildMockScene({ draw: { isDown: true } });
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.drawHeld).toBe(true);
        expect(state.drawRelease).toBe(false);
    });

    it('reports drawRelease=true on the frame the draw key is released', () => {
        const { scene, wasd } = buildMockScene({ draw: { isDown: true } });
        const manager = new InputManager(scene);

        // Frame 1: key held
        manager.poll();

        // Frame 2: key released
        wasd.draw.isDown = false;
        const state = manager.poll();

        expect(state.drawHeld).toBe(false);
        expect(state.drawRelease).toBe(true); // release edge detected
    });

    it('reports dodge=true when Shift is pressed', () => {
        const { scene } = buildMockScene({ dodge: { isDown: true } });
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.dodge).toBe(true);
    });

    it('reports watch=true when Tab is pressed', () => {
        const { scene } = buildMockScene({ watch: { isDown: true } });
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.watch).toBe(true);
    });

    it('does NOT have a stun binding (Panic Stun is passive)', () => {
        const { scene } = buildMockScene();
        const manager = new InputManager(scene);
        const state = manager.poll();

        // The InputState type no longer has a `stun` field
        expect((state as any).stun).toBeUndefined();
    });

    it('defaults all actions to false/zero when no input is active', () => {
        const { scene } = buildMockScene();
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.moveX).toBe(0);
        expect(state.moveY).toBe(0);
        expect(state.drawHeld).toBe(false);
        expect(state.drawRelease).toBe(false);
        expect(state.dodge).toBe(false);
        expect(state.interact).toBe(false);
        expect(state.watch).toBe(false);
        expect(state.map).toBe(false);
        expect(state.switchArrow).toBe(false);
        expect(state.selectTrap).toBeNull();
    });

    it('reports interact=true when E is pressed', () => {
        const { scene } = buildMockScene({ interact: { isDown: true } });
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.interact).toBe(true);
    });

    it('reports switchArrow=true when Q is pressed', () => {
        const { scene } = buildMockScene({ switchArrow: { isDown: true } });
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.switchArrow).toBe(true);
    });

    it('reports selectTrap correctly when numeric trap keys are pressed', () => {
        const { scene: s1 } = buildMockScene({ trap1: { isDown: true } });
        expect(new InputManager(s1).poll().selectTrap).toBe(1);

        const { scene: s2 } = buildMockScene({ trap2: { isDown: true } });
        expect(new InputManager(s2).poll().selectTrap).toBe(2);

        const { scene: s3 } = buildMockScene({ trap3: { isDown: true } });
        expect(new InputManager(s3).poll().selectTrap).toBe(3);
    });

    it('reports drawHeld=true when left mouse button is pressed', () => {
        const { scene } = buildMockScene();
        scene.input.activePointer.leftButtonDown = () => true;
        const manager = new InputManager(scene);
        const state = manager.poll();

        expect(state.drawHeld).toBe(true);
    });

    it('P0-2: reports placeTrap=true when T key is pressed and latches sub-frame taps without dropping', () => {
        const handlers: Record<string, () => void> = {};
        const { scene } = buildMockScene();
        scene.input.keyboard.on = vi.fn((event: string, cb: () => void) => {
            handlers[event] = cb;
        });

        const manager = new InputManager(scene);

        // Simulate sub-frame tap of 2 and T (keydown+keyup before poll, so isDown is false)
        handlers['keydown-TWO']?.();
        handlers['keydown-T']?.();

        const firstPoll = manager.poll();
        expect(firstPoll.selectTrap).toBe(2);
        expect(firstPoll.placeTrap).toBe(true);

        // Next frame: latched flags are cleared (no double-fire)
        const secondPoll = manager.poll();
        expect(secondPoll.selectTrap).toBeNull();
        expect(secondPoll.placeTrap).toBe(false);
    });

    it('P0-2: triggers placeTrap on Gamepad X rising edge without repeating while held', () => {
        const { scene } = buildMockScene();
        const pad = {
            leftStick: { x: 0, y: 0 },
            rightStick: { x: 0, y: 0 },
            buttons: Array.from({ length: 16 }, () => ({ pressed: false }))
        };
        scene.input.gamepad.gamepads = [pad];

        const manager = new InputManager(scene);
        pad.buttons[2].pressed = true;

        expect(manager.poll().placeTrap).toBe(true);
        // Holding X on frame 2 does not spam traps
        expect(manager.poll().placeTrap).toBe(false);

        // Release and press again -> triggers once more
        pad.buttons[2].pressed = false;
        expect(manager.poll().placeTrap).toBe(false);
        pad.buttons[2].pressed = true;
        expect(manager.poll().placeTrap).toBe(true);
    });

    it('P2-7: latches sub-frame taps for E, SPACE, Q, TAB, and M without dropping and clears next frame', () => {
        const handlers: Record<string, (ev?: Partial<KeyboardEvent>) => void> = {};
        const { scene } = buildMockScene();
        scene.input.keyboard.on = vi.fn((event: string, cb: (ev?: Partial<KeyboardEvent>) => void) => {
            handlers[event] = cb;
        });

        const manager = new InputManager(scene);

        // Simulate sub-frame keydown+keyup before poll() runs (all wasd.*.isDown remain false)
        handlers['keydown-E']?.({});
        handlers['keydown-SPACE']?.({});
        handlers['keydown-Q']?.({});
        handlers['keydown-TAB']?.({});
        handlers['keydown-M']?.({});

        const firstPoll = manager.poll();
        expect(firstPoll.interact).toBe(true);
        expect(firstPoll.dodge).toBe(true);
        expect(firstPoll.switchArrow).toBe(true);
        expect(firstPoll.watch).toBe(true);
        expect(firstPoll.map).toBe(true);

        // Next frame: all latched flags are consumed and cleared
        const secondPoll = manager.poll();
        expect(secondPoll.interact).toBe(false);
        expect(secondPoll.dodge).toBe(false);
        expect(secondPoll.switchArrow).toBe(false);
        expect(secondPoll.watch).toBe(false);
        expect(secondPoll.map).toBe(false);

        // OS key-repeat events do not re-trigger single-tap latches
        handlers['keydown-E']?.({ repeat: true });
        handlers['keydown-SPACE']?.({ repeat: true });
        handlers['keydown-Q']?.({ repeat: true });
        handlers['keydown-TAB']?.({ repeat: true });
        handlers['keydown-M']?.({ repeat: true });

        const repeatPoll = manager.poll();
        expect(repeatPoll.interact).toBe(false);
        expect(repeatPoll.dodge).toBe(false);
        expect(repeatPoll.switchArrow).toBe(false);
        expect(repeatPoll.watch).toBe(false);
        expect(repeatPoll.map).toBe(false);
    });

    it('P2-7: cleans up all keyboard and wheel listeners on destroy()', () => {
        const { scene } = buildMockScene();
        const kbOn = vi.fn();
        const kbOff = vi.fn();
        const inputOff = vi.fn();
        scene.input.keyboard.on = kbOn;
        scene.input.keyboard.off = kbOff;
        scene.input.off = inputOff;

        const manager = new InputManager(scene);
        expect(kbOn).toHaveBeenCalledTimes(9); // ONE, TWO, THREE, T, E, SPACE, Q, TAB, M

        manager.destroy();

        expect(kbOff).toHaveBeenCalledTimes(9);
        for (const [event, handler] of kbOn.mock.calls) {
            expect(kbOff).toHaveBeenCalledWith(event, handler);
        }
        expect(inputOff).toHaveBeenCalledWith('wheel', expect.any(Function));
    });

    it('P0-Touch: holding TouchInput right stick across 3 consecutive InputManager.poll() frames keeps drawHeld=true, drawRelease=false and fires once on release', () => {
        const inputListeners = new Map<string, Function>();
        const { scene } = buildMockScene();
        scene.scale = { width: 1280, height: 720 };
        scene.cameras = { main: { width: 1280, height: 720, getWorldPoint: () => ({ x: 0, y: 0 }) } };
        scene.input.on = vi.fn((ev: string, fn: Function) => inputListeners.set(ev, fn));
        scene.input.off = vi.fn();
        scene.input.addPointer = vi.fn();
        scene.input.activePointer = { isDown: true, wasTouch: true, leftButtonDown: () => true, x: 1050, y: 500 };

        const touch = new TouchInput(scene, true);
        const manager = new InputManager(scene, touch);

        // Press and drag right touch stick outside deadzone
        inputListeners.get('pointerdown')?.({ id: 2, x: 1000, y: 500, pointerType: 'touch' });
        inputListeners.get('pointermove')?.({ id: 2, x: 1050, y: 500, pointerType: 'touch' });

        for (let frame = 0; frame < 3; frame++) {
            const state = manager.poll();
            expect(state.drawHeld).toBe(true);
            expect(state.drawRelease).toBe(false);
        }

        // Release outside deadzone -> drawRelease fires cleanly once
        scene.input.activePointer.isDown = false;
        inputListeners.get('pointerup')?.({ id: 2, x: 1050, y: 500, pointerType: 'touch' });
        const releaseState = manager.poll();
        expect(releaseState.drawHeld).toBe(false);
        expect(releaseState.drawRelease).toBe(true);

        // Dragging back into center deadzone cancels without firing
        scene.input.activePointer.isDown = true;
        inputListeners.get('pointerdown')?.({ id: 3, x: 1000, y: 500, pointerType: 'touch' });
        inputListeners.get('pointermove')?.({ id: 3, x: 1050, y: 500, pointerType: 'touch' });
        expect(manager.poll()).toMatchObject({ drawHeld: true, drawRelease: false });

        inputListeners.get('pointermove')?.({ id: 3, x: 1004, y: 502, pointerType: 'touch' });
        expect(manager.poll()).toMatchObject({ drawHeld: false, drawRelease: false });

        scene.input.activePointer.isDown = false;
        inputListeners.get('pointerup')?.({ id: 3, x: 1004, y: 502, pointerType: 'touch' });
        expect(manager.poll()).toMatchObject({ drawHeld: false, drawRelease: false });
    });
});
