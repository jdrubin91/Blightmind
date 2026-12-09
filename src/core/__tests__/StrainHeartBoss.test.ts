import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StrainHeartBoss } from '../../entities/StrainHeartBoss';
import { StrainHeart } from '../../dungeons/StrainHeart';
import { BlightArtery } from '../../dungeons/BlightArtery';
import { WorldState } from '../WorldState';

describe('StrainHeartBoss (Phase 6.5)', () => {
    let mockScene: any;
    let worldState: WorldState;
    let artery: BlightArtery;
    let strainHeartLogic: StrainHeart;
    let mockPlayer: any;
    let boss: StrainHeartBoss;

    beforeEach(() => {
        worldState = new WorldState();
        artery = new BlightArtery(worldState, 20, 20);
        strainHeartLogic = new StrainHeart(artery);

        mockPlayer = {
            x: 400,
            y: 400,
            active: true,
            takeDamage: vi.fn()
        };

        mockScene = {
            add: {
                sprite: vi.fn().mockImplementation((x, y, key, frame) => ({
                    x,
                    y,
                    key,
                    frame,
                    setDepth: vi.fn().mockReturnThis(),
                    setScale: vi.fn().mockReturnThis(),
                    setAlpha: vi.fn().mockReturnThis(),
                    setFrame: vi.fn().mockReturnThis(),
                    play: vi.fn().mockReturnThis(),
                    destroy: vi.fn()
                })),
                graphics: vi.fn().mockReturnValue({
                    setDepth: vi.fn().mockReturnThis(),
                    clear: vi.fn().mockReturnThis(),
                    fillStyle: vi.fn().mockReturnThis(),
                    fillRect: vi.fn().mockReturnThis()
                })
            },
            anims: {
                exists: vi.fn().mockReturnValue(true)
            },
            events: {
                emit: vi.fn()
            },
            time: {
                delayedCall: vi.fn((_ms, cb) => cb())
            }
        };

        boss = new StrainHeartBoss(
            mockScene,
            400,
            200,
            [
                { id: 'vessel-1', x: 400, y: 120 },
                { id: 'vessel-2', x: 320, y: 260 },
                { id: 'vessel-3', x: 480, y: 260 }
            ],
            strainHeartLogic,
            mockPlayer
        );
    });

    it('creates central heart and 3 vessels with the first vessel active', () => {
        expect(boss.getHeartSprite()).toBeDefined();
        expect(boss.getVesselEntities()).toHaveLength(3);
        const activeVessel = boss.getActiveVessel();
        expect(activeVessel).toBeDefined();
        expect(activeVessel?.id).toBe('vessel-1');
        expect(activeVessel?.hp).toBe(100);
    });

    it('routes damage to active vessel and advances on vessel break', () => {
        // Deal 60 damage (cracked state)
        boss.takeDamage(60);
        expect(boss.getActiveVessel()?.hp).toBe(40);

        // Break vessel 1 with another 40 damage
        boss.takeDamage(40);
        expect(strainHeartLogic.getBrokenCount()).toBe(1);

        // Active vessel should now automatically advance to vessel-2
        expect(boss.getActiveVessel()?.id).toBe('vessel-2');
    });

    it('emits blight_fog_active when second vessel breaks', () => {
        // Break vessel 1 (100 dmg)
        boss.takeDamage(100);
        // Break vessel 2 (100 dmg)
        boss.takeDamage(100);

        expect(strainHeartLogic.getBrokenCount()).toBe(2);
        expect(mockScene.events.emit).toHaveBeenCalledWith('blight_fog_active');
        expect(boss.getActiveVessel()?.id).toBe('vessel-3');
    });

    it('telegraphs and fires 8-way spore volley', () => {
        // Trigger spore telegraph at t=5000
        boss.update(5000, 16);
        expect(mockScene.add.sprite).toHaveBeenCalledWith(400, 200, 'strain_heart', 0);

        // Complete telegraph after 800ms at t=5800
        boss.update(5850, 16);
        // Fires 8 spores
        const sporeCalls = mockScene.add.sprite.mock.calls.filter((c: any[]) => c[2] === 'boss_spore');
        expect(sporeCalls).toHaveLength(8);
    });

    it('spawns tendril slam telegraph at player position and damages on detonate', () => {
        // Trigger slam at t=7000
        boss.update(7000, 16);
        expect(mockScene.add.sprite).toHaveBeenCalledWith(400, 400, 'slam_telegraph');

        // Detonate at t=7000 + 1200ms
        boss.update(8250, 16);
        expect(mockPlayer.takeDamage).toHaveBeenCalledWith(StrainHeartBoss.SLAM_DAMAGE);
    });

    it('triggers defeat sequence and emits boss_defeated when all 3 vessels break', () => {
        boss.takeDamage(100); // Vessel 1
        boss.takeDamage(100); // Vessel 2
        boss.takeDamage(100); // Vessel 3

        expect(boss.getIsDefeated()).toBe(true);
        expect(mockScene.events.emit).toHaveBeenCalledWith('boss_defeated');
    });

    it('P0-1: enables physics/active state only on active vessel and advances targetability across vessels', () => {
        const physicsScene: any = {
            ...mockScene,
            physics: {
                add: {
                    existing: vi.fn((sprite: any) => {
                        sprite.body = { enable: true, setSize: vi.fn(), updateFromGameObject: vi.fn() };
                    })
                }
            }
        };

        const physicalBoss = new StrainHeartBoss(
            physicsScene,
            400,
            200,
            [
                { id: 'vessel-1', x: 400, y: 120 },
                { id: 'vessel-2', x: 320, y: 260 },
                { id: 'vessel-3', x: 480, y: 260 }
            ],
            strainHeartLogic,
            mockPlayer
        );

        const targets = physicalBoss.getVesselCombatTargets();
        expect(targets).toHaveLength(3);
        expect(physicsScene.physics.add.existing).toHaveBeenCalledTimes(3);

        // Only vessel-1 is active & body-enabled initially
        expect(targets[0].active).toBe(true);
        expect((targets[0] as any).body.enable).toBe(true);
        expect(targets[1].active).toBe(false);
        expect((targets[1] as any).body.enable).toBe(false);
        expect(targets[2].active).toBe(false);

        // Hitting dormant vessel-2 does nothing
        targets[1].takeDamage(50, 'pierce');
        expect(strainHeartLogic.getVessels()[1].hp).toBe(100);

        // Hitting active vessel-1 breaks it and activates vessel-2
        targets[0].takeDamage(100, 'pierce');
        expect(strainHeartLogic.getBrokenCount()).toBe(1);
        expect(targets[0].active).toBe(false);
        expect((targets[0] as any).body.enable).toBe(false);
        expect(targets[1].active).toBe(true);
        expect((targets[1] as any).body.enable).toBe(true);
    });

    it('P0-1: resumes at first unbroken persisted vessel after a checkpoint wipe', () => {
        // Persist vessel-1 as broken before constructing boss
        strainHeartLogic.damageVessel('vessel-1', 100);
        const reloadedLogic = new StrainHeart(artery);

        const resumedBoss = new StrainHeartBoss(
            mockScene,
            400,
            200,
            [
                { id: 'vessel-1', x: 400, y: 120 },
                { id: 'vessel-2', x: 320, y: 260 },
                { id: 'vessel-3', x: 480, y: 260 }
            ],
            reloadedLogic,
            mockPlayer
        );

        expect(resumedBoss.getActiveVessel()?.id).toBe('vessel-2');
        const targets = resumedBoss.getVesselCombatTargets();
        expect(targets[0].active).toBe(false);
        expect(targets[1].active).toBe(true);
        targets[1].takeDamage(40, 'pierce');
        expect(resumedBoss.getActiveVessel()?.hp).toBe(60);
    });
});
