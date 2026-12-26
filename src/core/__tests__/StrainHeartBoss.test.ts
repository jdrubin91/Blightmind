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

    it('P2-13: clears white hit-flash tint on broken vessels immediately and when 60ms timer fires after deactivation', () => {
        const delayedQueue: Array<{ ms: number; cb: () => void }> = [];
        const deferredScene: any = {
            add: {
                sprite: vi.fn().mockImplementation((x, y, key, frame) => {
                    const spr: any = {
                        x,
                        y,
                        key,
                        frame,
                        active: true,
                        scene: null,
                        tintedWhite: false,
                        setDepth: vi.fn().mockReturnThis(),
                        setScale: vi.fn().mockReturnThis(),
                        setAlpha: vi.fn().mockReturnThis(),
                        setFrame: vi.fn(function (this: any, f: number) { this.frame = f; return this; }),
                        setActive: vi.fn(function (this: any, a: boolean) { this.active = a; return this; }),
                        setTintFill: vi.fn(function (this: any) { this.tintedWhite = true; return this; }),
                        clearTint: vi.fn(function (this: any) { this.tintedWhite = false; return this; }),
                        play: vi.fn().mockReturnThis(),
                        destroy: vi.fn(function (this: any) { this.scene = undefined; })
                    };
                    spr.scene = deferredScene;
                    return spr;
                }),
                graphics: vi.fn().mockReturnValue({
                    setDepth: vi.fn().mockReturnThis(),
                    clear: vi.fn().mockReturnThis(),
                    fillStyle: vi.fn().mockReturnThis(),
                    fillRect: vi.fn().mockReturnThis()
                })
            },
            anims: { exists: vi.fn().mockReturnValue(true) },
            events: { emit: vi.fn() },
            time: {
                delayedCall: vi.fn((ms: number, cb: () => void) => {
                    delayedQueue.push({ ms, cb });
                })
            }
        };

        const freshArtery = new BlightArtery(new WorldState(), 25, 25);
        const deferredBoss = new StrainHeartBoss(
            deferredScene,
            400,
            200,
            [
                { id: 'vessel-1', x: 400, y: 120 },
                { id: 'vessel-2', x: 320, y: 260 },
                { id: 'vessel-3', x: 480, y: 260 }
            ],
            new StrainHeart(freshArtery),
            mockPlayer
        );

        const vessel1Sprite = deferredBoss.getVesselEntities()[0].sprite as any;
        expect(vessel1Sprite.active).toBe(true);

        // Breaking shot triggers 60ms white flash AND transitions vessel to broken frame 3 + active=false
        deferredBoss.takeDamage(100);
        expect(vessel1Sprite.setTintFill).toHaveBeenCalledWith(0xffffff);
        expect(vessel1Sprite.frame).toBe(3);
        expect(vessel1Sprite.active).toBe(false);
        // syncVesselStates immediately cleared tint so broken vessel is not stuck white
        expect(vessel1Sprite.clearTint).toHaveBeenCalled();
        expect(vessel1Sprite.tintedWhite).toBe(false);

        // Even if tinted again before the 60ms flash callback fires on the deactivated non-destroyed sprite,
        // the callback clears tint cleanly instead of aborting on active === false.
        vessel1Sprite.tintedWhite = true;
        vessel1Sprite.clearTint.mockClear();
        const flashEntry = delayedQueue.find(e => e.ms === 60);
        expect(flashEntry).toBeDefined();
        flashEntry!.cb();
        expect(vessel1Sprite.clearTint).toHaveBeenCalledTimes(1);
        expect(vessel1Sprite.tintedWhite).toBe(false);
    });
});
