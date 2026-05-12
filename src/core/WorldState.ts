import { Owner, TerritoryCell, WorldStateData, DamageTelemetry } from '../types';
import { FortificationRecord } from '../entities/Fortification';

/**
 * WorldState (Data Layer)
 *
 * The single source of truth for all persistent game data.
 * Manages the 100x100 territory grid, inventory, telemetry,
 * and all V1.2 additions: Heart-Stone, finite Blight population,
 * enemy tagging, and world age for Blight Night difficulty scaling.
 *
 * All fields are serializable for Gun.js / CRDT sync.
 */
export class WorldState {
    private grid: TerritoryCell[][] = [];
    private lastSaved: number = Date.now();
    private inventory = { threads: 0, relics: 0 };
    private beacons: { r: number, c: number }[] = [];
    private structures: FortificationRecord[] = [];
    private tunnels: { r: number, c: number }[] = [];
    private purifiedZones: { r: number, c: number }[] = [];
    private telemetry: DamageTelemetry = {
        'slash': 0, 'pierce': 0, 'blunt': 0, 'fire': 0, 'holy': 0
    };

    // ── V1.2: Heart-Stone ─────────────────────────────────────────────────────
    /**
     * HP of the Heart-Stone at the Blue Heron Estates base.
     * At 0, triggers Soft Game Over (players scattered to map edges).
     */
    private heartStoneHp: number = 100;
    private isHeartStoneFallen: boolean = false;

    // ── V1.2: Finite Blight Population ────────────────────────────────────────
    /**
     * The total number of Blight enemies that can exist in the world.
     * Decrements when enemies die permanently. The Blight Hive cannot
     * spawn new enemies beyond this cap — enforcing the "Long Game" design.
     */
    private totalBlightPopulation: number = 0;

    // ── V1.2: Enemy Tagging (Tracking Arrows) ────────────────────────────────
    /**
     * IDs of enemies tagged by the Weaver's Tracking Arrows.
     * Consumed by the Map Table UI to render Heat Zones.
     * Stored as an array for JSON serialization; exposed as Set for O(1) lookup.
     */
    private taggedEnemyIds: Set<string> = new Set();

    /** UTC timestamp (ms) of when each tag was applied. Used for expiry (10 min). */
    private tagTimestamps: Map<string, number> = new Map();
    private static readonly TAG_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

    // ── V1.2: World Age (Blight Night Scaling) ────────────────────────────────
    /**
     * Total elapsed in-game time in milliseconds.
     * Accumulated by HostManager during offline drift simulation.
     * Blight Night horde difficulty = f(worldAgeMs), NOT player count.
     */
    private worldAgeMs: number = 0;

    public static readonly GRID_SIZE = 100;

    constructor() {
        this.initializeDefaultGrid();
    }

    // ─── Grid Initialisation ─────────────────────────────────────────────────

    private initializeDefaultGrid() {
        const center = Math.floor(WorldState.GRID_SIZE / 2);

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            this.grid[r] = [];
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                const isCenter = r >= center - 2 && r <= center + 1 && c >= center - 2 && c <= center + 1;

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

        // Count initial Blight population from generated grid
        this.totalBlightPopulation = this.countBlightCells();

        // Three Blight Artery tunnels
        this.tunnels.push({ r: 55, c: 55 }); // fixed test tunnel
        for (let i = 0; i < 2; i++) {
            this.tunnels.push({
                r: Math.random() > 0.5 ? 10 : 90,
                c: Math.random() > 0.5 ? 10 : 90
            });
        }
        this.tunnels.forEach(t => this.discoverCell(t.r, t.c));
    }

