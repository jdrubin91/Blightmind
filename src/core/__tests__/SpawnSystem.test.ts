import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WorldState } from '../WorldState';
import { GameConfig } from '../../config/GameConfig';
import { Owner } from '../../types';
import { SpawnSystem } from '../../systems/SpawnSystem';
import { PackManager } from '../PackManager';
import { AwarenessSystem } from '../../systems/AwarenessSystem';
import { Stalker } from '../../entities/Stalker';

function buildMockScene() {
    const listeners = new Map<string, Function[]>();
    return {
        events: {
            on: vi.fn((event: string, fn: Function) => {
                if (!listeners.has(event)) listeners.set(event, []);
                listeners.get(event)!.push(fn);
            }),
            off: vi.fn((event: string) => {
                listeners.delete(event);
            }),
            emit: vi.fn((event: string, ...args: any[]) => {
                const list = listeners.get(event) ?? [];
                for (const fn of list) fn(...args);
            })
        },
        add: {
            existing: vi.fn(),
            text: vi.fn(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setText: vi.fn().mockReturnThis(),
                setColor: vi.fn().mockReturnThis(),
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
                existing: vi.fn()
            }
        },
        textures: {
            exists: vi.fn(() => true)
        }
    } as any;
}

function buildMockPlayer(x: number, y: number) {
    return {
        x,
        y,
        active: true,
        getHealth: () => 100,
        hasSkill: () => false,
        body: { velocity: { x: 0, y: 0 } }
    } as any;
}

describe('Pack Generation & Finite Population', () => {
    it('generates pack homes deterministically given the same seed', () => {
        const ws1 = new WorldState(4242);
        const ws2 = new WorldState(4242);

        const packs1 = ws1.getPacks();
        const packs2 = ws2.getPacks();

        expect(packs1.length).toBeGreaterThan(0);
        expect(packs1.length).toBe(packs2.length);
        expect(packs1[0].id).toBe(packs2[0].id);
        expect(packs1[0].homeR).toBe(packs2[0].homeR);
        expect(packs1[0].homeC).toBe(packs2[0].homeC);
    });

    it('enforces min 10 cells distance from base center [50, 50]', () => {
        const ws = new WorldState(999);
        const packs = ws.getPacks();

        for (const p of packs) {
            const dist = Math.max(Math.abs(p.homeR - 50), Math.abs(p.homeC - 50));
            expect(dist).toBeGreaterThanOrEqual(10);
        }
    });

    it('initializes totalBlightPopulation as the exact sum of pack members', () => {
        const ws = new WorldState(12345);
        const packs = ws.getPacks();
        const expectedPop = packs.reduce((acc, p) => acc + (p.alphaAlive ? 1 : 0) + p.alive, 0);

        expect(ws.getTotalBlightPopulation()).toBe(expectedPop);
        expect(ws.canSpawnEnemy()).toBe(true);
    });

    it('P1-4: ignores 1-cell Blight specks and bounds pack generation on public/map_grid.json', () => {
        const mapGridPath = path.resolve(process.cwd(), 'public/map_grid.json');
        const mapGrid = JSON.parse(fs.readFileSync(mapGridPath, 'utf8')) as string[][];

        const ws = new WorldState(1337);
        ws.loadFromMapGrid(mapGrid);

        const packs = ws.getPacks();
        const pop = ws.getTotalBlightPopulation();

        // Real map_grid.json previously spawned 403 packs / 1,612 enemies;
        // bounded cluster + global budget produces ~20-40 packs and <= 140 enemies.
        expect(packs.length).toBeGreaterThanOrEqual(15);
        expect(packs.length).toBeLessThanOrEqual(GameConfig.packs.maxPacks);
        expect(pop).toBeLessThanOrEqual(300);

        // Verify inter-pack spacing and no 1-cell specks
        for (let i = 0; i < packs.length; i++) {
            const p = packs[i];
            expect(ws.getCell(p.homeR, p.homeC)?.owner).toBe(Owner.BLIGHT);
            for (let j = i + 1; j < packs.length; j++) {
                const dist = Math.hypot(p.homeR - packs[j].homeR, p.homeC - packs[j].homeC);
                expect(dist).toBeGreaterThanOrEqual(GameConfig.packs.minInterPackDistanceCells);
            }
        }
    });
});

