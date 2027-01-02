import { GameConfig } from '../config/GameConfig';
import { V3_SUBWAY_TILE, V3_TILE, ZoneDefinition } from './ZoneTypes';

export interface TileCoord {
    col: number;
    row: number;
}

export interface MergedColliderRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export function isWallTileIndex(tileIndex: number, tileset: 'avenue' | 'subway' | 'railyard' = 'avenue'): boolean {
    if (tileset === 'subway' || tileset === 'railyard') {
        return (
            (tileIndex >= V3_SUBWAY_TILE.SUMP_WATER && tileIndex <= V3_SUBWAY_TILE.TRENCH_CURB_S) ||
            tileIndex === V3_SUBWAY_TILE.VOID_SUMP ||
            (tileIndex >= V3_SUBWAY_TILE.WALL_TOP && tileIndex <= V3_SUBWAY_TILE.PILLAR_BASE) ||
            tileIndex === V3_SUBWAY_TILE.BULKHEAD_CLOSED
        );
    }
    return (
        (tileIndex >= V3_TILE.WALL_TOP && tileIndex <= V3_TILE.WATER_DEEP) ||
        tileIndex === V3_TILE.GATE_CLOSED ||
        tileIndex === V3_TILE.VOID_DARK
    );
}

export function worldToTile(x: number, y: number, tileSize: number = GameConfig.v3.tileSize): TileCoord {
    return {
        col: Math.floor(x / tileSize),
        row: Math.floor(y / tileSize)
    };
}

export function tileToWorldCenter(col: number, row: number, tileSize: number = GameConfig.v3.tileSize): { x: number; y: number } {
    return {
        x: col * tileSize + tileSize * 0.5,
        y: row * tileSize + tileSize * 0.5
    };
}

/**
 * Builds a deterministic boolean solid grid [row][col] combining wall tiles,
 * closed gates, solid props, and solid rusted car cover footprints.
 */
export function buildCollisionGrid(
    zone: ZoneDefinition,
    openGateIds: ReadonlySet<string> = new Set()
): boolean[][] {
    const grid: boolean[][] = Array.from({ length: zone.heightTiles }, () =>
        Array.from({ length: zone.widthTiles }, () => false)
    );

    const tileset = zone.tileset ?? 'avenue';
    const checkGroundWalls = tileset === 'subway' || tileset === 'railyard';
    for (let r = 0; r < zone.heightTiles; r++) {
        for (let c = 0; c < zone.widthTiles; c++) {
            const wallTile = zone.walls[r]?.[c] ?? V3_TILE.EMPTY;
            const groundTile = zone.ground[r]?.[c] ?? V3_TILE.EMPTY;
            if (isWallTileIndex(wallTile, tileset) || (checkGroundWalls && isWallTileIndex(groundTile, tileset))) {
                grid[r][c] = true;
            }
        }
    }

    // Apply gates (solid if closed, walkable if opened)
    for (const gate of zone.gates) {
        const isOpen = openGateIds.has(gate.id);
        for (const t of gate.tiles) {
            if (t.row >= 0 && t.row < zone.heightTiles && t.col >= 0 && t.col < zone.widthTiles) {
                grid[t.row][t.col] = !isOpen;
            }
        }
    }

    // Apply solid props
    for (const prop of zone.props) {
        if (prop.solid && prop.row >= 0 && prop.row < zone.heightTiles && prop.col >= 0 && prop.col < zone.widthTiles) {
            grid[prop.row][prop.col] = true;
        }
    }

    // Apply rusted car covers (2 tiles wide x 1 tile tall core collision footprint)
    for (const car of zone.cars) {
        const cols = [car.col, car.col + 1];
        for (const c of cols) {
            if (car.row >= 0 && car.row < zone.heightTiles && c >= 0 && c < zone.widthTiles) {
                grid[car.row][c] = true;
            }
        }
    }

    return grid;
}

export function isSolidAtTile(grid: readonly (readonly boolean[])[], col: number, row: number): boolean {
    if (row < 0 || row >= grid.length) return true;
    const rowArr = grid[row];
    if (!rowArr || col < 0 || col >= rowArr.length) return true;
    return Boolean(rowArr[col]);
}

