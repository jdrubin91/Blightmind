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

    it('P0-1b: handles Phaser collideSpriteVsGroup (boss, projectile) argument order for damageArrows, trackingArrows, and turretBolts without crashing', () => {
        const { scene, combat, projectiles, telemetry } = buildMockContext();

        let vesselHp = 100;
        const vessel: any = {
            id: 'vessel-1',
            x: 400,
            y: 200,
            active: true,
            isTagged: false,
            tag: vi.fn(function (this: any) { this.isTagged = true; }),
            takeDamage: vi.fn((amount: number) => {
                vesselHp -= amount;
            })
        };

        combat.registerBossTarget(vessel);

        const overlapCalls = scene.physics.add.overlap.mock.calls;
        const damageCall = overlapCalls.find((call: any[]) => call[0] === vessel && call[1] === projectiles.damageArrows);
        const trackingCall = overlapCalls.find((call: any[]) => call[0] === vessel && call[1] === projectiles.trackingArrows);
        const turretCall = overlapCalls.find((call: any[]) => call[0] === vessel && call[1] === projectiles.turretBolts);

        expect(damageCall).toBeDefined();
        expect(trackingCall).toBeDefined();
        expect(turretCall).toBeDefined();

        const makeProjectile = (arrowType: 'damage' | 'tracking' | 'turret_bolt', damage: number, damageType: DamageType) => ({
            active: true,
            arrowType,
            damage,
            damageType,
            pierceCount: 0,
            setActive: vi.fn(function (this: any, v: boolean) { this.active = v; }),
            setVisible: vi.fn(),
            body: { stop: vi.fn(), enable: true }
        });

        // 1. Damage arrow hit with Phaser collideSpriteVsGroup (target, arrow) argument order
        const dmgArrow = makeProjectile('damage', 20, DamageType.PIERCE);
        expect(() => damageCall[2](vessel, dmgArrow)).not.toThrow();
        expect(vessel.takeDamage).toHaveBeenCalledWith(20, DamageType.PIERCE);
        expect(vesselHp).toBe(80);
        expect(dmgArrow.active).toBe(false);
        expect(dmgArrow.body.enable).toBe(false);

        // 2. Tracking arrow hit with Phaser collideSpriteVsGroup (target, arrow) argument order
        const trackArrow = makeProjectile('tracking', GameConfig.bow.trackingDamage, DamageType.PIERCE);
        expect(() => trackingCall[2](vessel, trackArrow)).not.toThrow();
        expect(vessel.tag).toHaveBeenCalledTimes(1);
        expect(vessel.isTagged).toBe(true);
        expect(vesselHp).toBe(80 - GameConfig.bow.trackingDamage);
        expect(trackArrow.active).toBe(false);
        expect(trackArrow.body.enable).toBe(false);

        // 3. Turret bolt hit with Phaser collideSpriteVsGroup (target, bolt) argument order (+25% tagged bonus)
        const bolt = makeProjectile('turret_bolt', GameConfig.structures.sentryDamage, DamageType.FIRE);
        const expectedBoltDmg = Math.round(GameConfig.structures.sentryDamage * GameConfig.bow.taggedDamageMultiplier);
        expect(() => turretCall[2](vessel, bolt)).not.toThrow();
        expect(vessel.takeDamage).toHaveBeenCalledWith(expectedBoltDmg, DamageType.FIRE);
        expect(bolt.active).toBe(false);
        expect(bolt.body.enable).toBe(false);
        expect(telemetry.getTelemetryData().fire).toBe(expectedBoltDmg);

        // 4. Also tolerates reversed (arrow, target) order safely
        const dmgArrow2 = makeProjectile('damage', 10, DamageType.HOLY);
        const expectedHolyDmg = Math.round(10 * GameConfig.bow.taggedDamageMultiplier);
        expect(() => damageCall[2](dmgArrow2, vessel)).not.toThrow();
        expect(vessel.takeDamage).toHaveBeenCalledWith(expectedHolyDmg, DamageType.HOLY);
        expect(dmgArrow2.active).toBe(false);
    });

    it('P2-8: piercing arrow (pierceCount=1) hits each target at most once across consecutive overlap frames and still hits a second target', () => {
        const { combat, telemetry } = buildMockContext();

        let vessel1Hp = 100;
        const vessel1: any = {
            id: 'vessel-1',
            x: 400,
            y: 200,
            active: true,
            takeDamage: vi.fn((amount: number) => {
                vessel1Hp -= amount;
            })
        };

        let vessel2Hp = 100;
        const vessel2: any = {
            id: 'vessel-2',
            x: 460,
            y: 200,
            active: true,
            takeDamage: vi.fn((amount: number) => {
                vessel2Hp -= amount;
            })
        };

        const whiteRootArrow: any = {
            active: true,
            arrowType: 'damage',
            damage: GameConfig.bow.damageMax, // 30
            damageType: DamageType.HOLY,
            pierceCount: 1,
            hitTargets: new Set<unknown>(),
            setActive: vi.fn(function (this: any, v: boolean) { this.active = v; }),
            setVisible: vi.fn(),
            body: { stop: vi.fn(), enable: true }
        };

        // Frame 1: overlaps vessel1 -> deals 30, decrements pierceCount to 0, stays active
        combat.handleArrowHitEnemy(whiteRootArrow, vessel1);
        expect(vessel1.takeDamage).toHaveBeenCalledTimes(1);
        expect(vessel1Hp).toBe(70);
        expect(whiteRootArrow.pierceCount).toBe(0);
        expect(whiteRootArrow.active).toBe(true);

        // Frame 2: still overlapping vessel1 -> deduped, ZERO additional damage!
        combat.handleArrowHitEnemy(whiteRootArrow, vessel1);
        expect(vessel1.takeDamage).toHaveBeenCalledTimes(1);
        expect(vessel1Hp).toBe(70);

        // Frame 3: reaches distinct vessel2 behind vessel1 -> deals 30 and recycles
        combat.handleArrowHitEnemy(whiteRootArrow, vessel2);
        expect(vessel2.takeDamage).toHaveBeenCalledTimes(1);
        expect(vessel2Hp).toBe(70);
        expect(whiteRootArrow.active).toBe(false);
        expect(telemetry.getTelemetryData().holy).toBe(60);
    });
});
