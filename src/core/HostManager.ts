import { WorldState } from './WorldState';
import { Owner, TerritoryCell, WorldStateData } from '../types';

/**
 * HostManager (Logical Source of Truth)
 * 
 * This component runs ONLY on the host (player who launched the game).
 * It manages persistence and offline simulation of "Blight Spread" 
 * as time passes while the player is away.
 */
export class HostManager {
    private worldState: WorldState;
    private static STORAGE_KEY = 'blightmind_world_state';

    constructor(worldState: WorldState) {
        this.worldState = worldState;
    }

    /**
     * Boot logic: Loads the world and calculates "Offline Drift".
     */
    public async initialize(): Promise<void> {
        this.loadState();
        
        const now = Date.now();
        const lastSaved = this.worldState.getLastSaved();
        const elapsedMs = now - lastSaved;
        const elapsedHours = elapsedMs / (1000 * 60 * 60);

        // Simulation Rate: 1 cell reclaimed per 6 hours (offline)
        if (elapsedHours >= 6) {
            const cellsToReclaim = Math.floor(elapsedHours / 6);
            console.log(`[HostManager] Simulating ${cellsToReclaim} cells reclaimed after ${elapsedHours.toFixed(1)} hours offline.`);
            this.simulateBlightSpread(cellsToReclaim);
        }
        
        this.saveState();
    }

    /**
     * Offline Blight Simulation Algorithm
     * 
     * Uses a frontier-expansion approach: 
     * Blight will prioritize reclaimable HUMAN cells that are ADJACENT to 
     * existing BLIGHT territory.
     * 
     * Note: Does not reclaim if it would break the 4x4 initial core zone 
     * (for game balance, so the player isn't stuck).
     */
    private simulateBlightSpread(count: number) {
        for (let i = 0; i < count; i++) {
            const frontier = this.findBlightFrontier();
            if (frontier.length === 0) break;

            // Randomly pick a cell on the frontier to reclaim
            const targetIndex = Math.floor(Math.random() * frontier.length);
            const target = frontier[targetIndex];
            
            // Check if it's in the core protected zone (3,3 to 6,6)
            const isProtected = target.row >= 3 && target.row <= 6 && target.col >= 3 && target.col <= 6;
            if (!isProtected) {
                this.worldState.updateCell(target.row, target.col, Owner.BLIGHT);
            }
        }
    }

    private findBlightFrontier(): TerritoryCell[] {
        const frontier: TerritoryCell[] = [];
        const grid = this.worldState.getGrid();

        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 10; c++) {
                if (grid[r][c].owner === Owner.HUMAN) {
                    // Check neighbors
                    if (this.hasBlightNeighbor(r, c)) {
                        frontier.push(grid[r][c]);
                    }
                }
            }
        }
        return frontier;
    }

    private hasBlightNeighbor(r: number, c: number): boolean {
        const neighbors = [
            [r-1, c], [r+1, c], [r, c-1], [r, c+1]
        ];

        for (const [nr, nc] of neighbors) {
            if (nr >= 0 && nr < 10 && nc >= 0 && nc < 10) {
                if (this.worldState.getCell(nr, nc)?.owner === Owner.BLIGHT) {
                    return true;
                }
            }
        }
        return false;
    }

    public saveState(): void {
        this.worldState.setLastSaved(Date.now());
        const data = JSON.stringify(this.worldState.serialize());
        localStorage.setItem(HostManager.STORAGE_KEY, data);
        console.log('[HostManager] World State Saved to local persistence.');
    }

    private loadState(): void {
        const dataStr = localStorage.getItem(HostManager.STORAGE_KEY);
        if (dataStr) {
            try {
                const data: WorldStateData = JSON.parse(dataStr);
                this.worldState.deserialize(data);
                console.log('[HostManager] Restored existing World State.');
            } catch (e) {
                console.error('[HostManager] Corruption in local storage, resetting world.', e);
            }
        } else {
            console.log('[HostManager] Starting fresh voyage (No local save found).');
        }
    }
}