export function isSolidAtWorld(
    grid: readonly (readonly boolean[])[],
    x: number,
    y: number,
    tileSize: number = GameConfig.v3.tileSize
): boolean {
    const { col, row } = worldToTile(x, y, tileSize);
    return isSolidAtTile(grid, col, row);
}

/**
 * Greedy horizontal row-merge of solid wall tiles (excluding dynamic gate tiles)
 * into clean merged AABB rectangles to eliminate tile-seam snagging and minimize body count.
 */
export function buildMergedWallRects(
    zone: ZoneDefinition,
    excludeTileKeys: ReadonlySet<string> = new Set()
): MergedColliderRect[] {
    const rects: MergedColliderRect[] = [];
    const ts = zone.tileSize;
    const tileset = zone.tileset ?? 'avenue';
    const checkGroundWalls = tileset === 'subway' || tileset === 'railyard';

    for (let r = 0; r < zone.heightTiles; r++) {
        let runStart = -1;
        for (let c = 0; c <= zone.widthTiles; c++) {
            const wallTile = c < zone.widthTiles ? (zone.walls[r]?.[c] ?? V3_TILE.EMPTY) : V3_TILE.EMPTY;
            const groundTile = c < zone.widthTiles ? (zone.ground[r]?.[c] ?? V3_TILE.EMPTY) : V3_TILE.EMPTY;
            const tileSolid =
                isWallTileIndex(wallTile, tileset) ||
                (checkGroundWalls && isWallTileIndex(groundTile, tileset));
            const isSolidWall = c < zone.widthTiles && tileSolid && !excludeTileKeys.has(`${c},${r}`);
            if (isSolidWall && runStart === -1) {
                runStart = c;
            } else if (!isSolidWall && runStart !== -1) {
                const count = c - runStart;
                rects.push({
                    x: runStart * ts,
                    y: r * ts,
                    width: count * ts,
                    height: ts
                });
                runStart = -1;
            }
        }
    }

    return rects;
}

/**
 * Bresenham grid Line-of-Sight raycast between two world positions.
 * Returns true if unobstructed by any solid tile in `grid`.
 */
export function hasLineOfSight(
    grid: readonly (readonly boolean[])[],
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    tileSize: number = GameConfig.v3.tileSize
): boolean {
    const start = worldToTile(x1, y1, tileSize);
    const end = worldToTile(x2, y2, tileSize);

    let c0 = start.col;
    let r0 = start.row;
    const c1 = end.col;
    const r1 = end.row;

    const dc = Math.abs(c1 - c0);
    const dr = Math.abs(r1 - r0);
    const sc = c0 < c1 ? 1 : -1;
    const sr = r0 < r1 ? 1 : -1;
    let err = dc - dr;

    while (true) {
        // Ignore the starting cell itself so entities hugging a corner aren't self-occluded
        if (!(c0 === start.col && r0 === start.row)) {
            if (isSolidAtTile(grid, c0, r0)) {
                return false;
            }
        }
        if (c0 === c1 && r0 === r1) {
            return true;
        }
        const e2 = 2 * err;
        const stepC = e2 > -dr;
        const stepR = e2 < dc;
        if (stepC && stepR) {
            // Supercover corner check: block diagonal vision peeking through solid corner seam
            if (isSolidAtTile(grid, c0 + sc, r0) && isSolidAtTile(grid, c0, r0 + sr)) {
                return false;
            }
        }
        if (stepC) {
            err -= dr;
            c0 += sc;
        }
        if (stepR) {
            err += dc;
            r0 += sr;
        }
    }
}

/**
 * Samples along a ray from (x, y) along unit vector (dirX, dirY) up to maxDistPx.
 * Returns normalized clearance [0..1] where 0 = immediate obstacle, 1 = completely clear.
 */
export function raycastObstacleClearance(
    grid: readonly (readonly boolean[])[],
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    maxDistPx: number,
    tileSize: number = GameConfig.v3.tileSize
): number {
    if (maxDistPx <= 0) return 1;
    const steps = Math.max(2, Math.ceil(maxDistPx / (tileSize * 0.35)));
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const sx = x + dirX * maxDistPx * t;
        const sy = y + dirY * maxDistPx * t;
        if (isSolidAtWorld(grid, sx, sy, tileSize)) {
            return (i - 1) / steps;
        }
    }
    return 1;
}
