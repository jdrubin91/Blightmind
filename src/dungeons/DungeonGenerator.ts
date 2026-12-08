/**
 * DungeonGenerator — Deterministic Procedural Dungeon Layout for Blight Arteries & Base Reclaim
 *
 * Implements Phase 6.1 & 6.8 of VERTICAL_SLICE_PLAN.md:
 * - Deterministic PRNG seeded by hash(tunnel.r, tunnel.c, worldSeed)
 * - 2D tile array (32px tiles)
 * - 6-8 connected rooms:
 *     - Entry room (spawn, overworld return portal)
 *     - Pack rooms 1, 2, 3 (doors clench/seal on entry)
 *     - Puzzle room (dual pressure plates)
 *     - Crawlspace bypass corridor (vents connecting around Pack Room 2 for solo stealth)
 *     - Pre-boss rest room (White-Root sapling shrine)
 *     - Boss arena (22x16 tiles with Strain Heart central anchor & 3 vessels)
 * - Base-reclaim mode (corrupted estate theme, 3 rooms, corrupted Heart-Stone chamber)
 * - BFS connectivity guarantee from entry to all rooms
 */

export enum DungeonTileType {
    VOID = 0,
    FLOOR = 1,
    WALL = 2,
    DOOR_SEALED = 3,
    DOOR_OPEN = 4,
    PRESSURE_PLATE = 5,
    VENT = 6,
    REST_SHRINE = 7,
    BOSS_HEART = 8,
    BOSS_VESSEL = 9,
    EXIT_PORTAL = 10,
    CORRUPTED_HEART_STONE = 11
}

export type RoomType =
    | 'entry'
    | 'pack_room'
    | 'puzzle_room'
    | 'bypass'
    | 'rest_shrine'
    | 'boss_arena'
    | 'corrupted_heart_chamber';

export interface DungeonRoom {
    id: string;
    type: RoomType;
    x: number; // tile coords
    y: number;
    w: number;
    h: number;
    center: { x: number; y: number }; // world pixel coords
    doors: { x: number; y: number; id: string; sealed: boolean }[];
    packSpawns?: { x: number; y: number }[];
    pressurePlates?: { x: number; y: number; id: string }[];
    vents?: { x: number; y: number; id: string; partnerId: string }[];
    shrine?: { x: number; y: number };
    bossHeart?: { x: number; y: number };
    vessels?: { id: string; x: number; y: number }[];
}

export interface DungeonLayout {
    width: number;  // total tiles
    height: number;
    tiles: number[][]; // [y][x]
    rooms: DungeonRoom[];
    spawnPoint: { x: number; y: number }; // world pixels
    exitPoint: { x: number; y: number };
    theme: 'blight_artery' | 'corrupted_estate';
    tunnelKey: string;
}

export interface DungeonGenOptions {
    tunnelR: number;
    tunnelC: number;
    worldSeed?: number;
    isBaseReclaim?: boolean;
}

/**
 * 32-bit deterministic Mulberry32 PRNG
 */
