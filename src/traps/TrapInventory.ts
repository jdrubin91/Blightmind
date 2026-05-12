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
    private static readonly DEFAULT_COUNTS: TrapCounts = {
        vineSnare: 1,
        glassSpikes: 1,
        noisemaker: 1
    };

    private static instances = new Map<string, TrapInventory>();

    public static forPlayer(playerId: string): TrapInventory {
        const existing = this.instances.get(playerId);
        if (existing) return existing;

        const created = new TrapInventory(playerId);
        this.instances.set(playerId, created);
        return created;
    }

    public static resetAll() {
        this.instances.clear();
    }

    private counts: TrapCounts = { ...TrapInventory.DEFAULT_COUNTS };
    private placedTraps: PlacedTrapRecord[] = [];

    private constructor(private readonly playerId: string) {}

    public getPlayerId(): string {
        return this.playerId;
    }

    public getCounts(): TrapCounts {
        return { ...this.counts };
    }

    public getPlacedTraps(): PlacedTrapRecord[] {
        return [...this.placedTraps];
    }

    public placeTrap(type: TrapType, x: number, y: number): PlacedTrapRecord | null {
        if (this.counts[type] <= 0) {
            return null;
        }

        this.counts[type] = Math.max(0, this.counts[type] - 1);
        const placed = { type, x, y, placedAt: Date.now() };
        this.placedTraps.push(placed);
        return placed;
    }

    public restock(isDungeonMode: boolean): boolean {
        if (isDungeonMode) {
            return false;
        }

        this.counts = { ...TrapInventory.DEFAULT_COUNTS };
        return true;
    }
}
