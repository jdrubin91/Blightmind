import { describe, it, expect } from 'vitest';
import { HOLLOW_COURTYARD_ZONE } from '../../world/zones/hollow_courtyard';
import { V3_TILE } from '../../world/ZoneTypes';
import {
    buildCollisionGrid,
    buildMergedWallRects,
    hasLineOfSight,
    isSolidAtTile,
    tileToWorldCenter
} from '../../world/CollisionUtil';

describe('Hollow Courtyard Zone & Collision Grid (V3-M1)', () => {
    it('validates 40x30 tile dimensions, walkable spawn, enemy spawns, and destructibles', () => {
        const zone = HOLLOW_COURTYARD_ZONE;
        expect(zone.widthTiles).toBe(40);
        expect(zone.heightTiles).toBe(30);
        expect(zone.ground.length).toBe(30);
        expect(zone.ground[0].length).toBe(40);

        const grid = buildCollisionGrid(zone);

        // Player spawn is strictly walkable
        expect(isSolidAtTile(grid, zone.spawnTile.col, zone.spawnTile.row)).toBe(false);

        // Every enemy spawn and patrol waypoint is strictly walkable
        for (const enemy of zone.enemies) {
            expect(isSolidAtTile(grid, enemy.col, enemy.row), `Enemy ${enemy.id} spawned inside solid tile`).toBe(false);
            for (const wp of enemy.patrolWaypoints ?? []) {
                expect(isSolidAtTile(grid, wp.col, wp.row), `Enemy ${enemy.id} waypoint inside solid tile`).toBe(false);
            }
        }

        // Every destructible sits on a walkable tile (not inside a wall or car)
        for (const d of zone.destructibles) {
            expect(isSolidAtTile(grid, d.col, d.row), `Destructible ${d.id} overlaps solid tile`).toBe(false);
        }
    });

    it('blocks Cloister Gate when closed and opens cleanly when cloister_gate is unlocked', () => {
        const zone = HOLLOW_COURTYARD_ZONE;
        const closedGrid = buildCollisionGrid(zone, new Set());
        expect(isSolidAtTile(closedGrid, 8, 16)).toBe(true);

        const openGrid = buildCollisionGrid(zone, new Set(['cloister_gate']));
        expect(isSolidAtTile(openGrid, 7, 16)).toBe(false);
        expect(isSolidAtTile(openGrid, 8, 16)).toBe(false);
        expect(isSolidAtTile(openGrid, 9, 16)).toBe(false);
    });

    it('prevents wall-blind aggro between Hollow Haven Shrine and Plaza/Cloister enemies', () => {
        const zone = HOLLOW_COURTYARD_ZONE;
        const grid = buildCollisionGrid(zone);
        const spawnWorld = tileToWorldCenter(zone.spawnTile.col, zone.spawnTile.row, zone.tileSize);

        // Cloister Ash-Brute is behind the locked Cloister wall/gate -> no LOS from Hollow Haven spawn
        const brute = zone.enemies.find((e) => e.archetype === 'ash_brute')!;
        const bruteWorld = tileToWorldCenter(brute.col, brute.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnWorld.x, spawnWorld.y, bruteWorld.x, bruteWorld.y, zone.tileSize)).toBe(false);

        // Plaza Spore-Lobber is behind the ruin walls & car -> no LOS from Hollow Haven spawn
        const lobber = zone.enemies.find((e) => e.archetype === 'spore_lobber')!;
        const lobberWorld = tileToWorldCenter(lobber.col, lobber.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnWorld.x, spawnWorld.y, lobberWorld.x, lobberWorld.y, zone.tileSize)).toBe(false);
    });

    it('greedy-merges wall rectangles to reduce static physics body count', () => {
        const zone = HOLLOW_COURTYARD_ZONE;
        const rects = buildMergedWallRects(zone);
        expect(rects.length).toBeGreaterThan(10);
        // Full 40-tile top wall row merges into a single 1280px wide rectangle
        expect(rects.some((r) => r.y === 0 && r.width === 40 * zone.tileSize)).toBe(true);
    });

    it('P2 Tile Polish: uses single centered Sanctuary Mosaic under Heart-Stone and continuous vertical road stripe on col 28', () => {
        const zone = HOLLOW_COURTYARD_ZONE;
        // Heart-Stone (7, 22) has ONE single Sanctuary Mosaic tile directly underneath (no 3x3 mosaic grid)
        let havenMosaics = 0;
        for (let r = 20; r <= 24; r++) {
            for (let c = 5; c <= 9; c++) {
                if (zone.decals[r][c] === V3_TILE.SANCTUARY_MOSAIC) havenMosaics++;
            }
        }
        expect(havenMosaics).toBe(1);
        expect(zone.decals[22][7]).toBe(V3_TILE.SANCTUARY_MOSAIC);

        // ASPHALT_CRACK road stripe appears ONLY along continuous vertical col 28 (rows 14..25)
        for (let r = 0; r < zone.heightTiles; r++) {
            for (let c = 0; c < zone.widthTiles; c++) {
                const isStripe = zone.ground[r][c] === V3_TILE.ASPHALT_CRACK;
                const expectedStripe = c === 28 && r >= 14 && r <= 25;
                expect(isStripe, `Unexpected ASPHALT_CRACK at (${c}, ${r})`).toBe(expectedStripe);
            }
        }
    });
});
