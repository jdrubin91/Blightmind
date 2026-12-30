import { describe, it, expect } from 'vitest';
import { OVERGROWN_AVENUE_ZONE } from '../../world/zones/overgrown_avenue';
import { HOLLOW_COURTYARD_ZONE } from '../../world/zones/hollow_courtyard';
import { HOLLOW_HAVEN_ZONE } from '../../world/zones/hollow_haven';
import { getZoneById } from '../../world/ZoneRegistry';
import {
    buildCollisionGrid,
    buildMergedWallRects,
    hasLineOfSight,
    isSolidAtTile,
    tileToWorldCenter
} from '../../world/CollisionUtil';
import { V3_BOOT_ASSET_KEYS, AssetManifest } from '../../config/AssetManifest';
import { computeActiveObjective, evaluateQuestChapters } from '../../config/V3Data';
import { V3_TILE } from '../../world/ZoneTypes';
import { formatZoneDisplayName } from '../../scenes/TitleScene';

describe('V3-M3.1 Zone 1 — Overgrown Avenue Boulevard, Heart-Beacon & Fast-Travel Loop', () => {
    it('validates 56x34 dimensions, walkable spawn, enemies, waypoints, props, destructibles, and interactables', () => {
        const zone = OVERGROWN_AVENUE_ZONE;
        expect(getZoneById('overgrown_avenue').id).toBe('overgrown_avenue');
        expect(formatZoneDisplayName('overgrown_avenue')).toBe('Overgrown Avenue');
        expect(zone.widthTiles).toBe(56);
        expect(zone.heightTiles).toBe(34);
        expect(zone.ground.length).toBe(34);
        expect(zone.ground[0].length).toBe(56);

        const grid = buildCollisionGrid(zone);

        // Spawn strictly walkable
        expect(isSolidAtTile(grid, zone.spawnTile.col, zone.spawnTile.row)).toBe(false);

        // Every enemy & patrol waypoint strictly walkable
        expect(zone.enemies.length).toBe(11);
        for (const e of zone.enemies) {
            expect(isSolidAtTile(grid, e.col, e.row), `Enemy ${e.id} inside solid tile`).toBe(false);
            for (const wp of e.patrolWaypoints ?? []) {
                expect(isSolidAtTile(grid, wp.col, wp.row), `Enemy ${e.id} waypoint inside solid tile`).toBe(false);
            }
        }

        // Every destructible strictly walkable
        for (const d of zone.destructibles) {
            expect(isSolidAtTile(grid, d.col, d.row), `Destructible ${d.id} overlaps solid tile`).toBe(false);
        }

        // Every interactable strictly walkable
        for (const inter of zone.interactables) {
            expect(isSolidAtTile(grid, inter.col, inter.row), `Interactable ${inter.id} overlaps solid tile`).toBe(false);
        }

        // Every avenue prop strictly outside wall tiles (and solid props properly populate collisionGrid)
        for (const p of zone.props) {
            expect(zone.walls[p.row][p.col], `Prop ${p.id} overlaps wall tile`).toBe(V3_TILE.EMPTY);
            if (!p.solid) {
                expect(isSolidAtTile(grid, p.col, p.row), `Walkable prop ${p.id} overlaps solid tile`).toBe(false);
            }
        }

        // Greedy merged wall rects exist cleanly
        const rects = buildMergedWallRects(zone);
        expect(rects.length).toBeGreaterThan(15);
    });

    it('gates the Sanctuary Shortcut Wing when closed and opens cleanly when avenue_haven_gate unlocks', () => {
        const zone = OVERGROWN_AVENUE_ZONE;
        const closedGrid = buildCollisionGrid(zone, new Set());
        expect(isSolidAtTile(closedGrid, 3, 24)).toBe(true);
        expect(isSolidAtTile(closedGrid, 4, 24)).toBe(true);
        expect(isSolidAtTile(closedGrid, 5, 24)).toBe(true);

        const openGrid = buildCollisionGrid(zone, new Set(['avenue_haven_gate']));
        expect(isSolidAtTile(openGrid, 3, 24)).toBe(false);
        expect(isSolidAtTile(openGrid, 4, 24)).toBe(false);
        expect(isSolidAtTile(openGrid, 5, 24)).toBe(false);
    });

    it('shields Southern Entry spawn from enemy wall-blind aggro and links Courtyard <-> Avenue <-> Haven portals cleanly', () => {
        const zone = OVERGROWN_AVENUE_ZONE;
        const grid = buildCollisionGrid(zone);
        const spawnW = tileToWorldCenter(zone.spawnTile.col, zone.spawnTile.row, zone.tileSize);

        // Northern Metro Ash-Brute & Median enemies have zero direct LOS from spawn
        const brute = zone.enemies.find((e) => e.id === 'avenue_metro_brute')!;
        const bruteW = tileToWorldCenter(brute.col, brute.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnW.x, spawnW.y, bruteW.x, bruteW.y, zone.tileSize)).toBe(false);

        const midLobber = zone.enemies.find((e) => e.id === 'avenue_mid_lobber_1')!;
        const lobberW = tileToWorldCenter(midLobber.col, midLobber.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnW.x, spawnW.y, lobberW.x, lobberW.y, zone.tileSize)).toBe(false);

        // Verify bidirectional zone links & East Vault Split-Shaft Relic Chest
        const arch = HOLLOW_COURTYARD_ZONE.interactables.find((i) => i.id === 'north_avenue_arch');
        expect(arch?.targetZoneId).toBe('overgrown_avenue');
        expect(arch?.requiresFlag).toBe('cloister_gate_open');

        const havenShortcut = HOLLOW_HAVEN_ZONE.interactables.find((i) => i.id === 'haven_east_avenue_shortcut');
        expect(havenShortcut?.targetZoneId).toBe('overgrown_avenue');
        expect(havenShortcut?.requiresFlag).toBe('avenue_shortcut_open');

        const chest = zone.interactables.find((i) => i.id === 'avenue_relic_chest');
        expect(chest?.relicId).toBe('split_shaft');
        expect(chest?.threadsReward).toBe(35);

        const beacon = zone.interactables.find((i) => i.kind === 'heart_beacon');
        expect(beacon?.flagKey).toBe('avenue_beacon_lit');

        const subway = zone.interactables.find((i) => i.kind === 'subway_entrance');
        expect(subway).toBeDefined();
    });

    it('registers V3-ART-09a & beacon in lean V3 boot manifest (zero .wav) and tracks Quest Chapter IV', () => {
        for (const key of ['v3_subway_entrance', 'v3_avenue_props', 'beacon']) {
            expect(V3_BOOT_ASSET_KEYS.has(key), `Missing boot key ${key}`).toBe(true);
            const entry = AssetManifest.find((e) => e.key === key);
            expect(entry).toBeDefined();
            expect(entry?.type).not.toBe('audio');
        }

        expect(computeActiveObjective('overgrown_avenue', {}, [])).toContain('Heart-Beacon');
        expect(computeActiveObjective('overgrown_avenue', { avenue_beacon_lit: true }, [])).toContain('Shortcut Lever');
        expect(computeActiveObjective('overgrown_avenue', { avenue_beacon_lit: true, avenue_shortcut_open: true }, [])).toContain('Subway Sump');

        const ch4 = evaluateQuestChapters(
            {
                entered_overgrown_avenue: true,
                avenue_beacon_lit: true,
                avenue_shortcut_open: true,
                subway_sump_discovered: true
            },
            []
        ).find((c) => c.id === 'ch4_avenue');
        expect(ch4?.completed).toBe(true);
        expect(ch4?.steps.length).toBe(4);
    });
});
