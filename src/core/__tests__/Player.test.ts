import { describe, it, expect, vi } from 'vitest';
import { Player } from '../../entities/Player';

describe('Player Regression Tests', () => {
    const mockCombatEngine: any = { applyVelocity: vi.fn() };
    const mockInputManager: any = { poll: () => ({ moveX: 0, moveY: 0, attack: false, stun: false }) };
    const mockScene: any = {
        add: { existing: vi.fn(), graphics: () => ({ setDepth: vi.fn(), clear: vi.fn(), lineStyle: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), strokePath: vi.fn(), setVisible: vi.fn(), fillStyle: vi.fn(), fillRect: vi.fn(), strokeRect: vi.fn(), strokeCircle: vi.fn(), fillCircle() {} }), rectangle: (x: number, y: number, w: number, h: number) => ({ x, y, width: w, height: h, setVisible: vi.fn(), setPosition: vi.fn(), body: { setAllowGravity: vi.fn(), setEnable: vi.fn() } }) },
        physics: { add: { existing: (obj: any) => { if (!obj.body) obj.body = { setAllowGravity: vi.fn(), setEnable: vi.fn() }; } } },
        events: { emit: vi.fn() },
        cameras: { main: { shake: vi.fn() } },
        time: { delayedCall: vi.fn() }
    };

    it('BUG FIX: should only emit player_death once even if takeDamage is called multiple times', () => {
        const player = new Player(mockScene, 100, 100, mockCombatEngine, mockInputManager);
        
        // Fatal damage
        player.takeDamage(200);
        player.takeDamage(200); // Trigger again
        
        const deathEmissions = mockScene.events.emit.mock.calls.filter(call => call[0] === 'player_death');
        expect(deathEmissions.length).toBe(1);
    });

    it('should restore state on recoverFragment', () => {
        const player = new Player(mockScene, 100, 100, mockCombatEngine, mockInputManager);
        player.takeDamage(200);
        expect(player.getHealth()).toBe(0);
        
        player.recoverFragment();
        expect(player.getHealth()).toBe(player.getMaxHealth());
        expect(player.active).toBe(true);
        expect(player.visible).toBe(true);
    });
});
