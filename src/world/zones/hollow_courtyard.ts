import { GameConfig } from '../../config/GameConfig';
import { V3_PROP_FRAME, V3_TILE, ZoneDefinition } from '../ZoneTypes';

const WIDTH = 40;
const HEIGHT = 30;

function makeGrid(fill: number): number[][] {
    return Array.from({ length: HEIGHT }, () => Array.from({ length: WIDTH }, () => fill));
}

function fillRect(grid: number[][], c0: number, r0: number, c1: number, r1: number, tile: number): void {
    for (let r = Math.max(0, r0); r <= Math.min(HEIGHT - 1, r1); r++) {
        for (let c = Math.max(0, c0); c <= Math.min(WIDTH - 1, c1); c++) {
            grid[r][c] = tile;
        }
    }
}

function setTile(grid: number[][], col: number, row: number, tile: number): void {
    if (row >= 0 && row < HEIGHT && col >= 0 && col < WIDTH) {
        grid[row][col] = tile;
    }
}

function buildHollowCourtyard(): ZoneDefinition {
    const ground = makeGrid(V3_TILE.COBBLE_MOSS);
    const decals = makeGrid(V3_TILE.EMPTY);
    const walls = makeGrid(V3_TILE.EMPTY);
    const details = makeGrid(V3_TILE.EMPTY);

    // ─── 1. Ground Surfaces ────────────────────────────────────────────────
    // Area 1: Hollow Haven Alcove (SW: cols 2..15, rows 17..27)
    fillRect(ground, 2, 17, 15, 27, V3_TILE.MOSS_GRASS);
    fillRect(ground, 3, 18, 14, 26, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 5, 19, 12, 25, V3_TILE.COBBLE_CLEAN);
    // Walk path east toward Overgrown Plaza
    fillRect(ground, 13, 20, 19, 24, V3_TILE.COBBLE_CLEAN);
    fillRect(ground, 15, 21, 18, 23, V3_TILE.COBBLE_MOSS);
    // Single centered Sanctuary Mosaic directly beneath the Heart-Stone (7, 22), framed by White-Root blooms
    setTile(decals, 7, 22, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 6, 21, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 8, 21, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 6, 23, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 8, 23, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 4, 25, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 11, 26, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 13, 19, V3_TILE.DECAL_LEAVES);

    // Area 2: The Overgrown Plaza (CE: cols 18..37, rows 12..27)
    fillRect(ground, 18, 12, 37, 27, V3_TILE.MOSS_GRASS);
    fillRect(ground, 19, 14, 36, 26, V3_TILE.ASPHALT_CLEAN);
    // Single continuous vertical road centerline stripe (ASPHALT_CRACK) down col 28
    for (let r = 14; r <= 25; r++) {
        setTile(ground, 28, r, V3_TILE.ASPHALT_CRACK);
    }
    // Weathered asphalt crack decals, puddles, curbs, and mossy edges
    const asphaltCrackDecals: Array<[number, number]> = [
        [20, 16], [22, 19], [25, 22], [27, 24], [30, 16], [31, 20], [33, 22], [35, 15], [24, 25]
    ];
    for (const [c, r] of asphaltCrackDecals) {
        setTile(decals, c, r, V3_TILE.DECAL_CRACKS);
    }
    setTile(ground, 21, 17, V3_TILE.PUDDLE);
    setTile(ground, 32, 22, V3_TILE.PUDDLE);
    setTile(ground, 29, 25, V3_TILE.PUDDLE);
    // Stone curb borders along south edge of asphalt
    for (let c = 19; c <= 36; c++) {
        setTile(decals, c, 26, V3_TILE.CURB_EDGE_S);
    }
    // Dirt path & blight veins creeping near northern steps
    fillRect(ground, 21, 10, 24, 13, V3_TILE.DIRT_PATH);
    setTile(decals, 20, 22, V3_TILE.DECAL_LEAVES);
    setTile(decals, 27, 20, V3_TILE.DECAL_CRACKS);
    setTile(decals, 33, 16, V3_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 35, 14, V3_TILE.DECAL_BLIGHT_VEIN);
    setTile(decals, 29, 24, V3_TILE.RUBBLE_DECAL);

    // Area 3: The Collapsed Cloister (NW: cols 2..20, rows 2..14)
    fillRect(ground, 2, 2, 20, 14, V3_TILE.COBBLE_MOSS);
    fillRect(ground, 4, 4, 18, 13, V3_TILE.COBBLE_CLEAN);
    // Organic, irregular Blight corruption silhouette around the Ash-Brute's patrol ground
    const cloisterBlightTiles: Array<[number, number]> = [
        [10, 7], [11, 7],
        [9, 8], [10, 8], [11, 8], [12, 8],
        [9, 9], [10, 9], [11, 9], [12, 9], [13, 9],
        [10, 10], [11, 10], [12, 10],
        [11, 11],
        [15, 6], [16, 7], [15, 7]
    ];
    for (const [c, r] of cloisterBlightTiles) {
        setTile(ground, c, r, V3_TILE.BLIGHT_FLOOR);
    }
    // Creeping Blight Vein decals softening the irregular edges
    const cloisterBlightVeins: Array<[number, number]> = [
        [9, 7], [12, 7], [8, 9], [13, 8], [13, 10], [9, 10], [10, 11], [12, 11], [14, 7], [16, 8]
    ];
    for (const [c, r] of cloisterBlightVeins) {
        setTile(decals, c, r, V3_TILE.DECAL_BLIGHT_VEIN);
    }
    setTile(decals, 7, 11, V3_TILE.DECAL_CRACKS);
    setTile(decals, 17, 12, V3_TILE.RUBBLE_DECAL);
    setTile(decals, 6, 5, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 4, 7, V3_TILE.DECAL_LEAVES);
    // Cloister stairs leading east to Plaza breach
    setTile(details, 21, 10, V3_TILE.STAIRS_STONE);
    setTile(details, 21, 11, V3_TILE.STAIRS_STONE);

    // Area 4: North Avenue Archway (NE: cols 23..37, rows 2..10)
    fillRect(ground, 23, 2, 37, 10, V3_TILE.MOSS_GRASS);
    fillRect(ground, 29, 3, 33, 13, V3_TILE.COBBLE_CLEAN);
    fillRect(ground, 27, 4, 35, 8, V3_TILE.COBBLE_MOSS);
    setTile(details, 30, 8, V3_TILE.STAIRS_STONE);
    setTile(details, 31, 8, V3_TILE.STAIRS_STONE);
    setTile(details, 32, 8, V3_TILE.STAIRS_STONE);
    setTile(decals, 28, 6, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 34, 6, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 31, 5, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 26, 7, V3_TILE.DECAL_LEAVES);
    setTile(decals, 35, 7, V3_TILE.DECAL_LEAVES);

    // ─── 2. Perimeter & Architectural Walls ───────────────────────────────
    // Outer north wall (row 0 = top, row 1 = front)
    fillRect(walls, 0, 0, WIDTH - 1, 0, V3_TILE.WALL_TOP);
    for (let c = 0; c < WIDTH; c++) {
        setTile(walls, c, 1, c % 3 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
    }
    // Outer south wall
    fillRect(walls, 0, HEIGHT - 2, WIDTH - 1, HEIGHT - 2, V3_TILE.WALL_TOP);
    fillRect(walls, 0, HEIGHT - 1, WIDTH - 1, HEIGHT - 1, V3_TILE.WALL_FRONT);
    // Outer west & east walls
    fillRect(walls, 0, 0, 1, HEIGHT - 1, V3_TILE.WALL_TOP);
    fillRect(walls, WIDTH - 2, 0, WIDTH - 1, HEIGHT - 1, V3_TILE.WALL_TOP);

    // North Avenue Archway recess at cols 30..32 (visual archway header on row 2, solid top row 0..1 keeps bounds airtight)
    setTile(walls, 30, 1, V3_TILE.VOID_DARK);
    setTile(walls, 31, 1, V3_TILE.VOID_DARK);
    setTile(walls, 32, 1, V3_TILE.VOID_DARK);
    setTile(details, 30, 2, V3_TILE.ARCH_TOP_L);
    setTile(details, 31, 2, V3_TILE.ARCH_TOP_M);
    setTile(details, 32, 2, V3_TILE.ARCH_TOP_R);

    // Wall A: Separating Hollow Haven (SW) and Collapsed Cloister (NW) along rows 15..16, cols 2..17
    for (let c = 2; c <= 17; c++) {
        if (c >= 7 && c <= 9) continue; // Shortcut Gate aperture
        setTile(walls, c, 15, V3_TILE.WALL_TOP);
        setTile(walls, c, 16, c % 2 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
    }
    // Archway lintel over shortcut gate
    setTile(details, 7, 15, V3_TILE.ARCH_TOP_L);
    setTile(details, 8, 15, V3_TILE.ARCH_TOP_M);
    setTile(details, 9, 15, V3_TILE.ARCH_TOP_R);
    // Ground beneath gate tiles
    fillRect(ground, 7, 15, 9, 17, V3_TILE.COBBLE_CLEAN);

    // Wall B: Separating Hollow Haven (SW) and Overgrown Plaza (CE) along cols 16..17
    // Leaves a generous 5-tile wide avenue opening at rows 20..24!
    for (let r = 17; r <= 19; r++) {
        setTile(walls, 16, r, r === 19 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_TOP);
        setTile(walls, 17, r, r === 19 ? V3_TILE.WALL_FRONT : V3_TILE.WALL_TOP);
    }
    for (let r = 25; r <= 27; r++) {
        setTile(walls, 16, r, V3_TILE.WALL_TOP);
        setTile(walls, 17, r, V3_TILE.WALL_TOP);
    }

    // Wall C: Separating Collapsed Cloister (NW) from Plaza / NE along col 21
    // Leaves a generous 4-tile wide Cloister breach at rows 9..12!
    for (let r = 2; r <= 8; r++) {
        setTile(walls, 21, r, r >= 5 && r <= 7 ? V3_TILE.FENCE_IRON : V3_TILE.WALL_TOP);
    }
    for (let r = 13; r <= 16; r++) {
        setTile(walls, 21, r, r === 16 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_TOP);
    }
    // Bridge wall connecting col 17 to col 21 at rows 15..16 (solid masonry block)
    for (let c = 18; c <= 20; c++) {
        setTile(walls, c, 15, V3_TILE.WALL_TOP);
        setTile(walls, c, 16, V3_TILE.WALL_FRONT);
    }

    // Wall D: Framing the North Avenue Archway approach (row 10..11, cols 25..28 and 34..37)
    // Leaves a wide 3-tile landing into the Cloister Breach (cols 22..24) and 5-tile central avenue (cols 29..33)!
    for (let c = 25; c <= 28; c++) {
        setTile(walls, c, 10, V3_TILE.WALL_TOP);
        setTile(walls, c, 11, c % 2 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
    }
    for (let c = 34; c <= 37; c++) {
        setTile(walls, c, 10, V3_TILE.WALL_TOP);
        setTile(walls, c, 11, V3_TILE.WALL_FRONT_MOSS);
    }

    // Ruined Concrete Cover Pillars inside Plaza & Cloister
    // Plaza Pillar 1 (26, 17..18) — central cover & breaks sightline from Hollow Haven
    setTile(walls, 26, 17, V3_TILE.PILLAR_TOP);
    setTile(walls, 26, 18, V3_TILE.PILLAR_BASE);
    // Plaza Pillar 2 (34, 23..24)
    setTile(walls, 34, 23, V3_TILE.PILLAR_TOP);
    setTile(walls, 34, 24, V3_TILE.PILLAR_BASE);
    // Cloister Pillar (13, 6..7)
    setTile(walls, 13, 6, V3_TILE.PILLAR_TOP);
    setTile(walls, 13, 7, V3_TILE.PILLAR_BASE);

    // ─── 3. Automatic South Drop Shadows Beneath Wall Faces ────────────────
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
        id: 'hollow_courtyard',
        name: 'HOLLOW COURTYARD',
        subtitle: 'Outskirts of Hollow Haven',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 7, row: 24 },
        ground,
        decals,
        walls,
        details,
        gates: [
            {
                id: 'cloister_gate',
                tiles: [
                    { col: 7, row: 16 },
                    { col: 8, row: 16 },
                    { col: 9, row: 16 }
                ],
                closedTileIndex: V3_TILE.GATE_CLOSED,
                openTileIndex: V3_TILE.GATE_OPEN
            }
        ],
        cars: [
            { id: 'plaza_car_west', col: 23, row: 21, flipX: false },
            { id: 'plaza_car_east', col: 31, row: 17, flipX: true }
        ],
        props: [
            // Hollow Haven Alcove atmospheric props
            { id: 'lamp_haven_w', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 5, row: 20, solid: true, glowColor: 0xffd27d, glowRadius: 72 },
            { id: 'lamp_haven_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 10, row: 20, solid: true, glowColor: 0xffd27d, glowRadius: 72 },
            { id: 'lamp_passage_n', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 15, row: 20, solid: true, glowColor: 0xffd27d, glowRadius: 64 },
            { id: 'lamp_passage_s', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 15, row: 24, solid: true, glowColor: 0xffd27d, glowRadius: 64 },
            { id: 'sapling_haven_1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 4, row: 24, solid: true, glowColor: 0x9ef0e6, glowRadius: 48 },
            { id: 'sapling_haven_2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 11, row: 25, solid: true, glowColor: 0x9ef0e6, glowRadius: 48 },
            { id: 'planter_haven_1', frame: V3_PROP_FRAME.PLANTER_MOSS, col: 4, row: 18, solid: true },
            { id: 'planter_haven_2', frame: V3_PROP_FRAME.PLANTER_MOSS, col: 13, row: 18, solid: true },
            { id: 'bench_haven', frame: V3_PROP_FRAME.BENCH_RUIN, col: 4, row: 22, solid: true },
            { id: 'grass_haven_1', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 3, row: 25 },
            { id: 'grass_haven_2', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 12, row: 24 },
            { id: 'grass_haven_3', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 6, row: 25 },
            { id: 'grass_haven_4', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 14, row: 22 },

            // Overgrown Plaza dressing
            { id: 'lamp_plaza_s', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 21, row: 25, solid: true, glowColor: 0xffc86b, glowRadius: 64 },
            { id: 'planter_plaza', frame: V3_PROP_FRAME.PLANTER_MOSS, col: 36, row: 25, solid: true },
            { id: 'grass_plaza_1', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 19, row: 15 },
            { id: 'grass_plaza_2', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 36, row: 13 },
            { id: 'grass_plaza_3', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 28, row: 26 },
            { id: 'grass_plaza_4', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 20, row: 23 },
            { id: 'grass_plaza_5', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 24, row: 13 },

            // Collapsed Cloister dressing
            { id: 'planter_cloister_1', frame: V3_PROP_FRAME.PLANTER_MOSS, col: 3, row: 4, solid: true },
            { id: 'sapling_cloister', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 6, row: 4, solid: true, glowColor: 0x9ef0e6, glowRadius: 44 },
            { id: 'grass_cloister_1', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 18, row: 4 },
            { id: 'grass_cloister_2', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 4, row: 13 },

            // North Avenue Archway lamps
            { id: 'lamp_arch_w', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 28, row: 5, solid: true, glowColor: 0xffd27d, glowRadius: 76 },
            { id: 'lamp_arch_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 34, row: 5, solid: true, glowColor: 0xffd27d, glowRadius: 76 },
            { id: 'sapling_arch_w', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 27, row: 4, solid: true, glowColor: 0x9ef0e6, glowRadius: 52 },
            { id: 'sapling_arch_e', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 35, row: 4, solid: true, glowColor: 0x9ef0e6, glowRadius: 52 }
        ],
        destructibles: [
            // Overgrown Plaza (4 breakables)
            {
                id: 'plaza_crate_sw',
                kind: 'crate',
                col: 22,
                row: 24,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 8
            },
            {
                id: 'plaza_canister_mid',
                kind: 'canister',
                col: 25,
                row: 19,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 10,
                dropsHealthMote: true
            },
            {
                id: 'plaza_crate_se',
                kind: 'crate',
                col: 30,
                row: 25,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 8
            },
            {
                id: 'plaza_canister_e',
                kind: 'canister',
                col: 35,
                row: 19,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 12,
                dropsHealthMote: true
            },
            // Collapsed Cloister (2 extra breakables)
            {
                id: 'cloister_crate_w',
                kind: 'crate',
                col: 5,
                row: 11,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 10
            },
            {
                id: 'cloister_canister_ne',
                kind: 'canister',
                col: 17,
                row: 5,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 12,
                dropsHealthMote: true
            }
        ],
        interactables: [
            {
                id: 'haven_heart_stone',
                kind: 'heart_stone',
                col: 7,
                row: 22,
                promptLabel: 'Rest at Heart-Stone'
            },
            {
                id: 'haven_lore_terminal',
                kind: 'lore_terminal',
                col: 12,
                row: 20,
                promptLabel: 'Read Engineer Log',
                dialogueSpeaker: 'OLD ENGINEER RELAY #04',
                dialoguePages: [
                    'ENTRY 114 — The Unravelling swallowed the North Avenue before dawn. Hollow Haven holds only because the Heart-Stone still hums beneath these cobbles.',
                    'The brass Cloister Gate to the north jammed shut during the retreat. Circle east through the Overgrown Plaza, clear the Soot-Walkers, and pull the Cloister Lever from the far side.',
                    'Weaver note: Drag back on the screen to pull your bowstring and shoot! On desktop, Right-Click or press Space to roll toward your cursor; on touch, flick the right side of the screen in any direction to roll. Tap or click shrines, chests, and levers directly to use them.'
                ]
            },
            {
                id: 'cloister_relic_chest',
                kind: 'relic_chest',
                col: 5,
                row: 5,
                promptLabel: 'Open Brass Chest',
                relicId: 'thread_siphon',
                relicName: 'Thread Siphon',
                relicDescription: 'Full-draw White-Root hits heal +6 Scarf HP & restore +10 extra Thread Energy.',
                threadsReward: 30
            },
            {
                id: 'cloister_gate_lever',
                kind: 'shortcut_lever',
                col: 8,
                row: 13,
                promptLabel: 'Pull Cloister Lever',
                targetGateId: 'cloister_gate'
            },
            {
                id: 'north_avenue_arch',
                kind: 'zone_archway',
                col: 31,
                row: 4,
                promptLabel: 'Enter Overgrown Avenue',
                requiresFlag: 'cloister_gate_open',
                lockedToast: 'The Avenue Ward holds — pull the Cloister Lever first.',
                targetZoneId: 'overgrown_avenue',
                targetCol: 7,
                targetRow: 30,
                dialogueSpeaker: 'NORTH AVENUE ARCHWAY',
                dialoguePages: [
                    'The White-Root blooms pulse along the stone lintel. With the Cloister Shortcut unsealed, the way north toward the Overgrown Avenue stands open.'
                ]
            },
            {
                id: 'courtyard_to_haven_portal',
                kind: 'zone_portal',
                col: 7,
                row: 26,
                promptLabel: 'Return to Hollow Haven',
                targetZoneId: 'hollow_haven',
                targetCol: 15,
                targetRow: 5
            }
        ],
        enemies: [
            // Encounter 1: Overgrown Plaza (2 Soot-Lungers + 1 Spore-Lobber)
            {
                id: 'plaza_lunger_1',
                encounterId: 'plaza_skirmish',
                archetype: 'soot_lunger',
                col: 26,
                row: 22,
                patrolWaypoints: [
                    { col: 26, row: 22 },
                    { col: 28, row: 24 }
                ]
            },
            {
                id: 'plaza_lunger_2',
                encounterId: 'plaza_skirmish',
                archetype: 'soot_lunger',
                col: 30,
                row: 21,
                patrolWaypoints: [
                    { col: 30, row: 21 },
                    { col: 29, row: 18 }
                ]
            },
            {
                id: 'plaza_lobber_1',
                encounterId: 'plaza_skirmish',
                archetype: 'spore_lobber',
                col: 34,
                row: 15,
                patrolWaypoints: [
                    { col: 34, row: 15 },
                    { col: 35, row: 17 }
                ]
            },
            // Encounter 2: Collapsed Cloister (1 Ash-Brute + 1 Soot-Lunger)
            {
                id: 'cloister_brute_1',
                encounterId: 'cloister_guard',
                archetype: 'ash_brute',
                col: 10,
                row: 9,
                patrolWaypoints: [
                    { col: 10, row: 9 },
                    { col: 12, row: 10 }
                ]
            },
            {
                id: 'cloister_lunger_1',
                encounterId: 'cloister_guard',
                archetype: 'soot_lunger',
                col: 15,
                row: 7,
                patrolWaypoints: [
                    { col: 15, row: 7 },
                    { col: 16, row: 11 }
                ]
            }
        ],
        regions: [
            { id: 'hollow_haven', name: 'HOLLOW HAVEN ALCOVE', minCol: 2, maxCol: 15, minRow: 17, maxRow: 27 },
            { id: 'overgrown_plaza', name: 'THE OVERGROWN PLAZA', minCol: 18, maxCol: 37, minRow: 12, maxRow: 27 },
            { id: 'collapsed_cloister', name: 'THE COLLAPSED CLOISTER', minCol: 2, maxCol: 20, minRow: 2, maxRow: 14 },
            { id: 'north_avenue', name: 'NORTH AVENUE ARCHWAY', minCol: 23, maxCol: 37, minRow: 2, maxRow: 10 }
        ]
    };
}

export const HOLLOW_COURTYARD_ZONE: ZoneDefinition = buildHollowCourtyard();
