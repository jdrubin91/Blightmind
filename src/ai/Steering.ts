import { GameConfig } from '../config/GameConfig';
import { hasLineOfSight, raycastObstacleClearance } from '../world/CollisionUtil';

export interface Vec2 {
    x: number;
    y: number;
}

export interface NeighborPos {
    id: string;
    x: number;
    y: number;
}

const WHISKER_DIRS: readonly Vec2[] = Object.freeze([
    { x: 1, y: 0 },
    { x: Math.SQRT1_2, y: Math.SQRT1_2 },
    { x: 0, y: 1 },
    { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
    { x: -1, y: 0 },
    { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
    { x: 0, y: -1 },
    { x: Math.SQRT1_2, y: -Math.SQRT1_2 }
]);

export { hasLineOfSight };

/**
 * Computes boid separation vector pushing `self` away from nearby neighbors
 * so enemies fan out naturally and never stack on a single pixel.
 */
export function computeBoidSeparation(
    selfId: string,
    selfX: number,
    selfY: number,
    neighbors: readonly NeighborPos[],
    radiusPx: number = GameConfig.v3.director.separationRadiusPx
): Vec2 {
    if (radiusPx <= 0 || neighbors.length === 0) return { x: 0, y: 0 };

    let fx = 0;
    let fy = 0;

    for (const n of neighbors) {
        if (n.id === selfId) continue;
        const dx = selfX - n.x;
        const dy = selfY - n.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= radiusPx) continue;
        if (dist < 0.001) {
            // Deterministic tie-breaker if two enemies share exact coordinates
            const hash = selfId.localeCompare(n.id) >= 0 ? 1 : -1;
            fx += hash;
            continue;
        }
        const weight = (radiusPx - dist) / radiusPx;
        fx += (dx / dist) * weight;
        fy += (dy / dist) * weight;
    }

    const mag = Math.hypot(fx, fy);
    if (mag > 1) {
        return { x: fx / mag, y: fy / mag };
    }
    return { x: fx, y: fy };
}

/**
 * 8-ray context steering + obstacle whisker avoidance.
 * Evaluates 8 cardinal/diagonal rays against the tilemap collision grid,
 * preferring rays aligned with `desiredDir` that have clear obstacle clearance.
 */
export function computeWhiskerDirection(
    grid: readonly (readonly boolean[])[],
    x: number,
    y: number,
    desiredDirX: number,
    desiredDirY: number,
    tileSize: number = GameConfig.v3.tileSize,
    whiskerLenPx: number = GameConfig.v3.director.whiskerLengthPx
): Vec2 {
    const dLen = Math.hypot(desiredDirX, desiredDirY);
    if (dLen < 0.001) return { x: 0, y: 0 };
    const nx = desiredDirX / dLen;
    const ny = desiredDirY / dLen;

    let bestScore = -Infinity;
    let bestDir: Vec2 = { x: nx, y: ny };
    let sumX = 0;
    let sumY = 0;

    for (const ray of WHISKER_DIRS) {
        const interest = ray.x * nx + ray.y * ny; // -1..1
        const clearance = raycastObstacleClearance(grid, x, y, ray.x, ray.y, whiskerLenPx, tileSize);
        const danger = 1 - clearance;

        const score = interest - danger * GameConfig.v3.director.whiskerWeight;
        if (score > bestScore) {
            bestScore = score;
            bestDir = ray;
        }

        if (score > 0.05) {
            sumX += ray.x * score;
            sumY += ray.y * score;
        }
    }

    const sumLen = Math.hypot(sumX, sumY);
    if (sumLen > 0.05) {
        return { x: sumX / sumLen, y: sumY / sumLen };
    }
    return bestDir;
}

/**
 * Combines desired seek direction, 8-ray obstacle whisker steering, and boid separation.
 */
export function computeSteeredDirection(params: {
    selfId: string;
    x: number;
    y: number;
    desiredDirX: number;
    desiredDirY: number;
    grid: readonly (readonly boolean[])[];
    neighbors: readonly NeighborPos[];
    tileSize?: number;
}): Vec2 {
    const whisker = computeWhiskerDirection(
        params.grid,
        params.x,
        params.y,
        params.desiredDirX,
        params.desiredDirY,
        params.tileSize ?? GameConfig.v3.tileSize
    );
    const sep = computeBoidSeparation(params.selfId, params.x, params.y, params.neighbors);

    const cx = whisker.x + sep.x * GameConfig.v3.director.separationWeight;
    const cy = whisker.y + sep.y * GameConfig.v3.director.separationWeight;
    const len = Math.hypot(cx, cy);
    if (len < 0.001) return { x: 0, y: 0 };
    return { x: cx / len, y: cy / len };
}
