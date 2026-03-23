import Phaser from 'phaser';
import { InputState } from '../types';

/**
 * InputManager (Unified Control Layer)
 * 
 * Maps Gamepad API (Steam Deck/Mobile controllers) and WASD Keys 
 * into a shared InputState that the Player component can consume.
 */
export class InputManager {
    private scene: Phaser.Scene;
    private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
    private wasd: { [key: string]: Phaser.Input.Keyboard.Key } | null = null;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        this.setupKeyboard();
    }

    private setupKeyboard() {
        if (!this.scene.input.keyboard) return;
        this.cursors = this.scene.input.keyboard.createCursorKeys();
        this.wasd = this.scene.input.keyboard.addKeys({
            up: Phaser.Input.Keyboard.KeyCodes.W,
            down: Phaser.Input.Keyboard.KeyCodes.S,
            left: Phaser.Input.Keyboard.KeyCodes.A,
            right: Phaser.Input.Keyboard.KeyCodes.D,
            attack: Phaser.Input.Keyboard.KeyCodes.F,
            stun: Phaser.Input.Keyboard.KeyCodes.SPACE,
            interact: Phaser.Input.Keyboard.KeyCodes.E,
            map: Phaser.Input.Keyboard.KeyCodes.M
        }) as any;
    }

    public poll(): InputState {
        const state: InputState = {
            moveX: 0,
            moveY: 0,
            attack: false,
            stun: false,
            interact: false,
            map: false
        };

        // 1. Keyboard & Mouse Polling
        if (this.wasd) {
            if (this.wasd.left?.isDown) state.moveX = -1;
            else if (this.wasd.right?.isDown) state.moveX = 1;
            
            if (this.wasd.up?.isDown) state.moveY = -1;
            else if (this.wasd.down?.isDown) state.moveY = 1;

            if (this.wasd.attack?.isDown || this.scene.input.activePointer.isDown) state.attack = true;
            if (this.wasd.stun?.isDown) state.stun = true;
            if (this.wasd.interact?.isDown) state.interact = true;
            if (this.wasd.map?.isDown) state.map = true;
        }

        // 2. Gamepad API Polling (Steam Deck Support)
        const gamepads = this.scene.input.gamepad ? this.scene.input.gamepad.gamepads : [];
        if (gamepads.length > 0) {
            const pad = gamepads[0];
            if (pad.leftStick.x !== 0 || pad.leftStick.y !== 0) {
                state.moveX = pad.leftStick.x;
                state.moveY = pad.leftStick.y;
            }
            if (pad.buttons[0].pressed) state.attack = true; // 'A' button
            if (pad.buttons[2].pressed) state.stun = true;   // 'X' button
            if (pad.buttons[1].pressed) state.interact = true; // 'B' button
            if (pad.buttons[8].pressed) state.map = true; // 'Menu/Map' button
        }

        return state;
    }
}
