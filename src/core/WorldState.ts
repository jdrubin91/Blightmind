import { Owner, TerritoryCell, WorldStateData, DamageTelemetry, PlayerProfile, PackRecord, TutorialProgress } from '../types';
import { FortificationRecord } from '../entities/Fortification';
import { GameConfig } from '../config/GameConfig';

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
export function createDefaultPlayerProfile(): PlayerProfile {
    return {
        maxScarf: GameConfig.player.baseMaxHealth,
        currentMaxScarf: GameConfig.player.baseMaxHealth,
        scarf: GameConfig.player.baseMaxHealth,
        neuralSkills: [],
        sparky: {
            lastStunTriggeredAt: 0,
            upgrades: {
                legServos: 0,
                capacitorTweak: 0,
                deepScan: false
            }
        },
        traps: {
            ...GameConfig.traps.startingCounts
        },
        trackingArrows: GameConfig.bow.trackingCharges,
        fragment: null,
        lastPos: null,
        stats: {
            kills: 0,
            deaths: 0,
            tunnelsPurified: 0,
            playTimeMs: 0
        },
        autoLootFilter: {
            scrap: true,
            wood: true,
            rubble: true
        },
        tutorialProgress: {
            currentStep: 0,
            completed: false,
            skipped: false
        }
    };
}

export interface ArteryProgressRecord {
    brokenVessels: string[];
    vesselHp: number[];
    regenStartedAt: number | null;
}

export class WorldState {
    private grid: TerritoryCell[][] = [];
    private lastSaved: number = Date.now();
    private inventory = { threads: 0, relics: 0 };
    private beacons: { r: number, c: number }[] = [];
    private structures: FortificationRecord[] = [];
    private tunnels: { r: number, c: number }[] = [];
    private purifiedZones: { r: number, c: number }[] = [];
    private arteryProgress: Record<string, ArteryProgressRecord> = {};
    private telemetry: DamageTelemetry = {
        'slash': 0, 'pierce': 0, 'blunt': 0, 'fire': 0, 'holy': 0
    };

    // ── V1.2: Heart-Stone ─────────────────────────────────────────────────────
    /**
     * HP of the Heart-Stone at the Hollow Haven base.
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
    private tagLocations: Map<string, { r: number; c: number; timestamp: number; updatedAt: number }> = new Map();
    private pendingBlightNight: boolean = false;

    // ── V1.2: World Age (Blight Night Scaling) ────────────────────────────────
    /**
     * Total elapsed in-game time in milliseconds.
     * Accumulated by HostManager during offline drift simulation.
     * Blight Night horde difficulty = f(worldAgeMs), NOT player count.
     */
    private worldAgeMs: number = 0;

    // ── V1.3: Deterministic World Seed & Finite Packs ─────────────────────────
    private worldSeed: number = 1337;
    private packs: PackRecord[] = [];

    public static readonly GRID_SIZE = 100;

    constructor(worldSeed?: number) {
        if (worldSeed !== undefined) {
            this.worldSeed = worldSeed;
        } else {
            this.worldSeed = Math.floor(Math.random() * 1000000) + 1;
        }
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

        // Generate packs deterministically from BLIGHT clusters
        this.packs = this.generatePacks(this.worldSeed);
        this.totalBlightPopulation = this.packs.reduce((acc, p) => acc + (p.alphaAlive ? 1 : 0) + p.alive, 0);

        // Three Blight Artery tunnels
        this.tunnels = [];
        this.tunnels.push({ r: 55, c: 55 }); // fixed test tunnel
        for (let i = 0; i < 2; i++) {
            this.tunnels.push({
                r: Math.random() > 0.5 ? 10 : 90,
                c: Math.random() > 0.5 ? 10 : 90
            });
        }
        this.tunnels.forEach(t => this.discoverCell(t.r, t.c));
    }

