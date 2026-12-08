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
});
