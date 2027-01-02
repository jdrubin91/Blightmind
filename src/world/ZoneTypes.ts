export type V3EnemyArchetype =
    | 'soot_lunger'
    | 'spore_lobber'
    | 'ash_brute'
    | 'sunken_conductor'
    | 'stitch_stalker'
    | 'signal_alpha';

export type V3InteractableKind =
    | 'heart_stone'
    | 'lore_terminal'
    | 'relic_chest'
    | 'shortcut_lever'
    | 'zone_archway'
    | 'npc_archivist'
    | 'npc_loom_keeper'
    | 'workbench'
    | 'loom_altar'
    | 'zone_portal'
    | 'sparky_cradle'
    | 'heart_beacon'
    | 'subway_entrance'
    | 'capacitor_switch';

export interface ZoneGateDefinition {
    id: string;
    tiles: Array<{ col: number; row: number }>;
    closedTileIndex: number;
    openTileIndex: number;
}

export interface ZonePropDefinition {
    id: string;
    frame: number;
    col: number;
    row: number;
    sheet?: 'props' | 'avenue_props' | 'subway_props' | 'railyard_props';
    solid?: boolean;
    glowColor?: number;
    glowRadius?: number;
    depthOffset?: number;
}

export interface ZoneCarCoverDefinition {
    id: string;
    /** World-aligned center tile col/row */
    col: number;
    row: number;
    flipX?: boolean;
}

export interface ZoneDestructibleDefinition {
    id: string;
    kind: 'crate' | 'canister' | 'barricade' | 'blight_cyst' | 'freight_crate' | 'blight_drum';
    col: number;
    row: number;
    sheet?: 'props' | 'avenue_props' | 'subway_props' | 'railyard_props';
    intactFrame: number;
    brokenFrame: number;
    threadsDrop: number;
    dropsHealthMote?: boolean;
    blocksPassage?: boolean;
    setsFlagOnBreak?: string;
}

export interface ZoneInteractableDefinition {
    id: string;
    kind: V3InteractableKind;
    col: number;
    row: number;
    promptLabel: string;
    hideSprite?: boolean;
    targetGateId?: string;
    relicId?: string;
    relicName?: string;
    relicDescription?: string;
    threadsReward?: number;
    dialogueSpeaker?: string;
    dialoguePages?: string[];
    portraitFrame?: number;
    targetZoneId?: string;
    targetCol?: number;
    targetRow?: number;
    requiresFlag?: string;
    lockedToast?: string;
    flagKey?: string;
}

export interface ZoneEnemySpawnDefinition {
    id: string;
    encounterId: string;
    archetype: V3EnemyArchetype;
    col: number;
    row: number;
    patrolWaypoints?: Array<{ col: number; row: number }>;
}

export interface ZoneRegionDefinition {
    id: string;
    name: string;
    minCol: number;
    maxCol: number;
    minRow: number;
    maxRow: number;
}

export interface ZoneDefinition {
    id: string;
    name: string;
    subtitle: string;
    widthTiles: number;
    heightTiles: number;
    tileSize: number;
    spawnTile: { col: number; row: number };
    safeZone?: boolean;
    musicSlot?: 'overworld' | 'dungeon';
    tileset?: 'avenue' | 'subway' | 'railyard';
    sparkyStartsDormant?: boolean;
    /** Row-major [row][col] tile indices into v3_tiles_avenue (-1 = empty) */
    ground: number[][];
    decals: number[][];
    walls: number[][];
    details: number[][];
    gates: ZoneGateDefinition[];
    cars: ZoneCarCoverDefinition[];
    props: ZonePropDefinition[];
    destructibles: ZoneDestructibleDefinition[];
    interactables: ZoneInteractableDefinition[];
    enemies: ZoneEnemySpawnDefinition[];
    regions: ZoneRegionDefinition[];
}

export const V3_TILE = Object.freeze({
    EMPTY: -1,
    // Row 0: Walkable Ground
    COBBLE_CLEAN: 0,
    COBBLE_MOSS: 1,
    ASPHALT_CLEAN: 2,
    ASPHALT_CRACK: 3,
    DIRT_PATH: 4,
    MOSS_GRASS: 5,
    PUDDLE: 6,
    BLIGHT_FLOOR: 7,
    // Row 1: Collidable Walls / Obstacles
    WALL_TOP: 8,
    WALL_FRONT: 9,
    WALL_FRONT_MOSS: 10,
    WALL_CURB_N: 11,
    PILLAR_TOP: 12,
    PILLAR_BASE: 13,
    FENCE_IRON: 14,
    WATER_DEEP: 15,
    // Row 2: Details / Gates
    WALL_SHADOW_S: 16,
    WALL_SHADOW_E: 17,
    STAIRS_STONE: 18,
    GATE_CLOSED: 19,
    GATE_OPEN: 20,
    ARCH_TOP_L: 21,
    ARCH_TOP_M: 22,
    ARCH_TOP_R: 23,
    // Row 3: Decals
    DECAL_CRACKS: 24,
    DECAL_LEAVES: 25,
    DECAL_BLIGHT_VEIN: 26,
    SANCTUARY_MOSAIC: 27,
    CURB_EDGE_S: 28,
    RUBBLE_DECAL: 29,
    WHITE_ROOT_BLOOM: 30,
    VOID_DARK: 31
});

