import { GameConfig } from '../../config/GameConfig';
import {
    V3_PROP_FRAME,
    V3_RAILYARD_PROP_FRAME,
    V3_RAILYARD_TILE,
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
 * SUNKEN RAIL YARD — Zone 2 (56x36 tiles @ 32px = 1792x1152px)
 *
 * 5 Interconnected Viaduct Areas:
 * 1. South Viaduct Arrival (cols 2..14, rows 25..34) — Portal back to Overgrown Avenue + Relay #12
 * 2. Flooded Freight Corridor (cols 2..20, rows 13..24) — Split boxcar lanes + Stitch-Stalker pack
 * 3. Crossing Switch Tower (cols 2..20, rows 3..11) — Signal-Alpha + Crossing Signal A (extends railyard_bridge_west)
 * 4. East Marshalling Yard & Heart-Beacon (cols 24..43, rows 3..25 + SE return cols 16..27, rows 26..34) — Heart-Beacon, Crossing Signal B & Return Lever
 * 5. Freight Concourse Threshold & Relic Alcoves (cols 44..53, rows 3..34) — Relics #7 & #8 + Artery #2 Bulkhead preview
 */
export function buildSunkenRailyardZone(): ZoneDefinition {
    const WIDTH = 56;
    const HEIGHT = 36;

    const ground = makeGrid(WIDTH, HEIGHT, V3_RAILYARD_TILE.BALLAST_ASPHALT);
    const decals = makeGrid(WIDTH, HEIGHT, V3_RAILYARD_TILE.EMPTY);
    const walls = makeGrid(WIDTH, HEIGHT, V3_RAILYARD_TILE.EMPTY);
    const details = makeGrid(WIDTH, HEIGHT, V3_RAILYARD_TILE.EMPTY);

    // ─── 1. Ground Surfaces, Flooded Freight Channel & Viaduct Sleepers ──────
    // Area 1: South Viaduct Arrival (cols 2..14, rows 27..34)
    fillRect(ground, 2, 27, 14, 34, V3_RAILYARD_TILE.VIADUCT_STEEL);
    fillRect(ground, 5, 25, 8, 28, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 4, 32, V3_RAILYARD_TILE.VIADUCT_ARCH_PORTAL);
    setTile(ground, 9, 31, V3_RAILYARD_TILE.RAIN_PUDDLE);
    setTile(ground, 11, 29, V3_RAILYARD_TILE.MOSS_CONCRETE);
    setTile(decals, 4, 31, V3_RAILYARD_TILE.YARD_SIGNPOST_PLAQUE);
    setTile(decals, 7, 32, V3_RAILYARD_TILE.DECAL_GRAVEL_CRACKS);
    setTile(decals, 13, 28, V3_RAILYARD_TILE.DECAL_MOSS_WEEDS);

    // Area 2: Flooded Freight Corridor (cols 2..20, rows 13..24)
    fillRect(ground, 2, 13, 20, 24, V3_RAILYARD_TILE.BALLAST_ASPHALT);
    fillRect(ground, 9, 11, 12, 13, V3_RAILYARD_TILE.IRON_GRATING);
    // Split viaduct sleeper lanes around central freight boxcar divider
    fillRect(ground, 5, 14, 8, 23, V3_RAILYARD_TILE.TIMBER_SLEEPERS);
    fillRect(ground, 14, 14, 18, 23, V3_RAILYARD_TILE.TIMBER_SLEEPERS);
    // West siding flooded basin (cols 2..3, rows 18..21)
    fillRect(ground, 2, 18, 3, 21, V3_RAILYARD_TILE.FLOODED_WATER);
    setTile(ground, 3, 19, V3_RAILYARD_TILE.FLOODED_WATER_RIPPLE);
    setTile(ground, 7, 15, V3_RAILYARD_TILE.RAIN_PUDDLE);
    setTile(ground, 15, 22, V3_RAILYARD_TILE.RAIN_PUDDLE);
    setTile(ground, 20, 15, V3_RAILYARD_TILE.VIADUCT_CAUTION_EDGE);
    setTile(ground, 20, 16, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 20, 17, V3_RAILYARD_TILE.VIADUCT_CAUTION_EDGE);
    setTile(decals, 6, 20, V3_RAILYARD_TILE.DECAL_MOSS_WEEDS);
    setTile(decals, 15, 18, V3_RAILYARD_TILE.RAIL_CONDUIT_STRIP);
    setTile(decals, 18, 16, V3_RAILYARD_TILE.DECAL_GRAVEL_CRACKS);

    // Area 3: Crossing Switch Tower (cols 2..20, rows 3..10)
    fillRect(ground, 2, 3, 20, 10, V3_RAILYARD_TILE.MOSS_CONCRETE);
    fillRect(ground, 6, 5, 12, 8, V3_RAILYARD_TILE.BLIGHT_BALLAST);
    fillRect(ground, 14, 4, 18, 8, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 8, 6, V3_RAILYARD_TILE.BALLAST_ASPHALT);
    setTile(ground, 11, 7, V3_RAILYARD_TILE.BALLAST_ASPHALT);
    setTile(decals, 6, 5, V3_RAILYARD_TILE.DECAL_BLIGHT_SPORE_VEIN);
    setTile(decals, 10, 8, V3_RAILYARD_TILE.DECAL_BLIGHT_SPORE_VEIN);
    setTile(decals, 16, 7, V3_RAILYARD_TILE.RAIL_CONDUIT_STRIP);
    setTile(decals, 4, 8, V3_RAILYARD_TILE.DECAL_GRAVEL_CRACKS);

    // Central Flooded Freight Channel (cols 21..23, rows 3..25)
    fillRect(ground, 21, 3, 23, 25, V3_RAILYARD_TILE.FLOODED_WATER);
    for (let r = 3; r <= 24; r++) {
        if (r >= 15 && r <= 17) {
            // Dynamic rail bridge gate (railyard_bridge_west) draws RAIL_BRIDGE_H (14) when energized!
            continue;
        }
        setTile(ground, 22, r, V3_RAILYARD_TILE.RAIL_TRACK_V);
        if (r % 4 === 0) setTile(ground, 21, r, V3_RAILYARD_TILE.FLOODED_WATER_RIPPLE);
        if (r % 5 === 2) setTile(ground, 23, r, V3_RAILYARD_TILE.FLOODED_WATER_RIPPLE);
    }

    // Area 4: East Marshalling Yard & Heart-Beacon (cols 24..43, rows 3..25)
    fillRect(ground, 24, 3, 43, 25, V3_RAILYARD_TILE.BALLAST_ASPHALT);
    fillRect(ground, 25, 13, 30, 19, V3_RAILYARD_TILE.VIADUCT_STEEL);
    fillRect(ground, 33, 12, 37, 17, V3_RAILYARD_TILE.VIADUCT_STEEL);
    fillRect(ground, 37, 4, 41, 9, V3_RAILYARD_TILE.IRON_GRATING);
    fillRect(ground, 28, 6, 36, 9, V3_RAILYARD_TILE.TIMBER_SLEEPERS);
    fillRect(ground, 28, 20, 39, 23, V3_RAILYARD_TILE.TIMBER_SLEEPERS);
    setTile(ground, 24, 15, V3_RAILYARD_TILE.VIADUCT_CAUTION_EDGE);
    setTile(ground, 24, 16, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 24, 17, V3_RAILYARD_TILE.VIADUCT_CAUTION_EDGE);
    setTile(ground, 43, 15, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 43, 16, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 43, 17, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 29, 14, V3_RAILYARD_TILE.RAIN_PUDDLE);
    setTile(ground, 39, 17, V3_RAILYARD_TILE.RAIN_PUDDLE);
    setTile(decals, 35, 14, V3_RAILYARD_TILE.YARD_SIGNPOST_PLAQUE);
    setTile(decals, 34, 15, V3_RAILYARD_TILE.RAIL_CONDUIT_STRIP);
    setTile(decals, 36, 15, V3_RAILYARD_TILE.RAIL_CONDUIT_STRIP);
    setTile(decals, 33, 8, V3_RAILYARD_TILE.DECAL_BLIGHT_SPORE_VEIN);
    setTile(decals, 40, 12, V3_RAILYARD_TILE.DECAL_MOSS_WEEDS);

    // Return Corridor (cols 16..27, rows 26..34) connecting Area 4 South -> Arrival Shortcut Gate
    fillRect(ground, 16, 26, 27, 34, V3_RAILYARD_TILE.MOSS_CONCRETE);
    fillRect(ground, 24, 25, 27, 26, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 15, 28, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 15, 29, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 15, 30, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 21, 30, V3_RAILYARD_TILE.RAIN_PUDDLE);
    setTile(decals, 19, 29, V3_RAILYARD_TILE.DECAL_GRAVEL_CRACKS);

    // South-East Flooded Yard Basin (cols 28..43, rows 27..34) — atmospheric rail siding border
    fillRect(ground, 28, 27, 43, 34, V3_RAILYARD_TILE.FLOODED_WATER);
    for (let c = 29; c <= 42; c += 3) {
        setTile(ground, c, 30, V3_RAILYARD_TILE.FLOODED_WATER_RIPPLE);
    }

    // Area 5: Freight Concourse Threshold & Relic Alcoves (cols 44..53, rows 3..34)
    fillRect(ground, 45, 3, 53, 34, V3_RAILYARD_TILE.VIADUCT_STEEL);
    fillRect(ground, 46, 5, 52, 10, V3_RAILYARD_TILE.IRON_GRATING);
    fillRect(ground, 46, 15, 52, 20, V3_RAILYARD_TILE.BALLAST_ASPHALT);
    fillRect(ground, 46, 26, 52, 31, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 44, 15, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 44, 16, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 44, 17, V3_RAILYARD_TILE.IRON_GRATING);
    setTile(ground, 51, 16, V3_RAILYARD_TILE.BLIGHT_BALLAST);
    setTile(ground, 52, 16, V3_RAILYARD_TILE.BLIGHT_BALLAST);
    setTile(decals, 49, 7, V3_RAILYARD_TILE.YARD_SIGNPOST_PLAQUE);
    setTile(decals, 49, 29, V3_RAILYARD_TILE.YARD_SIGNPOST_PLAQUE);
    setTile(decals, 50, 16, V3_RAILYARD_TILE.DECAL_BLIGHT_SPORE_VEIN);
    setTile(decals, 51, 18, V3_RAILYARD_TILE.DECAL_BLIGHT_SPORE_VEIN);

    // ─── 2. Perimeter Walls, Boxcar Dividers & Gantry Pillars ───────────────
    for (let c = 0; c < WIDTH; c++) {
        setTile(walls, c, 0, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 1, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        if (c >= 2 && c < WIDTH - 2) {
            const wallFace = c % 5 === 0
                ? V3_RAILYARD_TILE.RETAINING_WALL_BLIGHT
                : c % 2 === 0
                    ? V3_RAILYARD_TILE.CARGO_WALL_TEAL
                    : V3_RAILYARD_TILE.CARGO_WALL_OCHRE;
            setTile(walls, c, 2, wallFace);
        } else {
            setTile(walls, c, 2, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        }
        setTile(walls, c, HEIGHT - 1, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
    }
    for (let r = 2; r < HEIGHT - 1; r++) {
        setTile(walls, 0, r, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, 1, r, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, WIDTH - 2, r, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, WIDTH - 1, r, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
    }

    // Divider: Area 1 (Arrival) <-> Area 2 (Flooded Freight Corridor) at rows 25..26, open at cols 5..8
    for (let c = 2; c <= 23; c++) {
        if (c >= 5 && c <= 8) continue;
        setTile(walls, c, 25, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 26, c % 2 === 0 ? V3_RAILYARD_TILE.CARGO_WALL_TEAL : V3_RAILYARD_TILE.CARGO_WALL_OCHRE);
    }

    // Divider: Area 2 (Corridor) <-> Area 3 (Crossing Switch Tower) at rows 11..12, open at cols 9..12
    for (let c = 2; c <= 20; c++) {
        if (c >= 9 && c <= 12) continue;
        setTile(walls, c, 11, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 12, c % 3 === 0 ? V3_RAILYARD_TILE.RETAINING_WALL_BLIGHT : V3_RAILYARD_TILE.CARGO_WALL_OCHRE);
    }

    // Central Freight Boxcar Island splitting Area 2 viaduct (cols 10..12, rows 18..19)
    for (let c = 10; c <= 12; c++) {
        setTile(walls, c, 18, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 19, V3_RAILYARD_TILE.CARGO_WALL_TEAL);
    }

    // Vertical Divider: Area 1 (Arrival) <-> Return Corridor at col 15, rows 25..34 (gate at rows 28..30)
    for (let r = 25; r <= 34; r++) {
        if (r >= 28 && r <= 30) continue;
        setTile(walls, 15, r, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
    }

    // Horizontal Retaining Wall: East Marshalling Yard south border at rows 25..26, cols 28..43 (leaves cols 24..27 open!)
    for (let c = 28; c <= 43; c++) {
        setTile(walls, c, 25, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 26, c % 2 === 0 ? V3_RAILYARD_TILE.RETAINING_WALL_BLIGHT : V3_RAILYARD_TILE.CARGO_WALL_TEAL);
    }

    // Vertical Divider: East Marshalling Yard <-> Freight Concourse Threshold at col 44, rows 3..34 (barrier at rows 15..17)
    for (let r = 3; r <= 34; r++) {
        if (r >= 15 && r <= 17) continue;
        setTile(walls, 44, r, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
    }

    // Area 5 Internal Alcove Frames (North Alcove wall at row 13, South Alcove wall at row 23, open at cols 47..50)
    for (let c = 45; c <= 53; c++) {
        if (c >= 47 && c <= 50) continue;
        setTile(walls, c, 12, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 13, V3_RAILYARD_TILE.CARGO_WALL_TEAL);
        setTile(walls, c, 23, V3_RAILYARD_TILE.BOXCAR_WALL_TOP);
        setTile(walls, c, 24, V3_RAILYARD_TILE.CARGO_WALL_OCHRE);
    }

    // Gantry Pillars in East Marshalling Yard for tactical cover
    const gantryPillars: Array<[number, number]> = [
        [29, 18],
        [38, 18],
        [30, 9],
        [38, 11]
    ];
    for (const [pc, pr] of gantryPillars) {
        setTile(walls, pc, pr, V3_RAILYARD_TILE.GANTRY_PILLAR_TOP);
        setTile(walls, pc, pr + 1, V3_RAILYARD_TILE.GANTRY_PILLAR_BASE);
    }

    // Automatic South Drop Shadows
    for (let r = 1; r < HEIGHT - 1; r++) {
        for (let c = 2; c < WIDTH - 2; c++) {
            const w = walls[r][c];
            const below = walls[r + 1][c];
            const isFrontWall =
                w === V3_RAILYARD_TILE.CARGO_WALL_TEAL ||
                w === V3_RAILYARD_TILE.CARGO_WALL_OCHRE ||
                w === V3_RAILYARD_TILE.RETAINING_WALL_BLIGHT ||
                w === V3_RAILYARD_TILE.GANTRY_PILLAR_BASE;
            if (isFrontWall && below === V3_RAILYARD_TILE.EMPTY && details[r + 1][c] === V3_RAILYARD_TILE.EMPTY) {
                setTile(details, c, r + 1, V3_RAILYARD_TILE.WALL_SHADOW_S);
            }
        }
    }

    return {
        id: 'sunken_railyard',
        name: 'SUNKEN RAIL YARD',
        subtitle: 'Zone 2 — Flooded Freight Viaduct',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 5, row: 30 },
        musicSlot: 'overworld',
        tileset: 'railyard',
        ground,
        decals,
        walls,
        details,
        gates: [
            {
                id: 'railyard_bridge_west',
                tiles: [
                    { col: 21, row: 15 }, { col: 22, row: 15 }, { col: 23, row: 15 },
                    { col: 21, row: 16 }, { col: 22, row: 16 }, { col: 23, row: 16 },
                    { col: 21, row: 17 }, { col: 22, row: 17 }, { col: 23, row: 17 }
                ],
                closedTileIndex: V3_RAILYARD_TILE.FLOODED_WATER,
                openTileIndex: V3_RAILYARD_TILE.RAIL_BRIDGE_H
            },
            {
                id: 'railyard_vault_barrier',
                tiles: [
                    { col: 44, row: 15 },
                    { col: 44, row: 16 },
                    { col: 44, row: 17 }
                ],
                closedTileIndex: V3_RAILYARD_TILE.RAIL_BARRIER_CLOSED,
                openTileIndex: V3_RAILYARD_TILE.RAIL_BARRIER_OPEN
            },
            {
                id: 'railyard_return_gate',
                tiles: [
                    { col: 15, row: 28 },
                    { col: 15, row: 29 },
                    { col: 15, row: 30 }
                ],
                closedTileIndex: V3_RAILYARD_TILE.RAIL_BARRIER_CLOSED,
                openTileIndex: V3_RAILYARD_TILE.RAIL_BARRIER_OPEN
            }
        ],
        cars: [],
        props: [
            { id: 'rail_lamp_arrival', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 3, row: 28, solid: true, glowColor: 0xffd27d, glowRadius: 72 },
            { id: 'rail_lamp_arrival_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 12, row: 28, solid: true, glowColor: 0xffd27d, glowRadius: 68 },
            { id: 'rail_lamp_corridor', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 18, row: 14, solid: true, glowColor: 0xffd27d, glowRadius: 64 },
            { id: 'rail_lamp_tower', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 18, row: 5, solid: true, glowColor: 0x9ef0e6, glowRadius: 60 },
            { id: 'rail_lamp_beacon_w', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 32, row: 13, solid: true, glowColor: 0xffd27d, glowRadius: 70 },
            { id: 'rail_lamp_beacon_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 38, row: 13, solid: true, glowColor: 0xffd27d, glowRadius: 70 },
            { id: 'rail_lamp_vault_n', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 46, row: 6, solid: true, glowColor: 0x9ef0e6, glowRadius: 56 },
            { id: 'rail_lamp_vault_s', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 46, row: 29, solid: true, glowColor: 0xc084fc, glowRadius: 56 },
            { id: 'rail_sapling_1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 4, row: 29, solid: false, glowColor: 0x9ef0e6, glowRadius: 34 },
            { id: 'rail_sapling_2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 34, row: 16, solid: false, glowColor: 0x9ef0e6, glowRadius: 36 }
        ],
        destructibles: [
            {
                id: 'railyard_crate_arrival',
                kind: 'freight_crate',
                sheet: 'railyard_props',
                col: 12,
                row: 32,
                intactFrame: V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 14
            },
            {
                id: 'railyard_crate_corridor',
                kind: 'freight_crate',
                sheet: 'railyard_props',
                col: 5,
                row: 15,
                intactFrame: V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 15
            },
            {
                id: 'railyard_drum_corridor_1',
                kind: 'blight_drum',
                sheet: 'railyard_props',
                col: 18,
                row: 22,
                intactFrame: V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 16,
                dropsHealthMote: true
            },
            {
                id: 'railyard_drum_corridor_2',
                kind: 'blight_drum',
                sheet: 'railyard_props',
                col: 8,
                row: 22,
                intactFrame: V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14
            },
            {
                id: 'railyard_drum_tower',
                kind: 'blight_drum',
                sheet: 'railyard_props',
                col: 4,
                row: 6,
                intactFrame: V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 16
            },
            {
                id: 'railyard_crate_tower',
                kind: 'freight_crate',
                sheet: 'railyard_props',
                col: 5,
                row: 9,
                intactFrame: V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'railyard_crate_yard_1',
                kind: 'freight_crate',
                sheet: 'railyard_props',
                col: 26,
                row: 21,
                intactFrame: V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 16
            },
            {
                id: 'railyard_drum_yard_1',
                kind: 'blight_drum',
                sheet: 'railyard_props',
                col: 32,
                row: 22,
                intactFrame: V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 18,
                dropsHealthMote: true
            },
            {
                id: 'railyard_drum_yard_2',
                kind: 'blight_drum',
                sheet: 'railyard_props',
                col: 41,
                row: 20,
                intactFrame: V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 16
            },
            {
                id: 'railyard_crate_yard_2',
                kind: 'freight_crate',
                sheet: 'railyard_props',
                col: 26,
                row: 6,
                intactFrame: V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 15,
                dropsHealthMote: true
            }
        ],
        interactables: [
            {
                id: 'railyard_to_avenue_portal',
                kind: 'zone_portal',
                col: 4,
                row: 32,
                hideSprite: true,
                promptLabel: 'Return South to Overgrown Avenue',
                targetZoneId: 'overgrown_avenue',
                targetCol: 29,
                targetRow: 6
            },
            {
                id: 'railyard_relay_12',
                kind: 'lore_terminal',
                col: 10,
                row: 30,
                promptLabel: 'Read Rail Yard Relay #12',
                dialogueSpeaker: 'OLD ENGINEER RELAY #12',
                dialoguePages: [
                    'SUNKEN RAIL YARD — ZONE 2 LOG: Flooded freight trenches cleave the marshalling yard in two. Energize Crossing Signal A in the north-west tower to extend the Rail Bridge east.',
                    'Warning: Stitch-Stalkers prowl the boxcar lanes, and horned Signal-Alphas project a violet Rally Aura that accelerates nearby Soot-Walkers. Break an Alpha’s Posture to silence its relay!'
                ]
            },
            {
                id: 'railyard_signal_a',
                kind: 'capacitor_switch',
                col: 16,
                row: 6,
                promptLabel: 'Energize Crossing Signal A',
                targetGateId: 'railyard_bridge_west',
                flagKey: 'railyard_bridge_active'
            },
            {
                id: 'railyard_heart_beacon',
                kind: 'heart_beacon',
                col: 35,
                row: 14,
                flagKey: 'railyard_beacon_lit',
                promptLabel: 'Ignite / Rest at Rail Yard Heart-Beacon'
            },
            {
                id: 'railyard_signal_b',
                kind: 'capacitor_switch',
                col: 39,
                row: 6,
                promptLabel: 'Energize Crossing Signal B',
                targetGateId: 'railyard_vault_barrier',
                flagKey: 'railyard_vault_barrier_open'
            },
            {
                id: 'railyard_shortcut_lever',
                kind: 'shortcut_lever',
                col: 18,
                row: 29,
                promptLabel: 'Pull Viaduct Return Lever',
                targetGateId: 'railyard_return_gate',
                flagKey: 'railyard_shortcut_open'
            },
            {
                id: 'railyard_stitch_chest',
                kind: 'relic_chest',
                col: 49,
                row: 7,
                promptLabel: 'Open North Freight Relic Chest',
                relicId: 'stitch_stride',
                relicName: 'Stitch-Stalker Spur',
                relicDescription: '+15% move speed for 1.8s after rolling and +10 extra Thread Energy on Perfect Roll.',
                threadsReward: 40
            },
            {
                id: 'railyard_signal_chest',
                kind: 'relic_chest',
                col: 49,
                row: 29,
                promptLabel: 'Open South Freight Relic Chest',
                relicId: 'signal_breaker',
                relicName: 'Signal-Breaker Capacitor',
                relicDescription: '+25% Posture damage vs Elites/Bosses and +40% Vine-Barb root duration.',
                threadsReward: 40
            },
            {
                id: 'railyard_concourse_bulkhead',
                kind: 'lore_terminal',
                col: 52,
                row: 16,
                promptLabel: 'Inspect Freight Concourse Bulkhead',
                dialogueSpeaker: 'FREIGHT CONCOURSE — ARTERY #2',
                dialoguePages: [
                    'SEALED CONCOURSE BULKHEAD — Beyond this reinforced freight shutter lies Blight Artery #2: The Freight Concourse.',
                    'Deep-Pulse resonance spikes beneath the sunken sidings. Archivist telemetry identifies the Strain Heart anchoring the concourse as The Loom-Widow—this bulkhead awaits the full Artery #2 breach.'
                ]
            }
        ],
        enemies: [
            // Encounter 1: Flooded Freight Corridor (Stitch-Stalker ambush pack)
            {
                id: 'railyard_corridor_stalker_1',
                encounterId: 'railyard_freight_corridor',
                archetype: 'stitch_stalker',
                col: 7,
                row: 17,
                patrolWaypoints: [
                    { col: 7, row: 17 },
                    { col: 6, row: 21 }
                ]
            },
            {
                id: 'railyard_corridor_stalker_2',
                encounterId: 'railyard_freight_corridor',
                archetype: 'stitch_stalker',
                col: 16,
                row: 20,
                patrolWaypoints: [
                    { col: 16, row: 20 },
                    { col: 15, row: 16 }
                ]
            },
            {
                id: 'railyard_corridor_lunger',
                encounterId: 'railyard_freight_corridor',
                archetype: 'soot_lunger',
                col: 14,
                row: 15,
                patrolWaypoints: [
                    { col: 14, row: 15 },
                    { col: 17, row: 17 }
                ]
            },

            // Encounter 2: Crossing Switch Tower (Signal-Alpha + Stitch-Stalker)
            {
                id: 'railyard_tower_alpha',
                encounterId: 'railyard_switch_tower',
                archetype: 'signal_alpha',
                col: 8,
                row: 6,
                patrolWaypoints: [
                    { col: 8, row: 6 },
                    { col: 11, row: 7 }
                ]
            },
            {
                id: 'railyard_tower_stalker',
                encounterId: 'railyard_switch_tower',
                archetype: 'stitch_stalker',
                col: 13,
                row: 8,
                patrolWaypoints: [
                    { col: 13, row: 8 },
                    { col: 11, row: 5 }
                ]
            },

            // Encounter 3: East Marshalling Yard Crossing
            {
                id: 'railyard_yard_stalker_1',
                encounterId: 'railyard_yard_crossing',
                archetype: 'stitch_stalker',
                col: 27,
                row: 15,
                patrolWaypoints: [
                    { col: 27, row: 15 },
                    { col: 28, row: 18 }
                ]
            },
            {
                id: 'railyard_yard_lobber_1',
                encounterId: 'railyard_yard_crossing',
                archetype: 'spore_lobber',
                col: 31,
                row: 12,
                patrolWaypoints: [
                    { col: 31, row: 12 },
                    { col: 33, row: 10 }
                ]
            },

            // Encounter 4: East Marshalling Command (Signal-Alpha + Stitch-Stalker + Spore-Lobber)
            {
                id: 'railyard_yard_alpha',
                encounterId: 'railyard_yard_command',
                archetype: 'signal_alpha',
                col: 33,
                row: 7,
                patrolWaypoints: [
                    { col: 33, row: 7 },
                    { col: 36, row: 7 }
                ]
            },
            {
                id: 'railyard_yard_stalker_2',
                encounterId: 'railyard_yard_command',
                archetype: 'stitch_stalker',
                col: 36,
                row: 10,
                patrolWaypoints: [
                    { col: 36, row: 10 },
                    { col: 34, row: 8 }
                ]
            },
            {
                id: 'railyard_yard_lobber_2',
                encounterId: 'railyard_yard_command',
                archetype: 'spore_lobber',
                col: 41,
                row: 12,
                patrolWaypoints: [
                    { col: 41, row: 12 },
                    { col: 40, row: 15 }
                ]
            }
        ],
        regions: [
            { id: 'railyard_arrival', name: 'SOUTH VIADUCT ARRIVAL', minCol: 2, maxCol: 14, minRow: 25, maxRow: 34 },
            { id: 'railyard_corridor', name: 'FLOODED FREIGHT CORRIDOR', minCol: 2, maxCol: 20, minRow: 13, maxRow: 24 },
            { id: 'railyard_tower', name: 'CROSSING SWITCH TOWER', minCol: 2, maxCol: 20, minRow: 3, maxRow: 11 },
            { id: 'railyard_marshalling', name: 'EAST MARSHALLING YARD', minCol: 24, maxCol: 43, minRow: 3, maxRow: 25 },
            { id: 'railyard_concourse', name: 'FREIGHT CONCOURSE THRESHOLD', minCol: 44, maxCol: 53, minRow: 3, maxRow: 34 }
        ]
    };
}

export const SUNKEN_RAILYARD_ZONE: ZoneDefinition = buildSunkenRailyardZone();
