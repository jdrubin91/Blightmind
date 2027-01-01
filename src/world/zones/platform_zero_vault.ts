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
 * PLATFORM ZERO VAULT — Blight Artery #1 Boss Arena (32x24 tiles @ 32px = 1024x768px)
 *
 * - West Mezzanine (cols 2..7, rows 8..16): Spawn (5, 12) & return bulkhead portal (3, 12) -> Subway Sump (44, 28)
 * - Central Flooded Boss Arena (cols 8..27, rows 4..19): Slate floor, amber safety strips bordering flooded
 *   sump_water + horizontal rail track rims (row 3 & row 20), 4 tactical cover pillars, and corner alcove
 *   blight_cyst / canister supply pickups for mid-fight Thread Energy & HP drops.
 * - East Dais (21, 12): Boss #1 — The Sunken Conductor (`sunken_conductor`)
 * - Artery Exit Portal (27, 12): Unlocks once `artery_1_severed` is true -> Blooming Hollow Haven!
 */
export function buildPlatformZeroVaultZone(flags?: Readonly<Record<string, boolean>>): ZoneDefinition {
    const WIDTH = 32;
    const HEIGHT = 24;
    const arterySevered = Boolean(flags?.artery_1_severed);

    const ground = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.PLATFORM_SLATE);
    const decals = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.EMPTY);
    const walls = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.EMPTY);
    const details = makeGrid(WIDTH, HEIGHT, V3_SUBWAY_TILE.EMPTY);

    // ─── 1. Arena Floor, Flooded Rail Trench Rim & Safety Strips ──────────
    fillRect(ground, 2, 4, 28, 19, V3_SUBWAY_TILE.PLATFORM_SLATE);
    fillRect(ground, 4, 10, 7, 14, V3_SUBWAY_TILE.FLOOR_GRATE);
    fillRect(ground, 15, 10, 22, 14, V3_SUBWAY_TILE.PLATFORM_CRACKED);

    // Organic Blight veins & pulse floor around East Boss Dais (replaced by calmer slate once severed)
    const daisFloor = arterySevered ? V3_SUBWAY_TILE.FLOOR_GRATE : V3_SUBWAY_TILE.BLIGHT_FLOOR;
    fillRect(ground, 19, 10, 26, 14, daisFloor);
    for (const [c, r] of [
        [20, 11], [21, 12], [22, 13], [24, 11], [25, 12], [27, 12]
    ] as const) {
        setTile(ground, c, r, arterySevered ? V3_SUBWAY_TILE.FLOOR_GRATE : V3_SUBWAY_TILE.BLIGHT_FLOOR_PULSE);
    }

    // Flooded Sump Water & Horizontal Rail Track Rim (row 3 & row 20, cols 8..27)
    for (let c = 8; c <= 27; c++) {
        setTile(ground, c, 3, c % 2 === 0 ? V3_SUBWAY_TILE.RAIL_TRACK_H : V3_SUBWAY_TILE.SUMP_WATER);
        setTile(ground, c, 20, c % 2 === 1 ? V3_SUBWAY_TILE.RAIL_TRACK_H : V3_SUBWAY_TILE.SUMP_WATER);
        if (c === 9 || c === 16 || c === 25) {
            setTile(ground, c, 3, V3_SUBWAY_TILE.SUMP_WATER_RIPPLE);
        }
        if (c === 11 || c === 19 || c === 26) {
            setTile(ground, c, 20, V3_SUBWAY_TILE.SUMP_WATER_RIPPLE);
        }

        // Amber safety strips bordering the flooded water rim
        setTile(ground, c, 4, V3_SUBWAY_TILE.PLATFORM_SAFETY_N);
        setTile(ground, c, 19, V3_SUBWAY_TILE.PLATFORM_SAFETY_S);
    }

    // Puddles & subway surface wear
    for (const [c, r] of [
        [10, 6], [17, 7], [25, 7], [15, 16], [26, 16], [10, 17]
    ] as const) {
        setTile(ground, c, r, V3_SUBWAY_TILE.PLATFORM_PUDDLE);
    }
    setTile(decals, 14, 12, V3_SUBWAY_TILE.DECAL_CRACKS);
    setTile(decals, 18, 9, V3_SUBWAY_TILE.DECAL_CRACKS);
    setTile(decals, 27, 12, V3_SUBWAY_TILE.STATION_PLAQUE);
    if (!arterySevered) {
        for (const [c, r] of [
            [19, 10], [20, 14], [22, 11], [24, 13], [26, 11]
        ] as const) {
            setTile(decals, c, r, V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN);
        }
    } else {
        setTile(decals, 21, 12, V3_SUBWAY_TILE.STATION_PLAQUE);
        setTile(decals, 25, 12, V3_SUBWAY_TILE.CONDUIT_VENT);
    }

    // ─── 2. Perimeter Masonry Walls & West Mezzanine Framing ──────────────
    for (let c = 0; c < WIDTH; c++) {
        setTile(walls, c, 0, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, 1, V3_SUBWAY_TILE.WALL_TOP);
        if (c >= 2 && c < WIDTH - 2) {
            const wallFace = !arterySevered && c % 4 === 0
                ? V3_SUBWAY_TILE.WALL_TILE_BLIGHT
                : c % 3 === 0
                    ? V3_SUBWAY_TILE.WALL_TILE_MOSS
                    : V3_SUBWAY_TILE.WALL_TILE_CREAM;
            setTile(walls, c, 2, wallFace);
        } else {
            setTile(walls, c, 2, V3_SUBWAY_TILE.WALL_TOP);
        }
        setTile(walls, c, HEIGHT - 3, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, HEIGHT - 2, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, c, HEIGHT - 1, V3_SUBWAY_TILE.WALL_TOP);
    }
    for (let r = 2; r < HEIGHT - 2; r++) {
        setTile(walls, 0, r, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, 1, r, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, WIDTH - 3, r, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, WIDTH - 2, r, V3_SUBWAY_TILE.WALL_TOP);
        setTile(walls, WIDTH - 1, r, V3_SUBWAY_TILE.WALL_TOP);
    }

    // West Mezzanine Alcove Walls (rows 3..7 and rows 17..20 along cols 2..7)
    for (let c = 2; c <= 7; c++) {
        for (let r = 3; r <= 6; r++) {
            setTile(walls, c, r, V3_SUBWAY_TILE.WALL_TOP);
        }
        setTile(walls, c, 7, c % 2 === 0 ? V3_SUBWAY_TILE.WALL_TILE_MOSS : V3_SUBWAY_TILE.WALL_TILE_CREAM);
        for (let r = 17; r <= 20; r++) {
            setTile(walls, c, r, V3_SUBWAY_TILE.WALL_TOP);
        }
    }
    // East Rim Walls on col 28 (rows 3 & 20)
    setTile(walls, 28, 3, V3_SUBWAY_TILE.WALL_TOP);
    setTile(walls, 28, 20, V3_SUBWAY_TILE.WALL_TOP);

    // Open Return Bulkhead inset on West Mezzanine wall (col 2, row 12)
    setTile(details, 2, 12, V3_SUBWAY_TILE.BULKHEAD_OPEN);

    // 4 Tactical Subway Cover Pillars
    const pillars: Array<[number, number]> = [
        [12, 7],
        [23, 7],
        [12, 16],
        [23, 16]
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
        id: 'platform_zero_vault',
        name: 'PLATFORM ZERO VAULT',
        subtitle: arterySevered ? 'Artery #1 Severed — Flooded Terminal' : 'Artery #1 Core — The Sunken Conductor',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 5, row: 12 },
        musicSlot: 'dungeon',
        tileset: 'subway',
        ground,
        decals,
        walls,
        details,
        gates: [],
        cars: [],
        props: [
            { id: 'vault_plinth_entry_n', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 7, row: 9, solid: true, glowColor: 0x9ef0e6, glowRadius: 50 },
            { id: 'vault_plinth_entry_s', sheet: 'subway_props', frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH, col: 7, row: 15, solid: true, glowColor: 0x9ef0e6, glowRadius: 50 },
            {
                id: 'vault_plinth_dais_n',
                sheet: 'subway_props',
                frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH,
                col: 27,
                row: 9,
                solid: true,
                glowColor: arterySevered ? 0x9ef0e6 : 0x9d4edd,
                glowRadius: 54
            },
            {
                id: 'vault_plinth_dais_s',
                sheet: 'subway_props',
                frame: V3_SUBWAY_PROP_FRAME.CONDUIT_PLINTH,
                col: 27,
                row: 15,
                solid: true,
                glowColor: arterySevered ? 0x9ef0e6 : 0x9d4edd,
                glowRadius: 54
            }
        ],
        destructibles: [
            {
                id: 'vault_cyst_nw',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 9,
                row: 5,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'vault_canister_ne',
                kind: 'canister',
                col: 27,
                row: 5,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'vault_canister_sw',
                kind: 'canister',
                col: 9,
                row: 18,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'vault_cyst_se',
                kind: 'blight_cyst',
                sheet: 'subway_props',
                col: 27,
                row: 18,
                intactFrame: V3_SUBWAY_PROP_FRAME.BLIGHT_CYST,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            }
        ],
        interactables: [
            {
                id: 'vault_return_portal',
                kind: 'zone_portal',
                col: 3,
                row: 12,
                promptLabel: 'Return to Subway Sump',
                targetZoneId: 'subway_sump',
                targetCol: 44,
                targetRow: 28
            },
            {
                id: 'vault_haven_return',
                kind: 'zone_portal',
                col: 27,
                row: 12,
                promptLabel: 'Artery Exit → Hollow Haven',
                targetZoneId: 'hollow_haven',
                targetCol: 15,
                targetRow: 13,
                requiresFlag: 'artery_1_severed',
                lockedToast: 'Sever Artery #1 (Defeat The Sunken Conductor) to unseal this Sanctuary link.'
            }
        ],
        enemies: [
            {
                id: 'boss_sunken_conductor',
                encounterId: 'boss_platform_zero',
                archetype: 'sunken_conductor',
                col: 21,
                row: 12
            }
        ],
        regions: [
            { id: 'vault_mezzanine', name: 'WEST ENTRY MEZZANINE', minCol: 2, maxCol: 7, minRow: 8, maxRow: 16 },
            { id: 'vault_arena', name: 'PLATFORM ZERO ARENA', minCol: 8, maxCol: 28, minRow: 4, maxRow: 19 }
        ]
    };
}

export const PLATFORM_ZERO_VAULT_ZONE: ZoneDefinition = buildPlatformZeroVaultZone();
