import { GameConfig } from '../config/GameConfig';
import type { WorldState } from '../core/WorldState';

export type TrapType = 'vineSnare' | 'glassSpikes' | 'noisemaker';

export interface TrapCounts {
    vineSnare: number;
    glassSpikes: number;
    noisemaker: number;
}

export interface PlacedTrapRecord {
    type: TrapType;
    x: number;
    y: number;
    placedAt: number;
}

export class TrapInventory {
    public static get DEFAULT_COUNTS(): TrapCounts {
        return { ...GameConfig.traps.startingCounts };
    }

    private static instances = new Map<string, TrapInventory>();

    public static forPlayer(playerId: string, worldState?: WorldState): TrapInventory {
        const existing = this.instances.get(playerId);
        if (existing) {
            if (worldState) {
                existing.bindWorldState(worldState);
            }
            return existing;
        }

        const created = new TrapInventory(playerId, worldState);
        this.instances.set(playerId, created);
        return created;
    }

    public static resetAll() {
        this.instances.clear();
    }

    private counts: TrapCounts = { ...GameConfig.traps.startingCounts };
    private placedTraps: PlacedTrapRecord[] = [];
    private worldState?: WorldState;

    private constructor(private readonly playerId: string, worldState?: WorldState) {
        this.worldState = worldState;
    }

    public bindWorldState(worldState: WorldState): void {
        this.worldState = worldState;
    }

    private getBackingCounts(): TrapCounts {
        if (this.worldState) {
            const profile = this.worldState.getPlayerProfile();
            if (!profile.traps) {
                profile.traps = { ...GameConfig.traps.startingCounts };
            }
            return profile.traps;
        }
        return this.counts;
    }

    public getPlayerId(): string {
        return this.playerId;
    }

    public getCounts(): TrapCounts {
        return { ...this.getBackingCounts() };
    }

    public getCount(type: TrapType): number {
        return this.getBackingCounts()[type] ?? 0;
    }

    public getPlacedTraps(): PlacedTrapRecord[] {
        return [...this.placedTraps];
    }

    public needsRestock(): boolean {
        return this.getMissingTrapCount() > 0;
    }

    public getMissingTrapCount(): number {
        const current = this.getBackingCounts();
        const defaults = GameConfig.traps.startingCounts;
        return (
            Math.max(0, defaults.vineSnare - current.vineSnare) +
            Math.max(0, defaults.glassSpikes - current.glassSpikes) +
            Math.max(0, defaults.noisemaker - current.noisemaker)
        );
    }

    public restockUpTo(maxCount: number, isDungeonMode: boolean): number {
        if (isDungeonMode || maxCount <= 0) {
            return 0;
        }

        const backing = this.getBackingCounts();
        const defaults = GameConfig.traps.startingCounts;
        let restocked = 0;
        const types: TrapType[] = ['vineSnare', 'glassSpikes', 'noisemaker'];

        for (const type of types) {
            while (backing[type] < defaults[type] && restocked < maxCount) {
                backing[type]++;
                restocked++;
            }
        }
        return restocked;
    }

    public placeTrap(type: TrapType, x: number, y: number): PlacedTrapRecord | null {
        const backing = this.getBackingCounts();
        if (backing[type] <= 0) {
            return null;
        }

        backing[type] = Math.max(0, backing[type] - 1);
        const placed = { type, x, y, placedAt: Date.now() };
        this.placedTraps.push(placed);
        return placed;
    }

    public restock(isDungeonMode: boolean): boolean {
        if (isDungeonMode) {
            return false;
        }

        const backing = this.getBackingCounts();
        const defaults = GameConfig.traps.startingCounts;
        backing.vineSnare = Math.max(backing.vineSnare, defaults.vineSnare);
        backing.glassSpikes = Math.max(backing.glassSpikes, defaults.glassSpikes);
        backing.noisemaker = Math.max(backing.noisemaker, defaults.noisemaker);
        return true;
    }
}
