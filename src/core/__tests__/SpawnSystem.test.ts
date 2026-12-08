import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WorldState } from '../WorldState';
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
});
