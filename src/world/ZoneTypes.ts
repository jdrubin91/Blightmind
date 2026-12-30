export type V3EnemyArchetype = 'soot_lunger' | 'spore_lobber' | 'ash_brute';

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
    | 'subway_entrance';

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
    sheet?: 'props' | 'avenue_props';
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
    kind: 'crate' | 'canister' | 'barricade';
    col: number;
    row: number;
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
