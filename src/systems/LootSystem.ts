import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Player } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { Stalker } from '../entities/Stalker';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { AudioSystem } from './AudioSystem';

export interface ThreadPickupItem {
    id: string;
    x: number;
    y: number;
    amount: number;
    sprite?: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc;
    createdAt: number;
    isMagnetized: boolean;
}

export type ResourceNodeType = 'scrap' | 'wood' | 'rubble';

export interface ResourceNode {
    id: string;
    type: ResourceNodeType;
    r: number;
    c: number;
    x: number;
    y: number;
    charges: number;
    maxCharges: number;
    depletedAt: number;
    sprite?: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
    label?: Phaser.GameObjects.Text;
}

/**
 * LootSystem — Economy, Magnetized Pickups, Resource Nodes & Sparky Salvage
 *
 * Implements Phase 4.4:
 *  - Enemy drops: 3–6 threads (Alpha 15) as magnetized pickups (only within 40px)
 *  - Resource nodes (scrap pile, dead tree, rubble) spawned deterministically on HUMAN cells near ruins
 *  - Sparky looting: interact or Watch command -> detaches, loots 3s per charge, returns; threads awarded on return
 *  - 30 minute real-time respawn for depleted resource nodes
 */
export class LootSystem {
    private scene: Phaser.Scene;
    private worldState: WorldState;
    private player: Player;
    private spiderBot: SpiderBot;
    private cellSize: number;
    private margin: number;

    private pickups: ThreadPickupItem[] = [];
    private resourceNodes: ResourceNode[] = [];
    private activeTargetNode: ResourceNode | null = null;
    private pickupIdCounter = 0;
    private onStalkerDefeatedBound?: (enemy: Stalker) => void;
    private onSparkyNodeLootedBound?: () => void;
    private onSparkyLootDeliveredBound?: (payload: { threads: number }) => void;

    public static readonly MAGNET_RADIUS = 40;
    public static readonly COLLECT_RADIUS = 14;
    public static readonly MAGNET_SPEED = 220;
    public static readonly PICKUP_LIFETIME_MS = 60000;
    public static readonly NODE_RESPAWN_MS = 30 * 60 * 1000; // 30 minutes

    constructor(
        scene: Phaser.Scene,
        worldState: WorldState,
        player: Player,
        spiderBot: SpiderBot,
        cellSize: number = GameConfig.world.cellSize,
        margin: number = GameConfig.world.margin
    ) {
        this.scene = scene;
        this.worldState = worldState;
        this.player = player;
        this.spiderBot = spiderBot;
        this.cellSize = cellSize;
        this.margin = margin;

        this.generateResourceNodes();
        this.setupEventListeners();
    }

    private setupEventListeners(): void {
        if (!this.scene?.events) return;

        this.onStalkerDefeatedBound = (enemy: Stalker) => {
            const isAlpha = Boolean(enemy.isAlpha);
            this.spawnEnemyDrop(enemy.x, enemy.y, isAlpha);
        };
        this.onSparkyNodeLootedBound = () => {
            if (this.activeTargetNode && this.activeTargetNode.charges > 0) {
                this.activeTargetNode.charges--;
                if (this.activeTargetNode.charges === 0) {
                    this.activeTargetNode.depletedAt = Date.now();
                }
                this.updateNodeVisual(this.activeTargetNode);
                this.activeTargetNode = null;
            }
        };
        this.onSparkyLootDeliveredBound = ({ threads }: { threads: number }) => {
            const inv = this.worldState.getInventory();
            inv.threads += threads;
            console.log(`[LootSystem] Sparky delivered ${threads} threads to the Weaver.`);
            this.scene.game?.events?.emit?.(Events.HUD_PROMPT, {
                message: `Sparky salvaged +${threads} threads.`,
                durationMs: 3000
            });
        };

        this.scene.events.on(Events.STALKER_DEFEATED, this.onStalkerDefeatedBound);
        this.scene.events.on(Events.SPARKY_NODE_LOOTED, this.onSparkyNodeLootedBound);
        this.scene.events.on(Events.SPARKY_LOOT_DELIVERED, this.onSparkyLootDeliveredBound);
    }

