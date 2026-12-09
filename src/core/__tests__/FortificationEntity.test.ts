import { describe, it, expect, vi } from 'vitest';
import { FortificationEntity } from '../../entities/FortificationEntity';
import { Wall, SpikePit, Pit, SentryTurret } from '../../entities/Fortification';
import { BlightNightHorde } from '../../entities/BlightNightHorde';
import { Stalker } from '../../entities/Stalker';
import { ProjectileSystem } from '../../systems/ProjectileSystem';
import { CombatSystem } from '../../systems/CombatSystem';
import { TelemetryBuffer } from '../TelemetryBuffer';
import { MainScene } from '../../scenes/MainScene';
import { WorldState } from '../WorldState';
import { DamageType } from '../../types';

function createMockScene() {
    const overlapCalls: any[] = [];
    const colliderCalls: any[] = [];
    return {
        overlapCalls,
        colliderCalls,
        textures: { exists: vi.fn(() => true) },
        add: {
            existing: vi.fn(),
            sprite: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setFrame: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            image: vi.fn(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            }))
        },
        physics: {
            add: {
                existing: vi.fn(),
                staticSprite: vi.fn(() => ({
                    setVisible: vi.fn().mockReturnThis(),
                    setSize: vi.fn().mockReturnThis(),
                    refreshBody: vi.fn().mockReturnThis(),
                    destroy: vi.fn(),
                    body: { enable: true }
                })),
                collider: vi.fn((a: any, b: any) => colliderCalls.push([a, b])),
                overlap: vi.fn((a: any, b: any, cb: any) => overlapCalls.push([a, b, cb])),
                group: vi.fn(() => {
                    const bolts: any[] = [];
                    return {
                        getChildren: () => bolts,
                        get: vi.fn((x: number, y: number) => {
                            const bolt: any = {
                                x,
                                y,
                                active: true,
                                setActive: vi.fn(function (this: any, v: boolean) { this.active = v; return this; }),
                                setVisible: vi.fn().mockReturnThis(),
                                setPosition: vi.fn().mockReturnThis(),
                                setRotation: vi.fn().mockReturnThis(),
                                setDepth: vi.fn().mockReturnThis(),
                                setTint: vi.fn().mockReturnThis(),
                                clearTint: vi.fn().mockReturnThis(),
                                body: { reset: vi.fn(), enable: true, setVelocity: vi.fn(), stop: vi.fn() }
                            };
                            bolts.push(bolt);
                            return bolt;
                        })
                    };
                })
            }
        },
        events: { on: vi.fn(), emit: vi.fn() },
        time: { now: 500, delayedCall: vi.fn() }
    } as any;
}