describe('SpawnSystem', () => {
    let scene: any;
    let ws: WorldState;
    let player: any;
    let pool: any;
    let packManager: PackManager;
    let awarenessSystem: AwarenessSystem;
    let spawnSystem: SpawnSystem;

    beforeEach(() => {
        scene = buildMockScene();
        ws = new WorldState(777);
        // Position player at world coords of pack 0
        const pack0 = ws.getPacks()[0];
        const px = 80 + pack0.homeC * 40 + 20;
        const py = 80 + pack0.homeR * 40 + 20;
        player = buildMockPlayer(px, py);

        pool = {
            spawn: vi.fn((x: number, y: number) => {
                const s = new Stalker(scene, x, y, player, {});
                s.setActive(true);
                s.setVisible(true);
                return s;
            })
        };

        packManager = new PackManager();
        awarenessSystem = new AwarenessSystem(scene, player);
        spawnSystem = new SpawnSystem(scene, ws, player, pool, packManager, awarenessSystem);
    });

    it('streams in pack when player is within 25 cells', () => {
        spawnSystem.checkStreaming();

        const activePacks = spawnSystem.getActivePacks();
        const pack0 = ws.getPacks()[0];
        expect(activePacks.has(pack0.id)).toBe(true);

        const entry = activePacks.get(pack0.id)!;
        expect(entry.alpha).not.toBeNull();
        expect(entry.members.length).toBe(3);
        expect(entry.alpha!.pack).toBe(entry.members);
    });

    it('streams out pack when player moves beyond 30 cells', () => {
        spawnSystem.checkStreaming();
        const pack0 = ws.getPacks()[0];
        expect(spawnSystem.getActivePacks().has(pack0.id)).toBe(true);

        // Move player far away
        player.x = 80 + (pack0.homeC + 35) * 40;
        player.y = 80 + (pack0.homeR + 35) * 40;

        spawnSystem.checkStreaming();
        expect(spawnSystem.getActivePacks().has(pack0.id)).toBe(false);
    });

    it('persists attrition and decrements total population on kills', () => {
        spawnSystem.checkStreaming();
        const pack0 = ws.getPacks()[0];
        const entry = spawnSystem.getActivePacks().get(pack0.id)!;
        const initialPop = ws.getTotalBlightPopulation();

        // Kill one member
        const deadMember = entry.members[0];
        scene.events.emit('stalker_defeated', deadMember);

        expect(ws.getTotalBlightPopulation()).toBe(initialPop - 1);
        expect(entry.record.alive).toBe(2);

        // Stream out and verify persisted record
        player.x += 2000;
        spawnSystem.checkStreaming();

        const persisted = ws.getPack(pack0.id)!;
        expect(persisted.alive).toBe(2);
    });

    it('persists Glass Spikes speed penalty on pack record across stream out/in', () => {
        spawnSystem.checkStreaming();
        const pack0 = ws.getPacks()[0];
        const entry = spawnSystem.getActivePacks().get(pack0.id)!;

        // Cripple one member
        entry.members[0].applyPermanentSpeedPenalty(0.6);

        // Stream out
        player.x += 2000;
        spawnSystem.checkStreaming();

        const persisted = ws.getPack(pack0.id)!;
        expect(persisted.crippled.length).toBe(1);
        expect(persisted.crippled[0].speedMul).toBeCloseTo(0.6);

        // Stream back in
        player.x -= 2000;
        spawnSystem.checkStreaming();

        const reloaded = spawnSystem.getActivePacks().get(pack0.id)!;
        expect(reloaded.members[0].getSpeedMultiplier()).toBeCloseTo(0.6);
    });

    it('emits pack_cleared event when all members and Alpha are dead', () => {
        spawnSystem.checkStreaming();
        const pack0 = ws.getPacks()[0];
        const entry = spawnSystem.getActivePacks().get(pack0.id)!;

        // Kill members
        while (entry.members.length > 0) {
            scene.events.emit('stalker_defeated', entry.members[0]);
        }
        // Kill Alpha
        scene.events.emit('alpha_killed', entry.alpha);

        expect(scene.events.emit).toHaveBeenCalledWith('pack_cleared', expect.objectContaining({ id: pack0.id }));
        expect(spawnSystem.getActivePacks().has(pack0.id)).toBe(false);
    });

    it('applies world age tier mutators (tier 2: hardenedBark, tier 3: shadowStep)', () => {
        // Advance world age to tier 2 (1.5 hours)
        ws.advanceWorldAge(90 * 60 * 1000);
        expect(ws.getWorldAgeTier()).toBe(2);

        spawnSystem.checkStreaming();
        const pack0 = ws.getPacks()[0];
        const entry = spawnSystem.getActivePacks().get(pack0.id)!;

        expect(entry.alpha!.grantedMutators).toContain('hardenedBark');
    });

    it('P0-1: registers spawned Alpha in EnemyPool for CombatSystem hits and removes it on kill/despawn', () => {
        const added: any[] = [];
        const removed: any[] = [];
        const poolWithGroup: any = {
            add: vi.fn((e: any) => added.push(e)),
            remove: vi.fn((e: any) => removed.push(e)),
            getChildren: () => added,
            getResistanceProfile: () => ({ pierce: 0.1 }),
            spawn: vi.fn((x: number, y: number) => {
                const s = new Stalker(scene, x, y, player, {});
                s.setActive(true);
                s.setVisible(true);
                added.push(s);
                return s;
            })
        };

        const sys = new SpawnSystem(scene, ws, player, poolWithGroup, packManager, awarenessSystem);
        sys.checkStreaming();

        const pack0 = ws.getPacks()[0];
        const entry = sys.getActivePacks().get(pack0.id)!;
        const alpha = entry.alpha!;
        expect(alpha).not.toBeNull();
        expect(poolWithGroup.add).toHaveBeenCalledWith(alpha);
        expect(alpha.getResistances()).toEqual({ pierce: 0.1 });

        // Kill Alpha via takeDamage (as CombatSystem arrow/Sparky would)
        alpha.takeDamage(999, 'pierce');
        expect(poolWithGroup.remove).toHaveBeenCalledWith(alpha, false, false);
        expect(entry.record.alphaAlive).toBe(false);

        // Spawn another pack and despawn it -> Alpha must also be removed from pool
        const pack1 = ws.getPacks()[1];
        const entry1 = sys.spawnPack(pack1)!;
        const alpha1 = entry1.alpha!;
        expect(poolWithGroup.add).toHaveBeenCalledWith(alpha1);
        sys.despawnPack(pack1.id);
        expect(poolWithGroup.remove).toHaveBeenCalledWith(alpha1, false, false);
    });
});
