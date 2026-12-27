import { GameConfig } from '../config/GameConfig';

/**
 * EncounterDirector — Attack Token Coordinator
 *
 * Limits simultaneous melee commitments to `maxMeleeTokens` (default 2) so group
 * encounters feel fair, readable, and rhythmic while non-token enemies flank and
 * orbit cleanly in `reposition`.
 */
export class EncounterDirector {
    private readonly maxMeleeTokens: number;
    private readonly tokenHolders = new Map<string, number>();

    constructor(maxMeleeTokens: number = GameConfig.v3.director.maxMeleeTokens) {
        this.maxMeleeTokens = Math.max(1, maxMeleeTokens);
    }

    public requestMeleeToken(enemyId: string, nowMs: number): boolean {
        if (this.tokenHolders.has(enemyId)) {
            return true;
        }
        if (this.tokenHolders.size < this.maxMeleeTokens) {
            this.tokenHolders.set(enemyId, nowMs);
            return true;
        }
        return false;
    }

    public releaseMeleeToken(enemyId: string): void {
        this.tokenHolders.delete(enemyId);
    }

    public hasMeleeToken(enemyId: string): boolean {
        return this.tokenHolders.has(enemyId);
    }

    public getActiveTokenCount(): number {
        return this.tokenHolders.size;
    }

    public getMaxMeleeTokens(): number {
        return this.maxMeleeTokens;
    }

    public pruneInactive(activeEnemyIds: ReadonlySet<string>): void {
        for (const id of Array.from(this.tokenHolders.keys())) {
            if (!activeEnemyIds.has(id)) {
                this.tokenHolders.delete(id);
            }
        }
    }

    public reset(): void {
        this.tokenHolders.clear();
    }

    /**
     * Computes a clean angularly spaced orbit position around the player for
     * enemies currently flanking/repositioning without a melee token.
     */
    public computeFlankTarget(
        enemyId: string,
        flankingIds: readonly string[],
        playerX: number,
        playerY: number,
        nowMs: number,
        orbitRadiusPx: number = GameConfig.v3.director.repositionOrbitRadiusPx
    ): { x: number; y: number } {
        const sorted = [...flankingIds].sort();
        const idx = Math.max(0, sorted.indexOf(enemyId));
        const count = Math.max(1, sorted.length);
        const baseAngle = (idx / count) * Math.PI * 2 + (nowMs / 1000) * 0.45;
        return {
            x: playerX + Math.cos(baseAngle) * orbitRadiusPx,
            y: playerY + Math.sin(baseAngle) * orbitRadiusPx
        };
    }
}
