import { WorldState } from './WorldState';
import { Owner, TerritoryCell, WorldStateData } from '../types';
import { FortificationType } from '../entities/Fortification';
import { GameConfig } from '../config/GameConfig';

/**
 * HostManager (Logical Source of Truth)
 * 
 * This component runs ONLY on the host (player who launched the game).
 * It manages persistence and offline simulation of "Blight Spread" 
 * as time passes while the player is away.
 */
export class HostManager {
    private worldState: WorldState;
    private static STORAGE_KEY = GameConfig.save.storageKey;

    constructor(worldState: WorldState) {
        this.worldState = worldState;
    }

    /**
     * Boot logic: Loads an existing world save and calculates "Offline Drift".
     * If no local save exists, leaves storage untouched so fresh boots do not
     * prematurely enable "Continue Voyage".
     */
    public async initialize(): Promise<void> {
        const loaded = this.loadState();
        if (!loaded) {
            return;
        }

        const now = Date.now();
        const lastSaved = this.worldState.getLastSaved();
        const elapsedMs = now - lastSaved;
        const elapsedHours = elapsedMs / (1000 * 60 * 60);
        this.worldState.advanceWorldAge(Math.max(0, elapsedMs));

        // Simulation Rate: 1 cell reclaimed per 6 hours (offline)
        if (elapsedHours >= 6) {
            const cellsToReclaim = Math.floor(elapsedHours / 6);
            console.log(`[HostManager] Simulating ${cellsToReclaim} cells reclaimed.`);
            await this.simulateBlightSpreadAsync(cellsToReclaim);
        }

        this.saveState();
    }

    /**
     * Chunked Offline Simulation (Non-blocking)
     */
    private async simulateBlightSpreadAsync(count: number) {
        let processed = 0;
        const CHUNK_SIZE = 10;

        while (processed < count) {
            this.oneStepSpread();
            processed++;

            // Yield control back to browser every CHUNK_SIZE steps
            if (processed % CHUNK_SIZE === 0) {
                await new Promise(r => setTimeout(r, 0));
            }
        }
    }

    private oneStepSpread() {
        const frontier = this.findBlightFrontier();
        if (frontier.length === 0) return;

        const target = frontier[Math.floor(Math.random() * frontier.length)];
        const center = Math.floor(WorldState.GRID_SIZE / 2);
        const isCore = target.row >= center - 2 && target.row <= center + 1 && target.col >= center - 2 && target.col <= center + 1;

        if (!isCore) {
            this.worldState.updateCell(target.row, target.col, Owner.BLIGHT);
        }
    }

    private findBlightFrontier(): TerritoryCell[] {
        const frontier: TerritoryCell[] = [];
        const grid = this.worldState.getGrid();

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (grid[r][c].owner === Owner.HUMAN) {
                    if (this.hasBlightNeighbor(r, c)) {
                        frontier.push(grid[r][c]);
                    }
                }
            }
        }
        return frontier;
    }

    private hasBlightNeighbor(r: number, c: number): boolean {
        const neighbors = [[r-1, c], [r+1, c], [r, c-1], [r, c+1]];
        for (const [nr, nc] of neighbors) {
            if (nr >= 0 && nr < WorldState.GRID_SIZE && nc >= 0 && nc < WorldState.GRID_SIZE) {
                if (this.worldState.getCell(nr, nc)?.owner === Owner.BLIGHT) return true;
            }
        }
        return false;
    }

    private loadState(): boolean {
        const dataStr = localStorage.getItem(HostManager.STORAGE_KEY);
        if (dataStr) {
            try {
                let data: WorldStateData = JSON.parse(dataStr);
                
                // Robust Migration Detect
                if (data.grid.length !== WorldState.GRID_SIZE || (data.grid[0][0] && data.grid[0][0].discovered === undefined)) {
                    console.log(`[HostManager] Strategic Data Schema Update. Migrating sector data...`);
                    data = this.migrateGrid(data, data.grid.length, WorldState.GRID_SIZE);
                }

                this.worldState.deserialize(data);
                console.log('[HostManager] Restored existing World State.');
                return true;
            } catch (e) {
                console.error('[HostManager] Corruption in local storage, resetting world.', e);
                return false;
            }
        } else {
            console.log('[HostManager] Starting fresh voyage (No local save found).');
            return false;
        }
    }

    private migrateGrid(oldData: any, oldSize: number, newSize: number): WorldStateData {
        const newState = new WorldState(); 
        const newGrid = newState.getGrid();
        const offset = Math.floor((newSize - oldSize) / 2);

        for (let r = 0; r < oldSize; r++) {
            for (let c = 0; c < oldSize; c++) {
                newGrid[r + offset][c + offset] = {
                    ...oldData.grid[r][c],
                    row: r + offset,
                    col: c + offset
                };
            }
        }

        return {
            grid: newGrid,
            lastSaved: oldData.lastSaved,
            telemetry: oldData.telemetry,
            inventory: oldData.inventory || { threads: 0, relics: 0 },
            beacons: oldData.beacons || [],
            structures: oldData.structures || [],
            tunnels: oldData.tunnels || newState.getTunnels(),
            purifiedZones: oldData.purifiedZones || [],
            heartStoneHp: oldData.heartStoneHp ?? 100,
            isHeartStoneFallen: oldData.isHeartStoneFallen ?? false,
            totalBlightPopulation: oldData.totalBlightPopulation ?? newGrid.flat().filter(cell => cell.owner === Owner.BLIGHT).length,
            taggedEnemyIds: oldData.taggedEnemyIds || [],
            worldAgeMs: oldData.worldAgeMs ?? 0,
            playerProfile: oldData.playerProfile ?? undefined
        };
    }

    public hasSave(): boolean {
        return localStorage.getItem(HostManager.STORAGE_KEY) !== null;
    }

    public clearSave(): void {
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(HostManager.STORAGE_KEY);
        }
    }

    public saveState(): void {
        this.worldState.setLastSaved(Date.now());
        const data = JSON.stringify(this.worldState.serialize());
        localStorage.setItem(HostManager.STORAGE_KEY, data);
        console.log('[HostManager] World State Saved to local persistence.');
    }

    public getBlightNightEpoch(now: number = Date.now()): number {
        return Math.floor(now / (7 * 24 * 3600 * 1000));
    }

    public isFridayUtc(date: Date = new Date()): boolean {
        return date.getUTCDay() === 5;
    }

    public isUTCEvening(date: Date = new Date()): boolean {
        const hour = date.getUTCHours();
        return hour >= 18 && hour <= 23;
    }

    public shouldTriggerBlightNight(now: number = Date.now()): boolean {
        const date = new Date(now);
        return this.isFridayUtc(date) && this.isUTCEvening(date);
    }

    public calculateFortificationMitigation(incomingDamage: number): number {
        const mitigationByType: Record<FortificationType, number> = {
            wall: 8,
            sentryTurret: 10,
            spikePit: 5,
            pit: 3
        };

        const totalMitigation = this.worldState.getStructures().reduce((sum, structure) => {
            if (structure.hp <= 0) return sum;
            return sum + mitigationByType[structure.type];
        }, 0);

        return Math.max(0, incomingDamage - totalMitigation);
    }
}
