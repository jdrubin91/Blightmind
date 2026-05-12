import { describe, it, expect, vi } from 'vitest';
import { WeepingMass } from '../../entities/WeepingMass';

describe('WeepingMass Regression Tests', () => {
    const mockScene: any = {
        add: { 
            existing: vi.fn(), 
            graphics: () => ({ clear: vi.fn(), lineStyle: vi.fn(), strokeCircle: vi.fn(), setDepth: vi.fn(), destroy: vi.fn() }) 
        },
        physics: { add: { existing: vi.fn() } },
        events: { emit: vi.fn() },
        time: { delayedCall: vi.fn() }
    };

    it('should initialize with 500 HP and remain stationary', () => {
        const mass = new WeepingMass(mockScene, 100, 100);
        expect(mass.getHealth()).toBe(500);
        expect(mockScene.physics.add.existing).toHaveBeenCalledWith(mass, true);
    });

    it('should emit nexus_mass_defeated on death', () => {
        const mass = new WeepingMass(mockScene, 100, 100);
        mass.takeDamage(500);
        
        const calls = mockScene.events.emit.mock.calls.filter((c: any[]) => c[0] === 'nexus_mass_defeated');
        expect(calls.length).toBe(1);
    });

    it('should buff nearby Stalkers haste and tint', () => {
         const mass = new WeepingMass(mockScene, 100, 100);
         const mockEnemy: any = { x: 120, y: 120, active: true, setTint: vi.fn(), speed: 80 };
         const mockGroup: any = { getChildren: () => [mockEnemy] };
         
         mass.update(1000, mockGroup);
         expect(mockEnemy.speed).toBe(120);
         expect(mockEnemy.setTint).toHaveBeenCalledWith(0xff00ff);
    });
});
