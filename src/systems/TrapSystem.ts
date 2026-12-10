import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { InputState } from '../types';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { TrapInventory, TrapType } from '../traps/TrapInventory';
import { VineSnare } from '../traps/VineSnare';
import { GlassSpikes } from '../traps/GlassSpikes';
import { Noisemaker } from '../traps/Noisemaker';
import { NetworkManager } from '../network/NetworkManager';

export type ActiveTrapEntity = VineSnare | GlassSpikes | Noisemaker;
export type TrapEnemyGroup = Phaser.Physics.Arcade.Group | { getChildren: () => any[] } | any[];

interface ActiveNoisemakerState {
    trap: Noisemaker;
    placedAt: number;
    lastPingAt: number;
    expiresAt: number;
}

const SLOT_TO_TRAP: Record<1 | 2 | 3, TrapType> = {
    1: 'vineSnare',
    2: 'glassSpikes',
    3: 'noisemaker'
};

const TRAP_TO_SLOT: Record<TrapType, 1 | 2 | 3> = {
    vineSnare: 1,
    glassSpikes: 2,
    noisemaker: 3
};

/**
 * TrapSystem
 *
 * Shared live trap controller for MainScene and DungeonScene.
 * - Binds TrapInventory directly to WorldState's PlayerProfile.traps (single source of truth)
 * - Handles quick-slot selection (1/2/3) and live trap deployment (T / Pad X)
 * - Instantiates VineSnare, GlassSpikes, and Noisemaker entities at the Weaver's feet
 * - Wires physics overlaps (plus array fallback) against all registered enemy groups
 * - Manages Noisemaker periodic lure pings and expiry, plus clean shutdown teardown
 */
export class TrapSystem {
    private scene: Phaser.Scene;
    private worldState: WorldState;
    private player: { x: number; y: number; active: boolean };
    private isDungeonMode: boolean;
    private trapInventory: TrapInventory;

    private selectedTrap: TrapType = 'vineSnare';
    private activeTraps: ActiveTrapEntity[] = [];
    private activeNoisemakers: ActiveNoisemakerState[] = [];
    private enemyGroups: TrapEnemyGroup[] = [];

    constructor(
        scene: Phaser.Scene,
        worldState: WorldState,
        player: { x: number; y: number; active: boolean },
        options: { isDungeonMode?: boolean; playerId?: string } = {}
    ) {
        this.scene = scene;
        this.worldState = worldState;
        this.player = player;
        this.isDungeonMode = options.isDungeonMode ?? false;
        this.trapInventory = TrapInventory.forPlayer(options.playerId ?? NetworkManager.me(), this.worldState);
    }

    public registerEnemyGroup(group: TrapEnemyGroup): void {
        if (!group || this.enemyGroups.includes(group)) return;
        this.enemyGroups.push(group);

        // Wire any already-active trigger traps against the newly registered group
        for (const trap of this.activeTraps) {
            if (trap.active && (trap instanceof VineSnare || trap instanceof GlassSpikes)) {
                this.wireTrapOverlapWithGroup(trap, group);
            }
        }
    }

    public selectTrapSlot(slot: 1 | 2 | 3): TrapType {
        const type = SLOT_TO_TRAP[slot];
        this.selectedTrap = type;
        this.scene.events?.emit?.(Events.TRAP_SELECTED, { slot, type });
        this.scene.game?.events?.emit?.(Events.TRAP_SELECTED, { slot, type });
        return type;
    }

    public getSelectedTrap(): TrapType {
        return this.selectedTrap;
    }

    public getSelectedTrapSlot(): 1 | 2 | 3 {
        return TRAP_TO_SLOT[this.selectedTrap];
    }

    public getInventory(): TrapInventory {
        return this.trapInventory;
    }

    public getActiveTraps(): ActiveTrapEntity[] {
        return this.activeTraps;
    }

    public restock(): boolean {
        return this.trapInventory.restock(this.isDungeonMode);
    }

    public handleInput(input: InputState, time?: number): ActiveTrapEntity | null {
        if (input.selectTrap !== null) {
            this.selectTrapSlot(input.selectTrap);
        }
        if (input.placeTrap) {
            return this.placeSelectedTrap(time);
        }
        return null;
    }

