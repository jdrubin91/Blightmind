import { describe, it, expect } from 'vitest';
import { DungeonGenerator, DungeonTileType, hashTunnelSeed } from '../../dungeons/DungeonGenerator';

describe('DungeonGenerator (Phase 6.1 & 6.8)', () => {
    it('generates deterministic layouts given the same tunnel and world seed', () => {
        const layout1 = DungeonGenerator.generate({ tunnelR: 20, tunnelC: 20, worldSeed: 42 });
        const layout2 = DungeonGenerator.generate({ tunnelR: 20, tunnelC: 20, worldSeed: 42 });

        expect(layout1.width).toBe(layout2.width);
        expect(layout1.height).toBe(layout2.height);
        expect(layout1.rooms.length).toBe(layout2.rooms.length);
        expect(layout1.tiles).toEqual(layout2.tiles);
        expect(layout1.spawnPoint).toEqual(layout2.spawnPoint);
    });

    it('generates distinct seeds for different tunnel coordinates', () => {
        const seedA = hashTunnelSeed(20, 20, 100);
        const seedB = hashTunnelSeed(20, 80, 100);
        const seedC = hashTunnelSeed(80, 50, 100);

        expect(seedA).not.toBe(seedB);
        expect(seedB).not.toBe(seedC);
        expect(seedA).not.toBe(seedC);
    });

    it('contains all required rooms and dimensions according to VERTICAL_SLICE_PLAN 6.1', () => {
        const layout = DungeonGenerator.generate({ tunnelR: 55, tunnelC: 55 });

        expect(layout.rooms.length).toBe(6);
        const roomTypes = layout.rooms.map(r => r.type);
        expect(roomTypes).toContain('entry');
        expect(roomTypes).toContain('pack_room');
        expect(roomTypes).toContain('puzzle_room');
        expect(roomTypes).toContain('rest_shrine');
        expect(roomTypes).toContain('boss_arena');

        // Boss arena must be 22x16 tiles per specification
        const bossRoom = layout.rooms.find(r => r.type === 'boss_arena')!;
        expect(bossRoom.w).toBe(22);
        expect(bossRoom.h).toBe(16);
        expect(bossRoom.bossHeart).toBeDefined();
        expect(bossRoom.vessels).toHaveLength(3);
        expect(bossRoom.vessels!.map(v => v.id)).toEqual(['vessel-1', 'vessel-2', 'vessel-3']);

        // Puzzle room has 2 pressure plates
        const puzzleRoom = layout.rooms.find(r => r.type === 'puzzle_room')!;
        expect(puzzleRoom.pressurePlates).toHaveLength(2);

        // Pack room 2 has bypass vents
        const packRoom2 = layout.rooms.find(r => r.id === 'room_pack_2')!;
        expect(packRoom2.vents).toHaveLength(2);

        // Rest room has White-Root sapling shrine
        const restRoom = layout.rooms.find(r => r.type === 'rest_shrine')!;
        expect(restRoom.shrine).toBeDefined();
    });

    it('guarantees complete BFS connectivity from entry to all rooms', () => {
        const layout = DungeonGenerator.generate({ tunnelR: 20, tunnelC: 80, worldSeed: 777 });
        const isConnected = DungeonGenerator.verifyBfsConnectivity(layout);
        expect(isConnected).toBe(true);
    });

    it('generates Base-Reclaim mode with corrupted estate theme, 3 rooms and corrupted Heart-Stone (6.8)', () => {
        const layout = DungeonGenerator.generate({
            tunnelR: 50,
            tunnelC: 50,
            isBaseReclaim: true
        });

        expect(layout.theme).toBe('corrupted_estate');
        expect(layout.rooms.length).toBe(3);
        expect(layout.rooms.map(r => r.type)).toEqual([
            'entry',
            'pack_room',
            'corrupted_heart_chamber'
        ]);

        // Verifies Corrupted Heart-Stone tile is placed
        let hasCorruptedHeartStone = false;
        for (let y = 0; y < layout.height; y++) {
            for (let x = 0; x < layout.width; x++) {
                if (layout.tiles[y][x] === DungeonTileType.CORRUPTED_HEART_STONE) {
                    hasCorruptedHeartStone = true;
                }
            }
        }
        expect(hasCorruptedHeartStone).toBe(true);

        // BFS connectivity holds for base reclaim
        expect(DungeonGenerator.verifyBfsConnectivity(layout)).toBe(true);
    });
});
