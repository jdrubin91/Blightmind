import Phaser from 'phaser';
import { InputState } from '../types';
import { TouchInput } from './TouchInput';

/**
 * InputManager (Unified Control Layer)
 * 
 * Maps Keyboard, Gamepad (Steam Deck/desktop controllers), and a future
 * TouchInput source into a shared `InputState` consumed by Player and other
 * entities.
 * 
 * V1.2 Changes:
 *  - Removed `stun` binding (Panic Stun is now a passive SpiderBot mechanic).
 *  - Added `dodge` (Shift / Gamepad RB).
 *  - Replaced `attack` with `drawHeld` / `drawRelease` for bow charge mechanic.
 *  - Added `watch` (Tab / Gamepad Select) to open the Weaver's Watch UI.
 *  - Added `aimX` / `aimY` for twin-stick aiming (mouse world position or right stick).
 */
export class InputManager {
    private scene: Phaser.Scene;
    private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
    private wasd: { [key: string]: Phaser.Input.Keyboard.Key } | null = null;
    private touchInput: TouchInput | null = null;

    /** Tracks the previous frame's non-touch draw key state to detect release edge. */
    private wasNonTouchDrawHeld: boolean = false;

    /** Last known movement direction — used as aim fallback when no aim source is active. */
    private lastMoveX: number = 0;
    private lastMoveY: number = 1; // Default facing south

    private wheelSwitched: boolean = false;
    private queuedSelectTrap: 1 | 2 | 3 | null = null;
    private queuedPlaceTrap: boolean = false;
    private queuedDodge: boolean = false;
    private queuedInteract: boolean = false;
    private queuedWatch: boolean = false;
    private queuedMap: boolean = false;
    private queuedSwitchArrow: boolean = false;
    private wasPadPlaceTrapDown: boolean = false;
    private wasPadDodgeDown: boolean = false;
    private wasPadInteractDown: boolean = false;
    private wasPadSwitchArrowDown: boolean = false;
    private wasPadWatchDown: boolean = false;
    private wasPadMapDown: boolean = false;
    private lastPolledFrame: number = -1;
    private cachedState: InputState | null = null;
    private keyHandlers: Array<{ event: string; handler: (event?: KeyboardEvent) => void }> = [];
    private wheelHandler: (() => void) | null = null;

    constructor(scene: Phaser.Scene, touchInput?: TouchInput) {
        this.scene = scene;
        this.touchInput = touchInput ?? null;
        this.setupKeyboard();
    }

    private setupKeyboard() {
        if (!this.scene.input.keyboard) return;
        this.cursors = this.scene.input.keyboard.createCursorKeys();
        this.wasd = this.scene.input.keyboard.addKeys({
            up:          Phaser.Input.Keyboard.KeyCodes.W,
            down:        Phaser.Input.Keyboard.KeyCodes.S,
            left:        Phaser.Input.Keyboard.KeyCodes.A,
            right:       Phaser.Input.Keyboard.KeyCodes.D,
            draw:        Phaser.Input.Keyboard.KeyCodes.F,   // Hold to charge, release to fire
            dodge:       Phaser.Input.Keyboard.KeyCodes.SPACE,
            interact:    Phaser.Input.Keyboard.KeyCodes.E,
            watch:       Phaser.Input.Keyboard.KeyCodes.TAB,
            map:         Phaser.Input.Keyboard.KeyCodes.M,
            switchArrow: Phaser.Input.Keyboard.KeyCodes.Q,
            trap1:       Phaser.Input.Keyboard.KeyCodes.ONE,
            trap2:       Phaser.Input.Keyboard.KeyCodes.TWO,
            trap3:       Phaser.Input.Keyboard.KeyCodes.THREE,
            placeTrap:   Phaser.Input.Keyboard.KeyCodes.T
        }) as any;

        // Latch single-tap edge-triggered keys so sub-frame taps (keydown+keyup before poll) are never dropped
        if (typeof (this.scene.input.keyboard as any).on === 'function') {
            const bindLatch = (event: string, onTrigger: () => void) => {
                const handler = (ev?: KeyboardEvent) => {
                    if (ev?.repeat) return;
                    onTrigger();
                };
                this.keyHandlers.push({ event, handler });
                this.scene.input.keyboard!.on(event, handler);
            };

            bindLatch('keydown-ONE', () => { this.queuedSelectTrap = 1; });
            bindLatch('keydown-TWO', () => { this.queuedSelectTrap = 2; });
            bindLatch('keydown-THREE', () => { this.queuedSelectTrap = 3; });
            bindLatch('keydown-T', () => { this.queuedPlaceTrap = true; });
            bindLatch('keydown-E', () => { this.queuedInteract = true; });
            bindLatch('keydown-SPACE', () => { this.queuedDodge = true; });
            bindLatch('keydown-Q', () => { this.queuedSwitchArrow = true; });
            bindLatch('keydown-TAB', () => { this.queuedWatch = true; });
            bindLatch('keydown-M', () => { this.queuedMap = true; });
        }

        if (this.scene.input && typeof (this.scene.input as any).on === 'function') {
            this.wheelHandler = () => {
                this.wheelSwitched = true;
            };
            this.scene.input.on('wheel', this.wheelHandler);
        }
    }

