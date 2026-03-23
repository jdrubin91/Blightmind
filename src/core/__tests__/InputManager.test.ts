import { describe, it, expect } from 'vitest';
import { InputManager } from '../InputManager';

describe('InputManager', () => {
    it('should poll correct state based on mocks', () => {
        // Complex mock to satisfy the dependency tree without loading Phaser
        const mockWasd = {
            left: { isDown: true },
            up: { isDown: true },
            attack: { isDown: false },
            stun: { isDown: true },
            interact: { isDown: false },
            map: { isDown: false }
        };

        const mockScene: any = {
            input: {
                keyboard: {
                    createCursorKeys: () => ({}),
                    addKeys: () => mockWasd
                },
                activePointer: { isDown: false },
                gamepad: { gamepads: [] }
            }
        };

        const manager = new InputManager(mockScene);
        const state = manager.poll();

        expect(state.moveX).toBe(-1);
        expect(state.moveY).toBe(-1);
        expect(state.stun).toBe(true);
        expect(state.attack).toBe(false);
    });
});