    public placeSelectedTrap(time?: number): ActiveTrapEntity | null {
        if (!this.player || !this.player.active) return null;

        const now = time ?? this.scene.time?.now ?? Date.now();
        const x = this.player.x;
        const y = this.player.y;
        const placed = this.trapInventory.placeTrap(this.selectedTrap, x, y);

        if (!placed) {
            console.log(`[TrapSystem] No ${this.selectedTrap} left in satchel.`);
            return null;
        }

        let trap: ActiveTrapEntity;
        if (this.selectedTrap === 'vineSnare') {
            trap = new VineSnare(this.scene, x, y);
            this.wireTrapOverlaps(trap);
        } else if (this.selectedTrap === 'glassSpikes') {
            trap = new GlassSpikes(this.scene, x, y);
            this.wireTrapOverlaps(trap);
        } else {
            trap = new Noisemaker(
                this.scene,
                x,
                y,
                GameConfig.traps.noisemakerRadius,
                GameConfig.traps.noisemakerDurationMs
            );
            const state: ActiveNoisemakerState = {
                trap,
                placedAt: now,
                lastPingAt: now,
                expiresAt: now + GameConfig.traps.noisemakerDurationMs
            };
            this.activeNoisemakers.push(state);
            trap.lureEnemies(this.getAllActiveEnemies(), now);
        }

        this.activeTraps.push(trap);
        this.scene.events?.emit?.(Events.TRAP_PLACED, {
            type: this.selectedTrap,
            x,
            y,
            remaining: this.trapInventory.getCount(this.selectedTrap)
        });
        this.scene.game?.events?.emit?.(Events.TRAP_PLACED, {
            type: this.selectedTrap,
            x,
            y,
            remaining: this.trapInventory.getCount(this.selectedTrap)
        });
        console.log(`[TrapSystem] Deployed ${this.selectedTrap} at [${Math.round(x)}, ${Math.round(y)}]. Remaining: ${this.trapInventory.getCount(this.selectedTrap)}`);

        return trap;
    }

    public update(time?: number): void {
        const now = time ?? this.scene.time?.now ?? Date.now();

        // 1. Update active Noisemakers (periodic lure ping + expiry)
        for (let i = this.activeNoisemakers.length - 1; i >= 0; i--) {
            const state = this.activeNoisemakers[i];
            if (!state.trap.active) {
                this.activeNoisemakers.splice(i, 1);
                continue;
            }

            if (now >= state.expiresAt) {
                state.trap.expire(now);
                this.activeNoisemakers.splice(i, 1);
                this.removeTrap(state.trap);
                continue;
            }

            if (now - state.lastPingAt >= GameConfig.traps.noisemakerPingIntervalMs) {
                state.lastPingAt = now;
                state.trap.lureEnemies(this.getAllActiveEnemies(), now);
            }
        }

        // 2. Fallback proximity check for plain-array enemy groups (when Arcade overlap is not attached)
        const arrayGroups = this.enemyGroups.filter(g => Array.isArray(g)) as any[][];
        if (arrayGroups.length > 0) {
            const triggerRadius = GameConfig.traps.triggerRadius;
            for (let i = this.activeTraps.length - 1; i >= 0; i--) {
                const trap = this.activeTraps[i];
                if (!trap.active || trap instanceof Noisemaker) continue;

                let triggered = false;
                for (const arr of arrayGroups) {
                    for (const enemy of arr) {
                        if (!enemy?.active) continue;
                        const dist = Phaser.Math.Distance.Between(trap.x, trap.y, enemy.x, enemy.y);
                        if (dist <= triggerRadius) {
                            if (this.tryTriggerTrap(trap, enemy, now)) {
                                triggered = true;
                                break;
                            }
                        }
                    }
                    if (triggered) break;
                }
            }
        }

        // Prune consumed traps
        this.activeTraps = this.activeTraps.filter(t => t.active);
    }

    private wireTrapOverlaps(trap: VineSnare | GlassSpikes): void {
        for (const group of this.enemyGroups) {
            this.wireTrapOverlapWithGroup(trap, group);
        }
    }

    private wireTrapOverlapWithGroup(trap: VineSnare | GlassSpikes, group: TrapEnemyGroup): void {
        if (!this.scene.physics?.add || typeof this.scene.physics.add.overlap !== 'function') return;
        if (!('getChildren' in group)) return;

        this.scene.physics.add.overlap(trap, group as any, (objA: any, objB: any) => {
            const enemy = objA === trap ? objB : objA;
            if (!trap.active || !enemy?.active) return;
            const now = this.scene.time?.now;
            this.tryTriggerTrap(trap, enemy, now);
        });
    }

    private tryTriggerTrap(trap: VineSnare | GlassSpikes, enemy: any, now?: number): boolean {
        if (!trap.active || !enemy?.active) return false;
        let didTrigger = false;
        if (trap instanceof VineSnare) {
            didTrigger = trap.trigger(enemy, now);
        } else if (trap instanceof GlassSpikes) {
            didTrigger = trap.trigger(enemy);
        }
        if (didTrigger) {
            this.removeTrap(trap);
        }
        return didTrigger;
    }

    private getAllActiveEnemies(): any[] {
        const result: any[] = [];
        for (const group of this.enemyGroups) {
            const members = Array.isArray(group)
                ? group
                : (typeof group.getChildren === 'function' ? group.getChildren() : []);
            for (const enemy of members) {
                if (enemy && enemy.active) {
                    result.push(enemy);
                }
            }
        }
        return result;
    }

    private removeTrap(trap: ActiveTrapEntity): void {
        const idx = this.activeTraps.indexOf(trap);
        if (idx !== -1) {
            this.activeTraps.splice(idx, 1);
        }
        if (typeof trap.destroy === 'function') {
            trap.destroy();
        }
    }

    public destroy(): void {
        for (const trap of this.activeTraps) {
            if (typeof trap.destroy === 'function') {
                trap.destroy();
            }
        }
        this.activeTraps = [];
        this.activeNoisemakers = [];
        this.enemyGroups = [];
    }
}
