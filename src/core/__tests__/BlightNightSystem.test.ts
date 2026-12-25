import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BlightNightSystem } from '../../systems/BlightNightSystem';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { FortificationEntity } from '../../entities/FortificationEntity';
import { SignalAlpha } from '../../entities/SignalAlpha';
import { Wall } from '../../entities/Fortification';
import { CombatSystem } from '../../systems/CombatSystem';
import { ProjectileSystem } from '../../systems/ProjectileSystem';
import { TelemetryBuffer } from '../TelemetryBuffer';
import { Events } from '../../config/Events';
import { DamageType } from '../../types';
import { DebugFlags } from '../../config/DebugFlags';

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

    it('P0-1: registers horde & SignalAlpha in CombatSystem group and drops Pure Scarf-Thread on SignalAlpha death', () => {
        const listeners = new Map<string, Function[]>();
        const groupEntries: any[] = [];
        mockScene.events = {
            on: vi.fn((ev: string, fn: Function) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev)!.push(fn);
            }),
            emit: vi.fn((ev: string, ...args: any[]) => {
                for (const fn of listeners.get(ev) ?? []) fn(...args);
            })
        };
        mockScene.physics.add.overlap = vi.fn();
        mockScene.physics.add.group = vi.fn(() => ({
            entries: groupEntries,
            add: vi.fn((item: any) => groupEntries.push(item)),
            remove: vi.fn((item: any) => {
                const idx = groupEntries.indexOf(item);
                if (idx !== -1) groupEntries.splice(idx, 1);
            }),
            getChildren: () => groupEntries,
            get: vi.fn()
        }));

        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        const projectiles = new ProjectileSystem(mockScene);
        const spiderBot: any = {
            active: true,
            x: 0,
            y: 0,
            checkPreLethalIntercept: vi.fn(() => false),
            performAttack: vi.fn()
        };
        const combat = new CombatSystem(mockScene, mockPlayer, spiderBot, projectiles, new TelemetryBuffer({}));
        combat.registerEnemyGroup(system.getHordeGroup());

        // Wire MainScene's SIGNAL_ALPHA_DEFEATED -> system.onEnemyDefeated listener
        mockScene.events.on(Events.SIGNAL_ALPHA_DEFEATED, (enemy: any) => {
            system.onEnemyDefeated(enemy);
        });

        system.spawnWave();
        const hordeGroup = system.getHordeGroup() as any;
        expect(hordeGroup.getChildren().length).toBeGreaterThanOrEqual(5);

        // Verify physics overlaps registered for damageArrows, trackingArrows, and turretBolts against hordeGroup
        expect(mockScene.physics.add.overlap).toHaveBeenCalledWith(projectiles.damageArrows, hordeGroup, expect.any(Function));
        expect(mockScene.physics.add.overlap).toHaveBeenCalledWith(projectiles.trackingArrows, hordeGroup, expect.any(Function));
        expect(mockScene.physics.add.overlap).toHaveBeenCalledWith(projectiles.turretBolts, hordeGroup, expect.any(Function));

        const alpha = hordeGroup.getChildren().find((e: any) => e instanceof SignalAlpha) as SignalAlpha;
        expect(alpha).toBeDefined();

        // Kill SignalAlpha via CombatSystem arrow hits
        const arrow: any = {
            active: true,
            arrowType: 'damage',
            damage: 100,
            damageType: DamageType.HOLY,
            pierceCount: 0,
            setActive: vi.fn(),
            setVisible: vi.fn(),
            body: { stop: vi.fn(), enable: true }
        };
        combat.handleArrowHitEnemy(arrow, alpha as any);

        // SignalAlpha emitted Events.SIGNAL_ALPHA_DEFEATED with itself (instanceof SignalAlpha) -> Pure Scarf-Thread dropped!
        expect(mockScene.events.emit).toHaveBeenCalledWith(Events.SIGNAL_ALPHA_DEFEATED, alpha);
        expect(mockLootSystem.spawnEnemyDrop).toHaveBeenCalledWith(alpha.x, alpha.y, true);
    });

    it('P1-3: gates F1 debug Blight Night hotkey behind DebugFlags.enabled', () => {
        try {
            // Disabled outside ?debug=1
            DebugFlags.setDebugOverride(false);
            const offCalls: string[] = [];
            const offScene = {
                ...mockScene,
                input: { keyboard: { on: vi.fn((ev: string) => offCalls.push(ev)), off: vi.fn() } }
            };
            const offSys = new BlightNightSystem(
                offScene,
                worldState,
                mockPlayer,
                mockHeartStone,
                mockLootSystem,
                mockFortifications,
                hostManager
            );
            expect(offCalls).not.toContain('keydown-F1');
            offSys.destroy();

            // Enabled when ?debug=1
            DebugFlags.setDebugOverride(true);
            const onHandlers = new Map<string, Function>();
            const onScene = {
                ...mockScene,
                input: {
                    keyboard: {
                        on: vi.fn((ev: string, fn: Function) => onHandlers.set(ev, fn)),
                        off: vi.fn((ev: string) => onHandlers.delete(ev))
                    }
                }
            };
            const onSys = new BlightNightSystem(
                onScene,
                worldState,
                mockPlayer,
                mockHeartStone,
                mockLootSystem,
                mockFortifications,
                hostManager
            );
            expect(onHandlers.has('keydown-F1')).toBe(true);
            const f1Event = { preventDefault: vi.fn() };
            onHandlers.get('keydown-F1')!(f1Event);
            expect(f1Event.preventDefault).toHaveBeenCalledTimes(1);
            expect(onSys.getIsWarning()).toBe(true);
            onSys.destroy();
            expect(onHandlers.has('keydown-F1')).toBe(false);
        } finally {
            DebugFlags.setDebugOverride(null);
        }
    });

    it('D13: post-Artery Dusk Threat waits until Weaver returns near Hollow Haven, then starts 4m prep countdown', () => {
        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        // Purifying 1st Artery sets pendingBlightNight = true
        const { allPurified } = worldState.purifyArtery(55, 55, 6);
        expect(allPurified).toBe(false);
        expect(worldState.isBlightNightPending()).toBe(true);

        // Weaver is far away from Hollow Haven [2080, 2080] -> stays in Dusk Threat, countdown NOT started
        mockPlayer.x = 400;
        mockPlayer.y = 400;
        system.update(1000, 16);
        expect(system.getIsWarning()).toBe(false);
        expect(system.getIsActive()).toBe(false);
        expect(mockScene.game.events.emit).toHaveBeenCalledWith(
            Events.BLIGHT_NIGHT_WARNING,
            expect.objectContaining({ pending: true })
        );

        // Weaver returns within havenTriggerRadiusPx (240px) of Hollow Haven -> 4 min (240_000ms) prep countdown starts
        mockPlayer.x = 2080 + 100;
        mockPlayer.y = 2080;
        system.update(2000, 16);
        expect(system.getIsWarning()).toBe(true);
        expect(system.getWarningTimeRemainingMs()).toBe(240_000);
        expect(mockScene.game.events.emit).toHaveBeenCalledWith(
            Events.BLIGHT_NIGHT_WARNING,
            expect.objectContaining({ active: true, remainingMs: 240_000 })
        );

        // Advance full 4 min prep -> Blight Night starts and clears pending flag
        system.update(242_000, 240_000);
        expect(system.getIsWarning()).toBe(false);
        expect(system.getIsActive()).toBe(true);
        expect(worldState.isBlightNightPending()).toBe(false);
    });

    it('P2-10: findNearestBlightFrontiers prefers BLIGHT cells >= minWaveSpawnRadiusCells (9) and falls back if none remain far', () => {
        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        // Corrupt a cell very close to base (dist = 4 < 9) while distant Blight also exists
        worldState.updateCell(54, 50, 'blight' as any);
        const preferred = system.findNearestBlightFrontiers(4);
        expect(preferred.length).toBeGreaterThan(0);
        for (const cell of preferred) {
            const dist = Math.hypot(cell.r - 50, cell.c - 50);
            expect(dist).toBeGreaterThanOrEqual(9);
        }

        // Convert entire grid to HUMAN except one close BLIGHT cell (dist = 4) -> graceful fallback
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                worldState.updateCell(r, c, 'human' as any);
            }
        }
        worldState.updateCell(54, 50, 'blight' as any);
        const fallback = system.findNearestBlightFrontiers(4);
        expect(fallback).toEqual([{ r: 54, c: 50 }]);
    });

    it('P0 regression: destroy() succeeds safely when Phaser shutdown already destroyed hordeGroup.children', () => {
        const system = new BlightNightSystem(
            mockScene,
            worldState,
            mockPlayer,
            mockHeartStone,
            mockLootSystem,
            mockFortifications
        );

        // Simulate Phaser PhysicsGroup after SceneManager.shutdown(): children is undefined so clear() would throw
        const brokenPhaserGroup: any = {
            children: undefined,
            clear: vi.fn(function (this: any) {
                return this.children.size;
            })
        };
        (system as any).hordeGroup = brokenPhaserGroup;

        expect(() => system.destroy()).not.toThrow();
        expect(brokenPhaserGroup.clear).not.toHaveBeenCalled();
    });
});
