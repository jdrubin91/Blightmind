import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { Player } from '../../entities/Player';
import { HeartStone } from '../../entities/HeartStone';
import { LootSystem } from '../../systems/LootSystem';
import { BlightNightSystem } from '../../systems/BlightNightSystem';
import { SignalAlpha } from '../../entities/SignalAlpha';
import { BlightNightHorde } from '../../entities/BlightNightHorde';
import { WeaversWatch } from '../../ui/WeaversWatch';
import { DungeonScene } from '../../scenes/DungeonScene';
import { BlightArtery } from '../../dungeons/BlightArtery';
import { StrainHeart } from '../../dungeons/StrainHeart';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import { Owner } from '../../types';

function makeLocalStorageStub() {
    const store: Record<string, string> = {};
    const stub = {
        getItem: vi.fn((k: string) => (k in store ? store[k] : null)),
        setItem: vi.fn((k: string, v: string) => { store[k] = v; }),
        removeItem: vi.fn((k: string) => { delete store[k]; }),
        clear: vi.fn(() => { for (const k of Object.keys(store)) delete store[k]; })
    };
    vi.stubGlobal('localStorage', stub);
    return { store, stub };
}

function makeHeadlessScene(worldState: WorldState) {
    const gameEmit = vi.fn();
    const sceneEmit = vi.fn();
    const scene: any = {
        registry: { get: vi.fn((k: string) => (k === 'worldState' ? worldState : null)) },
        scale: { width: 1280, height: 720 },
        game: { events: { emit: gameEmit, on: vi.fn(), off: vi.fn() } },
        events: { emit: sceneEmit, on: vi.fn(), off: vi.fn() },
        textures: { exists: vi.fn(() => false) },
        anims: { exists: vi.fn(() => false), create: vi.fn(), generateFrameNumbers: vi.fn(() => []) },
        cameras: {
            main: {
                setBackgroundColor: vi.fn(),
                flash: vi.fn(),
                shake: vi.fn(),
                centerOn: vi.fn(),
                fadeIn: vi.fn(),
                startFollow: vi.fn(),
                setZoom: vi.fn(),
                setBounds: vi.fn(),
                worldView: { x: 0, y: 0, width: 640, height: 360 },
                zoom: 2
            }
        },
        time: { now: 1000, delayedCall: vi.fn((_ms: number, cb: () => void) => cb()) },
        tweens: { add: vi.fn(), killTweensOf: vi.fn() },
        input: {
            keyboard: {
                createCursorKeys: vi.fn(() => ({})),
                addKeys: vi.fn(() => ({})),
                on: vi.fn(),
                off: vi.fn()
            },
            activePointer: { isDown: false },
            gamepad: { gamepads: [] }
        },
        scene: {
            stop: vi.fn(),
            resume: vi.fn(),
            pause: vi.fn(),
            launch: vi.fn(),
            start: vi.fn(),
            bringToTop: vi.fn(),
            get: vi.fn(() => ({ syncPlayer: vi.fn() }))
        },
        add: {
            existing: vi.fn(),
            circle: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setRadius: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            rectangle: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setOrigin: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setFillStyle: vi.fn().mockReturnThis(),
                setStrokeStyle: vi.fn().mockReturnThis(),
                setSize: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            text: vi.fn(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setInteractive: vi.fn().mockReturnThis(),
                setText: vi.fn().mockReturnThis(),
                setColor: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                on: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            graphics: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                clear: vi.fn().mockReturnThis(),
                fillStyle: vi.fn().mockReturnThis(),
                fillRect: vi.fn().mockReturnThis(),
                fillCircle: vi.fn().mockReturnThis(),
                lineStyle: vi.fn().mockReturnThis(),
                strokeRect: vi.fn().mockReturnThis(),
                beginPath: vi.fn().mockReturnThis(),
                moveTo: vi.fn().mockReturnThis(),
                lineTo: vi.fn().mockReturnThis(),
                strokePath: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            sprite: vi.fn((x: number, y: number, key: string, frame?: number) => ({
                x, y, key, frame,
                setDepth: vi.fn().mockReturnThis(),
                setFrame: vi.fn().mockReturnThis(),
                setTint: vi.fn().mockReturnThis(),
                clearTint: vi.fn().mockReturnThis(),
                play: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            renderTexture: vi.fn(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                clear: vi.fn(),
                fill: vi.fn(),
                erase: vi.fn(),
                destroy: vi.fn()
            })),
            tileSprite: vi.fn(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                tilePositionX: 0,
                tilePositionY: 0,
                destroy: vi.fn()
            }))
        },
        physics: {
            world: { setBounds: vi.fn() },
            add: {
                existing: vi.fn((obj: any) => {
                    if (!obj.body) {
                        obj.body = {
                            enable: true,
                            setAllowGravity: vi.fn(),
                            setEnable: vi.fn(),
                            setSize: vi.fn(),
                            velocity: { x: 0, y: 0, set: vi.fn() }
                        };
                    }
                }),
                staticGroup: vi.fn(() => ({
                    create: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), refreshBody: vi.fn() }))
                })),
                staticSprite: vi.fn(() => ({
                    setVisible: vi.fn().mockReturnThis(),
                    refreshBody: vi.fn().mockReturnThis(),
                    setSize: vi.fn().mockReturnThis(),
                    body: { enable: true, setSize: vi.fn() }
                })),
                group: vi.fn(() => {
                    const members: any[] = [];
                    return {
                        add: vi.fn((m: any) => members.push(m)),
                        remove: vi.fn((m: any) => {
                            const idx = members.indexOf(m);
                            if (idx >= 0) members.splice(idx, 1);
                        }),
                        get: vi.fn(),
                        getChildren: () => members,
                        clear: vi.fn(() => { members.length = 0; })
                    };
                }),
                collider: vi.fn(),
                overlap: vi.fn()
            }
        }
    };
    return { scene, gameEmit, sceneEmit };
}