    public spawnEnemyDrop(x: number, y: number, isAlpha: boolean = false): ThreadPickupItem {
        const amount = isAlpha ? 15 : Math.floor(3 + Math.random() * 4); // 3..6
        const id = `pickup_${this.pickupIdCounter++}`;

        let sprite: any;
        if (typeof this.scene.add?.sprite === 'function') {
            const textureKey = isAlpha && this.scene.textures?.exists('pure_thread_pickup')
                ? 'pure_thread_pickup'
                : (this.scene.textures?.exists('threads_pickup') ? 'threads_pickup' : null);

            if (textureKey) {
                sprite = this.scene.add.sprite(x, y, textureKey);
                sprite.setDepth(3);
                if (this.scene.anims?.exists('threads_pickup_shimmer')) {
                    sprite.play('threads_pickup_shimmer');
                }
            } else if (typeof this.scene.add?.circle === 'function') {
                sprite = this.scene.add.circle(x, y, 6, isAlpha ? 0xffcc44 : 0x88eeff, 0.9).setDepth(3);
            }
        }

        const pickup: ThreadPickupItem = {
            id,
            x,
            y,
            amount,
            sprite,
            createdAt: Date.now(),
            isMagnetized: false
        };

        this.pickups.push(pickup);
        return pickup;
    }

    public update(_time: number, delta: number): void {
        const now = Date.now();
        const px = this.player.x;
        const py = this.player.y;

        // 1. Process Pickups
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            const dist = Math.hypot(p.x - px, p.y - py);

            if (dist <= LootSystem.MAGNET_RADIUS) {
                p.isMagnetized = true;
            }

            if (p.isMagnetized) {
                const angle = Math.atan2(py - p.y, px - p.x);
                const step = (LootSystem.MAGNET_SPEED * delta) / 1000;
                p.x += Math.cos(angle) * step;
                p.y += Math.sin(angle) * step;

                if (p.sprite) {
                    p.sprite.setPosition(p.x, p.y);
                }

                if (dist <= LootSystem.COLLECT_RADIUS) {
                    // Collect!
                    this.worldState.getInventory().threads += p.amount;
                    AudioSystem.playFromScene(this.scene, p.amount >= 15 ? 'sfx_pickup_pure' : 'sfx_pickup');
                    if (p.sprite?.destroy) p.sprite.destroy();
                    this.pickups.splice(i, 1);
                    continue;
                }
            }

            if (now - p.createdAt > LootSystem.PICKUP_LIFETIME_MS) {
                if (p.sprite?.destroy) p.sprite.destroy();
                this.pickups.splice(i, 1);
            }
        }

        // 2. Resource nodes respawn check
        for (const node of this.resourceNodes) {
            if (node.charges === 0 && node.depletedAt > 0 && now - node.depletedAt >= LootSystem.NODE_RESPAWN_MS) {
                node.charges = node.maxCharges;
                node.depletedAt = 0;
                this.updateNodeVisual(node);
                console.log(`[LootSystem] Resource node ${node.id} (${node.type}) replenished.`);
            }
        }

