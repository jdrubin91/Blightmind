import { describe, it, expect, vi } from 'vitest';
import { ProjectileSystem } from '../../systems/ProjectileSystem';
import { DamageType } from '../../types';
import { GameConfig } from '../../config/GameConfig';

function buildMockScene() {
    return {
        physics: {
            add: {
                group: () => {
                    return {
                        get: (x: number, y: number) => {
                            const sprite: any = {
                                x,
                                y,
                                active: false,
                                visible: false,
                                setActive: vi.fn(function(v: boolean) { sprite.active = v; return sprite; }),
                                setVisible: vi.fn(function(v: boolean) { sprite.visible = v; return sprite; }),
                                setPosition: vi.fn(function(px: number, py: number) { sprite.x = px; sprite.y = py; return sprite; }),
                                setRotation: vi.fn(),
                                setDepth: vi.fn(),
                                setTint: vi.fn(),
                                clearTint: vi.fn(),
                                body: {
                                    reset: vi.fn(),
                                    enable: true,
                                    setVelocity: vi.fn(),
                                    stop: vi.fn()
                                }
                            };
                            return sprite;
                        }
                    };
                }
            }
        },
        time: {
            delayedCall: vi.fn()
        }
    } as any;
}

describe('ProjectileSystem (V2.0)', () => {
    it('scales damage linearly from min (8) to max (30) with draw charge', () => {
        const scene = buildMockScene();
        const sys = new ProjectileSystem(scene);

        // 0% charge
        const arrow0 = sys.fire('damage', 0, 0, 1, 0, 0);
        expect(arrow0?.damage).toBe(GameConfig.bow.damageMin); // 8
        expect(arrow0?.damageType).toBe(DamageType.PIERCE);
        expect(arrow0?.pierceCount).toBe(0);

        // 50% charge
        const arrow50 = sys.fire('damage', 0, 0, 1, 0, 0.5);
        expect(arrow50?.damage).toBe(19); // round(lerp(8, 30, 0.5)) = 19
        expect(arrow50?.damageType).toBe(DamageType.PIERCE);

        // 100% full draw -> White-Root shot
        const arrow100 = sys.fire('damage', 0, 0, 1, 0, 1.0);
        expect(arrow100?.damage).toBe(GameConfig.bow.damageMax); // 30
        expect(arrow100?.damageType).toBe(DamageType.HOLY);
        expect(arrow100?.pierceCount).toBe(1);
    });

    it('scales arrow speed with charge', () => {
        const scene = buildMockScene();
        const sys = new ProjectileSystem(scene);

        const arrow0 = sys.fire('damage', 0, 0, 1, 0, 0);
        expect((arrow0!.body as any).setVelocity).toHaveBeenCalledWith(380, 0);

        const arrow100 = sys.fire('damage', 0, 0, 1, 0, 1.0);
        expect((arrow100!.body as any).setVelocity).toHaveBeenCalledWith(720, 0);
    });

    it('fires tracking arrows with fixed damage (4) and PIERCE damage type', () => {
        const scene = buildMockScene();
        const sys = new ProjectileSystem(scene);

        const tracking = sys.fire('tracking', 10, 20, 0, 1, 0);
        expect(tracking?.arrowType).toBe('tracking');
        expect(tracking?.damage).toBe(GameConfig.bow.trackingDamage); // 4
        expect(tracking?.damageType).toBe(DamageType.PIERCE);
        expect(tracking?.pierceCount).toBe(0);
        expect((tracking!.body as any).setVelocity).toHaveBeenCalledWith(0, GameConfig.bow.arrowSpeed);
    });

    it('recycles projectiles and disables physics body', () => {
        const scene = buildMockScene();
        const sys = new ProjectileSystem(scene);

        const arrow = sys.fire('damage', 0, 0, 1, 0, 0.5);
        expect(arrow?.active).toBe(true);

        sys.recycle(arrow!);
        expect(arrow?.active).toBe(false);
        expect(arrow?.visible).toBe(false);
        expect((arrow!.body as any).stop).toHaveBeenCalled();
        expect((arrow!.body as any).enable).toBe(false);
    });

    it('P2-8: initializes and clears hitTargets Set across fire() and recycle()', () => {
        const scene = buildMockScene();
        const sys = new ProjectileSystem(scene);

        const arrow = sys.fire('damage', 0, 0, 1, 0, 1.0)!;
        expect(arrow.hitTargets).toBeInstanceOf(Set);
        expect(arrow.hitTargets?.size).toBe(0);

        const target = { id: 'v1' };
        arrow.hitTargets?.add(target);
        expect(arrow.hitTargets?.has(target)).toBe(true);

        sys.recycle(arrow);
        expect(arrow.hitTargets?.size).toBe(0);
    });
});