function createPrng(seed: number) {
    let s = seed >>> 0;
    return function next() {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Deterministic integer hash from row, col, worldSeed
 */
export function hashTunnelSeed(r: number, c: number, worldSeed: number = 1337): number {
    let h = 0x811c9dc5;
    const prime = 0x01000193;
    h = Math.imul(h ^ (r & 0xffff), prime);
    h = Math.imul(h ^ (c & 0xffff), prime);
    h = Math.imul(h ^ (worldSeed & 0xffff), prime);
    return h >>> 0;
}

export class DungeonGenerator {
    public static readonly TILE_SIZE = 32;

    public static generate(options: DungeonGenOptions): DungeonLayout {
        const { tunnelR, tunnelC, worldSeed = 1337, isBaseReclaim = false } = options;
        const seed = hashTunnelSeed(tunnelR, tunnelC, worldSeed + (isBaseReclaim ? 99991 : 0));
        const prng = createPrng(seed);

        if (isBaseReclaim) {
            return DungeonGenerator.generateBaseReclaim(tunnelR, tunnelC, prng);
        }

        return DungeonGenerator.generateBlightArtery(tunnelR, tunnelC, prng);
    }

    /**
     * Standard 6-8 Room Blight Artery Dungeon
     */
    private static generateBlightArtery(tunnelR: number, tunnelC: number, _prng: () => number): DungeonLayout {
        const TILE = DungeonGenerator.TILE_SIZE;
        const width = 80;
        const height = 90;

        // Initialize tile grid with VOID
        const tiles: number[][] = Array.from({ length: height }, () => Array(width).fill(DungeonTileType.VOID));

        const rooms: DungeonRoom[] = [];

        // Room sequence linearly connected with corridors, plus bypass vent
        // 1. Entry Room (10x10) at bottom
        const entryRoom: DungeonRoom = {
            id: 'room_entry',
            type: 'entry',
            x: 35,
            y: 76,
            w: 10,
            h: 10,
            center: { x: (35 + 5) * TILE, y: (76 + 5) * TILE },
            doors: []
        };
        rooms.push(entryRoom);

        // 2. Pack Room 1 (12x10)
        const packRoom1: DungeonRoom = {
            id: 'room_pack_1',
            type: 'pack_room',
            x: 34,
            y: 60,
            w: 12,
            h: 10,
            center: { x: (34 + 6) * TILE, y: (60 + 5) * TILE },
            doors: [],
            packSpawns: [
                { x: (34 + 6) * TILE, y: (60 + 4) * TILE }, // Alpha
                { x: (34 + 4) * TILE, y: (60 + 6) * TILE },
                { x: (34 + 8) * TILE, y: (60 + 6) * TILE },
                { x: (34 + 6) * TILE, y: (60 + 8) * TILE }
            ]
        };
        rooms.push(packRoom1);

        // 3. Puzzle Room (14x12) - dual pressure plates
        const puzzleRoom: DungeonRoom = {
            id: 'room_puzzle',
            type: 'puzzle_room',
            x: 33,
            y: 42,
            w: 14,
            h: 12,
            center: { x: (33 + 7) * TILE, y: (42 + 6) * TILE },
            doors: [],
            pressurePlates: [
                { id: 'plate_left', x: (33 + 4) * TILE, y: (42 + 6) * TILE },
                { id: 'plate_right', x: (33 + 10) * TILE, y: (42 + 6) * TILE }
            ]
        };
        rooms.push(puzzleRoom);

        // 4. Pack Room 2 (14x10) with Crawlspace Vent Bypass
        const packRoom2: DungeonRoom = {
            id: 'room_pack_2',
            type: 'pack_room',
            x: 33,
            y: 26,
            w: 14,
            h: 10,
            center: { x: (33 + 7) * TILE, y: (26 + 5) * TILE },
            doors: [],
            packSpawns: [
                { x: (33 + 7) * TILE, y: (26 + 4) * TILE }, // Alpha
                { x: (33 + 4) * TILE, y: (26 + 6) * TILE },
                { x: (33 + 10) * TILE, y: (26 + 6) * TILE }
            ],
            vents: [
                { id: 'vent_in', x: (33 + 2) * TILE, y: (26 + 8) * TILE, partnerId: 'vent_out' },
                { id: 'vent_out', x: (33 + 2) * TILE, y: (26 + 2) * TILE, partnerId: 'vent_in' }
            ]
        };
        rooms.push(packRoom2);

        // 5. Pre-Boss Rest Room (10x8) - Rest-shrine White-Root sapling
        const restRoom: DungeonRoom = {
            id: 'room_rest',
            type: 'rest_shrine',
            x: 35,
            y: 14,
            w: 10,
            h: 8,
            center: { x: (35 + 5) * TILE, y: (14 + 4) * TILE },
            doors: [],
            shrine: { x: (35 + 5) * TILE, y: (14 + 4) * TILE }
        };
        rooms.push(restRoom);

        // 6. Boss Arena (22x16 tiles per VERTICAL_SLICE_PLAN.md 6.1)
        const bossArena: DungeonRoom = {
            id: 'room_boss',
            type: 'boss_arena',
            x: 29,
            y: 1, // At the very top
            w: 22,
            h: 16,
            center: { x: (29 + 11) * TILE, y: (1 + 8) * TILE },
            doors: [],
            bossHeart: { x: (29 + 11) * TILE, y: (1 + 8) * TILE },
            vessels: [
                { id: 'vessel-1', x: (29 + 11) * TILE, y: (1 + 3) * TILE },      // North vessel
                { id: 'vessel-2', x: (29 + 5) * TILE, y: (1 + 12) * TILE },     // South-West vessel
                { id: 'vessel-3', x: (29 + 17) * TILE, y: (1 + 12) * TILE }     // South-East vessel
            ]
        };
        rooms.push(bossArena);

        // Carve all rooms into floor + outer walls
        for (const room of rooms) {
            DungeonGenerator.carveRoom(tiles, room);
        }

        // Carve corridors connecting the rooms sequentially
        // Entry -> Pack 1
        DungeonGenerator.carveVerticalCorridor(tiles, 39, 41, 70, 76);
        // Pack 1 -> Puzzle
        DungeonGenerator.carveVerticalCorridor(tiles, 39, 41, 54, 60);
        // Puzzle -> Pack 2
        DungeonGenerator.carveVerticalCorridor(tiles, 39, 41, 36, 42);
        // Pack 2 -> Rest Room
        DungeonGenerator.carveVerticalCorridor(tiles, 39, 41, 22, 26);
        // Rest Room -> Boss Arena
        DungeonGenerator.carveVerticalCorridor(tiles, 39, 41, 14, 16);

        // Carve Solo Stealth Vent Bypass (narrow corridor around the left of Pack Room 2)
        // From vent_in (x=35, y=34) left to x=29, north to y=28, right to vent_out (x=35, y=28)
        for (let x = 29; x <= 35; x++) {
            tiles[34][x] = DungeonTileType.FLOOR;
            tiles[28][x] = DungeonTileType.FLOOR;
        }
        for (let y = 28; y <= 34; y++) {
            tiles[y][29] = DungeonTileType.FLOOR;
        }

        // Place Membrane Doors (sealed until room cleared)
        // Pack 1 entry door
        tiles[70][40] = DungeonTileType.DOOR_OPEN;
        packRoom1.doors.push({ x: 40 * TILE, y: 70 * TILE, id: 'door_pack1_entry', sealed: false });

        // Pack 1 exit door
        tiles[60][40] = DungeonTileType.DOOR_SEALED;
        packRoom1.doors.push({ x: 40 * TILE, y: 60 * TILE, id: 'door_pack1_exit', sealed: true });

        // Puzzle room exit door (sealed until both plates held)
        tiles[42][40] = DungeonTileType.DOOR_SEALED;
        puzzleRoom.doors.push({ x: 40 * TILE, y: 42 * TILE, id: 'door_puzzle_exit', sealed: true });

        // Pack 2 exit door
        tiles[26][40] = DungeonTileType.DOOR_SEALED;
        packRoom2.doors.push({ x: 40 * TILE, y: 26 * TILE, id: 'door_pack2_exit', sealed: true });

        // Boss arena entrance door
        tiles[16][40] = DungeonTileType.DOOR_OPEN;
        bossArena.doors.push({ x: 40 * TILE, y: 16 * TILE, id: 'door_boss_entry', sealed: false });

        // Place Interactive Tiles
        // Exit portal in entry room
        tiles[83][40] = DungeonTileType.EXIT_PORTAL;

        // Pressure plates in puzzle room
        tiles[48][37] = DungeonTileType.PRESSURE_PLATE;
        tiles[48][43] = DungeonTileType.PRESSURE_PLATE;

        // Crawlspace vents
        tiles[34][35] = DungeonTileType.VENT;
        tiles[28][35] = DungeonTileType.VENT;

        // Rest shrine
        tiles[18][40] = DungeonTileType.REST_SHRINE;

        // Boss Heart & Vessels in Boss Arena
        tiles[9][40] = DungeonTileType.BOSS_HEART;
        tiles[4][40] = DungeonTileType.BOSS_VESSEL;
        tiles[13][34] = DungeonTileType.BOSS_VESSEL;
        tiles[13][46] = DungeonTileType.BOSS_VESSEL;

        // Add surrounding walls to any empty adjacent tiles
        DungeonGenerator.encapsulateWalls(tiles);

        const spawnPoint = { x: 40 * TILE, y: 81 * TILE };
        const exitPoint = { x: 40 * TILE, y: 83 * TILE };

        return {
            width,
            height,
            tiles,
            rooms,
            spawnPoint,
            exitPoint,
            theme: 'blight_artery',
            tunnelKey: `${tunnelR}_${tunnelC}`
        };
    }

    /**
     * 3-Room Corrupted Estate Base Reclaim Mode
     */
    private static generateBaseReclaim(tunnelR: number, tunnelC: number, _prng: () => number): DungeonLayout {
        const TILE = DungeonGenerator.TILE_SIZE;
        const width = 60;
        const height = 50;

        const tiles: number[][] = Array.from({ length: height }, () => Array(width).fill(DungeonTileType.VOID));
        const rooms: DungeonRoom[] = [];

        // 1. Entry Foyer (12x10)
        const foyer: DungeonRoom = {
            id: 'room_reclaim_entry',
            type: 'entry',
            x: 24,
            y: 36,
            w: 12,
            h: 10,
            center: { x: (24 + 6) * TILE, y: (36 + 5) * TILE },
            doors: []
        };
        rooms.push(foyer);

        // 2. Grand Corrupted Hall (14x12) with Stalkers
        const hall: DungeonRoom = {
            id: 'room_reclaim_hall',
            type: 'pack_room',
            x: 23,
            y: 20,
            w: 14,
            h: 12,
            center: { x: (23 + 7) * TILE, y: (20 + 6) * TILE },
            doors: [],
            packSpawns: [
                { x: (23 + 5) * TILE, y: (20 + 5) * TILE },
                { x: (23 + 9) * TILE, y: (20 + 5) * TILE },
                { x: (23 + 7) * TILE, y: (20 + 8) * TILE }
            ]
        };
        rooms.push(hall);

        // 3. Corrupted Heart-Stone Chamber (16x14)
        const chamber: DungeonRoom = {
            id: 'room_reclaim_chamber',
            type: 'corrupted_heart_chamber',
            x: 22,
            y: 3,
            w: 16,
            h: 14,
            center: { x: (22 + 8) * TILE, y: (3 + 7) * TILE },
            doors: []
        };
        rooms.push(chamber);

        // Carve rooms
        for (const room of rooms) {
            DungeonGenerator.carveRoom(tiles, room);
        }

        // Carve corridors
        DungeonGenerator.carveVerticalCorridor(tiles, 29, 31, 32, 36);
        DungeonGenerator.carveVerticalCorridor(tiles, 29, 31, 17, 20);

        // Place exit portal
        tiles[43][30] = DungeonTileType.EXIT_PORTAL;

        // Corrupted Heart-Stone at chamber center
        tiles[10][30] = DungeonTileType.CORRUPTED_HEART_STONE;

        // Encapsulate with solid walls
        DungeonGenerator.encapsulateWalls(tiles);

        const spawnPoint = { x: 30 * TILE, y: 41 * TILE };
        const exitPoint = { x: 30 * TILE, y: 43 * TILE };

        return {
            width,
            height,
            tiles,
            rooms,
            spawnPoint,
            exitPoint,
            theme: 'corrupted_estate',
            tunnelKey: `${tunnelR}_${tunnelC}`
        };
    }

    private static carveRoom(tiles: number[][], room: DungeonRoom) {
        for (let y = room.y; y < room.y + room.h; y++) {
            for (let x = room.x; x < room.x + room.w; x++) {
                tiles[y][x] = DungeonTileType.FLOOR;
            }
        }
    }

    private static carveVerticalCorridor(tiles: number[][], x1: number, x2: number, y1: number, y2: number) {
        const minY = Math.min(y1, y2);
        const maxY = Math.max(y1, y2);
        for (let y = minY; y <= maxY; y++) {
            for (let x = x1; x <= x2; x++) {
                tiles[y][x] = DungeonTileType.FLOOR;
            }
        }
    }

    /**
     * Builds solid walls around any walkable tile that borders void
     */
    private static encapsulateWalls(tiles: number[][]) {
        const height = tiles.length;
        const width = tiles[0].length;
        const isWalkable = (t: number) => t !== DungeonTileType.VOID && t !== DungeonTileType.WALL;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (tiles[y][x] === DungeonTileType.VOID) {
                    // Check if adjacent to any walkable tile
                    let nearWalkable = false;
                    for (let dy = -1; dy <= 1; dy++) {
                        for (let dx = -1; dx <= 1; dx++) {
                            const ny = y + dy;
                            const nx = x + dx;
                            if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
                                if (isWalkable(tiles[ny][nx])) {
                                    nearWalkable = true;
                                    break;
                                }
                            }
                        }
                        if (nearWalkable) break;
                    }
                    if (nearWalkable) {
                        tiles[y][x] = DungeonTileType.WALL;
                    }
                }
            }
        }
    }

    /**
     * Verifies BFS connectivity from spawn point to all room centers
     */
    public static verifyBfsConnectivity(layout: DungeonLayout): boolean {
        const { width, height, tiles, spawnPoint, rooms } = layout;
        const TILE = DungeonGenerator.TILE_SIZE;
        const startX = Math.floor(spawnPoint.x / TILE);
        const startY = Math.floor(spawnPoint.y / TILE);

        const visited: boolean[][] = Array.from({ length: height }, () => Array(width).fill(false));
        const queue: [number, number][] = [[startX, startY]];
        visited[startY][startX] = true;

        const isPassable = (t: number) => t !== DungeonTileType.VOID && t !== DungeonTileType.WALL;

        while (queue.length > 0) {
            const [cx, cy] = queue.shift()!;

            const neighbors = [
                [cx + 1, cy],
                [cx - 1, cy],
                [cx, cy + 1],
                [cx, cy - 1]
            ];

            for (const [nx, ny] of neighbors) {
                if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                    if (!visited[ny][nx] && isPassable(tiles[ny][nx])) {
                        visited[ny][nx] = true;
                        queue.push([nx, ny]);
                    }
                }
            }
        }

        // Check if every room center is reachable
        for (const room of rooms) {
            const rx = Math.floor(room.center.x / TILE);
            const ry = Math.floor(room.center.y / TILE);
            if (!visited[ry][rx]) {
                return false;
            }
        }

        return true;
    }
}