    /** Counts non-MOUNTAIN, non-WATER, non-HUMAN cells as the initial Blight count. */
    private countBlightCells(): number {
        let count = 0;
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (this.grid[r][c].owner === Owner.BLIGHT) count++;
            }
        }
        return count;
    }

    // ─── Cell operations ─────────────────────────────────────────────────────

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

    // ─── Beacons / Tunnels ────────────────────────────────────────────────────

    public addBeacon(r: number, c: number) {
        if (!this.beacons.some(b => b.r === r && b.c === c)) {
            this.beacons.push({ r, c });
        }
    }

    public getBeacons() { return this.beacons; }
    public getStructures() { return this.structures; }
    public getTunnels() { return this.tunnels; }

    public addStructure(structure: FortificationRecord): boolean {
        if (this.structures.some(existing => existing.id === structure.id || (existing.r === structure.r && existing.c === structure.c))) {
            return false;
        }

        this.structures.push(structure);
        return true;
    }

    public getStructureAt(r: number, c: number): FortificationRecord | null {
        return this.structures.find(structure => structure.r === r && structure.c === c) ?? null;
    }

    public damageStructure(id: string, amount: number): FortificationRecord | null {
        const structure = this.structures.find(existing => existing.id === id);
        if (!structure) return null;

        structure.hp = Math.max(0, structure.hp - amount);
        return structure;
    }

    public repairStructure(id: string, amount: number): FortificationRecord | null {
        const structure = this.structures.find(existing => existing.id === id);
        if (!structure) return null;

        structure.hp = Math.min(structure.maxHp, structure.hp + amount);
        return structure;
    }

    public isBasePerimeterCell(r: number, c: number): boolean {
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        const inOuterRing = r >= center - 3 && r <= center + 2 && c >= center - 3 && c <= center + 2;
        const inInnerSafeZone = r >= center - 2 && r <= center + 1 && c >= center - 2 && c <= center + 1;
        return inOuterRing && !inInnerSafeZone;
    }

    // ─── Purification ─────────────────────────────────────────────────────────

    public purifyNexus(r: number, c: number) {
        if (!this.purifiedZones.some(z => z.r === r && z.c === c)) {
            this.purifiedZones.push({ r, c });
        }
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                const tr = r + dr, tc = c + dc;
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

    // ─── Blight Surge ────────────────────────────────────────────────────────

    public blightSurge() {
        const humanCells: TerritoryCell[] = [];
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (this.grid[r][c].owner === Owner.HUMAN) humanCells.push(this.grid[r][c]);
            }
        }
        for (let i = 0; i < 3 && humanCells.length > 0; i++) {
            const idx = Math.floor(Math.random() * humanCells.length);
            const cell = humanCells.splice(idx, 1)[0];
            cell.owner = Owner.BLIGHT;
            console.log(`[WorldState] Blight Surge: Sector [${cell.row}:${cell.col}] has been consumed!`);
        }
    }

    // ─── V1.2: Heart-Stone ───────────────────────────────────────────────────

    public getHeartStoneHp(): number { return this.heartStoneHp; }

    public damageHeartStone(amount: number): boolean {
        if (this.isHeartStoneFallen) return false;
        this.heartStoneHp = Math.max(0, this.heartStoneHp - amount);
        if (this.heartStoneHp <= 0) {
            this.isHeartStoneFallen = true;
            console.log('[WorldState] The Heart-Stone has shattered. The Steady Breath claims the base.');
        }
        return this.isHeartStoneFallen;
    }

    public repairHeartStone(amount: number) {
        if (this.isHeartStoneFallen) return; // Can't repair — must reclaim via Dungeon Crawl
        this.heartStoneHp = Math.min(100, this.heartStoneHp + amount);
    }

    public getIsHeartStoneFallen(): boolean { return this.isHeartStoneFallen; }

    public corruptBaseZone(radius: number = 2) {
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        for (let r = center - radius; r < center + radius; r++) {
            for (let c = center - radius; c < center + radius; c++) {
                if (this.grid[r] && this.grid[r][c]) {
                    this.grid[r][c].owner = Owner.BLIGHT;
                    this.grid[r][c].discovered = true;
                }
            }
        }
    }

    public findRespawnCellFarFromBase(minDistanceFromCenter: number = 30): TerritoryCell | null {
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        const queue: [number, number][] = [];
        const visited = new Set<string>();

        for (let i = 0; i < WorldState.GRID_SIZE; i++) {
            queue.push([0, i], [WorldState.GRID_SIZE - 1, i], [i, 0], [i, WorldState.GRID_SIZE - 1]);
        }

        while (queue.length > 0) {
            const [r, c] = queue.shift()!;
            const key = `${r}:${c}`;
            if (visited.has(key)) continue;
            visited.add(key);

            const cell = this.getCell(r, c);
            if (!cell) continue;

            const distance = Math.sqrt(Math.pow(r - center, 2) + Math.pow(c - center, 2));
            if (
                distance > minDistanceFromCenter &&
                cell.owner !== Owner.MOUNTAIN &&
                cell.owner !== Owner.WATER
            ) {
                return cell;
            }

            const neighbors: [number, number][] = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
            neighbors.forEach(([nr, nc]) => {
                if (nr >= 0 && nr < WorldState.GRID_SIZE && nc >= 0 && nc < WorldState.GRID_SIZE) {
                    queue.push([nr, nc]);
                }
            });
        }

        return null;
    }

    // ─── V1.2: Finite Blight Population ──────────────────────────────────────

    public getTotalBlightPopulation(): number { return this.totalBlightPopulation; }

    /**
     * Called by PackManager when an enemy is permanently killed.
     * Decrements the finite Blight population cap.
     */
    public decrementBlightPopulation(count: number = 1) {
        this.totalBlightPopulation = Math.max(0, this.totalBlightPopulation - count);
        console.log(`[WorldState] The Echo-Mind weakens. Population: ${this.totalBlightPopulation}`);
    }

    public canSpawnEnemy(): boolean { return this.totalBlightPopulation > 0; }

    // ─── V1.2: Enemy Tagging ─────────────────────────────────────────────────

    /**
     * Tags an enemy by ID (fired from `enemy_tagged` scene event).
     * Refreshes the tag timestamp so the Heat Zone stays visible.
     */
    public tagEnemy(enemyId: string) {
        this.taggedEnemyIds.add(enemyId);
        this.tagTimestamps.set(enemyId, Date.now());
    }

    public untagEnemy(enemyId: string) {
        this.taggedEnemyIds.delete(enemyId);
        this.tagTimestamps.delete(enemyId);
    }

    public isEnemyTagged(enemyId: string): boolean {
        return this.taggedEnemyIds.has(enemyId);
    }

    /**
     * Removes tags older than TAG_EXPIRY_MS (10 minutes).
     * Should be called periodically by the scene (e.g., once per minute).
     */
    public pruneExpiredTags() {
        const now = Date.now();
        for (const [id, time] of this.tagTimestamps.entries()) {
            if (now - time > WorldState.TAG_EXPIRY_MS) {
                this.taggedEnemyIds.delete(id);
                this.tagTimestamps.delete(id);
            }
        }
    }

    public getTaggedEnemyIds(): Set<string> { return this.taggedEnemyIds; }

    // ─── V1.2: World Age ──────────────────────────────────────────────────────

    public getWorldAgeMs(): number { return this.worldAgeMs; }

    /** Called by HostManager when simulating offline time. */
    public advanceWorldAge(deltaMs: number) {
        this.worldAgeMs += deltaMs;
    }

    // ─── Telemetry / Inventory ────────────────────────────────────────────────

    public getInventory() { return this.inventory; }
    public getTelemetry(): DamageTelemetry { return this.telemetry; }
    public recordDamage(type: string, amount: number) {
        if (this.telemetry[type] !== undefined) this.telemetry[type] += amount;
    }

    public setLastSaved(timestamp: number) { this.lastSaved = timestamp; }
    public getLastSaved(): number { return this.lastSaved; }

    // ─── Serialize / Deserialize (Gun.js CRDT sync) ───────────────────────────

    public serialize(): WorldStateData {
        return {
            grid:                this.grid,
            lastSaved:           this.lastSaved,
            telemetry:           this.telemetry,
            inventory:           this.inventory as any,
            beacons:             this.beacons,
            structures:          this.structures,
            tunnels:             this.tunnels,
            purifiedZones:       this.purifiedZones,
            heartStoneHp:        this.heartStoneHp,
            isHeartStoneFallen:  this.isHeartStoneFallen,
            totalBlightPopulation: this.totalBlightPopulation,
            taggedEnemyIds:      Array.from(this.taggedEnemyIds),
            worldAgeMs:          this.worldAgeMs
        };
    }

    public deserialize(data: any) {
        this.grid                  = data.grid;
        this.lastSaved             = data.lastSaved;
        this.telemetry             = data.telemetry             || this.telemetry;
        this.inventory             = data.inventory             || this.inventory;
        this.beacons               = data.beacons               || [];
        this.structures            = (data.structures || []).map((structure: FortificationRecord) => ({
            ...structure,
            maxHp: structure.maxHp ?? structure.hp,
            repairCost: structure.repairCost ?? 0
        }));
        this.tunnels               = data.tunnels               || [];
        this.purifiedZones         = data.purifiedZones         || [];
        this.heartStoneHp          = data.heartStoneHp          ?? 100;
        this.isHeartStoneFallen    = data.isHeartStoneFallen    ?? false;
        this.totalBlightPopulation = data.totalBlightPopulation ?? 0;
        this.worldAgeMs            = data.worldAgeMs            ?? 0;

        // Re-hydrate Set from serialized array
        this.taggedEnemyIds = new Set(data.taggedEnemyIds || []);
        this.tagTimestamps  = new Map(); // timestamps not persisted — tags re-expire naturally
    }
}
