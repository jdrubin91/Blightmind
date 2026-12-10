import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TrapSystem } from '../../systems/TrapSystem';
import { WorldState } from '../WorldState';
import { TrapInventory } from '../../traps/TrapInventory';
import { VineSnare } from '../../traps/VineSnare';
import { GlassSpikes } from '../../traps/GlassSpikes';
import { Noisemaker } from '../../traps/Noisemaker';
import { Stalker } from '../../entities/Stalker';
import { BlightNightHorde } from '../../entities/BlightNightHorde';
import { HudScene } from '../../scenes/HudScene';
import { WeaversWatch } from '../../ui/WeaversWatch';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import { InputState } from '../../types';

function createEmptyInput(overrides: Partial<InputState> = {}): InputState {
    return {
        moveX: 0,
        moveY: 0,
        aimX: 0,
        aimY: 1,
        drawHeld: false,
        drawRelease: false,
        dodge: false,
        interact: false,
        watch: false,
        map: false,
        switchArrow: false,
        selectTrap: null,
        placeTrap: false,
        ...overrides
    };
}

function createMockScene() {
    const overlaps: Array<{ a: any; b: any; cb: (o1: any, o2: any) => void }> = [];
    const scene: any = {
        time: { now: 1000, delayedCall: vi.fn() },
        add: { existing: vi.fn() },
        physics: {
            add: {
                existing: vi.fn(),
                overlap: vi.fn((a: any, b: any, cb: (o1: any, o2: any) => void) => {
                    overlaps.push({ a, b, cb });
                })
            }
        },
        events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
        game: { events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } }
    };
    return { scene, overlaps };
}

