import { describe, it, expect, vi } from 'vitest';
import { CombatSystem } from '../../systems/CombatSystem';
import { ProjectileSystem } from '../../systems/ProjectileSystem';
import { TelemetryBuffer } from '../../core/TelemetryBuffer';
import { DamageType } from '../../types';
import { GameConfig } from '../../config/GameConfig';

function buildMockContext() {
    const eventsEmit = vi.fn();
    const eventHandlers: { [k: string]: Function } = {};
    const scene: any = {
        events: {
            emit: eventsEmit,
            on: (event: string, fn: Function) => { eventHandlers[event] = fn; }
        },
        physics: {
            add: {
                overlap: vi.fn(),
                group: () => ({
                    get: () => ({
                        setActive: vi.fn(),
                        setVisible: vi.fn(),
                        setPosition: vi.fn(),
                        setRotation: vi.fn(),
                        setDepth: vi.fn(),
                        setTint: vi.fn(),
                        clearTint: vi.fn(),
                        body: { reset: vi.fn(), enable: true, setVelocity: vi.fn(), stop: vi.fn() }
                    })
                })
            }
        },
        time: { delayedCall: vi.fn(), now: 1000 }
    };

    const player: any = {
        active: true,
        getHealth: vi.fn(() => 100),
        takeDamage: vi.fn()
    };

    const spiderBot: any = {
        active: true,
        x: 50,
        y: 50,
        checkPreLethalIntercept: vi.fn(() => false),
        performAttack: vi.fn()
    };

    const projectiles = new ProjectileSystem(scene);
    const telemetry = new TelemetryBuffer({});
    const combat = new CombatSystem(scene, player, spiderBot, projectiles, telemetry);

    return { scene, player, spiderBot, projectiles, telemetry, combat, eventHandlers, eventsEmit };
}