        // 3. Sparky Idle Auto-loot within 150px (respects Watch auto-loot filter)
        if (
            !this.spiderBot.isDetached &&
            !this.spiderBot.isLooting &&
            !this.activeTargetNode
        ) {
            const filter = this.worldState.getAutoLootFilter();
            const nearbyNode = this.findNearbyAvailableNode(px, py, GameConfig.sparky.autoLootRadius, filter);
            if (nearbyNode) {
                this.commandSparkyToNode(nearbyNode);
            }
        }
    }

    public findNearbyAvailableNode(
        x: number,
        y: number,
        radius: number,
        filter?: Partial<Record<ResourceNodeType, boolean>>
    ): ResourceNode | null {
        let best: ResourceNode | null = null;
        let bestDist = radius;

        for (const node of this.resourceNodes) {
            if (node.charges <= 0) continue;
            if (filter && filter[node.type] === false) continue;
            const dist = Math.hypot(node.x - x, node.y - y);
            if (dist < bestDist) {
                bestDist = dist;
                best = node;
            }
        }
        return best;
    }

    public commandSparkyToNode(node: ResourceNode): boolean {
        if (node.charges <= 0) return false;
        this.activeTargetNode = node;
        this.spiderBot.startLooting(node.x, node.y);
        AudioSystem.playFromScene(this.scene, 'sfx_sparky_chirp');
        return true;
    }

    private generateResourceNodes(): void {
        const seed = this.worldState.getWorldSeed();
        let a = seed + 777;
        const rng = () => {
            let t = (a += 0x6D2B79F5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };

        const grid = this.worldState.getGrid();
        const types: ResourceNodeType[] = ['scrap', 'wood', 'rubble'];
        let nodeIndex = 0;

        // Find candidate HUMAN cells near ruins / base
        for (let r = 35; r <= 65; r++) {
            for (let c = 35; c <= 65; c++) {
                if (grid[r]?.[c]?.owner === 'human') {
                    if (rng() < 0.04) {
                        const tooClose = this.resourceNodes.some(
                            n => Math.abs(n.r - r) <= 1 && Math.abs(n.c - c) <= 1
                        );
                        if (tooClose) continue;
                        const type = types[Math.floor(rng() * types.length)];
                        const x = this.margin + c * this.cellSize + this.cellSize / 2;
                        const y = this.margin + r * this.cellSize + this.cellSize / 2;

                        const node: ResourceNode = {
                            id: `node_${nodeIndex++}`,
                            type,
                            r,
                            c,
                            x,
                            y,
                            charges: 3,
                            maxCharges: 3,
                            depletedAt: 0
                        };

                        this.createNodeVisual(node);
                        this.resourceNodes.push(node);
                    }
                }
            }
        }
    }

    private getResourceNodeFrame(type: ResourceNodeType, charges: number): number {
        const row = type === 'scrap' ? 0 : type === 'wood' ? 1 : 2;
        const col = charges >= 2 ? 0 : charges === 1 ? 1 : 2;
        return row * 3 + col;
    }

    private createNodeVisual(node: ResourceNode): void {
        const hasResourceSheet =
            Boolean(this.scene.textures?.exists?.('resource_nodes')) &&
            typeof this.scene.add?.sprite === 'function';

        if (hasResourceSheet) {
            const frame = this.getResourceNodeFrame(node.type, node.charges);
            node.sprite = this.scene.add.sprite(node.x, node.y, 'resource_nodes', frame).setDepth(2);
        } else if (typeof this.scene.add?.circle === 'function') {
            const color = node.type === 'scrap' ? 0x88ccff : (node.type === 'wood' ? 0xbb8844 : 0xaaaaaa);
            node.sprite = this.scene.add.circle(node.x, node.y, 8, color, 0.85).setDepth(2);
        }

        if (node.sprite && typeof this.scene.add?.text === 'function') {
            node.label = this.scene.add.text(node.x, node.y - 16, `${node.type.toUpperCase()} (3/3)`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '9px',
                color: '#cff0ff'
            }).setOrigin(0.5).setDepth(3);
        }
    }

    private updateNodeVisual(node: ResourceNode): void {
        if (node.label) {
            node.label.setText(`${node.type.toUpperCase()} (${node.charges}/3)`);
            node.label.setColor(node.charges > 0 ? '#cff0ff' : '#777777');
        }
        if (node.sprite) {
            const isSpriteSheet = typeof (node.sprite as any).setFrame === 'function';
            if (isSpriteSheet) {
                (node.sprite as any).setFrame(this.getResourceNodeFrame(node.type, node.charges));
                (node.sprite as any).setAlpha?.(node.charges > 0 ? 1.0 : 0.65);
            } else if (typeof (node.sprite as any).setAlpha === 'function') {
                (node.sprite as any).setAlpha(node.charges > 0 ? 0.85 : 0.3);
            }
        }
    }

    public getPickups(): ThreadPickupItem[] {
        return this.pickups;
    }

    public getResourceNodes(): ResourceNode[] {
        return this.resourceNodes;
    }

    public destroy(): void {
        if (this.scene?.events) {
            this.scene.events.off(Events.STALKER_DEFEATED, this.onStalkerDefeatedBound);
            this.scene.events.off(Events.SPARKY_NODE_LOOTED, this.onSparkyNodeLootedBound);
            this.scene.events.off(Events.SPARKY_LOOT_DELIVERED, this.onSparkyLootDeliveredBound);
        }
        for (const p of this.pickups) {
            if (p.sprite?.destroy) p.sprite.destroy();
        }
        for (const n of this.resourceNodes) {
            if (n.sprite?.destroy) n.sprite.destroy();
            if (n.label?.destroy) n.label.destroy();
        }
        this.pickups = [];
        this.resourceNodes = [];
    }
}
