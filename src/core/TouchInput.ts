import Phaser from 'phaser';
import { InputState } from '../types';

/**
 * TouchInput — Dual Virtual Joystick Input Source (Mobile/Touch)
 *
 * Left virtual joystick: Movement (moveX, moveY)
 * Right virtual joystick: Independent Aiming (aimX, aimY) + Arrow Fire
 */
export class TouchInput {
    private scene: Phaser.Scene;
    private moveJoystick: { x: number; y: number; active: boolean } = { x: 0, y: 0, active: false };
    private aimJoystick: { x: number; y: number; active: boolean } = { x: 0, y: 0, active: false };
    
    // Key flags mapped from virtual buttons
    private isDodgePressed: boolean = false;
    private isInteractPressed: boolean = false;
    private isWatchPressed: boolean = false;
    private isPlaceTrapPressed: boolean = false;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        this.setupTouchControls();
    }

    private setupTouchControls() {
        console.log('[TouchInput] Configuring virtual joysticks & mobile touch boundaries...');
        // For the prototype, we log setup and hook standard pointer events.
        // In native Capacitor builds, these render virtual analog overlays.
        this.scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            if (pointer.x < this.scene.scale.width / 2) {
                this.moveJoystick.active = true;
                this.moveJoystick.x = pointer.x;
                this.moveJoystick.y = pointer.y;
            } else {
                this.aimJoystick.active = true;
                this.aimJoystick.x = pointer.x;
                this.aimJoystick.y = pointer.y;
            }
        });

        this.scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
            if (pointer.x < this.scene.scale.width / 2) {
                this.moveJoystick.active = false;
            } else {
                this.aimJoystick.active = false;
            }
        });
    }

    /**
     * Poll virtual controls and merge into shared InputState.
     */
    public poll(state: InputState): InputState {
        if (this.moveJoystick.active && this.scene.input.activePointer.isDown) {
            const pointer = this.scene.input.activePointer;
            if (pointer.x < this.scene.scale.width / 2) {
                const dx = pointer.x - this.moveJoystick.x;
                const dy = pointer.y - this.moveJoystick.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                if (len > 10) {
                    state.moveX = dx / len;
                    state.moveY = dy / len;
                }
            }
        }

        if (this.aimJoystick.active && this.scene.input.activePointer.isDown) {
            const pointer = this.scene.input.activePointer;
            if (pointer.x >= this.scene.scale.width / 2) {
                const dx = pointer.x - this.aimJoystick.x;
                const dy = pointer.y - this.aimJoystick.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                if (len > 10) {
                    state.aimX = dx / len;
                    state.aimY = dy / len;
                    state.drawHeld = true;
                }
            }
        } else if (state.drawHeld && !this.aimJoystick.active) {
            // Released right stick: release bow string (fire)
            state.drawHeld = false;
            state.drawRelease = true;
        }

        // Merge button presses
        if (this.isDodgePressed) {
            state.dodge = true;
            this.isDodgePressed = false;
        }
        if (this.isInteractPressed) {
            state.interact = true;
            this.isInteractPressed = false;
        }
        if (this.isWatchPressed) {
            state.watch = true;
            this.isWatchPressed = false;
        }
        if (this.isPlaceTrapPressed) {
            state.placeTrap = true;
            this.isPlaceTrapPressed = false;
        }

        return state;
    }

    // Helper APIs to trigger virtual clicks from UI overlays
    public triggerVirtualDodge() { this.isDodgePressed = true; }
    public triggerVirtualInteract() { this.isInteractPressed = true; }
    public triggerVirtualWatch() { this.isWatchPressed = true; }
    public triggerVirtualPlaceTrap() { this.isPlaceTrapPressed = true; }
}
