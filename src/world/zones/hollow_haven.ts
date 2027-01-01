import { GameConfig } from '../../config/GameConfig';
import { V3_PORTRAIT_FRAME, V3_PROP_FRAME, V3_TILE, ZoneDefinition } from '../ZoneTypes';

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
 * HOLLOW HAVEN SANCTUARY HUB (30x22 tiles @ 32px = 960x704px) — Safe Sanctuary Hub (`safeZone: true`)
 *
 * - Central Heart-Stone Shrine (15, 11) with single centered Sanctuary Mosaic tile
 * - West Alcove: Old Engineer Workbench (9, 11) & Archivist-Unit 04 (11, 14)
 * - East Alcove: Loom-Altar (21, 11) & Loom-Keeper Automaton (19, 14)
 * - NE Sheltered Alcove: Brass Relic Chest holding Static Dash Coil (23, 6)
 * - North Sanctuary Gate Portal (15, 4) -> Hollow Courtyard (unlocked after attuning Heart-Stone!)
 * - South Return Portal (15, 18) -> Awakening Approach
 */
export function buildHollowHavenZone(flags?: Readonly<Record<string, boolean>>): ZoneDefinition {
    const WIDTH = 30;
    const HEIGHT = 22;
    const arterySevered = Boolean(flags?.artery_1_severed);

    const ground = makeGrid(WIDTH, HEIGHT, V3_TILE.MOSS_GRASS);
    const decals = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);
    const walls = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);
    const details = makeGrid(WIDTH, HEIGHT, V3_TILE.EMPTY);

    // ─── 1. Cozy Sheltered Sanctuary Ground ────────────────────────────────
    fillRect(ground, 4, 4, 25, 18, arterySevered ? V3_TILE.MOSS_GRASS : V3_TILE.COBBLE_MOSS);
    if (arterySevered) {
        fillRect(ground, 6, 6, 23, 16, V3_TILE.COBBLE_MOSS);
        fillRect(ground, 8, 8, 21, 15, V3_TILE.COBBLE_CLEAN);
        // Vibrant White-Root grass tongues reclaiming the outer sanctuary ring
        for (const [c, r] of [
            [7, 6], [8, 6], [21, 6], [22, 6],
            [6, 9], [6, 13], [23, 9], [23, 13],
            [7, 16], [8, 16], [21, 16], [22, 16]
        ] as const) {
            setTile(ground, c, r, V3_TILE.MOSS_GRASS);
        }
    } else {
        fillRect(ground, 7, 7, 22, 16, V3_TILE.COBBLE_CLEAN);
    }
    // North & South ceremonial walkways
    fillRect(ground, 13, 3, 17, 19, V3_TILE.COBBLE_CLEAN);
    // NE Relic Alcove stone floor
    fillRect(ground, 20, 5, 25, 8, V3_TILE.COBBLE_CLEAN);

    // Single centered Sanctuary Mosaic directly under the Heart-Stone (15, 11)
    setTile(decals, 15, 11, V3_TILE.SANCTUARY_MOSAIC);
    setTile(decals, 13, 9, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 17, 9, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 13, 13, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 17, 13, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 9, 12, V3_TILE.DECAL_LEAVES);
    setTile(decals, 21, 12, V3_TILE.DECAL_LEAVES);
    setTile(decals, 23, 6, V3_TILE.WHITE_ROOT_BLOOM);
    setTile(decals, 7, 8, V3_TILE.DECAL_CRACKS);
    setTile(decals, 22, 16, V3_TILE.DECAL_LEAVES);

    if (arterySevered) {
        // Expanded Blooming White-Root floral clusters across the healing sanctuary
        for (const [c, r] of [
            [12, 8], [18, 8], [12, 14], [18, 14],
            [8, 9], [8, 13], [22, 9], [22, 13],
            [5, 7], [5, 17], [24, 17], [14, 7], [16, 7], [14, 15], [16, 15]
        ] as const) {
            setTile(decals, c, r, V3_TILE.WHITE_ROOT_BLOOM);
        }
    }

    // Stone steps framing north & south gates
    setTile(details, 14, 6, V3_TILE.STAIRS_STONE);
    setTile(details, 15, 6, V3_TILE.STAIRS_STONE);
    setTile(details, 16, 6, V3_TILE.STAIRS_STONE);
    setTile(details, 14, 16, V3_TILE.STAIRS_STONE);
    setTile(details, 15, 16, V3_TILE.STAIRS_STONE);
    setTile(details, 16, 16, V3_TILE.STAIRS_STONE);

    // North Sanctuary Arch lintel
    setTile(details, 14, 3, V3_TILE.ARCH_TOP_L);
    setTile(details, 15, 3, V3_TILE.ARCH_TOP_M);
    setTile(details, 16, 3, V3_TILE.ARCH_TOP_R);

    // ─── 2. Perimeter Walls & Interior Pillars ────────────────────────────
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
        setTile(walls, 2, r, r % 2 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
        setTile(walls, WIDTH - 3, r, r % 2 === 0 ? V3_TILE.WALL_FRONT_MOSS : V3_TILE.WALL_FRONT);
        setTile(walls, WIDTH - 2, r, V3_TILE.WALL_TOP);
        setTile(walls, WIDTH - 1, r, V3_TILE.WALL_TOP);
    }

    // Decorative sanctuary colonnade pillars (framing the central Heart-Stone ring cleanly)
    const pillars: Array<[number, number]> = [
        [11, 7],
        [19, 7],
        [11, 15],
        [19, 15]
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

    const baseProps = [
        // Warm Sanctuary Streetlamps
        { id: 'haven_lamp_nw', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 12, row: 5, solid: true, glowColor: 0xffd27d, glowRadius: arterySevered ? 86 : 74 },
        { id: 'haven_lamp_ne', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 18, row: 5, solid: true, glowColor: 0xffd27d, glowRadius: arterySevered ? 86 : 74 },
        { id: 'haven_lamp_w', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 7, row: 11, solid: true, glowColor: 0xffd27d, glowRadius: arterySevered ? 80 : 68 },
        { id: 'haven_lamp_e', frame: V3_PROP_FRAME.LAMP_POST_LIT, col: 23, row: 11, solid: true, glowColor: 0xffd27d, glowRadius: arterySevered ? 80 : 68 },
        // White-Root Saplings & Ruined Benches
        { id: 'haven_sapling_nw', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 6, row: 6, solid: false, glowColor: 0x9ef0e6, glowRadius: arterySevered ? 52 : 38 },
        { id: 'haven_sapling_sw', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 6, row: 16, solid: false, glowColor: 0x9ef0e6, glowRadius: arterySevered ? 52 : 38 },
        { id: 'haven_sapling_se', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 24, row: 16, solid: false, glowColor: 0x9ef0e6, glowRadius: arterySevered ? 52 : 38 },
        { id: 'haven_bench_w', frame: V3_PROP_FRAME.BENCH_RUIN, col: 8, row: 14, solid: true },
        { id: 'haven_bench_e', frame: V3_PROP_FRAME.BENCH_RUIN, col: 22, row: 14, solid: true },
        { id: 'haven_planter_1', frame: V3_PROP_FRAME.PLANTER_MOSS, col: 12, row: 18, solid: true },
        { id: 'haven_planter_2', frame: V3_PROP_FRAME.PLANTER_MOSS, col: 18, row: 18, solid: true },
        // Reactive Swaying Grass Tufts
        { id: 'haven_grass_1', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 5, row: 8 },
        { id: 'haven_grass_2', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 5, row: 13 },
        { id: 'haven_grass_3', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 25, row: 9 },
        { id: 'haven_grass_4', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 25, row: 14 },
        { id: 'haven_grass_5', frame: V3_PROP_FRAME.GRASS_TUFT_1, col: 9, row: 6 },
        { id: 'haven_grass_6', frame: V3_PROP_FRAME.GRASS_TUFT_2, col: 21, row: 17 }
    ];

    const bloomProps = arterySevered
        ? [
            { id: 'haven_bloom_sapling_n1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 10, row: 5, solid: false, glowColor: 0x9ef0e6, glowRadius: 50 },
            { id: 'haven_bloom_sapling_n2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 20, row: 5, solid: false, glowColor: 0x9ef0e6, glowRadius: 50 },
            { id: 'haven_bloom_sapling_s1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 10, row: 17, solid: false, glowColor: 0xffd27d, glowRadius: 48 },
            { id: 'haven_bloom_sapling_s2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 20, row: 17, solid: false, glowColor: 0xffd27d, glowRadius: 48 },
            { id: 'haven_bloom_sapling_c1', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 13, row: 8, solid: false, glowColor: 0x9ef0e6, glowRadius: 44 },
            { id: 'haven_bloom_sapling_c2', frame: V3_PROP_FRAME.SAPLING_GLOW, col: 17, row: 8, solid: false, glowColor: 0x9ef0e6, glowRadius: 44 }
        ]
        : [];

    const archivistDialogue = arterySevered
        ? [
            'Artery #1 is severed, Weaver Child. With The Sunken Conductor silenced beneath Platform Zero, the Echo-Mind\'s grip on this sector has slackened — look how the White-Root blooms across the stones.',
            'I have archived The Sunken Conductor in your Bestiary and recorded the Artery Severed entry in the Codex. Ahead lies the northern Sunken Rail Yard viaduct — gather your strength whenever you return here.'
        ]
        : [
            'Resonance confirmed, Weaver Child. The Unravelling fractured the city into drifting ash, yet Hollow Haven endures wherever the Heart-Stone beats.',
            'I catalog every Soot-Walker and Old Engineer record you uncover beyond the North Gate. Study their telegraph timings in my Bestiary & Codex whenever you return.'
        ];

    const loomKeeperDialogue = arterySevered
        ? [
            'Warmth returns to Hollow Haven! Severing Artery #1 let the Heart-Stone\'s White-Root saplings blossom through the sanctuary cobbles once more.',
            'Bind your Conductor\'s Brass Resonator at the Loom-Altar beside me and fortify your bow at the Workbench — the northern Sunken Rail Yard viaduct waits beyond the fallen conductor\'s wake.'
        ]
        : [
            'Welcome home, Weaver. Attune the Heart-Stone at the center of this courtyard to steady the Sanctuary ward and unseal the North Gate toward Hollow Courtyard.',
            'Bring salvaged Threads to the Workbench on the west terrace to strengthen your White-Root Bow, Mending Spools, and Crimson Cloak — and bind Relics at the Loom-Altar beside me.'
        ];

    return {
        id: 'hollow_haven',
        name: 'HOLLOW HAVEN',
        subtitle: arterySevered ? 'Blooming Sanctuary of the Heart-Stone' : 'Sanctuary of the Heart-Stone',
        widthTiles: WIDTH,
        heightTiles: HEIGHT,
        tileSize: GameConfig.v3.tileSize,
        spawnTile: { col: 15, row: 14 },
        safeZone: true,
        musicSlot: 'overworld',
        ground,
        decals,
        walls,
        details,
        gates: [],
        cars: [],
        props: [...baseProps, ...bloomProps],
        destructibles: [
            // Salvage crates in SW corner so players can grab bonus Threads for their first Workbench craft!
            {
                id: 'haven_salvage_crate_1',
                kind: 'crate',
                col: 5,
                row: 15,
                intactFrame: V3_PROP_FRAME.CRATE_INTACT,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 12
            },
            {
                id: 'haven_salvage_canister_1',
                kind: 'canister',
                col: 6,
                row: 14,
                intactFrame: V3_PROP_FRAME.CANISTER_INTACT,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 15
            }
        ],
        interactables: [
            {
                id: 'haven_sanctuary_heart_stone',
                kind: 'heart_stone',
                col: 15,
                row: 11,
                promptLabel: 'Attune / Rest at Heart-Stone'
            },
            {
                id: 'haven_workbench',
                kind: 'workbench',
                col: 9,
                row: 11,
                promptLabel: 'Old Engineer Workbench'
            },
            {
                id: 'haven_loom_altar',
                kind: 'loom_altar',
                col: 21,
                row: 11,
                promptLabel: 'Loom-Altar (Relics)'
            },
            {
                id: 'haven_archivist_npc',
                kind: 'npc_archivist',
                col: 11,
                row: 13,
                promptLabel: 'Speak with Archivist-Unit 04',
                portraitFrame: V3_PORTRAIT_FRAME.ARCHIVIST,
                dialogueSpeaker: 'ARCHIVIST-UNIT 04',
                dialoguePages: archivistDialogue
            },
            {
                id: 'haven_loom_keeper_npc',
                kind: 'npc_loom_keeper',
                col: 19,
                row: 13,
                promptLabel: 'Speak with Loom-Keeper',
                portraitFrame: V3_PORTRAIT_FRAME.LOOM_KEEPER,
                dialogueSpeaker: 'LOOM-KEEPER AUTOMATON',
                dialoguePages: loomKeeperDialogue
            },
            {
                id: 'haven_static_dash_chest',
                kind: 'relic_chest',
                col: 23,
                row: 6,
                promptLabel: 'Open Brass Relic Chest',
                relicId: 'static_dash',
                relicName: 'Static Dash Coil',
                relicDescription: 'Rolling emits an Old Engineer shock-spark (12 dmg + brief stagger) at roll launch & recovery.',
                threadsReward: 25
            },
            {
                id: 'haven_north_gate_portal',
                kind: 'zone_portal',
                col: 15,
                row: 4,
                promptLabel: 'Enter Hollow Courtyard',
                targetZoneId: 'hollow_courtyard',
                targetCol: 7,
                targetRow: 24,
                requiresFlag: 'haven_heartstone_attuned',
                lockedToast: 'Attune the Heart-Stone in Hollow Haven first.'
            },
            {
                id: 'haven_south_return_portal',
                kind: 'zone_portal',
                col: 15,
                row: 18,
                promptLabel: 'Return to Awakening Approach',
                targetZoneId: 'awakening_approach',
                targetCol: 24,
                targetRow: 9
            },
            {
                id: 'haven_east_avenue_shortcut',
                kind: 'zone_portal',
                col: 25,
                row: 11,
                promptLabel: 'Fast-Link to Overgrown Avenue',
                targetZoneId: 'overgrown_avenue',
                targetCol: 4,
                targetRow: 27,
                requiresFlag: 'avenue_shortcut_open',
                lockedToast: 'Pull the Avenue Shortcut Lever in Overgrown Avenue to unseal this link.'
            }
        ],
        enemies: [],
        regions: [
            { id: 'haven_core', name: 'HOLLOW HAVEN SANCTUARY', minCol: 3, maxCol: 26, minRow: 3, maxRow: 19 }
        ]
    };
}

export const HOLLOW_HAVEN_ZONE: ZoneDefinition = buildHollowHavenZone();
