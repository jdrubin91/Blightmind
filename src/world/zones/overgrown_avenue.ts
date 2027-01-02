import { GameConfig } from '../../config/GameConfig';
import { V3_AVENUE_PROP_FRAME, V3_PROP_FRAME, V3_TILE, ZoneDefinition } from '../ZoneTypes';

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
 * OVERGROWN AVENUE (56x34 tiles @ 32px = 1792x1088px) — Zone 1 Divided Boulevard
 *
 * 1. Southern Entry & Sanctuary Shortcut Wing (cols 2..14, rows 24..32)
 *    - Entry from Hollow Courtyard's North Avenue Archway + Old Engineer Relay Terminal
 *    - Locked `avenue_haven_gate` opened from the north plaza side via `avenue_shortcut_lever` (10, 21)
 * 2. Divided Four-Lane Highway (cols 15..39, rows 11..30)
 *    - 3 rusted sedans, Jersey Barriers, Shattered Bus-Stop Kiosk, & 2 cover skirmishes
 * 3. Central Plaza & Heart-Beacon Outpost (cols 11..21, rows 4..10)
 *    - Ignitable forward Heart-Beacon checkpoint & fast-travel anchor (`avenue_heart_beacon`)
 * 4. East Boulevard Relic Vault (cols 41..52, rows 17..29)
 *    - Guarded side-courtyard holding Split-Shaft Loom Relic Chest & Conduit Pylon
 * 5. Northern Metro Concourse & Subway Sump Descent (cols 37..53, rows 3..14)
 *    - Elite Ash-Brute & Soot-Lunger guarding the sunken Subway Sump Artery #1 stairwell
 */
