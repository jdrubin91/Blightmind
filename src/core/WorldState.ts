import { Owner, TerritoryCell, WorldStateData, DamageTelemetry } from '../types';

/**
 * WorldState (Data Layer)
 * 
 * Manages the 10x10 territory grid. This is our "Source of Truth" 
 * for who owns what. It's designed to be easily serializable into JSON.
 */
export class WorldState {
    private grid: TerritoryCell[][] = [];
    private lastSaved: number = Date.now();
    private telemetry: DamageTelemetry = {
        'slash': 0,
        'pierce': 0,
        'blunt': 0,
        'fire': 0,
        'holy': 0
    };

    public static readonly GRID_SIZE = 10;

    constructor() {
        this.initializeDefaultGrid();
    }

    private initializeDefaultGrid() {
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            this.grid[r] = [];
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                // Initialize a 4x4 safe zone in the center
                const isCenter = r >= 3 && r <= 6 && c >= 3 && c <= 6;
                this.grid[r][c] = {
                    row: r,
                    col: c,
                    owner: isCenter ? Owner.HUMAN : Owner.BLIGHT,
                    capturedAt: Date.now()
                };
            }
        }
    }

    public getGrid(): TerritoryCell[][] {
        return this.grid;
    }

    public getCell(row: number, col: number): TerritoryCell | null {
        if (this.grid[row] && this.grid[row][col]) {
            return this.grid[row][col];
        }
        return null;
    }

    public updateCell(row: number, col: number, owner: Owner) {
        if (this.grid[row] && this.grid[row][col]) {
            this.grid[row][col].owner = owner;
            this.grid[row][col].capturedAt = Date.now();
        }
    }

    public getTelemetry(): DamageTelemetry {
        return this.telemetry;
    }

    public recordDamage(type: string, amount: number) {
        if (this.telemetry[type] !== undefined) {
            this.telemetry[type] += amount;
        }
    }

    public setLastSaved(timestamp: number) {
        this.lastSaved = timestamp;
    }

    public getLastSaved(): number {
        return this.lastSaved;
    }

    /**
     * Data Science check: We serialize our world into a flat JSON structure
     * for persistence in world_state.json or localStorage.
     */
    public serialize(): WorldStateData {
        return {
            grid: this.grid,
            lastSaved: this.lastSaved,
            telemetry: this.telemetry
        };
    }

    public deserialize(data: WorldStateData) {
        this.grid = data.grid;
        this.lastSaved = data.lastSaved;
        this.telemetry = data.telemetry || this.telemetry;
    }
}
