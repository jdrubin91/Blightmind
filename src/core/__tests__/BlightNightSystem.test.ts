import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BlightNightSystem } from '../../systems/BlightNightSystem';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { FortificationEntity } from '../../entities/FortificationEntity';
import { SignalAlpha } from '../../entities/SignalAlpha';
import { Wall } from '../../entities/Fortification';

describe('BlightNightSystem (Phase 5)', () => {
    let mockScene: any;
    let worldState: WorldState;
    let mockPlayer: any;
    let mockHeartStone: any;
    let mockLootSystem: any;
    let mockFortifications: Map<string, FortificationEntity>;
    let hostManager: HostManager;

    beforeEach(() => {
        worldState = new WorldState();
        hostManager = new HostManager(worldState);

        mockScene = {
            add: {
                existing: vi.fn(),
                sprite: vi.fn().mockReturnValue({ setDepth: vi.fn(), setFrame: vi.fn(), setVisible: vi.fn(), destroy: vi.fn() }),
                circle: vi.fn().mockReturnValue({ setDepth: vi.fn(), destroy: vi.fn() }),
                text: vi.fn().mockReturnValue({ setOrigin: vi.fn(), setDepth: vi.fn(), setText: vi.fn(), setColor: vi.fn(), destroy: vi.fn() }),
                rectangle: vi.fn().mockReturnValue({ setDepth: vi.fn(), setOrigin: vi.fn(), setVisible: vi.fn(), destroy: vi.fn(), setFillStyle: vi.fn() })
            },
            physics: {
                add: {
                    existing: vi.fn(),
                    staticSprite: vi.fn().mockReturnValue({ setVisible: vi.fn(), setSize: vi.fn(), body: { enable: true } }),
                    group: vi.fn().mockReturnValue({ get: vi.fn() })
                }
            },
            cameras: {
                main: {
                    setBackgroundColor: vi.fn(),
                    flash: vi.fn(),
                    shake: vi.fn(),
                    centerOn: vi.fn(),
                    fadeIn: vi.fn()
                }
            },
            game: {
                events: {
                    emit: vi.fn()
                }
            },
            time: {
                delayedCall: vi.fn((_ms, cb) => cb())
            },
            input: {
                keyboard: {
                    on: vi.fn()
                }
            },
            events: {
                emit: vi.fn(),
                on: vi.fn()
            }
        };

        mockPlayer = {
            x: 2080,
            y: 2080,
            active: true,
            respawn: vi.fn(),
            setHealth: vi.fn()
        };

        mockHeartStone = {
            x: 2080,
            y: 2080,
            takeDamage: vi.fn().mockReturnValue(90),
            getHp: vi.fn().mockReturnValue(100)
        };

        mockLootSystem = {
            spawnEnemyDrop: vi.fn()
        };

        mockFortifications = new Map();
    });

    it('5.4: computes flow field from Heart-Stone [50,50] where walls have cost 50', () => {
        // Place a wall at [49, 50]
        const wall = new Wall();
        worldState.addStructure(wall.toRecord(49, 50));

        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        // Vector at center [50, 50] is 0
        const centerVec = system.getFlowVectorAt(2080, 2080);
        expect(centerVec.x).toBe(0);
        expect(centerVec.y).toBe(0);

        // Vector near base points toward center [50, 50]
        const southVec = system.getFlowVectorAt(2080, 2160); // 2 cells south (r = 52, c = 50)
        expect(southVec.y).toBeLessThan(0); // moves north (negative Y in screen coords)
    });

    it('5.5 & 5.6: spawns wave sized based on world age and spawns Signal-Alphas with armor aura', () => {
        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        system.spawnWave();
        const horde = system.getHordeEntities();
        expect(horde.length).toBeGreaterThanOrEqual(5); // base wave size (4 + at least 1 signal-alpha)

        // Verify Signal-Alpha dropped bounty on defeat
        const alpha = horde.find(e => e instanceof SignalAlpha);
        expect(alpha).toBeDefined();

        system.onEnemyDefeated(alpha);
        expect(mockLootSystem.spawnEnemyDrop).toHaveBeenCalledWith(alpha!.x, alpha!.y, true);
    });

    it('5.5: Signal-Alpha aura applies 30% damage reduction', () => {
        const mockEntity: any = { active: true, _signalArmored: false };
        const dummyAlpha = new SignalAlpha(mockScene, 100, 100, { x: 200, y: 200 });

        mockEntity.x = 110;
        mockEntity.y = 100;
        dummyAlpha.applyAura([mockEntity as any]);

        expect(mockEntity._signalArmored).toBe(true);

        const reducedDmg = SignalAlpha.applyArmorReduction(10, mockEntity);
        expect(reducedDmg).toBe(7); // 10 * (1 - 0.3) = 7
    });

    it('5.7: Soft Game Over corrupts base zone and respawns Weaver far from base', () => {
        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        system.handleSoftGameOver();

        expect(worldState.getIsHeartStoneFallen()).toBe(true);
        expect(worldState.getCell(50, 50)?.owner).toBe('blight');
        expect(mockPlayer.respawn).toHaveBeenCalled();
        expect(mockPlayer.setHealth).toHaveBeenCalledWith(30);
    });

    it('5.8: calculates offline fortification mitigation and returns status report', () => {
        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications,
            hostManager
        );

        // Simulate 25 hours offline
        worldState.setLastSaved(Date.now() - 25 * 3600 * 1000);
        worldState.addStructure(new Wall().toRecord(48, 50)); // Wall absorbs 8

        const report = system.checkOfflineBlightNight();
        expect(report).toContain('While you slept');
        expect(report).toContain('Fortifications absorbed: 8');
        expect(worldState.getHeartStoneHp()).toBe(73); // 100 - (35 - 8) = 73
    });
});