    public generatePacks(seed: number = this.worldSeed): PackRecord[] {
        let a = seed;
        const rng = () => {
            let t = (a += 0x6D2B79F5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };

        const {
            blightCellsPerPack,
            minClusterSizeCells,
            minBaseDistanceCells,
            minInterPackDistanceCells,
            maxPacks,
            defaultPackSize
        } = GameConfig.packs;
        const baseCenter = GameConfig.world.baseCenterCell;

        const visited: boolean[][] = Array.from({ length: WorldState.GRID_SIZE }, () => Array(WorldState.GRID_SIZE).fill(false));
        const eligibleClusters: Array<{
            size: number;
            originOrder: number;
            candidates: { r: number; c: number }[];
        }> = [];

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (visited[r][c] || this.grid[r][c].owner !== Owner.BLIGHT) continue;

                // BFS flood-fill to extract connected cluster of BLIGHT cells
                const cluster: { r: number; c: number }[] = [];
                const queue: { r: number; c: number }[] = [{ r, c }];
                visited[r][c] = true;

                while (queue.length > 0) {
                    const curr = queue.shift()!;
                    cluster.push(curr);

                    const neighbors = [
                        { r: curr.r - 1, c: curr.c },
                        { r: curr.r + 1, c: curr.c },
                        { r: curr.r, c: curr.c - 1 },
                        { r: curr.r, c: curr.c + 1 }
                    ];

                    for (const n of neighbors) {
                        if (
                            n.r >= 0 && n.r < WorldState.GRID_SIZE &&
                            n.c >= 0 && n.c < WorldState.GRID_SIZE &&
                            !visited[n.r][n.c] &&
                            this.grid[n.r][n.c].owner === Owner.BLIGHT
                        ) {
                            visited[n.r][n.c] = true;
                            queue.push(n);
                        }
                    }
                }

                // Ignore 1-cell specks and micro-patches below cluster threshold
                if (cluster.length < minClusterSizeCells) continue;

                // Minimum Chebyshev distance from base center [50, 50]
                const candidates = cluster.filter(
                    pt => Math.max(Math.abs(pt.r - baseCenter), Math.abs(pt.c - baseCenter)) >= minBaseDistanceCells
                );
                if (candidates.length === 0) continue;

                eligibleClusters.push({
                    size: cluster.length,
                    originOrder: r * WorldState.GRID_SIZE + c,
                    candidates
                });
            }
        }

        // Prioritize largest Blight regions deterministically so global pack budget covers major zones first
        eligibleClusters.sort((x, y) => (y.size - x.size) || (x.originOrder - y.originOrder));

        const packs: PackRecord[] = [];
        let packIndex = 0;

        for (const clusterInfo of eligibleClusters) {
            if (packs.length >= maxPacks) break;

            // ~1 pack per blightCellsPerPack cells
            const numPacks = Math.max(1, Math.floor(clusterInfo.size / blightCellsPerPack));

            // Deterministic Fisher-Yates shuffle of candidates using seeded PRNG
            const shuffled = [...clusterInfo.candidates];
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.floor(rng() * (i + 1));
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }

