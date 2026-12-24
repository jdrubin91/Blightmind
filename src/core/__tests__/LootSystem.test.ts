import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WorldState } from '../WorldState';
import { LootSystem } from '../../systems/LootSystem';
import { SpiderBot } from '../../entities/SpiderBot';
import { Events } from '../../config/Events';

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
            sprite: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                play: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            circle: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            text: vi.fn(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setText: vi.fn().mockReturnThis(),
                setColor: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            }))
        },
        physics: {
            add: { existing: vi.fn() }
        },
        textures: {
            exists: vi.fn(() => true)
        },
        anims: {
            exists: vi.fn(() => true)
        },
        time: {
            delayedCall: vi.fn((_, cb) => cb())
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

describe('LootSystem (Phase 4.4)', () => {
    let scene: any;
    let ws: WorldState;
    let player: any;
    let spiderBot: SpiderBot;
    let lootSystem: LootSystem;

    beforeEach(() => {
        scene = buildMockScene();
        ws = new WorldState(1234);
        player = buildMockPlayer(500, 500);
        spiderBot = new SpiderBot(scene, 480, 500, player);
        lootSystem = new LootSystem(scene, ws, player, spiderBot);
    });

    it('spawns regular enemy drops (3..6 threads) and Alpha drops (15 threads)', () => {
        const drop1 = lootSystem.spawnEnemyDrop(100, 100, false);
        expect(drop1.amount).toBeGreaterThanOrEqual(3);
        expect(drop1.amount).toBeLessThanOrEqual(6);

        const dropAlpha = lootSystem.spawnEnemyDrop(200, 200, true);
        expect(dropAlpha.amount).toBe(15);
    });

    it('does NOT magnetize pickups when player is farther than 40px', () => {
        const pickup = lootSystem.spawnEnemyDrop(560, 500, false); // 60px away
        lootSystem.update(0, 16);

        expect(pickup.isMagnetized).toBe(false);
        expect(pickup.x).toBe(560);
    });

    it('magnetizes pickups within 40px and collects when touching player', () => {
        const initialThreads = ws.getInventory().threads;
        const pickup = lootSystem.spawnEnemyDrop(530, 500, false); // 30px away

        // Update loop brings it closer
        lootSystem.update(0, 50); // delta 50ms -> moves ~11px closer
        expect(pickup.isMagnetized).toBe(true);
        expect(pickup.x).toBeLessThan(530);

        // Move player right onto the pickup to collect
        player.x = pickup.x;
        player.y = pickup.y;
        lootSystem.update(0, 16);

        expect(ws.getInventory().threads).toBe(initialThreads + pickup.amount);
        expect(lootSystem.getPickups().find(p => p.id === pickup.id)).toBeUndefined();
    });

    it('generates resource nodes with 3 charges on Human cells near ruins', () => {
        const nodes = lootSystem.getResourceNodes();
        expect(nodes.length).toBeGreaterThan(0);
        for (const node of nodes) {
            expect(node.charges).toBe(3);
            expect(node.maxCharges).toBe(3);
            expect(['scrap', 'wood', 'rubble']).toContain(node.type);
        }
    });

    it('commands Sparky to salvage a node and delivers threads upon return', () => {
        const node = lootSystem.getResourceNodes()[0];
        const initialThreads = ws.getInventory().threads;

        lootSystem.commandSparkyToNode(node);
        expect(spiderBot.isDetached).toBe(true);
        expect(spiderBot.isLooting).toBe(true);

        // Sparky moves to node and completes 3s loot action
        spiderBot.x = node.x;
        spiderBot.y = node.y;
        spiderBot.update(0, 3000);

        expect(node.charges).toBe(2);
        expect(spiderBot.isLooting).toBe(false);
        expect(spiderBot.heldLootThreads).toBe(8);

        // Sparky returns to player
        spiderBot.x = player.x;
        spiderBot.y = player.y;
        spiderBot.update(0, 16);

        expect(spiderBot.isDetached).toBe(false);
        expect(ws.getInventory().threads).toBe(initialThreads + 8);
    });

    it('respawns depleted resource node after 30 minutes', () => {
        const node = lootSystem.getResourceNodes()[0];
        node.charges = 0;
        node.depletedAt = Date.now() - (31 * 60 * 1000); // 31 min ago

        lootSystem.update(0, 16);
        expect(node.charges).toBe(3);
        expect(node.depletedAt).toBe(0);
    });

    it('Phase 4.4: idle auto-loot (<= 150px) respects WorldState autoLootFilter toggles', () => {
        const nodes = lootSystem.getResourceNodes();
        const targetNode = nodes[0];

        // Disable the target node's type in filter and place Weaver within 150px
        ws.setAutoLootFilterEnabled(targetNode.type, false);
        // Also disable any other nearby nodes of other types so we isolate targetNode
        for (const n of nodes) {
            if (n !== targetNode && Math.hypot(n.x - targetNode.x, n.y - targetNode.y) < 160) {
                ws.setAutoLootFilterEnabled(n.type, false);
            }
        }
        player.x = targetNode.x + 20;
        player.y = targetNode.y;

        lootSystem.update(0, 16);
        expect(spiderBot.isLooting).toBe(false);

        // Re-enable targetNode's type -> Sparky automatically detaches to loot it
        ws.setAutoLootFilterEnabled(targetNode.type, true);
        lootSystem.update(16, 16);
        expect(spiderBot.isLooting).toBe(true);
        expect(spiderBot.lootingTarget).toEqual({ x: targetNode.x, y: targetNode.y });
    });

    it('P2-1: LootSystem, SpiderBot, and Stalker use Events.ts constants instead of ad-hoc event string literals', () => {
        expect(scene.events.on).toHaveBeenCalledWith(Events.STALKER_DEFEATED, expect.any(Function));
        expect(scene.events.on).toHaveBeenCalledWith(Events.SPARKY_NODE_LOOTED, expect.any(Function));
        expect(scene.events.on).toHaveBeenCalledWith(Events.SPARKY_LOOT_DELIVERED, expect.any(Function));

        lootSystem.destroy();
        expect(scene.events.off).toHaveBeenCalledWith(Events.STALKER_DEFEATED, expect.any(Function));
        expect(scene.events.off).toHaveBeenCalledWith(Events.SPARKY_NODE_LOOTED, expect.any(Function));
        expect(scene.events.off).toHaveBeenCalledWith(Events.SPARKY_LOOT_DELIVERED, expect.any(Function));

        const filesToAudit = [
            resolve(process.cwd(), 'src/systems/LootSystem.ts'),
            resolve(process.cwd(), 'src/entities/SpiderBot.ts'),
            resolve(process.cwd(), 'src/entities/Stalker.ts')
        ];
        const adHocEventPattern = /\.events\??\.(on|once|off|emit)\??\.\s*\(?\s*['"`]/;
        const adHocDirectPattern = /\.events\??\.(on|once|off|emit)\(\s*['"`]/;
        for (const filePath of filesToAudit) {
            const src = readFileSync(filePath, 'utf8');
            expect(src).not.toMatch(adHocEventPattern);
            expect(src).not.toMatch(adHocDirectPattern);
        }
    });

    it('ART-04: renders resource_nodes sprites and swaps full/half/depleted frames on loot', () => {
        const spriteFrames: number[] = [];
        const customScene = buildMockScene();
        customScene.add.sprite = vi.fn((_x: number, _y: number, _key: string, frame: number) => {
            spriteFrames.push(frame);
            const obj: any = {
                frame,
                setDepth: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                setFrame: vi.fn((f: number) => { obj.frame = f; return obj; }),
                setAlpha: vi.fn().mockReturnThis(),
                play: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            };
            return obj;
        });

        const bot = new SpiderBot(customScene, 480, 500, player);
        const customLoot = new LootSystem(customScene, ws, player, bot);
        const nodes = customLoot.getResourceNodes();
        const woodNode = nodes.find(n => n.type === 'wood') ?? nodes[0];
        const row = woodNode.type === 'scrap' ? 0 : woodNode.type === 'wood' ? 1 : 2;

        // Starts at full (col 0)
        expect((woodNode.sprite as any).frame).toBe(row * 3 + 0);

        // Loot twice -> charges 1 (half, col 1)
        customLoot.commandSparkyToNode(woodNode);
        customScene.events.emit(Events.SPARKY_NODE_LOOTED);
        expect(woodNode.charges).toBe(2);
        expect((woodNode.sprite as any).setFrame).toHaveBeenLastCalledWith(row * 3 + 0);

        customLoot.commandSparkyToNode(woodNode);
        customScene.events.emit(Events.SPARKY_NODE_LOOTED);
        expect(woodNode.charges).toBe(1);
        expect((woodNode.sprite as any).setFrame).toHaveBeenLastCalledWith(row * 3 + 1);

        // Loot 3rd -> charges 0 (depleted, col 2)
        customLoot.commandSparkyToNode(woodNode);
        customScene.events.emit(Events.SPARKY_NODE_LOOTED);
        expect(woodNode.charges).toBe(0);
        expect((woodNode.sprite as any).setFrame).toHaveBeenLastCalledWith(row * 3 + 2);
    });

    it('Polish: enforces at least 2-cell spacing between generated resource nodes so labels never overlap', () => {
        const nodes = lootSystem.getResourceNodes();
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const dr = Math.abs(nodes[i].r - nodes[j].r);
                const dc = Math.abs(nodes[i].c - nodes[j].c);
                expect(dr > 1 || dc > 1).toBe(true);
            }
        }
    });
});