describe('P0-2: TrapSystem, Live Placement & Unified Inventory', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    it('selects slots 1/2/3, places traps at Weaver feet, and decrements WorldState profile.traps', () => {
        const { scene } = createMockScene();
        const worldState = new WorldState();
        const player = { x: 420, y: 580, active: true };
        const trapSystem = new TrapSystem(scene, worldState, player, {
            isDungeonMode: false,
            playerId: 'weaver-1'
        });

        // Default slot 1 = VineSnare
        expect(trapSystem.getSelectedTrap()).toBe('vineSnare');
        const vine = trapSystem.handleInput(createEmptyInput({ placeTrap: true }), 1000);
        expect(vine).toBeInstanceOf(VineSnare);
        expect(vine?.x).toBe(420);
        expect(vine?.y).toBe(580);
        expect(worldState.getPlayerProfile().traps.vineSnare).toBe(2);

        // Select slot 2 = GlassSpikes and place
        const glass = trapSystem.handleInput(createEmptyInput({ selectTrap: 2, placeTrap: true }), 1100);
        expect(trapSystem.getSelectedTrap()).toBe('glassSpikes');
        expect(glass).toBeInstanceOf(GlassSpikes);
        expect(worldState.getPlayerProfile().traps.glassSpikes).toBe(2);

        // Select slot 3 = Noisemaker and place
        const noise = trapSystem.handleInput(createEmptyInput({ selectTrap: 3, placeTrap: true }), 1200);
        expect(trapSystem.getSelectedTrap()).toBe('noisemaker');
        expect(noise).toBeInstanceOf(Noisemaker);
        expect(worldState.getPlayerProfile().traps.noisemaker).toBe(2);

        expect(scene.events.emit).toHaveBeenCalledWith(Events.TRAP_SELECTED, { slot: 2, type: 'glassSpikes' });
        expect(scene.events.emit).toHaveBeenCalledWith(Events.TRAP_PLACED, expect.objectContaining({
            type: 'noisemaker',
            x: 420,
            y: 580,
            remaining: 2
        }));

        // Shutdown cleans up active traps
        expect(trapSystem.getActiveTraps().length).toBe(3);
        trapSystem.destroy();
        expect(trapSystem.getActiveTraps().length).toBe(0);
    });

    it('triggers VineSnare and GlassSpikes via physics overlap against both Stalker and BlightNightHorde', () => {
        const { scene, overlaps } = createMockScene();
        const worldState = new WorldState();
        const player = { x: 200, y: 200, active: true, body: { velocity: { x: 0, y: 0 } } };
        const trapSystem = new TrapSystem(scene, worldState, player, {
            isDungeonMode: false,
            playerId: 'weaver-2'
        });

        const stalker = new Stalker(scene, 200, 200, player as any, {});
        const horde = new BlightNightHorde(scene, 200, 200, { x: 500, y: 500 });
        const stalkerGroup = { getChildren: () => [stalker] };
        const hordeGroup = { getChildren: () => [horde] };

        trapSystem.registerEnemyGroup(stalkerGroup);
        trapSystem.registerEnemyGroup(hordeGroup);

        // 1. Place VineSnare and trigger overlap with Stalker
        const vine = trapSystem.handleInput(createEmptyInput({ selectTrap: 1, placeTrap: true }), 1000) as VineSnare;
        const stunSpy = vi.spyOn(stalker, 'stun');
        const vineOverlap = overlaps.find(o => o.a === vine && o.b === stalkerGroup);
        expect(vineOverlap).toBeDefined();
        vineOverlap!.cb(vine, stalker);

        expect(stunSpy).toHaveBeenCalledWith(GameConfig.traps.vineSnareRootMs, 1000);
        expect(vine.active).toBe(false);

        // 2. Place GlassSpikes and trigger overlap with BlightNightHorde
        const glass = trapSystem.handleInput(createEmptyInput({ selectTrap: 2, placeTrap: true }), 1500) as GlassSpikes;
        const baseHordeSpeed = horde.getEffectiveSpeed();
        const glassOverlap = overlaps.find(o => o.a === glass && o.b === hordeGroup);
        expect(glassOverlap).toBeDefined();
        glassOverlap!.cb(glass, horde);

        expect(horde.getEffectiveSpeed()).toBeCloseTo(baseHordeSpeed * (1 - GameConfig.traps.glassSpikesSpeedPenalty));
        expect(glass.active).toBe(false);

        // 3. Place VineSnare and trigger overlap with BlightNightHorde (clock alignment check)
        const vine2 = trapSystem.handleInput(createEmptyInput({ selectTrap: 1, placeTrap: true }), 2000) as VineSnare;
        scene.time.now = 2000;
        const vineHordeOverlap = overlaps.find(o => o.a === vine2 && o.b === hordeGroup);
        vineHordeOverlap!.cb(vine2, horde);
        horde.update(2500);
        expect((horde.body as any).velocity.x).toBe(0);
        expect((horde.body as any).velocity.y).toBe(0);
        // After 5000ms root expires (at t=7500), horde resumes movement
        horde.update(7500);
        expect((horde.body as any).velocity.x).toBeGreaterThan(0);
    });

    it('lures enemies within radius when Noisemaker is placed and expires after duration', () => {
        const { scene } = createMockScene();
        const worldState = new WorldState();
        const player = { x: 100, y: 100, active: true, body: { velocity: { x: 0, y: 0 } } };
        const trapSystem = new TrapSystem(scene, worldState, player, {
            isDungeonMode: true,
            playerId: 'weaver-3'
        });

        const nearEnemy = new Stalker(scene, 180, 100, player as any, {});
        const farEnemy = new Stalker(scene, 700, 700, player as any, {});
        trapSystem.registerEnemyGroup({ getChildren: () => [nearEnemy, farEnemy] });

        const noise = trapSystem.handleInput(createEmptyInput({ selectTrap: 3, placeTrap: true }), 1000) as Noisemaker;
        expect(noise).toBeInstanceOf(Noisemaker);
        expect(nearEnemy.isLured(1500)).toBe(true);
        expect(farEnemy.isLured(1500)).toBe(false);

        // Dungeon mode forbids restock
        expect(trapSystem.restock()).toBe(false);
        expect(worldState.getPlayerProfile().traps.noisemaker).toBe(2);

        // Expire after noisemakerDurationMs
        trapSystem.update(1000 + GameConfig.traps.noisemakerDurationMs);
        expect(noise.active).toBe(false);
        expect(trapSystem.getActiveTraps()).toHaveLength(0);
    });

    it('keeps trap counts strictly unified across WorldState, TrapSystem, HudScene, and WeaversWatch', () => {
        const { scene } = createMockScene();
        const worldState = new WorldState();
        const player = { x: 100, y: 100, active: true };
        const trapSystem = new TrapSystem(scene, worldState, player, {
            isDungeonMode: false,
            playerId: 'local-weaver'
        });

        // Deploy 1 Vine-Snare and 2 Glass-Spikes
        trapSystem.handleInput(createEmptyInput({ selectTrap: 1, placeTrap: true }), 1000);
        trapSystem.handleInput(createEmptyInput({ selectTrap: 2, placeTrap: true }), 1100);
        trapSystem.handleInput(createEmptyInput({ selectTrap: 2, placeTrap: true }), 1200);

        // Verify HudScene reads the exact unified counts + selected trap
        const hud = new HudScene() as any;
        hud.registry = { get: () => worldState };
        hud.scene = {
            get: (key: string) => key === 'MainScene'
                ? { scene: { isActive: () => true }, getSelectedTrap: () => trapSystem.getSelectedTrap() }
                : null
        };
        const setTrapText = vi.fn();
        hud.threadText = { setText: vi.fn() };
        hud.trapText = { setText: setTrapText };
        hud.update();

        expect(setTrapText).toHaveBeenCalledWith('TRAPS [T]: 1:VINE(2) [2:GLASS(1)] 3:NOISE(3)');

        // Verify WeaversWatch reads the exact same unified counts via WorldState
        const createdTexts: string[] = [];
        const watch = new WeaversWatch() as any;
        watch.registry = { get: () => worldState };
        watch.scale = { width: 800, height: 600 };
        watch.add = {
            rectangle: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis() })),
            text: vi.fn((_x: number, _y: number, txt: string) => {
                createdTexts.push(txt);
                const obj: any = {
                    setOrigin: vi.fn(),
                    setScrollFactor: vi.fn(),
                    setInteractive: vi.fn(),
                    setVisible: vi.fn(),
                    setColor: vi.fn(),
                    setText: vi.fn(),
                    on: vi.fn()
                };
                for (const k of Object.keys(obj)) obj[k].mockReturnValue(obj);
                return obj;
            }),
            graphics: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), fillStyle: vi.fn(), fillRect: vi.fn(), fillCircle: vi.fn(), clear: vi.fn() }))
        };
        watch.input = { keyboard: { on: vi.fn() } };
        watch.cameras = { main: { flash: vi.fn() } };
        watch.scene = { stop: vi.fn() };
        watch.init({});
        watch.create();

        expect(createdTexts).toContain('● Vine-Snare: 2');
        expect(createdTexts).toContain('● Glass-Spikes: 1');
        expect(createdTexts).toContain('● Noisemaker: 3');

        // Restock at Heart-Stone replenishes back to 3/3/3 everywhere
        expect(trapSystem.restock()).toBe(true);
        expect(worldState.getPlayerProfile().traps).toEqual({ vineSnare: 3, glassSpikes: 3, noisemaker: 3 });
    });
});