export function buildOvergrownAvenueZone(): ZoneDefinition {
    const WIDTH = 56;
    const HEIGHT = 34;

    const ground = makeGrid(WIDTH, HEIGHT, V3_TILE.MOSS_GRASS);
    const decals = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);
    const walls = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);
    const details = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);

    // ─── 1. Ground & Road Layout ───────────────────────────────────────────
    // Area 1: Southern Entry & Shortcut Wing (cobbles & mossy approach)
    fillRect(ground, 2, 24, 14, 32, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 7, 26, 14, 32, V3_TILE.COBBLE_CLEAN);
    fillRect(ground, 3, 25, 5, 30, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 4, 28, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 8, 28, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 12, 31, V3_TILE.DECAL_LEAVES);

    // West Boulevard Sidewalk connecting Central Plaza -> Shortcut Lever (cols 3..14, rows 10..22)
    fillRect(ground, 3, 10, 14, 22, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 8, 11, 13, 22, V3_TILE.DIRT_PATH);
    setTile(decals, 10, 21, V3_TILE.DECAL_CRACKS);
    setTile(decals, 6, 16, V3_TILE.DECAL_LEAVES);

    // Area 2: Divided Four-Lane Highway (cols 15..39, rows 11..32)
    fillRect(ground, 15, 11, 39, 32, V3_TILE.ASPHALT_CLEAN);
    // Median grass/curb strip down center (cols 26..27)
    fillRect(ground, 26, 17, 27, 23, V3_TILE.MOSS_GRASS);
    fillRect(ground, 26, 28, 27, 31, V3_TILE.MOSS_GRASS);
    // Continuous vertical road centerlines (westbound col 20, eastbound col 33)
    for (let r = 12; r <= 30; r++) {
        setTile(ground, 20, r, V3_TILE.ASPHALT_CRACK);
        setTile(ground, 33, r, V3_TILE.ASPHALT_CRACK);
    }
    // Asphalt puddles, cracks & curb borders
    setTile(ground, 17, 22, V3_TILE.PUDDLE);
    setTile(ground, 30, 18, V3_TILE.PUDDLE);
    setTile(ground, 36, 29, V3_TILE.PUDDLE);
    const highwayCracks: Array<[number, number]> = [
        [18, 28], [23, 23], [29, 25], [35, 20], [21, 16], [31, 14], [37, 23]
    ];
    for (const [c, r] of highwayCracks) {
        setTile(decals, c, r, V3_TILE.DECAL_CRACKS);
    }
    setTile(decals, 25, 19, V3_TILE.RUBBLE_DECAL);
    setTile(decals, 32, 29, V3_TILE.DECAL_LEAVES);
    setTile(decals, 38, 15, V3_TILE.DECAL_BLIGHT_VEIN);

    // Area 3: Central Plaza & Heart-Beacon Outpost (cols 11..21, rows 3..10)
    fillRect(ground, 11, 3, 21, 10, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 13, 5, 19, 9, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 16, 7, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 14, 6, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 18, 6, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 14, 8, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 18, 8, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(details, 15, 10, V3_TILE.STAIRS_STONE);
    setTile(details, 16, 10, V3_TILE.STAIRS_STONE);
    setTile(details, 17, 10, V3_TILE.STAIRS_STONE);

    // Area 4: East Boulevard Relic Vault (cols 41..53, rows 17..31)
    fillRect(ground, 41, 17, 53, 31, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 43, 19, 51, 28, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 49, 23, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 47, 21, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 45, 27, V3_TILE.DECAL_CRACKS);
    setTile(decals, 51, 20, V3_TILE.DECAL_LEAVES);

    // Area 5: Northern Metro Concourse & Subway Sump Descent (cols 37..53, rows 3..14)
    fillRect(ground, 37, 3, 53, 14, V3_TILE.COBBLE_CLEAN);
    // North Viaduct Approach (cols 27..31, rows 3..10) leading to Sunken Rail Yard Archway
    fillRect(ground, 27, 3, 31, 10, V3_TILE.ASPHALT_CLEAN);
    fillRect(ground, 28, 4, 30, 5, V3_TILE.COBBLE_CLEAN);
    setTile(decals, 29, 5, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 28, 7, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 30, 7, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(details, 28, 3, V3_TILE.ARCH_TOP_L);
    setTile(details, 29, 3, V3_TILE.ARCH_TOP_M);
    setTile(details, 30, 3, V3_TILE.ARCH_TOP_R);
    setTile(details, 28, 4, V3_TILE.STAIRS_STONE);
    setTile(details, 29, 4, V3_TILE.STAIRS_STONE);
    setTile(details, 30, 4, V3_TILE.STAIRS_STONE);
    const metroBlight: Array<[number, number]> = [
        [44, 5], [45, 5], [46, 5], [47, 5], [48, 5],
        [43, 6], [44, 6], [45, 6], [46, 6], [47, 6], [48, 6], [49, 6],
        [44, 7], [45, 7], [46, 7], [47, 7], [48, 7],
        [45, 8], [46, 8], [47, 8]
    ];
    for (const [c, r] of metroBlight) {
        setTile(ground, c, r, V3_TILE.BLIGHT_FLOOR);
    }
    const metroVeins: Array<[number, number]> = [
        [42, 6], [50, 6], [43, 8], [49, 8], [45, 9], [47, 9], [41, 10]
    ];
    for (const [c, r] of metroVeins) {
        setTile(decals, c, r, V3_TILE.DECAL_BLIGHT_VEIN);
    }
    setTile(details, 37, 10, V3_TILE.STAIRS_STONE);
    setTile(details, 37, 11, V3_TILE.STAIRS_STONE);
    setTile(details, 37, 12, V3_TILE.STAIRS_STONE);

    // ─── 2. Perimeter & Architectural Walls ───────────────────────────────
    for (let c = 0; c < WIDTH; c++) {
        setTile(walls, c, 0, V3_TILE.WALL_TOP);
        setTile(walls, c, 1, V3_TILE.WALL_TOP);
        if (c >= 28 && c <= 30) {
            setTile(walls, c, 2, V3_TILE.VOID_DARK);
        } else {
            setTile(walls, c, 2, c % 3 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
        }
        setTile(walls, c, HEIGHT - 1, V3_TILE.WALL_TOP);
    }
    for (let r = 2; r < HEIGHT - 1; r++) {
        setTile(walls, 0, r, V3_TILE.WALL_TOP);
        setTile(walls, 1, r, V3_TILE.WALL_TOP);
        setTile(walls, WIDTH - 2, r, V3_TILE.WALL_TOP);
        setTile(walls, WIDTH - 1, r, V3_TILE.WALL_TOP);
    }

    // Sanctuary Shortcut Wing vertical divider (col 6, rows 24..32)
    for (let r = 24; r <= 32; r++) {
        setTile(walls, 6, r, r === 32 ? V3_TILE.WALL_FRONT : V3_TILE.WALL_TOP);
    }
    // North barrier above Southern Entry (rows 23..24, cols 7..14) + Shortcut Gate anchor at col 2, row 24
    setTile(walls, 2, 24, V3_TILE.WALL_TOP);
    for (let c = 7; c <= 14; c++) {
        setTile(walls, c, 23, V3_TILE.WALL_TOP);
        setTile(walls, c, 24, c % 2 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
    }

    // Central Plaza east framing wall (col 22, rows 3..8) & NW wall filler (cols 2..10, rows 3..8)
    for (let r = 3; r <= 8; r++) {
        setTile(walls, 22, r, r === 8 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_TOP);
    }
    for (let c = 2; c <= 10; c++) {
        setTile(walls, c, 3, V3_TILE.WALL_TOP);
        setTile(walls, c, 4, V3_TILE.WALL_FRONT_MOSS);
    }

    // Highway Median Barriers (iron fence + curb segments with clean crossing gaps!)
    for (let r = 18; r <= 22; r++) {
        setTile(walls, 26, r, V3_TILE.FENCE_IRON);
    }
    for (let r = 28; r <= 30; r++) {
        setTile(walls, 26, r, V3_TILE.WALL_CURB_N);
    }

    // East Relic Vault perimeter walls (col 40, opening at rows 21..24; north divider rows 15..16 cols 40..53)
    for (let c = 40; c <= 53; c++) {
        setTile(walls, c, 15, V3_TILE.WALL_TOP);
        setTile(walls, c, 16, c % 2 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
    }
    for (let r = 17; r <= 20; r++) {
        setTile(walls, 40, r, r === 20 ? V3_TILE.WALL_FRONT : V3_TILE.WALL_TOP);
    }
    for (let r = 25; r <= 32; r++) {
        setTile(walls, 40, r, r === 32 ? V3_TILE.WALL_FRONT : V3_TILE.WALL_TOP);
    }

    // Northern Metro Concourse west framing wall (col 36, rows 3..7)
    for (let r = 3; r <= 7; r++) {
        setTile(walls, 36, r, r === 7 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_TOP);
    }

    // Decorative Ruined Highway Pillars for sightline cover
    const pillars: Array<[number, number]> = [
        [15, 25],
        [37, 19],
        [40, 8],
        [51, 8]
    ];
    for (const [pc, pr] of pillars) {
        setTile(walls, pc, pr, V3_TILE.PILLAR_TOP);
        setTile(walls, pc, pr + 1, V3_TILE.PILLAR_BASE);
    }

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
        id: 'overgrown_avenue',
        name: 'OVERGROWN AVENUE',
        subtitle: 'Zone 1 — Divided Boulevard',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 7, row: 30 },
        musicSlot: 'overworld',
        ground,
        decals,
        walls,
        details,
        gates: [
            {
                id: 'avenue_haven_gate',
                tiles: [
                    { col: 3, row: 24 },
                    { col: 4, row: 24 },
                    { col: 5, row: 24 }
                ],
                closedTileIndex: V3_TILE.GATE_CLOSED,
                openTileIndex: V3_TILE.GATE_OPEN
            }
        ],
        cars: [
            { id: 'avenue_car_south', col: 18, row: 25, flipX: false },
            { id: 'avenue_car_mid_e', col: 31, row: 22, flipX: true },
            { id: 'avenue_car_north_w', col: 22, row: 14, flipX: false }
        ],
        props: [
            // V3-ART-09a Boulevard Props: Jersey Barriers, Bus-Stop Kiosk, Conduit Pylons & Signposts!
            { id: 'ave_sign_entry', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.STREET_SIGNPOST, col: 9, row: 29, solid: true },
            { id: 'ave_sign_metro', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.STREET_SIGNPOST, col: 42, row: 11, solid: true },
            { id: 'ave_jersey_1', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.JERSEY_BARRIER, col: 17, row: 19, solid: true },
            { id: 'ave_jersey_2', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.JERSEY_BARRIER, col: 29, row: 27, solid: true },
            { id: 'ave_jersey_3', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.JERSEY_BARRIER, col: 34, row: 15, solid: true },
            { id: 'ave_bus_kiosk', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.BUS_KIOSK, col: 37, row: 25, solid: true },
            { id: 'ave_pylon_plaza', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.CONDUIT_PYLON, col: 13, row: 5, solid: true, glowColor: 0x9ef0e6, glowRadius: 56 },
            { id: 'ave_pylon_vault', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.CONDUIT_PYLON, col: 49, row: 20, solid: true, glowColor: 0x9ef0e6, glowRadius: 56 },
            { id: 'ave_pylon_metro_w', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.CONDUIT_PYLON, col: 42, row: 6, solid: true, glowColor: 0x9ef0e6, glowRadius: 52 },
            { id: 'ave_pylon_metro_e', sheet: 'avenue_props', frame: V3_AVENUE_PROP_FRAME.CONDUIT_PYLON, col: 50, row: 6, solid: true, glowColor: 0x9ef0e6, glowRadius: 52 },

            // Warm Streetlamps along the Avenue
            { id: 'ave_lamp_entry', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 13, row: 26, solid: true, glowColor: 0xffd27d, glowRadius: 72 },
            { id: 'ave_lamp_plaza_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 19, row: 5, solid: true, glowColor: 0xffd27d, glowRadius: 72 },
            { id: 'ave_lamp_highway_w', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 15, row: 14, solid: true, glowColor: 0xffd27d, glowRadius: 64 },
            { id: 'ave_lamp_highway_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 38, row: 13, solid: true, glowColor: 0xffd27d, glowRadius: 64 },
            { id: 'ave_lamp_vault', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 43, row: 19, solid: true, glowColor: 0xffd27d, glowRadius: 68 },

            // Reactive Swaying Grass Tufts & Saplings
            { id: 'ave_sapling_1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 4, row: 26, solid: false, glowColor: 0x9ef0e6, glowRadius: 34 },
            { id: 'ave_sapling_2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 12, row: 8, solid: false, glowColor: 0x9ef0e6, glowRadius: 36 },
            { id: 'ave_grass_1', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 8, row: 26 },
            { id: 'ave_grass_2', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 12, row: 18 },
            { id: 'ave_grass_3', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 27, row: 19 },
            { id: 'ave_grass_4', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 27, row: 29 },
            { id: 'ave_grass_5', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 45, row: 28 },
            { id: 'ave_grass_6', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 51, row: 27 },
            { id: 'ave_grass_7', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 39, row: 5 }
        ],
        destructibles: [
            {
                id: 'avenue_crate_south',
                kind: 'crate',
                col: 16,
                row: 28,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 12
            },
            {
                id: 'avenue_canister_mid',
                kind: 'canister',
                col: 28,
                row: 19,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'avenue_crate_east',
                kind: 'crate',
                col: 36,
                row: 17,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 12
            },
            {
                id: 'avenue_canister_north',
                kind: 'canister',
                col: 21,
                row: 12,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 14,
                dropsHealthMote: true
            },
            {
                id: 'avenue_crate_vault',
                kind: 'crate',
                col: 43,
                row: 27,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 15
            }
        ],
        interactables: [
            {
                id: 'avenue_to_courtyard_portal',
                kind: 'zone_portal',
                col: 7,
                row: 32,
                promptLabel: 'Return to Hollow Courtyard',
                targetZoneId: 'hollow_courtyard',
                targetCol: 31,
                targetRow: 5
            },
            {
                id: 'avenue_relay_terminal',
                kind: 'lore_terminal',
                col: 11,
                row: 29,
                promptLabel: 'Read Boulevard Relay #09',
                dialogueSpeaker: 'OLD ENGINEER RELAY #09',
                dialoguePages: [
                    'OVERGROWN AVENUE LOG — The four-lane boulevard leads north to the sunken Subway Sump, where Blight Artery #1 pulses beneath the metro concourse.',
                    'Use the rusted sedans and Jersey barriers for cover against Spore-Lobbers. Fight north-west to ignite the Boulevard Heart-Beacon Outpost and link Fast Travel back to Hollow Haven!',
                    'Tip: Pull the Avenue Shortcut Lever along the west terrace to unseal the brass Shortcut Gate directly into the Sanctuary Warp Wing.'
                ]
            },
            {
                id: 'avenue_shortcut_lever',
                kind: 'shortcut_lever',
                col: 10,
                row: 21,
                promptLabel: 'Pull Avenue Shortcut Lever',
                targetGateId: 'avenue_haven_gate'
            },
            {
                id: 'avenue_to_haven_portal',
                kind: 'zone_portal',
                col: 4,
                row: 28,
                promptLabel: 'Fast-Link to Hollow Haven',
                targetZoneId: 'hollow_haven',
                targetCol: 24,
                targetRow: 11
            },
            {
                id: 'avenue_heart_beacon',
                kind: 'heart_beacon',
                col: 16,
                row: 7,
                flagKey: 'avenue_beacon_lit',
                promptLabel: 'Ignite / Rest at Heart-Beacon'
            },
            {
                id: 'avenue_relic_chest',
                kind: 'relic_chest',
                col: 49,
                row: 23,
                promptLabel: 'Open Boulevard Relic Chest',
                relicId: 'split_shaft',
                relicName: 'Split-Shaft Loom',
                relicDescription: 'Every full-draw release weaves 2 flanking micro-needle shafts (45% dmg each, ±10° spread).',
                threadsReward: 35
            },
            {
                id: 'avenue_subway_entrance',
                kind: 'subway_entrance',
                col: 46,
                row: 6,
                promptLabel: 'Descend into Subway Sump',
                targetZoneId: 'subway_sump',
                targetCol: 5,
                targetRow: 30,
                dialogueSpeaker: 'SUBWAY SUMP — ARTERY #1',
                dialoguePages: [
                    'Warm violet spore-breath rises from the flooded metro stairwell as you descend into Blight Artery #1.'
                ]
            },
            {
                id: 'avenue_to_railyard_portal',
                kind: 'zone_portal',
                col: 29,
                row: 4,
                promptLabel: 'Cross North Viaduct → Sunken Rail Yard',
                targetZoneId: 'sunken_railyard',
                targetCol: 5,
                targetRow: 30,
                requiresFlag: 'artery_1_severed',
                lockedToast: 'Sever Blight Artery #1 beneath Subway Sump first to unseal the North Viaduct Archway.'
            }
        ],
        enemies: [
            // Encounter 1: South Ambush (2 Soot-Lungers + 1 Spore-Lobber)
            {
                id: 'avenue_south_lunger_1',
                encounterId: 'avenue_south_ambush',
                archetype: 'soot_lunger',
                col: 22,
                row: 27,
                patrolWaypoints: [
                    { col: 22, row: 27 },
                    { col: 24, row: 29 }
                ]
            },
            {
                id: 'avenue_south_lunger_2',
                encounterId: 'avenue_south_ambush',
                archetype: 'soot_lunger',
                col: 25,
                row: 24,
                patrolWaypoints: [
                    { col: 25, row: 24 },
                    { col: 24, row: 26 }
                ]
            },
            {
                id: 'avenue_south_lobber_1',
                encounterId: 'avenue_south_ambush',
                archetype: 'spore_lobber',
                col: 32,
                row: 26,
                patrolWaypoints: [
                    { col: 32, row: 26 },
                    { col: 34, row: 28 }
                ]
            },

            // Encounter 2: Median Crossfire (2 Soot-Lungers + 2 Spore-Lobbers)
            {
                id: 'avenue_mid_lunger_1',
                encounterId: 'avenue_median_crossfire',
                archetype: 'soot_lunger',
                col: 19,
                row: 16,
                patrolWaypoints: [
                    { col: 19, row: 16 },
                    { col: 18, row: 14 }
                ]
            },
            {
                id: 'avenue_mid_lunger_2',
                encounterId: 'avenue_median_crossfire',
                archetype: 'soot_lunger',
                col: 29,
                row: 15,
                patrolWaypoints: [
                    { col: 29, row: 15 },
                    { col: 31, row: 16 }
                ]
            },
            {
                id: 'avenue_mid_lobber_1',
                encounterId: 'avenue_median_crossfire',
                archetype: 'spore_lobber',
                col: 24,
                row: 12,
                patrolWaypoints: [
                    { col: 24, row: 12 },
                    { col: 22, row: 11 }
                ]
            },
            {
                id: 'avenue_mid_lobber_2',
                encounterId: 'avenue_median_crossfire',
                archetype: 'spore_lobber',
                col: 34,
                row: 13,
                patrolWaypoints: [
                    { col: 34, row: 13 },
                    { col: 35, row: 11 }
                ]
            },

            // Encounter 3: East Boulevard Relic Vault (1 Soot-Lunger + 1 Spore-Lobber)
            {
                id: 'avenue_vault_lunger',
                encounterId: 'avenue_vault_guard',
                archetype: 'soot_lunger',
                col: 44,
                row: 22,
                patrolWaypoints: [
                    { col: 44, row: 22 },
                    { col: 46, row: 20 }
                ]
            },
            {
                id: 'avenue_vault_lobber',
                encounterId: 'avenue_vault_guard',
                archetype: 'spore_lobber',
                col: 48,
                row: 26,
                patrolWaypoints: [
                    { col: 48, row: 26 },
                    { col: 46, row: 27 }
                ]
            },

            // Encounter 4: Northern Metro Concourse Guard (1 Ash-Brute + 1 Soot-Lunger)
            {
                id: 'avenue_metro_brute',
                encounterId: 'avenue_metro_guard',
                archetype: 'ash_brute',
                col: 44,
                row: 9,
                patrolWaypoints: [
                    { col: 44, row: 9 },
                    { col: 47, row: 9 }
                ]
            },
            {
                id: 'avenue_metro_lunger',
                encounterId: 'avenue_metro_guard',
                archetype: 'soot_lunger',
                col: 48,
                row: 11,
                patrolWaypoints: [
                    { col: 48, row: 11 },
                    { col: 45, row: 12 }
                ]
            }
        ],
        regions: [
            { id: 'avenue_entry', name: 'SOUTHERN BOULEVARD ENTRY', minCol: 2, maxCol: 14, minRow: 24, maxRow: 32 },
            { id: 'divided_highway', name: 'DIVIDED FOUR-LANE HIGHWAY', minCol: 15, maxCol: 39, minRow: 11, maxRow: 32 },
            { id: 'beacon_plaza', name: 'HEART-BEACON OUTPOST', minCol: 11, maxCol: 21, minRow: 3, maxRow: 10 },
            { id: 'relic_vault', name: 'EAST BOULEVARD RELIC VAULT', minCol: 41, maxCol: 53, minRow: 17, maxRow: 31 },
            { id: 'metro_concourse', name: 'NORTHERN METRO CONCOURSE', minCol: 37, maxCol: 53, minRow: 3, maxRow: 14 }
        ]
    };
}

export const OVERGROWN_AVENUE_ZONE: ZoneDefinition = buildOvergrownAvenueZone();