            let placedInCluster = 0;
            for (const candidate of shuffled) {
                if (placedInCluster >= numPacks || packs.length >= maxPacks) break;
                const tooClose = packs.some(
                    p => Math.hypot(p.homeR - candidate.r, p.homeC - candidate.c) < minInterPackDistanceCells
                );
                if (!tooClose) {
                    placedInCluster++;
                    packs.push({
                        id: `pack_${packIndex++}`,
                        homeR: candidate.r,
                        homeC: candidate.c,
                        alive: defaultPackSize,
                        alphaAlive: true,
                        crippled: []
                    });
                }
            }
        }

        return packs;
    }

    private playerProfile: PlayerProfile = createDefaultPlayerProfile();

    public getPlayerProfile(): PlayerProfile {
        return this.playerProfile;
    }

    public setPlayerProfile(profile: PlayerProfile): void {
        this.playerProfile = profile;
    }

    /**
     * Resets all WorldState data cleanly for a fresh New Voyage (0 threads,
     * fresh PlayerProfile, empty structures/beacons/purifiedZones/arteryProgress,
     * fresh packs & population).
     */
    public resetForNewVoyage(mapGrid?: string[][], worldSeed?: number): void {
        this.lastSaved = Date.now();
        this.inventory = { threads: 0, relics: 0 };
        this.beacons = [];
        this.structures = [];
        this.tunnels = [];
        this.purifiedZones = [];
        this.arteryProgress = {};
        this.telemetry = { slash: 0, pierce: 0, blunt: 0, fire: 0, holy: 0 };
        this.heartStoneHp = 100;
        this.isHeartStoneFallen = false;
        this.taggedEnemyIds.clear();
        this.tagTimestamps.clear();
        this.tagLocations.clear();
        this.pendingBlightNight = false;
        this.worldAgeMs = 0;
        this.worldSeed = worldSeed ?? (Math.floor(Math.random() * 1000000) + 1);
        this.playerProfile = createDefaultPlayerProfile();

        if (mapGrid) {
            this.loadFromMapGrid(mapGrid);
        } else {
            this.initializeDefaultGrid();
        }
        this.initializeBaseZone();
    }

    /**
     * Initializes the central 5x5 safe area around baseCenterCell (default [50, 50])
     * owned by HUMAN without granting free capture threads.
     */
    public initializeBaseZone(): void {
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        for (let r = center - 2; r <= center + 2; r++) {
            for (let c = center - 2; c <= center + 2; c++) {
                if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                    this.updateCell(r, c, Owner.HUMAN, false);
                    this.discoverCell(r, c);
                }
            }
        }
    }

    /**
     * Re-seeds the grid from a pre-classified 100×100 string[][] produced by
     * the map.png → terrain classifier script.  Owners:
     *   'human'    → Owner.HUMAN (green terrain)
     *   'blight'   → Owner.BLIGHT (corrupted)
     *   'water'    → Owner.WATER
     *   'mountain' → Owner.MOUNTAIN
     *
     * The player base (center 4×4) is always forced to HUMAN + discovered.
     * Tunnels are auto-placed at approximate blight cluster centroids far from centre.
     */
    public loadFromMapGrid(mapGrid: string[][]) {
        const center = Math.floor(WorldState.GRID_SIZE / 2);

        // Re-map string → Owner and rebuild the grid
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            if (!this.grid[r]) this.grid[r] = [];
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                const isBase = r >= center - 2 && r <= center + 1 && c >= center - 2 && c <= center + 1;
                let owner: Owner;
                if (isBase) {
                    owner = Owner.HUMAN;
                } else {
                    const raw = (mapGrid[r] && mapGrid[r][c]) ? mapGrid[r][c] : 'human';
                    switch (raw) {
                        case 'water':    owner = Owner.WATER;    break;
                        case 'mountain': owner = Owner.MOUNTAIN; break;
                        case 'blight':   owner = Owner.BLIGHT;   break;
                        default:         owner = Owner.HUMAN;    break;
                    }
                }
                this.grid[r][c] = {
                    row: r, col: c,
                    owner,
                    discovered: isBase,
                    capturedAt: Date.now()
                };
            }
        }

        this.packs = this.generatePacks(this.worldSeed);
        this.totalBlightPopulation = this.packs.reduce((acc, p) => acc + (p.alphaAlive ? 1 : 0) + p.alive, 0);

        // Place tunnels at the corners of blight-heavy areas, avoiding the center
        this.tunnels = [];
        const candidates: { r: number; c: number; blightCount: number }[] = [];
        const step = 15; // check every 15 cells
        for (let r = 5; r < WorldState.GRID_SIZE - 5; r += step) {
            for (let c = 5; c < WorldState.GRID_SIZE - 5; c += step) {
                const distFromCenter = Math.sqrt(Math.pow(r - center, 2) + Math.pow(c - center, 2));
                if (distFromCenter < 20) continue;
                let blightCount = 0;
                for (let dr = 0; dr < step && r + dr < WorldState.GRID_SIZE; dr++) {
                    for (let dc = 0; dc < step && c + dc < WorldState.GRID_SIZE; dc++) {
                        if (this.grid[r + dr][c + dc].owner === Owner.BLIGHT) blightCount++;
                    }
                }
                candidates.push({ r: r + Math.floor(step / 2), c: c + Math.floor(step / 2), blightCount });
            }
        }
        // Pick top 3 blight-dense quadrant representatives as tunnels
        candidates.sort((a, b) => b.blightCount - a.blightCount);
        const picked: { r: number; c: number }[] = [];
        for (const cand of candidates) {
            // Ensure tunnels are well-spaced from each other
            const tooClose = picked.some(p => Math.abs(p.r - cand.r) < 20 && Math.abs(p.c - cand.c) < 20);
            if (!tooClose) {
                picked.push({ r: cand.r, c: cand.c });
                if (picked.length === 3) break;
            }
        }
        this.tunnels = picked.length > 0 ? picked : [{ r: 20, c: 20 }, { r: 20, c: 80 }, { r: 80, c: 50 }];
        this.tunnels.forEach(t => {
            // Force the tunnel cell and its immediate neighbours to BLIGHT + discovered
            this.grid[t.r][t.c].owner = Owner.BLIGHT;
            this.discoverCell(t.r, t.c);
        });

        console.log(`[WorldState] Map grid loaded. Tunnels at: ${JSON.stringify(this.tunnels)}`);
    }

    /** Counts non-MOUNTAIN, non-WATER, non-HUMAN cells as the initial Blight count. */
    public countBlightCells(): number {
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

    public updateCell(row: number, col: number, owner: Owner, awardThreads: boolean = true) {
        if (this.grid[row] && this.grid[row][col]) {
            this.grid[row][col].owner = owner;
            this.grid[row][col].capturedAt = Date.now();
            if (awardThreads && owner === Owner.HUMAN) this.inventory.threads += GameConfig.territory.packClearThreadRewardPerCell;
        }
    }

    public getHumanCellCount(): number {
        let count = 0;
        for (let r = 0; r < this.grid.length; r++) {
            const row = this.grid[r];
            if (!row) continue;
            for (let c = 0; c < row.length; c++) {
                if (row[c]?.owner === Owner.HUMAN) {
                    count++;
                }
            }
        }
        return count;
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

    public purifyArtery(r: number, c: number, radius: number = 6): { allPurified: boolean } {
        if (!this.purifiedZones.some(z => z.r === r && z.c === c)) {
            this.purifiedZones.push({ r, c });
        }
        for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
                const tr = r + dr, tc = c + dc;
                if (this.grid[tr] && this.grid[tr][tc]) {
                    this.grid[tr][tc].owner = Owner.HUMAN;
                    this.grid[tr][tc].discovered = true;
                }
            }
        }
        if (this.playerProfile) {
            this.playerProfile.stats.tunnelsPurified = (this.playerProfile.stats.tunnelsPurified || 0) + 1;
        }
        const totalTunnels = Math.max(3, this.tunnels.length);
        const currentPurified = this.playerProfile?.stats.tunnelsPurified || 1;
        const allPurified = currentPurified >= totalTunnels;
        if (!allPurified) {
            this.pendingBlightNight = true;
        }
        console.log(`[WorldState] Deep Artery Purification active at [${r}:${c}] (Radius: ${radius}). Purified: ${currentPurified}/${totalTunnels}`);
        return { allPurified };
    }

    public isBlightNightPending(): boolean {
        return this.pendingBlightNight;
    }

    public setBlightNightPending(pending: boolean): void {
        this.pendingBlightNight = pending;
    }

    public purifyNexus(r: number, c: number) {
        this.purifyArtery(r, c, 2);
    }

    public getArteryProgress(tunnelKey: string): ArteryProgressRecord | undefined {
        return this.arteryProgress[tunnelKey];
    }

    public setArteryProgress(tunnelKey: string, progress: ArteryProgressRecord): void {
        this.arteryProgress[tunnelKey] = {
            brokenVessels: [...progress.brokenVessels],
            vesselHp: [...progress.vesselHp],
            regenStartedAt: progress.regenStartedAt
        };
    }

    public isPurified(r: number, c: number): boolean {
        return this.purifiedZones.some(z => Math.abs(z.r - r) <= 2 && Math.abs(z.c - c) <= 2);
    }

    /**
     * Authoritative protection check shared across TerritorySystem (90s Unravelling)
     * and HostManager (D12 capped offline drift):
     * skips Hollow Haven base core, purifiedZones (radius 2), and Heart-Beacons (radius 3).
     */
    public isCellProtected(r: number, c: number): boolean {
        const baseCenter = GameConfig.world.baseCenterCell;
        const baseRadius = GameConfig.world.baseSafeRadius;
        if (Math.abs(r - baseCenter) <= baseRadius && Math.abs(c - baseCenter) <= baseRadius) {
            return true;
        }

        if (this.isPurified(r, c)) {
            return true;
        }

        const beaconRadius = GameConfig.territory.beaconProtectionRadius;
        return this.beacons.some(
            b => Math.abs(b.r - r) <= beaconRadius && Math.abs(b.c - c) <= beaconRadius
        );
    }

    public hasBlightNeighbor(r: number, c: number): boolean {
        const neighbors = [
            [r - 1, c],
            [r + 1, c],
            [r, c - 1],
            [r, c + 1]
        ];
        for (const [nr, nc] of neighbors) {
            if (nr >= 0 && nr < WorldState.GRID_SIZE && nc >= 0 && nc < WorldState.GRID_SIZE) {
                if (this.grid[nr]?.[nc]?.owner === Owner.BLIGHT) {
                    return true;
                }
            }
        }
        return false;
    }

    public getUnprotectedHumanFrontier(): TerritoryCell[] {
        const frontier: TerritoryCell[] = [];
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                const cell = this.grid[r]?.[c];
                if (
                    cell &&
                    cell.owner === Owner.HUMAN &&
                    this.hasBlightNeighbor(r, c) &&
                    !this.isCellProtected(r, c)
                ) {
                    frontier.push(cell);
                }
            }
        }
        return frontier;
    }

    // ─── Blight Surge ────────────────────────────────────────────────────────

    public blightSurge(count: number = GameConfig.player.deathBlightSurgeCells) {
        // D14: Prefer unprotected HUMAN frontier cells, then unprotected HUMAN cells, then any HUMAN fallback
        const frontier = this.getUnprotectedHumanFrontier();
        const picked = new Set<TerritoryCell>();

        for (let i = 0; i < count && frontier.length > 0; i++) {
            const idx = Math.floor(Math.random() * frontier.length);
            const cell = frontier.splice(idx, 1)[0];
            picked.add(cell);
        }

        if (picked.size < count) {
            const unprotectedHuman: TerritoryCell[] = [];
            for (let r = 0; r < WorldState.GRID_SIZE; r++) {
                for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                    const cell = this.grid[r][c];
                    if (cell.owner === Owner.HUMAN && !picked.has(cell) && !this.isCellProtected(r, c)) {
                        unprotectedHuman.push(cell);
                    }
                }
            }
            while (picked.size < count && unprotectedHuman.length > 0) {
                const idx = Math.floor(Math.random() * unprotectedHuman.length);
                picked.add(unprotectedHuman.splice(idx, 1)[0]);
            }
        }

        if (picked.size < count) {
            const anyHuman: TerritoryCell[] = [];
            for (let r = 0; r < WorldState.GRID_SIZE; r++) {
                for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                    const cell = this.grid[r][c];
                    if (cell.owner === Owner.HUMAN && !picked.has(cell)) {
                        anyHuman.push(cell);
                    }
                }
            }
            while (picked.size < count && anyHuman.length > 0) {
                const idx = Math.floor(Math.random() * anyHuman.length);
                picked.add(anyHuman.splice(idx, 1)[0]);
            }
        }

        for (const cell of picked) {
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

    public setHeartStoneHp(hp: number) {
        this.heartStoneHp = Math.max(0, Math.min(100, hp));
    }

    public setIsHeartStoneFallen(fallen: boolean) {
        this.isHeartStoneFallen = fallen;
    }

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
     * Tags an enemy by ID and cell coordinates (fired from `enemy_tagged` scene event).
     * Refreshes the tag timestamp so the Heat Zone stays visible.
     */
    public tagEnemy(enemyId: string, r?: number, c?: number) {
        const now = Date.now();
        this.taggedEnemyIds.add(enemyId);
        this.tagTimestamps.set(enemyId, now);
        if (r !== undefined && c !== undefined) {
            this.tagLocations.set(enemyId, { r, c, timestamp: now, updatedAt: now });
        }
    }

    public updateTaggedEnemyLocation(enemyId: string, r: number, c: number) {
        if (this.taggedEnemyIds.has(enemyId)) {
            const now = Date.now();
            const existing = this.tagLocations.get(enemyId);
            const tagTime = this.tagTimestamps.get(enemyId) ?? existing?.timestamp ?? now;
            this.tagLocations.set(enemyId, { r, c, timestamp: tagTime, updatedAt: now });
        }
    }

    public getTaggedLocations(): { id: string; r: number; c: number; timestamp: number; ageMs: number }[] {
        const now = Date.now();
        const expiryMs = GameConfig.world.tagDurationMs;
        const results: { id: string; r: number; c: number; timestamp: number; ageMs: number }[] = [];
        for (const [id, loc] of this.tagLocations.entries()) {
            if (!this.taggedEnemyIds.has(id)) continue;
            const tagTime = this.tagTimestamps.get(id) ?? loc.timestamp;
            const ageMs = Math.max(0, now - tagTime);
            if (ageMs <= expiryMs) {
                results.push({ id, r: loc.r, c: loc.c, timestamp: tagTime, ageMs });
            }
        }
        return results;
    }

    public untagEnemy(enemyId: string) {
        this.taggedEnemyIds.delete(enemyId);
        this.tagTimestamps.delete(enemyId);
        this.tagLocations.delete(enemyId);
    }

    public isEnemyTagged(enemyId: string): boolean {
        return this.taggedEnemyIds.has(enemyId);
    }

    /**
     * Removes tags older than GameConfig.world.tagDurationMs (10 minutes).
     * Should be called periodically by the scene (e.g., once per minute).
     */
    public pruneExpiredTags() {
        const now = Date.now();
        const expiryMs = GameConfig.world.tagDurationMs;
        for (const [id, time] of this.tagTimestamps.entries()) {
            if (now - time > expiryMs) {
                this.taggedEnemyIds.delete(id);
                this.tagTimestamps.delete(id);
                this.tagLocations.delete(id);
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

    /**
     * World age tier for Blight mutators and difficulty scaling:
     * Tier 1: Day 1 (< 1 hour)
     * Tier 2: Day 2 (>= 1 hour, < 2 hours) -> hardenedBark
     * Tier 3: Day 3+ (>= 2 hours) -> shadowStep
     */
    public getWorldAgeTier(): number {
        const hourMs = 60 * 60 * 1000;
        if (this.worldAgeMs >= 2 * hourMs) return 3;
        if (this.worldAgeMs >= 1 * hourMs) return 2;
        return 1;
    }

    // ─── V1.3: Packs & Seed ───────────────────────────────────────────────────

    public getWorldSeed(): number { return this.worldSeed; }

    public getPacks(): PackRecord[] { return this.packs; }

    public getPack(id: string): PackRecord | undefined {
        return this.packs.find(p => p.id === id);
    }

    public updatePack(pack: PackRecord) {
        const idx = this.packs.findIndex(p => p.id === pack.id);
        if (idx !== -1) {
            this.packs[idx] = pack;
        }
    }

    // ─── Telemetry / Inventory ────────────────────────────────────────────────

    public getInventory() { return this.inventory; }
    public getTelemetry(): DamageTelemetry { return this.telemetry; }
    public recordDamage(type: string, amount: number) {
        if (this.telemetry[type] !== undefined) this.telemetry[type] += amount;
    }

    public setLastSaved(timestamp: number) { this.lastSaved = timestamp; }
    public getLastSaved(): number { return this.lastSaved; }

    public getAutoLootFilter(): { scrap: boolean; wood: boolean; rubble: boolean } {
        return {
            scrap: true,
            wood: true,
            rubble: true,
            ...(this.playerProfile?.autoLootFilter ?? {})
        };
    }

    public setAutoLootFilterEnabled(type: 'scrap' | 'wood' | 'rubble', enabled: boolean): void {
        if (!this.playerProfile) {
            this.playerProfile = createDefaultPlayerProfile();
        }
        this.playerProfile.autoLootFilter = {
            ...this.getAutoLootFilter(),
            [type]: enabled
        };
    }

    public toggleAutoLootFilter(type: 'scrap' | 'wood' | 'rubble'): boolean {
        const next = !this.getAutoLootFilter()[type];
        this.setAutoLootFilterEnabled(type, next);
        return next;
    }

    public getTutorialProgress(): TutorialProgress {
        const prog = this.playerProfile?.tutorialProgress;
        return {
            currentStep: typeof prog?.currentStep === 'number' && Number.isFinite(prog.currentStep) ? Math.max(0, prog.currentStep) : 0,
            completed: Boolean(prog?.completed),
            skipped: Boolean(prog?.skipped)
        };
    }

    public setTutorialProgress(progress: Partial<TutorialProgress>): TutorialProgress {
        if (!this.playerProfile) {
            this.playerProfile = createDefaultPlayerProfile();
        }
        const merged: TutorialProgress = {
            ...this.getTutorialProgress(),
            ...progress
        };
        merged.currentStep = typeof merged.currentStep === 'number' && Number.isFinite(merged.currentStep)
            ? Math.max(0, merged.currentStep)
            : 0;
        merged.completed = Boolean(merged.completed);
        merged.skipped = Boolean(merged.skipped);
        this.playerProfile.tutorialProgress = merged;
        return merged;
    }

    // ─── Serialize / Deserialize (Gun.js CRDT sync) ───────────────────────────

    public serialize(): WorldStateData {
        const taggedLocations = Array.from(this.tagLocations.entries()).map(([id, loc]) => ({
            id,
            r: loc.r,
            c: loc.c,
            timestamp: this.tagTimestamps.get(id) ?? loc.timestamp
        }));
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
            taggedLocations,
            worldAgeMs:          this.worldAgeMs,
            playerProfile:       this.playerProfile ?? undefined,
            worldSeed:           this.worldSeed,
            packs:               this.packs,
            arteryProgress:      this.arteryProgress,
            pendingBlightNight:  this.pendingBlightNight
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
        this.arteryProgress        = data.arteryProgress        || {};
        this.heartStoneHp          = data.heartStoneHp          ?? 100;
        this.isHeartStoneFallen    = data.isHeartStoneFallen    ?? false;
        this.worldAgeMs            = data.worldAgeMs            ?? 0;
        this.worldSeed             = data.worldSeed             ?? (Math.floor(Math.random() * 1000000) + 1);
        this.pendingBlightNight    = Boolean(data.pendingBlightNight ?? false);

        if (data.packs && Array.isArray(data.packs)) {
            this.packs = data.packs;
        } else {
            this.packs = this.generatePacks(this.worldSeed);
        }

        this.totalBlightPopulation = data.totalBlightPopulation ?? this.packs.reduce((acc, p) => acc + (p.alphaAlive ? 1 : 0) + p.alive, 0);

        const defProfile = createDefaultPlayerProfile();
        if (data.playerProfile) {
            const rawMaxScarf = typeof data.playerProfile.maxScarf === 'number' && Number.isFinite(data.playerProfile.maxScarf)
                ? Math.max(GameConfig.player.minMaxHealth, data.playerProfile.maxScarf)
                : defProfile.maxScarf;
            const rawCurrentMaxScarf = typeof data.playerProfile.currentMaxScarf === 'number' && Number.isFinite(data.playerProfile.currentMaxScarf)
                ? Math.max(GameConfig.player.minMaxHealth, Math.min(rawMaxScarf, data.playerProfile.currentMaxScarf))
                : defProfile.currentMaxScarf;
            const rawScarf = typeof data.playerProfile.scarf === 'number' && Number.isFinite(data.playerProfile.scarf)
                ? Math.max(0, Math.min(rawCurrentMaxScarf, data.playerProfile.scarf))
                : defProfile.scarf;

            this.playerProfile = {
                ...defProfile,
                ...data.playerProfile,
                maxScarf: rawMaxScarf,
                currentMaxScarf: rawCurrentMaxScarf,
                scarf: rawScarf,
                sparky: {
                    ...defProfile.sparky,
                    ...(data.playerProfile.sparky ?? {}),
                    upgrades: {
                        ...defProfile.sparky.upgrades,
                        ...(data.playerProfile.sparky?.upgrades ?? {})
                    }
                },
                traps: {
                    ...defProfile.traps,
                    ...(data.playerProfile.traps ?? {})
                },
                stats: {
                    ...defProfile.stats,
                    ...(data.playerProfile.stats ?? {})
                },
                autoLootFilter: {
                    ...defProfile.autoLootFilter!,
                    ...(data.playerProfile.autoLootFilter ?? {})
                },
                tutorialProgress: {
                    ...defProfile.tutorialProgress!,
                    ...(data.playerProfile.tutorialProgress ?? {}),
                    currentStep: typeof data.playerProfile.tutorialProgress?.currentStep === 'number'
                        && Number.isFinite(data.playerProfile.tutorialProgress.currentStep)
                        ? Math.max(0, data.playerProfile.tutorialProgress.currentStep)
                        : defProfile.tutorialProgress!.currentStep
                }
            };
        } else {
            this.playerProfile = defProfile;
        }

        // Re-hydrate Set and tagged locations from serialized arrays
        this.taggedEnemyIds = new Set(data.taggedEnemyIds || []);
        this.tagTimestamps  = new Map();
        this.tagLocations   = new Map();
        const now = Date.now();
        if (Array.isArray(data.taggedLocations)) {
            for (const loc of data.taggedLocations) {
                if (!loc || typeof loc.id !== 'string') continue;
                const ts = typeof loc.timestamp === 'number' ? loc.timestamp : now;
                this.taggedEnemyIds.add(loc.id);
                this.tagTimestamps.set(loc.id, ts);
                this.tagLocations.set(loc.id, { r: loc.r, c: loc.c, timestamp: ts, updatedAt: ts });
            }
        }
        for (const id of this.taggedEnemyIds) {
            if (!this.tagTimestamps.has(id)) {
                this.tagTimestamps.set(id, now);
            }
        }
    }
}
