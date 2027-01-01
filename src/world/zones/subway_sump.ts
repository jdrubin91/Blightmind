import { GameConfig } from '../../config/GameConfig';
import {
    V3_PROP_FRAME,
    V3_SUBWAY_PROP_FRAME,
    V3_SUBWAY_TILE,
    ZoneDefinition
} from '../ZoneTypes';

function makeGrid(width: number, height: number, fill: number): number[][] {
    return Array.from({ length: height }, () => Array.from({ length: width }, () => fill));
}

function fillRect(grid: number[][], x0: number, y0: number, x1: number, y1: number, val: number): void {
    for (let r = y0; r <= y1; r++) {
        if (!grid[r]) continue;
        for (let c = x0; c <= x1; c++) {
            if (c >= 0 && c < grid[r].length) {
                grid[r][c] = val;
            }
        }
    }
}

function setTile(grid: number[][], c: number, r: number, val: number): void {
    if (grid[r] && c >= 0 && c < grid[r].length) {
        grid[r][c] = val;
    }
}

/**
 * SUBWAY SUMP — Blight Artery Dungeon #1 (48x36 tiles @ 32px = 1536x1152px)
 *
 * 7 Interconnected Subterranean Areas:
 * 1. South Entry Mezzanine (cols 2..14, rows 27..34) — exit_hatch back to Overgrown Avenue + Sump Grid Terminal
 * 2. West Flooded Concourse (cols 2..19, rows 13..24) — Soot-Lungers, Spore-Lobber & Blight Cysts
 * 3. Capacitor Switch Chamber NW (cols 2..19, rows 3..10) — Ash-Brute guard + Capacitor Switch A (extends Conduit Bridge)
 * 4. Central Sub-Track Rail Crossing (cols 20..30, rows 13..23) — sump_bridge_west (water 8 -> conduit_bridge_h 14) + East ambush
 * 5. North-East Pump Gallery & Relic Vault (cols 23..45, rows 3..13) — Capacitor Switch B -> sump_north_bulkhead -> Relic Chest #4 (conduit_arc_coil)
 * 6. South-Central Shortcut Bulkhead (cols 15..26, rows 27..34) — sump_shortcut_lever opening sump_return_bulkhead back to Entry
 * 7. Drowned Terminal Threshold SE (cols 28..45, rows 16..34) — Sump Heart-Beacon + Sealed Platform Zero Bulkhead & Scanner
 */
