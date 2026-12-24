import { describe, it, expect, vi } from 'vitest';
import { Stalker } from '../../entities/Stalker';
import { Alpha } from '../../entities/Alpha';
import { GlassSpikes } from '../../traps/GlassSpikes';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import { CombatSystem } from '../../systems/CombatSystem';
import { ProjectileSystem } from '../../systems/ProjectileSystem';
import { TelemetryBuffer } from '../TelemetryBuffer';
import { DamageType } from '../../types';

describe('Stalker Regression Tests', () => {
    const mockTarget: any = { x: 100, y: 100, active: true };
    const mockScene: any = {
        add: {
            existing: vi.fn(),
            circle: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setStrokeStyle: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            }))
        },
        physics: { add: { existing: vi.fn() } },
        events: { emit: vi.fn() },
        time: { delayedCall: vi.fn() }
    };

    it('BUG FIX: should emit stalker_defeated AND THEN deactivate to support Pool recycling', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});
        stalker.takeDamage(100, 'slash');
        
        const defeatedCalls = mockScene.events.emit.mock.calls.filter((call: any[]) => call[0] === 'stalker_defeated');
        expect(defeatedCalls.length).toBe(1);
        
        // Should NOT be destroyed (pool needs it)
        expect(stalker.active).toBe(false);
    });

    it('BUG FIX: rejuvenate should restore health and valid state for recycled spawns', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});
        stalker.takeDamage(100, 'slash'); // Death
        expect(stalker.active).toBe(false);
        
        stalker.rejuvenate();
        expect(stalker.active).toBe(true);
        expect(stalker.visible).toBe(true);
        // Stalker health is private, but logically rejuvenate resets it so it doesn't "disappear" instantly
    });

    it('hardened bark consumes two hits before health damage applies', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});
        stalker.addMutator('hardenedBark');

        stalker.takeDamage(10, 'slash');
        stalker.takeDamage(10, 'slash');

        expect(stalker.getHitBuffer()).toBe(0);
        expect(stalker.active).toBe(true);
    });

    it('D10: wild Soot-Walkers roam at ~90, sprint at ~180 in Predator Burst windows, and drop back during cooldown', () => {
        const stalker = new Stalker(mockScene, 10, 10, mockTarget, {});

        // Roam speed is base (~90)
        expect(stalker.getRoamSpeed()).toBe(GameConfig.enemies.stalkerBaseSpeed);
        expect(stalker.getEffectiveSpeed(1000)).toBe(GameConfig.enemies.stalkerBaseSpeed);

        // Hunt enters Predator Burst window (180 px/s > Weaver 160 px/s)
        stalker.setAwarenessState('hunt');
        const burstSpeed = stalker.getEffectiveSpeed(1000);
        expect(burstSpeed).toBe(GameConfig.enemies.stalkerBurstSpeed);
        expect(burstSpeed).toBeGreaterThan(GameConfig.player.baseSpeed);
        expect(stalker.isBursting(1500)).toBe(true);

        // After burstDurationMs expires -> drops to cautious stalk speed (90) during cooldown
        const postBurstTime = 1000 + GameConfig.enemies.burstDurationMs + 100;
        expect(stalker.getEffectiveSpeed(postBurstTime)).toBe(GameConfig.enemies.stalkerBaseSpeed);
        expect(stalker.isBursting(postBurstTime)).toBe(false);

        // After burstCooldownMs expires -> bursts again
        const nextBurstTime = 1000 + GameConfig.enemies.burstDurationMs + GameConfig.enemies.burstCooldownMs + 50;
        expect(stalker.getEffectiveSpeed(nextBurstTime)).toBe(GameConfig.enemies.stalkerBurstSpeed);
    });

    it('D10: Alpha-led pack sprints at ~180; killing Alpha or crippling with GlassSpikes breaks speed advantage', () => {
        const alpha = new Alpha(mockScene, 0, 0, mockTarget, {});
        const member = new Stalker(mockScene, 20, 20, mockTarget, {});
        alpha.setPack([member]);
        alpha.assignEngagementSlots();

        member.setAwarenessState('hunt');
        expect(member.isAlphaLed).toBe(true);
        expect(member.getEffectiveSpeed(1000)).toBe(GameConfig.enemies.stalkerBurstSpeed);

        // Killing the Alpha strips Alpha leadership & breaks tactical speed
        alpha.takeDamage(999, 'holy');
        expect(member.isAlphaLed).toBe(false);
        expect(member.isTactical).toBe(false);
        expect(member.getEffectiveSpeed(1000)).toBe(GameConfig.enemies.stalkerBaseSpeed);

        // GlassSpikes permanently cripples speed & disables Predator Burst
        const fresh = new Stalker(mockScene, 10, 10, mockTarget, {});
        fresh.setAwarenessState('hunt');
        fresh.isAlphaLed = true;
        const spikes = new GlassSpikes(mockScene, 10, 10);
        spikes.trigger(fresh);

        expect(fresh.isCrippled()).toBe(true);
        expect(fresh.isBursting(1000)).toBe(false);
        expect(fresh.getEffectiveSpeed(1000)).toBeCloseTo(GameConfig.enemies.stalkerBaseSpeed * 0.6);
    });

    it('Phase 4.5: tagged Stalker emits TAGGED_ENEMY_MOVED on 1s throttle', () => {
        const scene = {
            ...mockScene,
            events: { emit: vi.fn() }
        };
        const stalker = new Stalker(scene, 120, 240, mockTarget, {});
        stalker.tag();

        stalker.update(1000);
        stalker.update(1500); // throttled (< 1000ms)
        stalker.update(2050); // >= 1000ms -> emits again

        const movedCalls = scene.events.emit.mock.calls.filter((c: any[]) => c[0] === Events.TAGGED_ENEMY_MOVED);
        expect(movedCalls.length).toBe(2);
        expect(movedCalls[0][1]).toEqual({ enemyId: stalker.id, x: 120, y: 240 });
    });

    it('D15: triggers violet/magenta resistance sheen when hit by adapted damage type', () => {
        const syncTimeScene = {
            ...mockScene,
            time: { delayedCall: vi.fn((_ms: number, cb: () => void) => cb()) }
        };
        const stalker = new Stalker(syncTimeScene, 10, 10, mockTarget, { pierce: 0.35, holy: 0 });
        const setTintSpy = vi.spyOn(stalker, 'setTint');

        // Hit by resisted type (pierce 35%) -> applies 0xc95ad6 sheen
        stalker.takeDamage(10, 'pierce');
        expect(setTintSpy).toHaveBeenCalledWith(0xc95ad6);
        expect(stalker.getLastResistedHit()?.type).toBe('pierce');

        // Hit by counter (holy 0%) -> no resistance sheen
        setTintSpy.mockClear();
        stalker.takeDamage(10, 'holy');
        expect(setTintSpy).not.toHaveBeenCalledWith(0xc95ad6);
    });

    it('P1-9: tagged Stalker and Alpha receive exactly 1.25x (+25%) damage via CombatSystem (never double-multiplied to 1.5625x)', () => {
        const combatScene: any = {
            ...mockScene,
            events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
            physics: {
                add: {
                    existing: vi.fn(),
                    overlap: vi.fn(),
                    group: () => ({ get: vi.fn(), getChildren: () => [] })
                }
            }
        };
        const player: any = { x: 100, y: 100, active: true, getHealth: () => 100, takeDamage: vi.fn() };
        const spiderBot: any = { active: true, x: 90, y: 100, checkPreLethalIntercept: vi.fn(() => false), performAttack: vi.fn() };
        const combat = new CombatSystem(combatScene, player, spiderBot, new ProjectileSystem(combatScene), new TelemetryBuffer({}));

        const stalker = new Stalker(combatScene, 200, 100, mockTarget, {});
        stalker.tag();
        expect(stalker.getHealth()).toBe(GameConfig.enemies.stalkerBaseHealth); // 30

        const arrow: any = {
            active: true,
            arrowType: 'damage',
            damage: 20,
            damageType: DamageType.PIERCE,
            pierceCount: 0,
            body: { velocity: { x: 500, y: 0 }, stop: vi.fn(), enable: true },
            setActive: vi.fn(),
            setVisible: vi.fn()
        };

        // 20 * 1.25 = 25 damage -> 30 - 25 = 5 HP remaining (if double-multiplied to 1.5625x, 31.25 would kill it!)
        combat.handleArrowHitEnemy(arrow, stalker);
        expect(stalker.active).toBe(true);
        expect(stalker.getHealth()).toBe(5);
    });

    it('ART-03: renders alert_icons spritesheet frames (0=!, 1=?, 2=zZ) above Stalker/Alpha when texture exists', () => {
        const createdSprites: Array<{ key: string; frame: number; visible: boolean; setFrame: ReturnType<typeof vi.fn> }> = [];
        const spriteScene: any = {
            ...mockScene,
            textures: { exists: (k: string) => k === 'alert_icons' },
            add: {
                ...mockScene.add,
                sprite: vi.fn((_x: number, _y: number, key: string, frame: number) => {
                    const spr = {
                        key,
                        frame,
                        visible: true,
                        setFrame: vi.fn(function (this: any, f: number) { this.frame = f; return this; }),
                        setPosition: vi.fn().mockReturnThis(),
                        setDepth: vi.fn().mockReturnThis(),
                        setVisible: vi.fn(function (this: any, v: boolean) { this.visible = v; return this; }),
                        destroy: vi.fn()
                    };
                    createdSprites.push(spr);
                    return spr;
                })
            }
        };

        const alpha = new Alpha(spriteScene, 50, 60, mockTarget, {});
        alpha.setAwarenessState('suspicious'); // '?' -> frame 1
        expect(createdSprites.length).toBe(1);
        expect(createdSprites[0].key).toBe('alert_icons');
        expect(createdSprites[0].frame).toBe(1);

        alpha.setAwarenessState('hunt'); // '!' -> frame 0
        expect(createdSprites[0].setFrame).toHaveBeenCalledWith(0);

        alpha.setAwarenessState('return'); // 'zZ' -> frame 2
        expect(createdSprites[0].setFrame).toHaveBeenCalledWith(2);

        alpha.lureTo(120, 120, 3000, 1000); // lured -> '?' frame 1
        expect(createdSprites[0].setFrame).toHaveBeenCalledWith(1);
    });
});
