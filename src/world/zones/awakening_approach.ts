import { GameConfig } from '../../config/GameConfig';
import { V3_HUB_STATION_FRAME, V3_PROP_FRAME, V3_TILE, ZoneDefinition } from '../ZoneTypes';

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
 * AWAKENING APPROACH (28x18 tiles @ 32px = 896x576px) — Playable 2-Minute Cold Open
 *
 * Area A — West Ruin Terrace (cols 2..9): Weaver wakes beside cracked pillars & White-Root blooms.
 *   A solid Blight Vine Barricade seals the narrow archway east (col 10, row 9) -> Slingshot Bow shatters it!
 * Area B — Overgrown Causeway (cols 11..22): Roll-friendly cover pillars, Sparky's Dormant Cradle (14, 9),
 *   and 2 telegraphed Soot-Lungers guarding the eastern threshold!
 * Area C — Sanctuary Gate (cols 23..26): Glowing Sanctuary Gate Portal (25, 9) into Hollow Haven!
 */
export function buildAwakeningApproachZone(): ZoneDefinition {
    const WIDTH = 28;
    const HEIGHT = 18;

    const ground = makeGrid(WIDTH, HEIGHT, V3_TILE.MOSS_GRASS);
    const decals = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);
    const walls = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);
    const details = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);

    // ─── 1. Ground Layout ──────────────────────────────────────────────────
    // Area A: West Ruin Terrace
    fillRect(ground, 2, 5, 9, 13, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 3, 7, 8, 11, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 4, 9, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 3, 7, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 6, 11, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 8, 8, V3_TILE.DECAL_CRACKS);
    setTile(decals, 5, 12, V3_TILE.DECAL_LEAVES);

    // Narrow Archway Threshold (col 10, row 9)
    setTile(ground, 10, 9, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 10, 9, V3_TILE.DECAL_BLIGHT_VEIN);

    // Area B: Overgrown Causeway (cols 11..22, rows 4..14)
    fillRect(ground, 11, 5, 22, 13, V3_TILE.ASPHALT_CLEAN);
    fillRect(ground, 11, 8, 22, 10, V3_TILE.DIRT_PATH);
    setTile(ground, 14, 9, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 14, 9, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 13, 6, V3_TILE.DECAL_CRACKS);
    setTile(decals, 17, 12, V3_TILE.DECAL_CRACKS);
    setTile(decals, 19, 7, V3_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 20, 11, V3_TILE.DECAL_BLIGHT_VEIN);
    setTile(ground, 16, 11, V3_TILE.PUDDLE);
    setTile(decals, 12, 12, V3_TILE.DECAL_LEAVES);
    setTile(decals, 21, 6, V3_TILE.RUBBLE_DECAL);

    // Area C: Sanctuary Gate Landing (cols 23..26, rows 6..12)
    fillRect(ground, 23, 6, 26, 12, V3_TILE.COBBLE_CLEAN);
    setTile(details, 23, 8, V3_TILE.STAIRS_STONE);
    setTile(details, 23, 9, V3_TILE.STAIRS_STONE);
    setTile(details, 23, 10, V3_TILE.STAIRS_STONE);
    setTile(decals, 25, 9, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 24, 7, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 24, 11, V3_TILE.WHITE_ROOT_BLOOM);

    // ─── 2. Perimeter & Archway Walls ─────────────────────────────────────
    for (let c = 0; c < WIDTH; c++) {
        setTile(walls, c, 0, V3_TILE.WALL_TOP);
        setTile(walls, c, 1, V3_TILE.WALL_TOP);
        setTile(walls, c, 2, c % 3 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
        setTile(walls, c, HEIGHT - 2, V3_TILE.WALL_TOP);
        setTile(walls, c, HEIGHT - 1, V3_TILE.WALL_TOP);
    }
    for (let r = 2; r < HEIGHT - 2; r++) {
        setTile(walls, 0, r, V3_TILE.WALL_TOP);
        setTile(walls, 1, r, V3_TILE.WALL_TOP);
        setTile(walls, WIDTH - 2, r, V3_TILE.WALL_TOP);
        setTile(walls, WIDTH - 1, r, V3_TILE.WALL_TOP);
    }

    // Ruin Divider Wall between Area A and Area B (col 10, leaving ONLY row 9 open — sealed by Blight Barricade!)
    for (let r = 3; r <= 7; r++) {
        setTile(walls, 10, r, r === 7 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_TOP);
    }
    setTile(walls, 10, 8, V3_TILE.WALL_FRONT);
    for (let r = 10; r <= HEIGHT - 3; r++) {
        setTile(walls, 10, r, r === 10 ? V3_TILE.WALL_TOP : V3_TILE.WALL_FRONT_MOSS);
    }

    // Sanctuary Gate Framing Pillars (col 23, rows 3..6 & 12..15)
    for (let r = 3; r <= 6; r++) {
        setTile(walls, 23, r, r === 6 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_TOP);
    }
    for (let r = 12; r <= HEIGHT - 3; r++) {
        setTile(walls, 23, r, r === 12 ? V3_TILE.WALL_TOP : V3_TILE.WALL_FRONT);
    }

    // Roll-friendly cover pillars inside the Causeway
    setTile(walls, 16, 6, V3_TILE.PILLAR_TOP);
    setTile(walls, 16, 7, V3_TILE.PILLAR_BASE);
    setTile(walls, 18, 12, V3_TILE.PILLAR_TOP);
    setTile(walls, 18, 13, V3_TILE.PILLAR_BASE);

    // Subtle archway lintel above Sanctuary Gate
    setTile(details, 24, 6, V3_TILE.ARCH_TOP_L);
    setTile(details, 25, 6, V3_TILE.ARCH_TOP_M);
    setTile(details, 26, 6, V3_TILE.ARCH_TOP_R);

    // Automatic South Drop Shadows
    for (let r = 1; r < HEIGHT - 1; r++) {
        for (let c = 2; c < WIDTH - 2; c++) {
            const w = walls[r][c];
            const below = walls[r + 1][c];
            const isFrontWall =
                w === V3_TILE.WALL_FRONT ||
                w === V3_TILE.WALL_FRONT_MOSS ||
                w === V3_TILE.PILLAR_BASE;
            if (isFrontWall && below === V3_TILE.EMPTY && details[r + 1][c] === V3_TILE.EMPTY) {
                setTile(details, c, r + 1, V3_TILE.WALL_SHADOW_S);
            }
        }
    }

    return {
        id: 'awakening_approach',
        name: 'AWAKENING APPROACH',
        subtitle: 'Shattered Outskirts',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 4, row: 9 },
        musicSlot: 'overworld',
        sparkyStartsDormant: true,
        ground,
        decals,
        walls,
        details,
        gates: [],
        cars: [],
        props: [
            { id: 'app_lamp_w', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 4, row: 6, solid: true, glowColor: 0xffd27d, glowRadius: 68 },
            { id: 'app_lamp_m', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 14, row: 6, solid: true, glowColor: 0xffd27d, glowRadius: 64 },
            { id: 'app_lamp_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 25, row: 7, solid: true, glowColor: 0x9ef0e6, glowRadius: 72 },
            { id: 'app_sapling_1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 3, row: 11, solid: false, glowColor: 0x9ef0e6, glowRadius: 34 },
            { id: 'app_sapling_2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 24, row: 11, solid: false, glowColor: 0x9ef0e6, glowRadius: 34 },
            { id: 'app_grass_1', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 6, row: 6 },
            { id: 'app_grass_2', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 7, row: 12 },
            { id: 'app_grass_3', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 12, row: 7 },
            { id: 'app_grass_4', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 15, row: 12 },
            { id: 'app_grass_5', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 20, row: 6 },
            { id: 'app_grass_6', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 21, row: 13 }
        ],
        destructibles: [
            {
                id: 'approach_vine_barricade',
                kind: 'barricade',
                col: 10,
                row: 9,
                intactFrame: V3_HUB_STATION_FRAME.BARRICADE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 10,
                blocksPassage: true,
                setsFlagOnBreak: 'approach_barricade_broken'
            },
            {
                id: 'approach_crate_1',
                kind: 'crate',
                col: 7,
                row: 7,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 8
            },
            {
                id: 'approach_canister_1',
                kind: 'canister',
                col: 13,
                row: 12,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 10,
                dropsHealthMote: true
            }
        ],
        interactables: [
            {
                id: 'approach_sparky_cradle',
                kind: 'sparky_cradle',
                col: 14,
                row: 9,
                promptLabel: 'Reconnect Sparky'
            },
            {
                id: 'approach_to_haven_portal',
                kind: 'zone_portal',
                col: 25,
                row: 9,
                promptLabel: 'Enter Hollow Haven',
                targetZoneId: 'hollow_haven',
                targetCol: 15,
                targetRow: 17
            }
        ],
        enemies: [
            {
                id: 'approach_lunger_1',
                encounterId: 'approach_causeway',
                archetype: 'soot_lunger',
                col: 19,
                row: 8,
                patrolWaypoints: [
                    { col: 19, row: 8 },
                    { col: 18, row: 10 }
                ]
            },
            {
                id: 'approach_lunger_2',
                encounterId: 'approach_causeway',
                archetype: 'soot_lunger',
                col: 21,
                row: 10,
                patrolWaypoints: [
                    { col: 21, row: 10 },
                    { col: 20, row: 7 }
                ]
            }
        ],
        regions: [
            { id: 'terrace', name: 'WEST RUIN TERRACE', minCol: 2, maxCol: 9, minRow: 3, maxRow: 15 },
            { id: 'causeway', name: 'OVERGROWN CAUSEWAY', minCol: 11, maxCol: 22, minRow: 3, maxRow: 15 },
            { id: 'sanctuary_gate', name: 'SANCTUARY GATE', minCol: 23, maxCol: 26, minRow: 3, maxRow: 15 }
        ]
    };
}

export const AWAKENING_APPROACH_ZONE: ZoneDefinition = buildAwakeningApproachZone();
