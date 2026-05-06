import { Owner, TerritoryCell, WorldStateData, DamageTelemetry } from '../types';

/**
 * WorldState (Data Layer)
 * 
 * Manages the large 50x50 grid with new terrain and resource tracking.
 */
export class WorldState {
    private grid: TerritoryCell[][] = [];
    private lastSaved: number = Date.now();
    private inventory = { threads: 0, relics: 0 };
    private beacons: { r: number, c: number }[] = [];
    private tunnels: { r: number, c: number }[] = [];
    private purifiedZones: { r: number, c: number }[] = [];
    private telemetry: DamageTelemetry = {
        'slash': 0, 'pierce': 0, 'blunt': 0, 'fire': 0, 'holy': 0
    };

    public static readonly GRID_SIZE = 100;

    constructor() {
        this.initializeDefaultGrid();
    }

    private initializeDefaultGrid() {
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            this.grid[r] = [];
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                // Initialize a 4x4 safe zone in the center
                const isCenter = r >= center - 2 && r <= center + 1 && c >= center - 2 && c <= center + 1;
                
                // Deterministic Terrain Generation (Pseudo-Noise)
                let owner = isCenter ? Owner.HUMAN : Owner.BLIGHT;
                
                if (!isCenter) {
                    const noise = Math.sin(r * 0.5) * Math.cos(c * 0.5);
                    if (noise > 0.85) owner = Owner.MOUNTAIN;
                    else if (noise < -0.85) owner = Owner.WATER;
                }

                this.grid[r][c] = {
                    row: r, col: c, owner, discovered: isCenter, capturedAt: Date.now()
                };
            }
        }

        // DESIGN: Designation of 3 Echo-Mind tunnels deep in the grid
        this.tunnels.push({ r: 55, c: 55 }); // TESTING TUNNEL
        for (let i = 0; i < 2; i++) {
            this.tunnels.push({
                r: Math.random() > 0.5 ? 10 : 90,
                c: Math.random() > 0.5 ? 10 : 90
            });
        }
        // Discover tunnels automatically for testing
        this.tunnels.forEach(t => this.discoverCell(t.r, t.c));
    }

    public discoverCell(row: number, col: number) {
        if (this.grid[row] && this.grid[row][col]) {
            this.grid[row][col].discovered = true;
        }
    }

    public getGrid(): TerritoryCell[][] { return this.grid; }
    public getCell(row: number, col: number): TerritoryCell | null {
        return (this.grid[row] && this.grid[row][col]) ? this.grid[row][col] : null;
    }

    public updateCell(row: number, col: number, owner: Owner) {
        if (this.grid[row] && this.grid[row][col]) {
            this.grid[row][col].owner = owner;
            this.grid[row][col].capturedAt = Date.now();
            
            if (owner === Owner.HUMAN) this.inventory.threads += 10;
        }
    }

    public addBeacon(r: number, c: number) {
        if (!this.beacons.some(b => b.r === r && b.c === c)) {
            this.beacons.push({ r, c });
        }
    }

    public getBeacons() { return this.beacons; }
    public getTunnels() { return this.tunnels; }

    /**
     * Permanent Purification: Converts 5x5 radius to Human and 
     * prevents reclamation.
     */
    public purifyNexus(r: number, c: number) {
        if (!this.purifiedZones.some(z => z.r === r && z.c === c)) {
            this.purifiedZones.push({ r, c });
        }

        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                const tr = r + dr;
                const tc = c + dc;
                if (this.grid[tr] && this.grid[tr][tc]) {
                    this.grid[tr][tc].owner = Owner.HUMAN;
                    this.grid[tr][tc].discovered = true;
                }
            }
        }
        console.log(`[WorldState] Deep Purification active at [${r}:${c}] (5x5 Zone)`);
    }

    public isPurified(r: number, c: number): boolean {
        return this.purifiedZones.some(z => Math.abs(z.r - r) <= 2 && Math.abs(z.c - c) <= 2);
    }

    public blightSurge() {
        // Collect all human-owned cells
        const humanCells: TerritoryCell[] = [];
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (this.grid[r][c].owner === Owner.HUMAN) {
                    humanCells.push(this.grid[r][c]);
                }
            }
        }

        // Flip 3 random ones (if possible)
        for (let i = 0; i < 3 && humanCells.length > 0; i++) {
            const idx = Math.floor(Math.random() * humanCells.length);
            const cell = humanCells.splice(idx, 1)[0];
            cell.owner = Owner.BLIGHT;
            console.log(`[WorldState] Blight Surge: Sector [${cell.row}:${cell.col}] has been consumed!`);
        }
    }

    public getInventory() { return this.inventory; }
    public getTelemetry(): DamageTelemetry { return this.telemetry; }
    public recordDamage(type: string, amount: number) {
        if (this.telemetry[type] !== undefined) this.telemetry[type] += amount;
    }

    public setLastSaved(timestamp: number) { this.lastSaved = timestamp; }
    public getLastSaved(): number { return this.lastSaved; }

    public serialize(): WorldStateData {
        return {
            grid: this.grid,
            lastSaved: this.lastSaved,
            telemetry: this.telemetry,
            inventory: this.inventory as any,
            beacons: this.beacons,
            tunnels: this.tunnels,
            purifiedZones: this.purifiedZones
        };
    }

    public deserialize(data: any) {
        this.grid = data.grid;
        this.lastSaved = data.lastSaved;
        this.telemetry = data.telemetry || this.telemetry;
        this.inventory = data.inventory || this.inventory;
        this.beacons = data.beacons || [];
        this.tunnels = data.tunnels || data.tunnels;
        this.purifiedZones = data.purifiedZones || [];
    }
}