describe('CombatSystem (V2.0)', () => {
    it('applies damage to enemy on arrow hit and logs telemetry', () => {
        const { combat, telemetry } = buildMockContext();
        const enemy: any = {
            active: true,
            takeDamage: vi.fn()
        };

        const arrow: any = {
            active: true,
            arrowType: 'damage',
            damage: 20,
            damageType: DamageType.PIERCE,
            pierceCount: 0
        };

        combat.handleArrowHitEnemy(arrow, enemy);

        expect(enemy.takeDamage).toHaveBeenCalledWith(20, DamageType.PIERCE);
        expect(telemetry.getTelemetryData().pierce).toBe(20);
    });

    it('amplifies damage by +25% when enemy is tagged', () => {
        const { combat, telemetry } = buildMockContext();
        const enemy: any = {
            active: true,
            isTagged: true,
            takeDamage: vi.fn()
        };

        const arrow: any = {
            active: true,
            arrowType: 'damage',
            damage: 20,
            damageType: DamageType.PIERCE,
            pierceCount: 0
        };

        combat.handleArrowHitEnemy(arrow, enemy);

        const expectedDamage = Math.round(20 * GameConfig.bow.taggedDamageMultiplier); // 25
        expect(enemy.takeDamage).toHaveBeenCalledWith(expectedDamage, DamageType.PIERCE);
        expect(telemetry.getTelemetryData().pierce).toBe(expectedDamage);
    });

    it('tags enemy when hit by tracking arrow', () => {
        const { combat } = buildMockContext();
        const enemy: any = {
            active: true,
            tag: vi.fn(),
            takeDamage: vi.fn()
        };

        const trackingArrow: any = {
            active: true,
            arrowType: 'tracking',
            damage: 4,
            damageType: DamageType.PIERCE,
            pierceCount: 0
        };

        combat.handleArrowHitEnemy(trackingArrow, enemy);

        expect(enemy.tag).toHaveBeenCalled();
        expect(enemy.takeDamage).toHaveBeenCalledWith(4, DamageType.PIERCE);
    });

    it('intercepts lethal enemy melee attacks through SpiderBot', () => {
        const { combat, player, spiderBot } = buildMockContext();
        spiderBot.checkPreLethalIntercept.mockReturnValue(true); // Pre-lethal intercepted!

        const enemy: any = { x: 100, y: 100, active: true };
        combat.handleEnemyMeleeAttack(enemy, 100);

        expect(spiderBot.checkPreLethalIntercept).toHaveBeenCalledWith(100, 100);
        expect(player.takeDamage).not.toHaveBeenCalled();
    });

    it('triggers Sparky zap targeting nearest enemy within range (140px)', () => {
        const { combat, spiderBot, telemetry } = buildMockContext();
        const enemyNear: any = {
            x: 60,
            y: 60,
            active: true,
            takeDamage: vi.fn()
        };
        const enemyFar: any = {
            x: 500,
            y: 500,
            active: true,
            takeDamage: vi.fn()
        };

        combat.registerEnemyGroup([enemyNear, enemyFar]);
        combat.update(2000, 16);

        expect(spiderBot.performAttack).toHaveBeenCalledWith(enemyNear, 2000);
        expect(enemyNear.takeDamage).toHaveBeenCalledWith(GameConfig.sparky.zapDamage, DamageType.BLUNT);
        expect(telemetry.getTelemetryData().blunt).toBe(GameConfig.sparky.zapDamage);
    });

    it('P0-1: wires turretBolts overlap in registerEnemyGroup and recycles bolt on hit', () => {
        const { scene, combat, projectiles, telemetry } = buildMockContext();
        const enemyGroup: any = { getChildren: () => [] };

        combat.registerEnemyGroup(enemyGroup);

        // Expect overlap wired for damageArrows, trackingArrows, and turretBolts
        const overlapCalls = scene.physics.add.overlap.mock.calls;
        const turretCall = overlapCalls.find((call: any[]) => call[0] === projectiles.turretBolts && call[1] === enemyGroup);
        expect(turretCall).toBeDefined();

        // Invoke registered overlap callback with an active turret bolt & enemy
        const bolt: any = {
            active: true,
            arrowType: 'turret_bolt',
            damage: GameConfig.structures.sentryDamage,
            damageType: DamageType.FIRE,
            pierceCount: 0,
            setActive: vi.fn(function (this: any, v: boolean) { this.active = v; }),
            setVisible: vi.fn(),
            body: { stop: vi.fn(), enable: true }
        };
        const enemy: any = { active: true, takeDamage: vi.fn() };

        const overlapHandler = turretCall[2];
        overlapHandler(bolt, enemy);

        expect(enemy.takeDamage).toHaveBeenCalledWith(GameConfig.structures.sentryDamage, DamageType.FIRE);
        expect(telemetry.getTelemetryData().fire).toBe(GameConfig.structures.sentryDamage);
        expect(bolt.active).toBe(false);
        expect(bolt.body.enable).toBe(false);
    });

    it('P0-1: Sparky zap targets active registered boss targets and skips inactive vessels', () => {
        const { combat, spiderBot, telemetry } = buildMockContext();
        const dormantVessel: any = {
            id: 'vessel-2',
            x: 55,
            y: 55,
            active: false,
            takeDamage: vi.fn()
        };
        const activeVessel: any = {
            id: 'vessel-1',
            x: 80,
            y: 50,
            active: true,
            takeDamage: vi.fn()
        };

        combat.registerBossTarget(dormantVessel);
        combat.registerBossTarget(activeVessel);

        combat.update(2000, 16);

        expect(dormantVessel.takeDamage).not.toHaveBeenCalled();
        expect(activeVessel.takeDamage).toHaveBeenCalledWith(GameConfig.sparky.zapDamage, DamageType.BLUNT);
        expect(spiderBot.performAttack).toHaveBeenCalledWith(activeVessel, 2000);
        expect(telemetry.getTelemetryData().blunt).toBe(GameConfig.sparky.zapDamage);
    });
});