describe('Phase 9.2 — Vertical Slice Cross-System Integration Journeys', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('1. Legacy V1.2 Save Migration: hydrates save_v1_2.json through HostManager without data loss and populates all V2.0 defaults', async () => {
        const { store } = makeLocalStorageStub();
        const fixturePath = path.resolve(process.cwd(), 'src/core/__tests__/fixtures/save_v1_2.json');
        const legacyRaw = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

        // Keep timestamp fresh (< 6h) so exact migrated grid/inventory can be verified before offline drift
        legacyRaw.lastSaved = Date.now() - 60_000;
        store[GameConfig.save.storageKey] = JSON.stringify(legacyRaw);

        const worldState = new WorldState();
        const hostManager = new HostManager(worldState);
        await hostManager.initialize();

        // 10x10 legacy grid migrated cleanly into 100x100 centered at offset 45, with discovered boolean defined
        expect(worldState.getGrid().length).toBe(WorldState.GRID_SIZE);
        expect(worldState.getGrid()[0].length).toBe(WorldState.GRID_SIZE);
        expect(worldState.getCell(45 + 4, 45 + 4)?.owner).toBe(Owner.HUMAN);
        expect(worldState.getCell(45 + 4, 45 + 4)?.discovered).toBe(true);
        expect(worldState.getCell(45 + 0, 45 + 0)?.owner).toBe(Owner.BLIGHT);
        expect(worldState.getCell(45 + 0, 45 + 0)?.discovered).toBe(false);

        // Legacy economy, Heart-Stone, Beacons, Fortifications, Telemetry & Tags survive intact
        expect(worldState.getInventory()).toEqual({ threads: 145, relics: 2 });
        expect(worldState.getHeartStoneHp()).toBe(85);
        expect(worldState.getIsHeartStoneFallen()).toBe(false);
        expect(worldState.getBeacons()).toEqual([{ r: 48, c: 52 }]);
        expect(worldState.getStructures()).toEqual([
            expect.objectContaining({ id: 'wall_47_50', type: 'wall', hp: 90, maxHp: 90, repairCost: 0 })
        ]);
        expect(worldState.isEnemyTagged('legacy_stalker_1')).toBe(true);
        expect(worldState.getTelemetry().pierce).toBe(60);

        // Missing V2.0 fields hydrate cleanly with safe defaults
        expect(worldState.getAutoLootFilter()).toEqual({ scrap: true, wood: true, rubble: true });
        expect(worldState.getTutorialProgress()).toEqual({ currentStep: 0, completed: false, skipped: false });
        expect(worldState.isBlightNightPending()).toBe(false);
        expect(worldState.getArteryProgress('20_20')).toBeUndefined();
        expect(worldState.getTaggedLocations()).toEqual([]);
        expect(worldState.getPacks().length).toBeGreaterThan(0);

        const profile = worldState.getPlayerProfile();
        expect(profile.neuralSkills).toEqual(['momentum']);
        expect(profile.sparky.upgrades.legServos).toBe(1);
        expect(profile.currentMaxScarf).toBe(80);
        expect(profile.currentMaxScarf).toBeGreaterThanOrEqual(GameConfig.player.minMaxHealth);

        // Corrupt/legacy sub-floor Scarf max (< 30) also clamps safely to GameConfig.player.minMaxHealth (30)
        const subFloorSave = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
        subFloorSave.lastSaved = Date.now() - 60_000;
        subFloorSave.playerProfile.currentMaxScarf = 10;
        subFloorSave.playerProfile.scarf = 10;
        store[GameConfig.save.storageKey] = JSON.stringify(subFloorSave);

        const clampedState = new WorldState();
        await new HostManager(clampedState).initialize();
        expect(clampedState.getPlayerProfile().currentMaxScarf).toBe(GameConfig.player.minMaxHealth);
    });

    it('2. D14 Death, Scarf-Fragment, Double-Death & Heart-Stone Scarf Mending preserve Artery Neural Skills', () => {
        const worldState = new WorldState(42);
        // Seed unprotected human frontier cells outside Hollow Haven safe zone so blightSurge(3) has valid targets
        for (let c = 10; c < 18; c++) {
            worldState.updateCell(10, c, Owner.HUMAN, false);
        }
        worldState.getInventory().threads = 200;

        const { scene } = makeHeadlessScene(worldState);
        const inputStub: any = {
            poll: () => ({
                moveX: 0, moveY: 0, aimX: 0, aimY: 1,
                drawHeld: false, drawRelease: false,
                dodge: false, interact: false, watch: false, map: false,
                switchArrow: false, selectTrap: null, placeTrap: false
            })
        };
        const player = new Player(scene, 600, 700, { applyVelocity: vi.fn() } as any, inputStub);
        player.learnSkill('momentum');
        expect(player.hasSkill('momentum')).toBe(true);

        // First Death at (600, 700): loses 20 max Scarf (100 -> 80), drops fragment, triggers blightSurge(3)
        player.takeDamage(999);
        expect(player.getIsDead()).toBe(true);
        expect(player.getMaxHealth()).toBe(80);
        const frag1 = { x: player.x, y: player.y };
        worldState.getPlayerProfile().fragment = frag1;
        const humanBefore = worldState.getHumanCellCount();
        worldState.blightSurge(GameConfig.player.deathBlightSurgeCells);
        expect(humanBefore - worldState.getHumanCellCount()).toBe(GameConfig.player.deathBlightSurgeCells);
        expect(player.hasSkill('momentum')).toBe(true);

        // Respawn & Second Death at (900, 950) without recovering first fragment -> original fragment lost, max Scarf 80 -> 60
        player.respawn(900, 950);
        expect(player.getMaxHealth()).toBe(80);
        player.takeDamage(999);
        expect(player.getMaxHealth()).toBe(60);
        const frag2 = { x: player.x, y: player.y };
        worldState.getPlayerProfile().fragment = frag2;
        expect(worldState.getPlayerProfile().fragment).not.toEqual(frag1);
        expect(worldState.getPlayerProfile().fragment).toEqual({ x: 900, y: 950 });
        expect(player.hasSkill('momentum')).toBe(true);

        // Repeated deaths clamp strictly at 30 HP floor (never drops below minMaxHealth)
        for (let i = 0; i < 4; i++) {
            player.respawn(900, 950);
            player.takeDamage(999);
        }
        expect(player.getMaxHealth()).toBe(GameConfig.player.minMaxHealth);
        expect(player.hasSkill('momentum')).toBe(true);

        // Sync to WorldState and mend lost Scarf at Hollow Haven Heart-Stone via WeaversWatch
        const prof = worldState.getPlayerProfile();
        prof.maxScarf = player.getBaseMaxHealth(); // 100
        prof.currentMaxScarf = player.getMaxHealth(); // 30
        prof.scarf = player.getMaxHealth();
        prof.neuralSkills = Array.from(player.neuralSkills);
        worldState.setPlayerProfile(prof);

        const watch = new WeaversWatch() as any;
        const { scene: watchScene, gameEmit } = makeHeadlessScene(worldState);
        Object.assign(watch, {
            registry: watchScene.registry,
            scale: watchScene.scale,
            game: watchScene.game,
            add: watchScene.add,
            cameras: watchScene.cameras,
            input: watchScene.input,
            scene: watchScene.scene
        });
        watch.init({ nearHeartStone: true });
        watch.create();

        // Mend 4 times (+20, +20, +20, +10 capped at 100) -> costs 4 * 40 = 160 Threads
        expect(watch.tryMendScarfFromWatch()).toBe(true); // 30 -> 50
        expect(watch.tryMendScarfFromWatch()).toBe(true); // 50 -> 70
        expect(watch.tryMendScarfFromWatch()).toBe(true); // 70 -> 90
        expect(watch.tryMendScarfFromWatch()).toBe(true); // 90 -> 100
        expect(watch.tryMendScarfFromWatch()).toBe(false); // already full

        expect(worldState.getPlayerProfile().currentMaxScarf).toBe(100);
        expect(worldState.getPlayerProfile().scarf).toBe(100);
        expect(worldState.getInventory().threads).toBe(40);
        expect(worldState.getPlayerProfile().neuralSkills).toContain('momentum');
        expect(gameEmit).toHaveBeenCalledWith(Events.SCARF_MENDED, { currentMaxScarf: 100, scarf: 100 });
    });

    it('3. D13 Gameplay-Driven Blight Night Lifecycle (Artery -> 4m Prep -> 3 Waves w/ Signal-Alpha Aura -> Dawn) + Soft Game Over & Base Reclaim', () => {
        // ── Journey A: Artery Purification -> Dusk Threat -> Hollow Haven Prep -> 3-Wave Siege -> Dawn Victory ──
        const ws = new WorldState(7);
        const { scene, gameEmit } = makeHeadlessScene(ws);
        const baseX = GameConfig.world.margin + GameConfig.world.baseCenterCell * GameConfig.world.cellSize + GameConfig.world.cellSize / 2;
        const baseY = baseX;

        const mockPlayer: any = {
            x: baseX + 1000, // far away at purified Artery
            y: baseY + 1000,
            active: true,
            respawn: vi.fn(),
            setHealth: vi.fn()
        };
        const mockSpiderBot: any = { x: baseX, y: baseY, active: true, isDetached: false, startLooting: vi.fn() };
        const heartStone = new HeartStone(scene, baseX, baseY, ws.getHeartStoneHp());
        const lootSystem = new LootSystem(scene, ws, mockPlayer, mockSpiderBot);
        const bns = new BlightNightSystem(scene, ws, mockPlayer, heartStone, lootSystem, new Map());

        const tunnels = ws.getTunnels();
        ws.purifyArtery(tunnels[0].r, tunnels[0].c, 6);
        expect(ws.isBlightNightPending()).toBe(true);

        // Far from Hollow Haven -> emits pending Dusk Threat without starting prep countdown yet
        bns.update(1000, 16);
        expect(bns.getIsWarning()).toBe(false);
        expect(gameEmit).toHaveBeenCalledWith(Events.BLIGHT_NIGHT_WARNING, { pending: true, active: false, remainingMs: 0 });

        // Weaver returns within 240px of Hollow Haven -> 4-minute prep countdown begins
        mockPlayer.x = baseX + 40;
        mockPlayer.y = baseY;
        bns.update(2000, 16);
        expect(bns.getIsWarning()).toBe(true);
        expect(bns.getWarningTimeRemainingMs()).toBe(GameConfig.blightNight.prepCountdownMs);

        // Advance past 4-minute countdown -> Blight Night starts & spawns Wave 1 with Signal-Alpha
        bns.update(3000, GameConfig.blightNight.prepCountdownMs + 100);
        expect(bns.getIsActive()).toBe(true);
        expect(ws.isBlightNightPending()).toBe(false);
        expect(gameEmit).toHaveBeenCalledWith(Events.BLIGHT_NIGHT_STARTED);

        // Verify Signal-Alpha 30% armor aura reduces incoming damage on nearby horde
        const hordeList = bns.getHordeEntities();
        const alpha = hordeList.find(e => e instanceof SignalAlpha) as SignalAlpha;
        const grunt = hordeList.find(e => e instanceof BlightNightHorde && !(e instanceof SignalAlpha)) as BlightNightHorde;
        expect(alpha).toBeDefined();
        expect(grunt).toBeDefined();
        grunt.x = alpha.x + 10;
        grunt.y = alpha.y;
        alpha.applyAura([grunt]);
        const hpBefore = grunt.getHp();
        grunt.takeDamage(10); // 10 * (1 - 0.30) = 7 dmg
        expect(hpBefore - grunt.getHp()).toBeCloseTo(7, 5);

        // Spawn Waves 2 and 3, defeat all horde -> Dawn Victory awards +100 Threads
        const threadsBeforeDawn = ws.getInventory().threads;
        bns.spawnWave();
        bns.spawnWave();
        for (const e of bns.getHordeEntities()) {
            e.active = false;
        }
        bns.update(4000, 16);

        expect(bns.getIsActive()).toBe(false);
        expect(gameEmit).toHaveBeenCalledWith(Events.BLIGHT_NIGHT_ENDED);
        expect(ws.getInventory().threads).toBe(threadsBeforeDawn + GameConfig.blightNight.dawnVictoryThreads);

        // ── Journey B: Soft Game Over -> Corrupt Base Zone -> Base Reclaim restores Heart-Stone to 50 HP ──
        bns.startNight();
        heartStone.takeDamage(999);
        ws.setHeartStoneHp(0);
        bns.handleSoftGameOver();

        expect(ws.getIsHeartStoneFallen()).toBe(true);
        expect(ws.getCell(GameConfig.world.baseCenterCell, GameConfig.world.baseCenterCell)?.owner).toBe(Owner.BLIGHT);
        expect(mockPlayer.respawn).toHaveBeenCalledTimes(1);
        const [rx, ry] = mockPlayer.respawn.mock.calls[0];
        const respawnDistCells = Math.hypot((rx - baseX) / GameConfig.world.cellSize, (ry - baseY) / GameConfig.world.cellSize);
        expect(respawnDistCells).toBeGreaterThanOrEqual(GameConfig.blightNight.softGameOverRespawnCells - 2);

        // Enter Base Reclaim dungeon and shatter the Corrupted Heart-Stone (10 hits)
        const reclaimScene = new DungeonScene() as any;
        const { scene: reclaimHarness } = makeHeadlessScene(ws);
        Object.assign(reclaimScene, reclaimHarness);
        reclaimScene.init({ isBaseReclaim: true, artery: { r: 50, c: 50 } });
        reclaimScene.create();

        for (let hit = 0; hit < 10; hit++) {
            reclaimScene.player.x = reclaimScene.corruptedHeartStoneSprite.x;
            reclaimScene.player.y = reclaimScene.corruptedHeartStoneSprite.y;
            reclaimScene.inputManager = { poll: () => ({ interact: true }) };
            reclaimScene['handleInteractions']();
        }

        expect(ws.getHeartStoneHp()).toBe(50);
        expect(ws.getIsHeartStoneFallen()).toBe(false);
        expect(ws.getCell(GameConfig.world.baseCenterCell, GameConfig.world.baseCenterCell)?.owner).toBe(Owner.HUMAN);
    });

    it('4. Phase 6.6 Artery Checkpoint Persistence & 5%/hr Regen survive full HostManager save/reload', async () => {
        makeLocalStorageStub();
        const t0 = 1_750_000_000_000;
        vi.spyOn(Date, 'now').mockReturnValue(t0);

        const ws1 = new WorldState(99);
        const artery1 = new BlightArtery(ws1, 20, 20);
        const heart1 = new StrainHeart(artery1);

        // Break vessel-1 completely and deal 60 dmg to vessel-2 (leaving 40/100 HP)
        heart1.damageVessel('vessel-1', 100, t0);
        heart1.damageVessel('vessel-2', 60, t0);
        // Simulate Weaver wipe -> starts 5%/hr regen clock on remaining unbroken vessels
        heart1.startRegen(t0);

        const host1 = new HostManager(ws1);
        host1.saveState();

        // Advance wall clock by 4 hours (4 * 5% = +20% of 100 = +20 HP on vessel-2; vessel-1 stays broken!)
        const tAfter4h = t0 + 4 * 60 * 60 * 1000;
        vi.spyOn(Date, 'now').mockReturnValue(tAfter4h);

        const ws2 = new WorldState();
        const host2 = new HostManager(ws2);
        await host2.initialize();

        const savedProgress = ws2.getArteryProgress(artery1.getTunnelKey());
        expect(savedProgress).toBeDefined();
        expect(savedProgress!.brokenVessels).toEqual(['vessel-1']);

        // Re-entering StrainHeart auto-applies 5%/hr regen since regenStartedAt
        const artery2 = new BlightArtery(ws2, 20, 20);
        const heart2 = new StrainHeart(artery2);
        const vessels = heart2.getVessels();

        expect(vessels[0]).toMatchObject({ id: 'vessel-1', isBroken: true, hp: 0 });
        expect(vessels[1].id).toBe('vessel-2');
        expect(vessels[1].isBroken).toBe(false);
        expect(vessels[1].hp).toBeCloseTo(60, 5); // 40 + 20% of 100
        expect(vessels[2]).toMatchObject({ id: 'vessel-3', isBroken: false, hp: 100 });
    });
});