    public getTouchInput(): TouchInput | null {
        return this.touchInput;
    }

    public destroy(): void {
        this.touchInput?.destroy();
        if (this.scene.input?.keyboard && typeof (this.scene.input.keyboard as any).off === 'function') {
            for (const { event, handler } of this.keyHandlers) {
                this.scene.input.keyboard.off(event, handler);
            }
        }
        this.keyHandlers = [];

        if (this.wheelHandler && this.scene.input && typeof (this.scene.input as any).off === 'function') {
            this.scene.input.off('wheel', this.wheelHandler);
        }
        this.wheelHandler = null;

        this.queuedSelectTrap = null;
        this.queuedPlaceTrap = false;
        this.queuedDodge = false;
        this.queuedInteract = false;
        this.queuedWatch = false;
        this.queuedMap = false;
        this.queuedSwitchArrow = false;
        this.wheelSwitched = false;
    }

    public poll(playerPos?: { x: number; y: number }): InputState {
        const currentFrame = (this.scene.game?.loop as any)?.frame;
        if (currentFrame !== undefined && currentFrame >= 0 && currentFrame === this.lastPolledFrame && this.cachedState) {
            return { ...this.cachedState };
        }

        const state: InputState = {
            moveX:       0,
            moveY:       0,
            aimX:        0,
            aimY:        0,
            drawHeld:    false,
            drawRelease: false,
            dodge:       false,
            interact:    false,
            watch:       false,
            map:         false,
            switchArrow: false,
            selectTrap:  null,
            placeTrap:   false
        };

        let nonTouchDrawHeld = false;

        // 1. Keyboard Polling
        if (this.wasd) {
            if (this.wasd.left?.isDown || this.cursors?.left?.isDown)       state.moveX = -1;
            else if (this.wasd.right?.isDown || this.cursors?.right?.isDown) state.moveX = 1;

            if (this.wasd.up?.isDown || this.cursors?.up?.isDown)           state.moveY = -1;
            else if (this.wasd.down?.isDown || this.cursors?.down?.isDown)   state.moveY = 1;

            // Bow draw: held vs released (via F key or left mouse button; skipped when active touch pointers own sticks or pointer is touch)
            const touchOwnsPointer = Boolean(this.touchInput?.isEnabled() && this.touchInput?.hasActivePointers());
            const pointer = this.scene.input.activePointer;
            const pointerIsTouch = Boolean((pointer as any)?.wasTouch || (pointer as any)?.pointerType === 'touch');
            const pointerDown = !touchOwnsPointer && !pointerIsTouch && (pointer?.leftButtonDown ? pointer.leftButtonDown() : (pointer?.isDown ?? false));
            const drawIsDown = (this.wasd.draw?.isDown ?? false) || pointerDown;
            nonTouchDrawHeld = nonTouchDrawHeld || drawIsDown;
            state.drawHeld   = drawIsDown;

            // Single-frame actions (edge-triggered + sub-frame keydown latches)
            state.dodge       = Boolean(this.wasd.dodge && Phaser.Input.Keyboard.JustDown(this.wasd.dodge)) || this.queuedDodge;
            state.interact    = Boolean(this.wasd.interact && Phaser.Input.Keyboard.JustDown(this.wasd.interact)) || this.queuedInteract;
            state.watch       = Boolean(this.wasd.watch && Phaser.Input.Keyboard.JustDown(this.wasd.watch)) || this.queuedWatch;
            state.map         = Boolean(this.wasd.map && Phaser.Input.Keyboard.JustDown(this.wasd.map)) || this.queuedMap;
            state.switchArrow = Boolean(this.wasd.switchArrow && Phaser.Input.Keyboard.JustDown(this.wasd.switchArrow)) || this.queuedSwitchArrow || this.wheelSwitched;
            this.queuedDodge = false;
            this.queuedInteract = false;
            this.queuedWatch = false;
            this.queuedMap = false;
            this.queuedSwitchArrow = false;
            this.wheelSwitched = false;

            const trap1Down = Boolean(this.wasd.trap1 && Phaser.Input.Keyboard.JustDown(this.wasd.trap1));
            const trap2Down = Boolean(this.wasd.trap2 && Phaser.Input.Keyboard.JustDown(this.wasd.trap2));
            const trap3Down = Boolean(this.wasd.trap3 && Phaser.Input.Keyboard.JustDown(this.wasd.trap3));
            if (trap1Down || this.queuedSelectTrap === 1) state.selectTrap = 1;
            else if (trap2Down || this.queuedSelectTrap === 2) state.selectTrap = 2;
            else if (trap3Down || this.queuedSelectTrap === 3) state.selectTrap = 3;
            this.queuedSelectTrap = null;

            const placeTrapDown = Boolean(this.wasd.placeTrap && Phaser.Input.Keyboard.JustDown(this.wasd.placeTrap));
            if (placeTrapDown || this.queuedPlaceTrap) {
                state.placeTrap = true;
            }
            this.queuedPlaceTrap = false;

            // Mouse Aim: compute aim vector from pointer world position using explicit player world coordinates
            if (!touchOwnsPointer && !pointerIsTouch && this.scene.input?.activePointer && this.scene.cameras?.main) {
                const activePtr = this.scene.input.activePointer;
                const cam = this.scene.cameras.main;
                const worldPoint = cam.getWorldPoint(activePtr.x, activePtr.y);
                const origin = playerPos ?? (this.scene as any)?.player;
                if (origin && typeof origin.x === 'number' && typeof origin.y === 'number') {
                    const dx = worldPoint.x - origin.x;
                    const dy = worldPoint.y - origin.y;
                    const len = Math.sqrt(dx * dx + dy * dy);
                    if (len > 1) {
                        state.aimX = dx / len;
                        state.aimY = dy / len;
                    }
                }
            }
        }

        // 2. Gamepad API Polling (Steam Deck / controllers) with rising-edge latches
        const gamepads = this.scene.input.gamepad ? this.scene.input.gamepad.gamepads : [];
        if (gamepads.length > 0) {
            const pad = gamepads[0];

            if (pad.leftStick.x !== 0 || pad.leftStick.y !== 0) {
                state.moveX = pad.leftStick.x;
                state.moveY = pad.leftStick.y;
            }

            // A button: bow draw hold
            const padDrawDown = pad.buttons[0]?.pressed ?? false;
            nonTouchDrawHeld = nonTouchDrawHeld || padDrawDown;
            state.drawHeld   = state.drawHeld || padDrawDown;

            // Right stick aim (overrides mouse aim when active)
            const rsX = pad.rightStick.x;
            const rsY = pad.rightStick.y;
            const rsLen = Math.sqrt(rsX * rsX + rsY * rsY);
            if (rsLen > 0.15) {  // Deadzone
                state.aimX = rsX / rsLen;
                state.aimY = rsY / rsLen;
            }

            // RB (button index 5): dodge (rising edge)
            const padDodgeDown = pad.buttons[5]?.pressed ?? false;
            if (padDodgeDown && !this.wasPadDodgeDown) state.dodge = true;
            this.wasPadDodgeDown = padDodgeDown;

            // B button (index 1): interact (rising edge)
            const padInteractDown = pad.buttons[1]?.pressed ?? false;
            if (padInteractDown && !this.wasPadInteractDown) state.interact = true;
            this.wasPadInteractDown = padInteractDown;

            // X button (index 2): place selected trap (rising-edge triggered)
            const padPlaceTrapDown = pad.buttons[2]?.pressed ?? false;
            if (padPlaceTrapDown && !this.wasPadPlaceTrapDown) {
                state.placeTrap = true;
            }
            this.wasPadPlaceTrapDown = padPlaceTrapDown;

            // Y button (index 3): switch arrow (rising edge)
            const padSwitchArrowDown = pad.buttons[3]?.pressed ?? false;
            if (padSwitchArrowDown && !this.wasPadSwitchArrowDown) state.switchArrow = true;
            this.wasPadSwitchArrowDown = padSwitchArrowDown;

            // D-Pad for quick trap selection (14: Left, 13: Down, 15: Right)
            if (pad.buttons[14]?.pressed) state.selectTrap = 1;
            else if (pad.buttons[13]?.pressed) state.selectTrap = 2;
            else if (pad.buttons[15]?.pressed) state.selectTrap = 3;

            // Select / Back (button 8): Weaver's Watch (rising edge)
            const padWatchDown = pad.buttons[8]?.pressed ?? false;
            if (padWatchDown && !this.wasPadWatchDown) state.watch = true;
            this.wasPadWatchDown = padWatchDown;

            // Start / Menu (button 9): map (rising edge)
            const padMapDown = pad.buttons[9]?.pressed ?? false;
            if (padMapDown && !this.wasPadMapDown) state.map = true;
            this.wasPadMapDown = padMapDown;
        }

        // 3. Touch Input Polling (virtual joysticks)
        if (this.touchInput) {
            this.touchInput.poll(state);
        }

        // Reconcile bow draw & release across keyboard/mouse, gamepad, and touch
        // so touch hold never leaks a false drawRelease frame and deadzone cancel stays cancelled.
        state.drawHeld = state.drawHeld || nonTouchDrawHeld;
        if (state.drawHeld) {
            state.drawRelease = false;
        } else if (this.wasNonTouchDrawHeld && !nonTouchDrawHeld) {
            state.drawRelease = true;
        }

        // Track last movement direction for aim fallback
        if (state.moveX !== 0 || state.moveY !== 0) {
            this.lastMoveX = state.moveX;
            this.lastMoveY = state.moveY;
        }

        // Aim fallback: if no aim source provided aim, use last movement direction
        if (state.aimX === 0 && state.aimY === 0) {
            state.aimX = this.lastMoveX;
            state.aimY = this.lastMoveY;
        }

        // Persist non-touch draw state for release-edge detection next frame
        this.wasNonTouchDrawHeld = nonTouchDrawHeld;

        if (currentFrame !== undefined && currentFrame >= 0) {
            this.lastPolledFrame = currentFrame;
            this.cachedState = { ...state };
        }

        return state;
    }
}

