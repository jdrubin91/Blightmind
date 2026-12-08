import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AwarenessSystem } from '../../systems/AwarenessSystem';
import { Stalker } from '../../entities/Stalker';
import { Alpha } from '../../entities/Alpha';

describe('AwarenessSystem (Phase 4.1)', () => {
    let mockScene: any;
    let mockPlayer: any;
    let listeners: Record<string, ((...args: any[]) => void)[]>;

    beforeEach(() => {
        listeners = {};
        mockScene = {
            add: {
                existing: vi.fn(),
                text: vi.fn(() => ({
                    setOrigin: vi.fn().mockReturnThis(),
                    setDepth: vi.fn().mockReturnThis(),
                    setText: vi.fn().mockReturnThis(),
                    setColor: vi.fn().mockReturnThis(),
                    setVisible: vi.fn().mockReturnThis(),
                    setPosition: vi.fn().mockReturnThis(),
                    destroy: vi.fn()
                }))
            },
            physics: {
                add: { existing: vi.fn() }
            },
            events: {
                on: vi.fn((event: string, fn: (...args: any[]) => void) => {
                    if (!listeners[event]) listeners[event] = [];
                    listeners[event].push(fn);
                }),
                off: vi.fn(),
                emit: vi.fn((event: string, ...args: any[]) => {
                    listeners[event]?.forEach(fn => fn(...args));
                })
            },
            time: { delayedCall: vi.fn() }
        };

        mockPlayer = {
            x: 500,
            y: 500,
            active: true,
            getHealth: () => 100,
            body: { velocity: { x: 100, y: 0 } },
            hasSkill: vi.fn(() => false)
        };
    });

    it('detects moving player within base sight radius (220px) and transitions to hunt', () => {
        const stalker = new Stalker(mockScene, 600, 500, mockPlayer as any, {});
        expect(stalker.awarenessState).toBe('roam');

        const system = new AwarenessSystem(mockScene, mockPlayer as any, [stalker]);
        system.update(1000);

        expect(stalker.awarenessState).toBe('hunt');
    });

    it('does not detect player outside base sight radius (> 220px)', () => {
        const stalker = new Stalker(mockScene, 800, 500, mockPlayer as any, {});
        expect(stalker.awarenessState).toBe('roam');

        const system = new AwarenessSystem(mockScene, mockPlayer as any, [stalker]);
        system.update(1000);

        expect(stalker.awarenessState).toBe('roam');
    });

    it('reduces sight radius by 0.6x when player is standing still', () => {
        mockPlayer.body.velocity = { x: 0, y: 0 };
        // Base 220 * 0.6 = 132px. Enemy at 180px should NOT see player.
        const stalker = new Stalker(mockScene, 680, 500, mockPlayer as any, {});

        const system = new AwarenessSystem(mockScene, mockPlayer as any, [stalker]);
        system.update(1000);

        expect(stalker.awarenessState).toBe('roam');

        // Move within 120px (< 132px) -> detected!
        mockPlayer.x = 580;
        system.update(1001);
        expect(stalker.awarenessState).toBe('hunt');
    });

    it('reduces sight radius by 0.5x when player has Silent Thread skill', () => {
        mockPlayer.hasSkill.mockImplementation((skill: string) => skill === 'silentThread');
        // Base 220 * 0.5 = 110px. Enemy at 150px should NOT see player.
        const stalker = new Stalker(mockScene, 650, 500, mockPlayer as any, {});

        const system = new AwarenessSystem(mockScene, mockPlayer as any, [stalker]);
        system.update(1000);

        expect(stalker.awarenessState).toBe('roam');
    });

    it('transitions to suspicious and sets investigate point on noise event', () => {
        const stalker = new Stalker(mockScene, 600, 500, mockPlayer as any, {});
        const system = new AwarenessSystem(mockScene, mockPlayer as any, [stalker]);

        // Full draw arrow fired at (550, 500) -> radius 260px
        system.emitNoise(550, 500, 260);

        expect(stalker.awarenessState).toBe('suspicious');
        expect(stalker.investigatePoint).toEqual({ x: 550, y: 500 });
    });

    it('propagates hunt alert from Alpha to all living pack members', () => {
        const alpha = new Alpha(mockScene, 600, 500, mockPlayer as any, {});
        const member1 = new Stalker(mockScene, 750, 500, mockPlayer as any, {});
        const member2 = new Stalker(mockScene, 800, 500, mockPlayer as any, {});
        alpha.setPack([member1, member2]);

        const system = new AwarenessSystem(mockScene, mockPlayer as any, [alpha, member1, member2]);
        system.update(1000);

        // Alpha sees player at 100px (< 220)
        expect(alpha.awarenessState).toBe('hunt');
        // Members were out of sight (> 220px) but alerted by Alpha
        expect(member1.awarenessState).toBe('hunt');
        expect(member2.awarenessState).toBe('hunt');
    });

    it('transitions from hunt to return when player is lost (> 400px) for 5s', () => {
        const stalker = new Stalker(mockScene, 550, 500, mockPlayer as any, {});
        const system = new AwarenessSystem(mockScene, mockPlayer as any, [stalker]);

        // Initial detection
        system.update(1000);
        expect(stalker.awarenessState).toBe('hunt');

        // Player moves far away
        mockPlayer.x = 1200;
        system.update(2000); // 1s lost
        expect(stalker.awarenessState).toBe('hunt');
        expect(stalker.lostTargetAt).toBe(2000);

        // 5.1s later
        system.update(7100);
        expect(stalker.awarenessState).toBe('return');
    });
});