export const V3_PROP_FRAME = Object.freeze({
    CRATE_INTACT: 0,
    CRATE_BROKEN: 1,
    CANISTER_INTACT: 2,
    CANISTER_BROKEN: 3,
    CHEST_CLOSED: 4,
    CHEST_OPEN: 5,
    LEVER_OFF: 6,
    LEVER_ON: 7,
    TERMINAL_IDLE: 8,
    LAMP_POST_LIT: 9,
    SAPLING_GLOW: 10,
    PLANTER_MOSS: 11,
    GRASS_TUFT_1: 12,
    GRASS_TUFT_2: 13,
    VINE_HANG_1: 14,
    BENCH_RUIN: 15
});

export const V3_HUB_STATION_FRAME = Object.freeze({
    WORKBENCH: 0,
    LOOM_ALTAR: 1,
    PORTAL_PLINTH: 2,
    BARRICADE: 3
});

export const V3_PORTRAIT_FRAME = Object.freeze({
    ARCHIVIST: 0,
    LOOM_KEEPER: 1
});

export const V3_AVENUE_PROP_FRAME = Object.freeze({
    JERSEY_BARRIER: 0,
    BUS_KIOSK: 1,
    CONDUIT_PYLON: 2,
    STREET_SIGNPOST: 3
});

export const V3_SUBWAY_TILE = Object.freeze({
    EMPTY: -1,
    // Row 0: Walkable Platforms & Blight Floors (0..7)
    PLATFORM_SLATE: 0,
    PLATFORM_CRACKED: 1,
    PLATFORM_SAFETY_S: 2,
    PLATFORM_SAFETY_N: 3,
    PLATFORM_PUDDLE: 4,
    FLOOR_GRATE: 5,
    BLIGHT_FLOOR: 6,
    BLIGHT_FLOOR_PULSE: 7,
    // Row 1: Flooded Rail Trench & Bridges (8..15)
    SUMP_WATER: 8,
    SUMP_WATER_RIPPLE: 9,
    RAIL_TRACK_H: 10,
    RAIL_TRACK_V: 11,
    TRENCH_CURB_N: 12,
    TRENCH_CURB_S: 13,
    CONDUIT_BRIDGE_H: 14,
    VOID_SUMP: 15,
    // Row 2: Subway Masonry, Pillars & Shadows (16..23)
    WALL_TOP: 16,
    WALL_TILE_CREAM: 17,
    WALL_TILE_MOSS: 18,
    WALL_TILE_BLIGHT: 19,
    PILLAR_TOP: 20,
    PILLAR_BASE: 21,
    WALL_SHADOW_S: 22,
    WALL_SHADOW_E: 23,
    // Row 3: Decals, Bulkheads & Hatch (24..31)
    DECAL_BLIGHT_VEIN: 24,
    CONDUIT_VENT: 25,
    BULKHEAD_CLOSED: 26,
    BULKHEAD_OPEN: 27,
    EXIT_HATCH: 28,
    DECAL_CRACKS: 29,
    DECAL_GRIME_MOSS: 30,
    STATION_PLAQUE: 31
});

export const V3_SUBWAY_PROP_FRAME = Object.freeze({
    CAPACITOR_OFF: 0,
    CAPACITOR_ON: 1,
    CONDUIT_PLINTH: 2,
    BLIGHT_CYST: 3
});

export const V3_RAILYARD_TILE = Object.freeze({
    EMPTY: -1,
    // Row 0: Walkable Ballast, Viaduct Steel & Ballast (0..7)
    BALLAST_ASPHALT: 0,
    VIADUCT_STEEL: 1,
    TIMBER_SLEEPERS: 2,
    RAIN_PUDDLE: 3,
    MOSS_CONCRETE: 4,
    BLIGHT_BALLAST: 5,
    IRON_GRATING: 6,
    VIADUCT_CAUTION_EDGE: 7,
    // Row 1: Flooded Trench, Rail Tracks, Curbs & Bridge (8..15)
    FLOODED_WATER: 8,
    FLOODED_WATER_RIPPLE: 9,
    RAIL_TRACK_H: 10,
    RAIL_TRACK_V: 11,
    VIADUCT_CURB_N: 12,
    VIADUCT_CURB_S: 13,
    RAIL_BRIDGE_H: 14,
    VOID_TRENCH: 15,
    // Row 2: Boxcar Walls, Gantry Pillars & Shadows (16..23)
    BOXCAR_WALL_TOP: 16,
    CARGO_WALL_TEAL: 17,
    CARGO_WALL_OCHRE: 18,
    RETAINING_WALL_BLIGHT: 19,
    GANTRY_PILLAR_TOP: 20,
    GANTRY_PILLAR_BASE: 21,
    WALL_SHADOW_S: 22,
    WALL_SHADOW_E: 23,
    // Row 3: Decals, Barriers & Viaduct Arch Portal (24..31)
    DECAL_BLIGHT_SPORE_VEIN: 24,
    RAIL_CONDUIT_STRIP: 25,
    RAIL_BARRIER_CLOSED: 26,
    RAIL_BARRIER_OPEN: 27,
    VIADUCT_ARCH_PORTAL: 28,
    DECAL_GRAVEL_CRACKS: 29,
    DECAL_MOSS_WEEDS: 30,
    YARD_SIGNPOST_PLAQUE: 31
});

export const V3_RAILYARD_PROP_FRAME = Object.freeze({
    SIGNAL_OFF: 0,
    SIGNAL_ON: 1,
    FREIGHT_CRATE: 2,
    BLIGHT_DRUM: 3
});
