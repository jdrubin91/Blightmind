import Phaser from 'phaser';
import { InputState } from '../types';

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
 */
export class InputManager {
    private scene: Phaser.Scene;
    private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
    private wasd: { [key: string]: Phaser.Input.Keyboard.Key } | null = null;

    /** Tracks the previous frame's draw key state to detect release edge. */
    private wasDrawHeld: boolean = false;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        this.setupKeyboard();
    }

    private setupKeyboard() {
        if (!this.scene.input.keyboard) return;
        this.cursors = this.scene.input.keyboard.createCursorKeys();
        this.wasd = this.scene.input.keyboard.addKeys({
            up:       Phaser.Input.Keyboard.KeyCodes.W,
            down:     Phaser.Input.Keyboard.KeyCodes.S,
            left:     Phaser.Input.Keyboard.KeyCodes.A,
            right:    Phaser.Input.Keyboard.KeyCodes.D,
            draw:     Phaser.Input.Keyboard.KeyCodes.F,   // Hold to charge, release to fire
            dodge:    Phaser.Input.Keyboard.KeyCodes.SHIFT,
            interact: Phaser.Input.Keyboard.KeyCodes.E,
            watch:    Phaser.Input.Keyboard.KeyCodes.TAB,
            map:      Phaser.Input.Keyboard.KeyCodes.M
        }) as any;
    }

    public poll(): InputState {
        const state: InputState = {
            moveX:       0,
            moveY:       0,
            drawHeld:    false,
            drawRelease: false,
            dodge:       false,
            interact:    false,
            watch:       false,
            map:         false
        };

        // 1. Keyboard Polling
        if (this.wasd) {
            if (this.wasd.left?.isDown)     state.moveX = -1;
            else if (this.wasd.right?.isDown) state.moveX = 1;

            if (this.wasd.up?.isDown)       state.moveY = -1;
            else if (this.wasd.down?.isDown)  state.moveY = 1;

            // Bow draw: held vs released
            const drawIsDown = this.wasd.draw?.isDown || this.scene.input.activePointer.isDown;
            state.drawHeld    = drawIsDown;
            state.drawRelease = !drawIsDown && this.wasDrawHeld;

            // Single-frame actions
            state.dodge    = Phaser.Input.Keyboard.JustDown(this.wasd.dodge);
            state.interact = this.wasd.interact?.isDown;
            state.watch    = Phaser.Input.Keyboard.JustDown(this.wasd.watch);
            state.map      = this.wasd.map?.isDown;
        }

        // 2. Gamepad API Polling (Steam Deck / controllers)
        const gamepads = this.scene.input.gamepad ? this.scene.input.gamepad.gamepads : [];
        if (gamepads.length > 0) {
            const pad = gamepads[0];

            if (pad.leftStick.x !== 0 || pad.leftStick.y !== 0) {
                state.moveX = pad.leftStick.x;
                state.moveY = pad.leftStick.y;
            }

            // A button: bow draw hold
            const padDrawDown = pad.buttons[0]?.pressed ?? false;
            state.drawHeld    = state.drawHeld || padDrawDown;
            state.drawRelease = state.drawRelease || (!padDrawDown && this.wasDrawHeld);

            // RB (button index 5): dodge
            if (pad.buttons[5]?.pressed) state.dodge = true;

            // B button: interact
            if (pad.buttons[1]?.pressed) state.interact = true;

            // Select / Back (button 8): Weaver's Watch
            if (pad.buttons[8]?.pressed) state.watch = true;

            // Start / Menu (button 9): map
            if (pad.buttons[9]?.pressed) state.map = true;
        }

        // Persist draw state for release-edge detection next frame
        this.wasDrawHeld = state.drawHeld;

        return state;
    }
}