export function buildSubwaySumpZone(): ZoneDefinition {
    const WIDTH = 48;
    const HEIGHT = 36;

    const ground = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.PLATFORM_SLATE);
    const decals = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.EMPTY);
    const walls = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.EMPTY);
    const details = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.EMPTY);

    // ─── 1. Ground Floors, Grates, Blight Patches & Flooded Rail Trench ────
    // Area 1: South Entry Mezzanine
    fillRect(ground, 2, 27, 14, 34, V3_SUBWAY_TILE.PLATFORM_SLATE);
    fillRect(ground, 5, 25, 8, 28, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 4, 32, V3_SUBWAY_TILE.EXIT_HATCH);
    setTile(ground, 10, 31, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(ground, 7, 29, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    setTile(decals, 6, 31, V3_SUBWAY_TILE.DECAL_CRACKS);
    setTile(decals, 12, 29, V3_SUBWAY_TILE.CONDUIT_VENT);

    // Area 2: West Flooded Concourse
    fillRect(ground, 2, 13, 19, 24, V3_SUBWAY_TILE.PLATFORM_SLATE);
    fillRect(ground, 9, 11, 12, 13, V3_SUBWAY_TILE.FLOOR_GRATE);
    // Decorative west flooded sump basin (tucked at cols 2..3 so cols 4..19 remain wide open)
    fillRect(ground, 2, 17, 3, 20, V3_SUBWAY_TILE.SUMP_WATER);
    setTile(ground, 3, 18, V3_SUBWAY_TILE.SUMP_WATER_RIPPLE);
    setTile(ground, 5, 19, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(ground, 14, 17, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(ground, 11, 21, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    setTile(ground, 19, 15, V3_SUBWAY_TILE.PLATFORM_SAFETY_N);
    setTile(ground, 19, 16, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 19, 17, V3_SUBWAY_TILE.PLATFORM_SAFETY_S);
    setTile(decals, 7, 15, V3_SUBWAY_TILE.DECAL_GRIME_MOSS);
    setTile(decals, 15, 22, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);

    // Area 3: Capacitor Switch Chamber (NW)
    fillRect(ground, 2, 3, 19, 10, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    fillRect(ground, 6, 5, 12, 8, V3_SUBWAY_TILE.BLIGHT_FLOOR);
    fillRect(ground, 14, 4, 18, 7, V3_SUBWAY_TILE.FLOOR_GRATE);
    // Break up NW blight patch edges with cracked concrete, pulse nodes & blight veins
    for (const [c, r] of [
        [6, 5], [7, 5], [12, 5],
        [6, 8], [11, 8], [12, 8],
        [10, 5]
    ] as const) {
        setTile(ground, c, r, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    }
    for (const [c, r] of [
        [9, 6], [8, 7], [11, 7]
    ] as const) {
        setTile(ground, c, r, V3_SUBWAY_TILE.BLIGHT_FLOOR_PULSE);
    }
    setTile(decals, 5, 4, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 6, 6, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 7, 8, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 11, 5, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 12, 7, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 11, 9, V3_SUBWAY_TILE.DECAL_CRACKS);
    setTile(decals, 16, 8, V3_SUBWAY_TILE.CONDUIT_VENT);

    // Central Flooded Rail Trench (cols 20..22, rows 3..24)
    fillRect(ground, 20, 3, 22, 24, V3_SUBWAY_TILE.SUMP_WATER);
    for (let r = 3; r <= 24; r++) {
        if (r >= 15 && r <= 17) {
            // Bridge gate span: ground stays SUMP_WATER (8), gateLayer draws CONDUIT_BRIDGE_H (14) when energized!
            continue;
        }
        setTile(ground, 21, r, V3_SUBWAY_TILE.RAIL_TRACK_V);
        if (r % 4 === 0) {
            setTile(ground, 20, r, V3_SUBWAY_TILE.SUMP_WATER_RIPPLE);
        }
        if (r % 5 === 2) {
            setTile(ground, 22, r, V3_SUBWAY_TILE.SUMP_WATER_RIPPLE);
        }
    }

    // Area 4: East Crossing Landing (cols 23..30, rows 14..22)
    fillRect(ground, 23, 14, 32, 23, V3_SUBWAY_TILE.PLATFORM_SLATE);
    setTile(ground, 23, 15, V3_SUBWAY_TILE.PLATFORM_SAFETY_N);
    setTile(ground, 23, 16, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 23, 17, V3_SUBWAY_TILE.PLATFORM_SAFETY_S);
    setTile(ground, 26, 17, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(decals, 28, 16, V3_SUBWAY_TILE.DECAL_CRACKS);

    // Area 5: North-East Pump Gallery (cols 23..35, rows 3..13) & Relic Vault (cols 37..45, rows 3..13)
    fillRect(ground, 23, 3, 35, 13, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    fillRect(ground, 31, 4, 35, 10, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 28, 9, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(decals, 25, 6, V3_SUBWAY_TILE.DECAL_GRIME_MOSS);
    setTile(decals, 32, 11, V3_SUBWAY_TILE.CONDUIT_VENT);

    fillRect(ground, 37, 3, 45, 13, V3_SUBWAY_TILE.PLATFORM_SLATE);
    fillRect(ground, 39, 6, 43, 10, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 36, 7, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 36, 8, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 36, 9, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(decals, 41, 8, V3_SUBWAY_TILE.STATION_PLAQUE);
    setTile(decals, 44, 4, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);

    // Area 6: South-Central Return Corridor & Shortcut Bulkhead (cols 15..27, rows 27..34)
    fillRect(ground, 16, 27, 27, 34, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    setTile(ground, 15, 28, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 15, 29, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 15, 30, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 21, 31, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(decals, 19, 29, V3_SUBWAY_TILE.DECAL_CRACKS);

    // Area 7: Drowned Terminal Threshold (SE) (cols 28..45, rows 16..34)
    fillRect(ground, 28, 16, 45, 34, V3_SUBWAY_TILE.PLATFORM_SLATE);
    fillRect(ground, 37, 25, 45, 31, V3_SUBWAY_TILE.BLIGHT_FLOOR);
    // Feather SE blight perimeter with cracked slab & scatter organic pulse veins toward Platform Zero
    for (const [c, r] of [
        [37, 25], [38, 25], [41, 25], [42, 25], [45, 25],
        [37, 26], [42, 26], [44, 26],
        [43, 27],
        [42, 28],
        [44, 29],
        [37, 30], [42, 30],
        [37, 31], [38, 31], [41, 31], [43, 31], [45, 31]
    ] as const) {
        setTile(ground, c, r, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    }
    for (const [c, r] of [
        [45, 27], [45, 28],
        [44, 27], [44, 28],
        [43, 28], [43, 29],
        [42, 27], [42, 29],
        [41, 26], [41, 30]
    ] as const) {
        setTile(ground, c, r, V3_SUBWAY_TILE.BLIGHT_FLOOR_PULSE);
    }
    fillRect(ground, 38, 27, 40, 29, V3_SUBWAY_TILE.FLOOR_GRATE);
    setTile(ground, 31, 22, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    setTile(ground, 35, 26, V3_SUBWAY_TILE.PLATFORM_CRACKED);
    setTile(decals, 39, 28, V3_SUBWAY_TILE.STATION_PLAQUE);
    for (const [c, r] of [
        [36, 27], [36, 29],
        [37, 25], [37, 31],
        [41, 25], [41, 27], [41, 29], [41, 31],
        [42, 30], [44, 26], [45, 30]
    ] as const) {
        setTile(decals, c, r, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
    }
    setTile(decals, 33, 33, V3_SUBWAY_TILE.DECAL_GRIME_MOSS);

    // ─── 2. Perimeter & Architectural Masonry Walls ────────────────────────
    for (let c = 0; c < WIDTH; c++) {
        setTile(walls, c, 0, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, 1, V3_SUBWAY_TILE.WALL_TOP);
        if (c >= 2 && c < WIDTH - 2) {
            const wallFace = c % 5 === 0
                ? V3_SUBWAY_TILE.WALL_TILE_BLIGHT
                : c % 3 === 0
                    ? V3_SUBWAY_TILE.WALL_TILE_MOSS
                    : V3_SUBWAY_TILE.WALL_TILE_CREAM;
            setTile(walls, c, 2, wallFace);
        } else {
            setTile(walls, c, 2, V3_SUBWAY_TILE.WALL_TOP);
        }
        setTile(walls, c, HEIGHT - 1, V3_SUBWAY_TILE.WALL_TOP);
    }
    // Platform Zero Sealed Boss Bulkhead at (col 46, rows 27..28) is managed dynamically by sump_boss_vault_gate
    for (let r = 2; r < HEIGHT - 1; r++) {
        setTile(walls, 0, r, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, 1, r, V3_SUBWAY_TILE.WALL_TOP);
        if (r !== 27 && r !== 28) {
            setTile(walls, WIDTH - 2, r, V3_SUBWAY_TILE.WALL_TOP);
        }
        setTile(walls, WIDTH - 1, r, V3_SUBWAY_TILE.WALL_TOP);
    }

    // Divider: Area 2 (West Concourse) <-> Area 3 (NW Capacitor Chamber) at rows 11..12, opening at cols 9..12
    for (let c = 2; c <= 19; c++) {
        if (c >= 9 && c <= 12) continue;
        setTile(walls, c, 11, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, 12, c % 2 === 0 ? V3_SUBWAY_TILE.WALL_TILE_BLIGHT : V3_SUBWAY_TILE.WALL_TILE_MOSS);
    }

    // Divider: Area 1 (Entry) / Area 6 (Return) <-> Area 2 / Trench at rows 25..26, opening at cols 5..8
    for (let c = 2; c <= 22; c++) {
        if (c >= 5 && c <= 8) continue;
        setTile(walls, c, 25, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, 26, c % 3 === 0 ? V3_SUBWAY_TILE.WALL_TILE_MOSS : V3_SUBWAY_TILE.WALL_TILE_CREAM);
    }

    // Vertical Divider: Area 1 (Entry Mezzanine) <-> Area 6 (Return Corridor) at col 15, gate at rows 28..30
    for (let r = 25; r <= 34; r++) {
        if (r >= 28 && r <= 30) continue;
        setTile(walls, 15, r, V3_SUBWAY_TILE.WALL_TOP);
    }

    // Vertical Divider: Area 5 Pump Gallery <-> Relic Vault at col 36, gate at rows 7..9
    for (let r = 3; r <= 13; r++) {
        if (r >= 7 && r <= 9) continue;
        setTile(walls, 36, r, r === 13 ? V3_SUBWAY_TILE.WALL_TILE_CREAM : V3_SUBWAY_TILE.WALL_TOP);
    }

    // Divider: Relic Vault <-> Area 7 SE Terminal at rows 14..15, cols 36..45
    for (let c = 36; c <= 45; c++) {
        setTile(walls, c, 14, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, 15, c % 2 === 0 ? V3_SUBWAY_TILE.WALL_TILE_MOSS : V3_SUBWAY_TILE.WALL_TILE_CREAM);
    }

    // Structural Subway Pillars for tactical cover against Spore-Lobbers
    const pillars: Array<[number, number]> = [
        [27, 20],
        [34, 17],
        [34, 29],
        [27, 29]
    ];
    for (const [pc, pr] of pillars) {
        setTile(walls, pc, pr, V3_SUBWAY_TILE.PILLAR_TOP);
        setTile(walls, pc, pr + 1, V3_SUBWAY_TILE.PILLAR_BASE);
    }

    // Automatic South Drop Shadows
    for (let r = 1; r < HEIGHT - 1; r++) {
        for (let c = 2; c < WIDTH - 2; c++) {
            const w = walls[r][c];
            const below = walls[r + 1][c];
            const isFrontWall =
                w === V3_SUBWAY_TILE.WALL_TILE_CREAM ||
                w === V3_SUBWAY_TILE.WALL_TILE_MOSS ||
                w === V3_SUBWAY_TILE.WALL_TILE_BLIGHT ||
                w === V3_SUBWAY_TILE.PILLAR_BASE;
            if (isFrontWall && below === V3_SUBWAY_TILE.EMPTY && details[r + 1][c] === V3_SUBWAY_TILE.EMPTY) {
                setTile(details, c, r + 1, V3_SUBWAY_TILE.WALL_SHADOW_S);
            }
        }
    }

    return {
        id: 'subway_sump',
        name: 'SUBWAY SUMP',
        subtitle: 'Blight Artery #1 — Flooded Conduit Basin',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 5, row: 30 },
        musicSlot: 'dungeon',
        tileset: 'subway',
        ground,
        decals,
        walls,
        details,
        gates: [
            {
                id: 'sump_bridge_west',
                tiles: [
                    { col: 20, row: 15 }, { col: 21, row: 15 }, { col: 22, row: 15 },
                    { col: 20, row: 16 }, { col: 21, row: 16 }, { col: 22, row: 16 },
                    { col: 20, row: 17 }, { col: 21, row: 17 }, { col: 22, row: 17 }
                ],
                closedTileIndex: V3_SUBWAY_TILE.SUMP_WATER,
                openTileIndex: V3_SUBWAY_TILE.CONDUIT_BRIDGE_H
            },
            {
                id: 'sump_north_bulkhead',
                tiles: [
                    { col: 36, row: 7 },
                    { col: 36, row: 8 },
                    { col: 36, row: 9 }
                ],
                closedTileIndex: V3_SUBWAY_TILE.BULKHEAD_CLOSED,
                openTileIndex: V3_SUBWAY_TILE.BULKHEAD_OPEN
            },
            {
                id: 'sump_return_bulkhead',
                tiles: [
                    { col: 15, row: 28 },
                    { col: 15, row: 29 },
                    { col: 15, row: 30 }
                ],
                closedTileIndex: V3_SUBWAY_TILE.BULKHEAD_CLOSED,
                openTileIndex: V3_SUBWAY_TILE.BULKHEAD_OPEN
            },
            {
                id: 'sump_boss_vault_gate',
                tiles: [
                    { col: 46, row: 27 },
                    { col: 46, row: 28 }
                ],
                closedTileIndex: V3_SUBWAY_TILE.BULKHEAD_CLOSED,
                openTileIndex: V3_SUBWAY_TILE.BULKHEAD_OPEN
            }
        ],
        cars: [],
        props: [
            // Entry Mezzanine Conduit Plinths
            { id: 'sump_plinth_entry_w', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 3, row: 28, solid: true, glowColor: 0x9ef0e6, glowRadius: 52 },
            { id: 'sump_plinth_entry_e', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 11, row: 28, solid: true, glowColor: 0x9ef0e6, glowRadius: 52 },
            // NW Capacitor Chamber Plinths
            { id: 'sump_plinth_cap_a_w', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 15, row: 4, solid: true, glowColor: 0x9ef0e6, glowRadius: 46 },
            { id: 'sump_plinth_cap_a_e', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 17, row: 4, solid: true, glowColor: 0x9ef0e6, glowRadius: 46 },
            // Relic Vault Plinths
            { id: 'sump_plinth_vault_n', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 39, row: 6, solid: true, glowColor: 0x9ef0e6, glowRadius: 50 },
            { id: 'sump_plinth_vault_s', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 39, row: 10, solid: true, glowColor: 0x9ef0e6, glowRadius: 50 },
            // SE Drowned Terminal & Platform Zero Flanking Plinths
            { id: 'sump_plinth_beacon_n', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 38, row: 26, solid: true, glowColor: 0x9ef0e6, glowRadius: 54 },
            { id: 'sump_plinth_beacon_s', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 38, row: 30, solid: true, glowColor: 0x9ef0e6, glowRadius: 54 },
            { id: 'sump_plinth_boss_n', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 44, row: 25, solid: true, glowColor: 0x9d4edd, glowRadius: 56 },
            { id: 'sump_plinth_boss_s', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 44, row: 30, solid: true, glowColor: 0x9d4edd, glowRadius: 56 }
        ],
        destructibles: [
            {
                id: 'sump_crate_entry',
                kind: 'crate',
                col: 12,
                row: 32,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 12
            },
            {
                id: 'sump_cyst_west_1',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 6,
                row: 16,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14
            },
            {
                id: 'sump_cyst_west_2',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 17,
                row: 22,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'sump_canister_west',
                kind: 'canister',
                col: 13,
                row: 14,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'sump_cyst_nw',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 4,
                row: 5,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 15
            },
            {
                id: 'sump_crate_nw',
                kind: 'crate',
                col: 5,
                row: 9,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 12
            },
            {
                id: 'sump_cyst_crossing',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 24,
                row: 19,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14
            },
            {
                id: 'sump_canister_crossing',
                kind: 'canister',
                col: 26,
                row: 14,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'sump_cyst_vault',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 43,
                row: 5,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 18
            },
            {
                id: 'sump_canister_vault',
                kind: 'canister',
                col: 43,
                row: 11,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 16,
                dropsHealthMote: true
            },
            {
                id: 'sump_cyst_se',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 36,
                row: 32,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 16
            },
            {
                id: 'sump_crate_se',
                kind: 'crate',
                col: 30,
                row: 32,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 14
            }
        ],
        interactables: [
            {
                id: 'sump_exit_hatch',
                kind: 'zone_portal',
                col: 4,
                row: 32,
                hideSprite: true,
                promptLabel: 'Ascend Hatch to Overgrown Avenue',
                targetZoneId: 'overgrown_avenue',
                targetCol: 46,
                targetRow: 8
            },
            {
                id: 'sump_entry_terminal',
                kind: 'lore_terminal',
                col: 9,
                row: 30,
                promptLabel: 'Read Sump Conduit Terminal',
                dialogueSpeaker: 'SUMP GRID RELAY #01',
                dialoguePages: [
                    'SUBWAY SUMP — ARTERY #1: Flooded rail trenches divide the upper concourse from the Drowned Terminal below.',
                    'Old Engineer Capacitor Switches react to both direct Weaver touch and White-Root arrow discharge. Strike Capacitor A in the north-west chamber to extend the Conduit Bridge across the central rail trench!'
                ]
            },
            {
                id: 'sump_capacitor_a',
                kind: 'capacitor_switch',
                col: 16,
                row: 5,
                promptLabel: 'Energize Capacitor Switch A',
                targetGateId: 'sump_bridge_west',
                flagKey: 'sump_bridge_active'
            },
            {
                id: 'sump_capacitor_b',
                kind: 'capacitor_switch',
                col: 33,
                row: 5,
                promptLabel: 'Energize Capacitor Switch B',
                targetGateId: 'sump_north_bulkhead',
                flagKey: 'sump_north_bulkhead_open'
            },
            {
                id: 'sump_relic_chest',
                kind: 'relic_chest',
                col: 41,
                row: 8,
                promptLabel: 'Open Sump Relic Vault Chest',
                relicId: 'conduit_arc_coil',
                relicName: "Old Engineer's Arc Coil",
                relicDescription: 'Shock-Bolt arrows arc to +1 extra target (+16 bonus dmg), and Shock-Bolt / Sparky stun pulses gain +18% radius.',
                threadsReward: 40
            },
            {
                id: 'sump_shortcut_lever',
                kind: 'shortcut_lever',
                col: 17,
                row: 28,
                promptLabel: 'Pull Return Bulkhead Lever',
                targetGateId: 'sump_return_bulkhead',
                flagKey: 'sump_return_shortcut_open'
            },
            {
                id: 'sump_heart_beacon',
                kind: 'heart_beacon',
                col: 39,
                row: 28,
                flagKey: 'subway_beacon_lit',
                promptLabel: 'Attune Sump Heart-Beacon'
            },
            {
                id: 'sump_platform_zero_terminal',
                kind: 'lore_terminal',
                col: 43,
                row: 26,
                promptLabel: 'Inspect Platform Zero Scanner',
                dialogueSpeaker: 'PLATFORM ZERO — BOSS BULKHEAD',
                dialoguePages: [
                    'PLATFORM ZERO BULKHEAD — Attune the Sump Heart-Beacon nearby to release the bulkhead magnetic seal, then step east through the open doors into Platform Zero Vault.',
                    'Echo-Mind resonance registers The Sunken Conductor anchoring Blight Artery #1 inside the flooded vault beyond.'
                ]
            },
            {
                id: 'sump_to_boss_vault',
                kind: 'zone_portal',
                col: 45,
                row: 27,
                hideSprite: true,
                promptLabel: 'Enter Platform Zero Vault',
                targetZoneId: 'platform_zero_vault',
                targetCol: 5,
                targetRow: 12,
                requiresFlag: 'subway_beacon_lit',
                lockedToast: 'Attune the Sump Heart-Beacon first to breach Platform Zero Bulkhead.'
            }
        ],
        enemies: [
            // Encounter 1: West Flooded Concourse
            {
                id: 'sump_west_lunger_1',
                encounterId: 'sump_west_concourse',
                archetype: 'soot_lunger',
                col: 8,
                row: 19,
                patrolWaypoints: [
                    { col: 8, row: 19 },
                    { col: 11, row: 17 }
                ]
            },
            {
                id: 'sump_west_lunger_2',
                encounterId: 'sump_west_concourse',
                archetype: 'soot_lunger',
                col: 14,
                row: 20,
                patrolWaypoints: [
                    { col: 14, row: 20 },
                    { col: 12, row: 22 }
                ]
            },
            {
                id: 'sump_west_lobber_1',
                encounterId: 'sump_west_concourse',
                archetype: 'spore_lobber',
                col: 16,
                row: 15,
                patrolWaypoints: [
                    { col: 16, row: 15 },
                    { col: 17, row: 17 }
                ]
            },

            // Encounter 2: NW Capacitor Switch Chamber
            {
                id: 'sump_nw_brute',
                encounterId: 'sump_nw_capacitor',
                archetype: 'ash_brute',
                col: 8,
                row: 6,
                patrolWaypoints: [
                    { col: 8, row: 6 },
                    { col: 11, row: 7 }
                ]
            },
            {
                id: 'sump_nw_lunger',
                encounterId: 'sump_nw_capacitor',
                archetype: 'soot_lunger',
                col: 14,
                row: 8,
                patrolWaypoints: [
                    { col: 14, row: 8 },
                    { col: 13, row: 5 }
                ]
            },

            // Encounter 3: Central Crossing East Landing
            {
                id: 'sump_crossing_lunger',
                encounterId: 'sump_central_crossing',
                archetype: 'soot_lunger',
                col: 25,
                row: 16,
                patrolWaypoints: [
                    { col: 25, row: 16 },
                    { col: 27, row: 18 }
                ]
            },
            {
                id: 'sump_crossing_lobber',
                encounterId: 'sump_central_crossing',
                archetype: 'spore_lobber',
                col: 29,
                row: 19,
                patrolWaypoints: [
                    { col: 29, row: 19 },
                    { col: 31, row: 17 }
                ]
            },

            // Encounter 4: North-East Pump Gallery
            {
                id: 'sump_pump_lunger',
                encounterId: 'sump_pump_gallery',
                archetype: 'soot_lunger',
                col: 27,
                row: 8,
                patrolWaypoints: [
                    { col: 27, row: 8 },
                    { col: 30, row: 10 }
                ]
            },
            {
                id: 'sump_pump_lobber',
                encounterId: 'sump_pump_gallery',
                archetype: 'spore_lobber',
                col: 32,
                row: 6,
                patrolWaypoints: [
                    { col: 32, row: 6 },
                    { col: 34, row: 8 }
                ]
            },

            // Encounter 5: Drowned Terminal Threshold (SE)
            {
                id: 'sump_drowned_brute',
                encounterId: 'sump_drowned_terminal',
                archetype: 'ash_brute',
                col: 32,
                row: 24,
                patrolWaypoints: [
                    { col: 32, row: 24 },
                    { col: 35, row: 25 }
                ]
            },
            {
                id: 'sump_drowned_lunger',
                encounterId: 'sump_drowned_terminal',
                archetype: 'soot_lunger',
                col: 29,
                row: 28,
                patrolWaypoints: [
                    { col: 29, row: 28 },
                    { col: 31, row: 30 }
                ]
            },
            {
                id: 'sump_drowned_lobber',
                encounterId: 'sump_drowned_terminal',
                archetype: 'spore_lobber',
                col: 37,
                row: 21,
                patrolWaypoints: [
                    { col: 37, row: 21 },
                    { col: 39, row: 23 }
                ]
            }
        ],
        regions: [
            { id: 'sump_entry', name: 'SOUTH ENTRY MEZZANINE', minCol: 2, maxCol: 14, minRow: 25, maxRow: 34 },
            { id: 'sump_west_concourse', name: 'WEST FLOODED CONCOURSE', minCol: 2, maxCol: 19, minRow: 13, maxRow: 24 },
            { id: 'sump_capacitor_chamber', name: 'CAPACITOR SWITCH CHAMBER', minCol: 2, maxCol: 19, minRow: 3, maxRow: 11 },
            { id: 'sump_rail_crossing', name: 'CENTRAL SUB-TRACK CROSSING', minCol: 20, maxCol: 32, minRow: 13, maxRow: 23 },
            { id: 'sump_pump_gallery', name: 'NORTH-EAST PUMP GALLERY', minCol: 23, maxCol: 45, minRow: 3, maxRow: 13 },
            { id: 'sump_shortcut_corridor', name: 'SOUTH-CENTRAL SHORTCUT', minCol: 15, maxCol: 27, minRow: 27, maxRow: 34 },
            { id: 'sump_drowned_terminal', name: 'DROWNED TERMINAL THRESHOLD', minCol: 28, maxCol: 45, minRow: 16, maxRow: 34 }
        ]
    };
}

export const SUBWAY_SUMP_ZONE: ZoneDefinition = buildSubwaySumpZone();