describe('FortificationEntity & Dynamic Physics Wiring (P0-1)', () => {
    it('Wall creates a static wallBody that disables when destroyed and re-enables on repair', () => {
        const scene = createMockScene();
        const wall = new FortificationEntity(scene, new Wall().toRecord(48, 50));

        expect(wall.wallBody).toBeDefined();
        expect(wall.wallBody!.body!.enable).toBe(true);

        wall.takeDamage(wall.record.maxHp);
        expect(wall.record.hp).toBe(0);
        expect(wall.wallBody!.body!.enable).toBe(false);

        wall.repair(20);
        expect(wall.wallBody!.body!.enable).toBe(true);
    });

    it('SpikePit deals PIERCE damage and slows enemy on first step even when time < 1000ms, then respects cooldown', () => {
        const scene = createMockScene();
        const spikePit = new FortificationEntity(scene, new SpikePit().toRecord(48, 50));
        expect(spikePit.hazardBody).toBeDefined();

        const horde = new BlightNightHorde(scene, spikePit.x, spikePit.y, { x: 2080, y: 2080 });
        const initialHp = horde.getHp();
        const initialEffSpeed = horde.getEffectiveSpeed();

        // Trigger via update() proximity at time=500ms (must trigger on first step!)
        const projectiles = new ProjectileSystem(scene);
        spikePit.update(500, 16, [horde], projectiles);

        expect(horde.getHp()).toBe(initialHp - FortificationEntity.SPIKE_PIT_DAMAGE);
        expect(horde.getEffectiveSpeed()).toBeCloseTo(initialEffSpeed * FortificationEntity.SPIKE_PIT_SLOW_MULTIPLIER);

        // Within cooldown (t=900ms) -> no extra damage
        const hpAfterFirst = horde.getHp();
        spikePit.onEnemyStep(horde, 900);
        expect(horde.getHp()).toBe(hpAfterFirst);

        // After 1000ms cooldown (t=1600ms) -> triggers again
        spikePit.onEnemyStep(horde, 1600);
        expect(horde.getHp()).toBe(hpAfterFirst - FortificationEntity.SPIKE_PIT_DAMAGE);
    });

    it('Pit roots BlightNightHorde and stuns Stalker on step', () => {
        const scene = createMockScene();
        const pit = new FortificationEntity(scene, new Pit().toRecord(48, 50));
        expect(pit.hazardBody).toBeDefined();

        const horde = new BlightNightHorde(scene, pit.x, pit.y, { x: 2080, y: 2080 });
        pit.onEnemyStep(horde, 1000);
        horde.update(1500);
        expect((horde.body as any).velocity).toEqual({ x: 0, y: 0 });

        const playerTarget: any = { x: 100, y: 100, active: true };
        const stalker = new Stalker(scene, pit.x, pit.y, playerTarget, {});
        const stunSpy = vi.spyOn(stalker, 'stun');
        pit.onEnemyStep(stalker, 1000);
        expect(stunSpy).toHaveBeenCalledWith(FortificationEntity.PIT_ROOT_MS);
    });

    it('SentryTurret fires turret bolt that damages horde enemy via CombatSystem overlap', () => {
        const scene = createMockScene();
        const projectiles = new ProjectileSystem(scene);
        const player: any = { active: true, x: 0, y: 0, getHealth: () => 100, takeDamage: vi.fn() };
        const spiderBot: any = { active: true, x: 0, y: 0, checkPreLethalIntercept: () => false, performAttack: vi.fn() };
        const telemetry = new TelemetryBuffer({});
        const combat = new CombatSystem(scene, player, spiderBot, projectiles, telemetry);

        const horde = new BlightNightHorde(scene, 2040, 2000, { x: 2080, y: 2080 });
        const hordeGroup: any = { getChildren: () => [horde] };
        combat.registerEnemyGroup(hordeGroup);

        const turret = new FortificationEntity(scene, new SentryTurret().toRecord(48, 50));
        // Place horde within SENTRY_RANGE (120px) of turret
        horde.setPosition(turret.x + 50, turret.y);

        const hpBefore = horde.getHp();
        turret.update(2000, 16, [horde], projectiles);

        const bolts = projectiles.turretBolts.getChildren();
        expect(bolts.length).toBe(1);

        // Simulate Arcade Physics firing the turretBolts <-> hordeGroup overlap callback
        const turretOverlap = scene.overlapCalls.find((c: any[]) => c[0] === projectiles.turretBolts && c[1] === hordeGroup);
        expect(turretOverlap).toBeDefined();
        turretOverlap[2](bolts[0], horde);

        expect(horde.getHp()).toBe(hpBefore - FortificationEntity.SENTRY_DAMAGE);
        expect(telemetry.getTelemetryData().fire).toBe(FortificationEntity.SENTRY_DAMAGE);
        expect((bolts[0] as any).active).toBe(false);
    });

    it('MainScene.tryPlaceFortification wires wall colliders and hazard overlaps dynamically against enemies and horde', () => {
        const mockScene = createMockScene();
        const ws = new WorldState();
        ws.getInventory().threads = 500;

        const main = new MainScene() as any;
        main.worldState = ws;
        main.cellSize = 40;
        main.margin = 80;
        main.textures = mockScene.textures;
        main.add = mockScene.add;
        main.physics = mockScene.physics;
        main.time = mockScene.time;
        main.cameras = { main: { flash: vi.fn() } };
        main.enemies = { getChildren: () => [] };
        const hordeGroup = { getChildren: () => [] };
        main.blightNightSystem = {
            getHordeGroup: () => hordeGroup,
            computeFlowField: vi.fn()
        };
        main.renderGrid = vi.fn();

        // Dynamically place a Wall on perimeter cell [47, 50]
        expect(main.tryPlaceFortification(47, 50, 'wall')).toBe(true);
        const wallEntity = main.fortificationEntities.get('47_50') as FortificationEntity;
        expect(mockScene.physics.add.collider).toHaveBeenCalledWith(main.enemies, wallEntity.wallBody);
        expect(mockScene.physics.add.collider).toHaveBeenCalledWith(hordeGroup, wallEntity.wallBody);

        // Dynamically place a SpikePit on perimeter cell [47, 51]
        expect(main.tryPlaceFortification(47, 51, 'spikePit')).toBe(true);
        const spikeEntity = main.fortificationEntities.get('47_51') as FortificationEntity;
        expect(mockScene.physics.add.overlap).toHaveBeenCalledWith(main.enemies, spikeEntity.hazardBody, expect.any(Function));
        expect(mockScene.physics.add.overlap).toHaveBeenCalledWith(hordeGroup, spikeEntity.hazardBody, expect.any(Function));

        // Verify invoking the dynamically registered hazard overlap calls spikeEntity.onEnemyStep
        const enemy: any = { id: 'e1', active: true, x: spikeEntity.x, y: spikeEntity.y, takeDamage: vi.fn(), applySpeedModifier: vi.fn() };
        const overlapEntry = mockScene.overlapCalls.find((c: any[]) => c[1] === spikeEntity.hazardBody);
        overlapEntry[2](enemy);
        expect(enemy.takeDamage).toHaveBeenCalledWith(FortificationEntity.SPIKE_PIT_DAMAGE, DamageType.PIERCE);
        expect(enemy.applySpeedModifier).toHaveBeenCalledWith(FortificationEntity.SPIKE_PIT_SLOW_MULTIPLIER);
    });
});
