import { describe, it, expect, beforeEach } from 'vitest';
import { WorldState } from '../WorldState';
import { Owner } from '../../types';
import { SentryTurret, Wall } from '../../entities/Fortification';

describe('WorldState', () => {
    let ws: WorldState;

    beforeEach(() => {
        ws = new WorldState();
    });

    it('should initialize a 100x100 grid', () => {
        const grid = ws.getGrid();
        expect(grid.length).toBe(100);
        expect(grid[0].length).toBe(100);
    });

    it('should have a human safe zone in the center', () => {
        const center = 50;
        const cell = ws.getCell(center, center);
        expect(cell?.owner).toBe(Owner.HUMAN);
        expect(cell?.discovered).toBe(true);
    });

    it('should generate 3 Blightmind tunnels deep in the grid', () => {
        const tunnels = ws.getTunnels();
        expect(tunnels.length).toBe(3);
        tunnels.forEach(t => {
            expect(t.r).toBeGreaterThanOrEqual(0);
            expect(t.r).toBeLessThan(100);
        });
    });

    it('should allow building and retrieving Heart-Beacons', () => {
        ws.addBeacon(45, 45);
        const beacons = ws.getBeacons();
        expect(beacons).toContainEqual({ r: 45, c: 45 });
    });

    it('should allow building and retrieving fortifications', () => {
        const wall = new Wall().toRecord(47, 50);
        expect(ws.addStructure(wall)).toBe(true);
        expect(ws.getStructures()).toContainEqual(wall);
    });

    it('can damage and repair fortifications with max HP clamping', () => {
        const turret = new SentryTurret().toRecord(47, 51);
        ws.addStructure(turret);

        ws.damageStructure(turret.id, 50);
        expect(ws.getStructureAt(47, 51)?.hp).toBe(40);

        ws.repairStructure(turret.id, 1000);
        expect(ws.getStructureAt(47, 51)?.hp).toBe(90);
    });

    it('should correctly capture cells for humans and grant threads', () => {
        const initialThreads = ws.getInventory().threads;
        ws.updateCell(10, 10, Owner.HUMAN);
        expect(ws.getCell(10, 10)?.owner).toBe(Owner.HUMAN);
        expect(ws.getInventory().threads).toBe(initialThreads + 10);
    });

    it('should flip 3 random one to BlIGHT during a Blight Surge', () => {
        const grid = ws.getGrid();
        for (let r = 0; r < 100; r++) {
            for (let c = 0; c < 100; c++) {
                grid[r][c].owner = Owner.HUMAN;
            }
        }
        ws.blightSurge();
        const finalBlightCount = ws.getGrid().flat().filter(c => c.owner === Owner.BLIGHT).length;
        expect(finalBlightCount).toBe(3);
    });

    it('BUG FIX: should permanently purify a 5x5 zone and report as purified', () => {
        ws.purifyNexus(20, 20);
        expect(ws.isPurified(20, 20)).toBe(true);
        expect(ws.isPurified(22, 22)).toBe(true);
        expect(ws.isPurified(23, 23)).toBe(false);

        const cell = ws.getCell(20, 20);
        expect(cell?.owner).toBe(Owner.HUMAN);
        expect(cell?.discovered).toBe(true);

        const cornerCell = ws.getCell(22, 22);
        expect(cornerCell?.owner).toBe(Owner.HUMAN);
    });
});

// ─── V1.2: Heart-Stone ────────────────────────────────────────────────────────

describe('WorldState — Heart-Stone (V1.2)', () => {
    let ws: WorldState;
    beforeEach(() => { ws = new WorldState(); });

    it('starts at full HP and not fallen', () => {
        expect(ws.getHeartStoneHp()).toBe(100);
        expect(ws.getIsHeartStoneFallen()).toBe(false);
    });

    it('reduces HP on damage', () => {
        ws.damageHeartStone(30);
        expect(ws.getHeartStoneHp()).toBe(70);
        expect(ws.getIsHeartStoneFallen()).toBe(false);
    });

    it('triggers Soft Game Over when HP reaches 0', () => {
        const fallen = ws.damageHeartStone(100);
        expect(fallen).toBe(true);
        expect(ws.getHeartStoneHp()).toBe(0);
        expect(ws.getIsHeartStoneFallen()).toBe(true);
    });

    it('does NOT allow repair once fallen', () => {
        ws.damageHeartStone(100);
        ws.repairHeartStone(50);
        expect(ws.getHeartStoneHp()).toBe(0); // unchanged
    });

    it('caps repair at 100 HP', () => {
        ws.damageHeartStone(20);
        ws.repairHeartStone(999);
        expect(ws.getHeartStoneHp()).toBe(100);
    });
});

// ─── V1.2: Finite Blight Population ──────────────────────────────────────────

describe('WorldState — Finite Blight Population (V1.2)', () => {
    let ws: WorldState;
    beforeEach(() => { ws = new WorldState(); });

    it('initializes with a non-zero Blight population from grid', () => {
        expect(ws.getTotalBlightPopulation()).toBeGreaterThan(0);
    });

    it('decrements population when an enemy is killed', () => {
        const before = ws.getTotalBlightPopulation();
        ws.decrementBlightPopulation(1);
        expect(ws.getTotalBlightPopulation()).toBe(before - 1);
    });

    it('canSpawnEnemy() is false when population reaches 0', () => {
        const pop = ws.getTotalBlightPopulation();
        ws.decrementBlightPopulation(pop);
        expect(ws.canSpawnEnemy()).toBe(false);
    });

    it('population never goes below 0', () => {
        ws.decrementBlightPopulation(999999);
        expect(ws.getTotalBlightPopulation()).toBe(0);
    });
});

// ─── V1.2: Enemy Tagging ──────────────────────────────────────────────────────

describe('WorldState — Enemy Tagging (V1.2)', () => {
    let ws: WorldState;
    beforeEach(() => { ws = new WorldState(); });

    it('tags an enemy and reports it as tagged', () => {
        ws.tagEnemy('stalker-42');
        expect(ws.isEnemyTagged('stalker-42')).toBe(true);
    });

    it('untags an enemy correctly', () => {
        ws.tagEnemy('stalker-42');
        ws.untagEnemy('stalker-42');
        expect(ws.isEnemyTagged('stalker-42')).toBe(false);
    });

    it('re-tagging the same enemy refreshes the entry', () => {
        ws.tagEnemy('stalker-1');
        ws.tagEnemy('stalker-1'); // should not throw or duplicate
        expect(ws.getTaggedEnemyIds().size).toBe(1);
    });

    it('pruneExpiredTags() removes entries older than 10 minutes', () => {
        ws.tagEnemy('stalker-old');
        // Manually backdate the timestamp
        const ts = (ws as any).tagTimestamps as Map<string, number>;
        ts.set('stalker-old', Date.now() - 11 * 60 * 1000); // 11 min ago

        ws.pruneExpiredTags();
        expect(ws.isEnemyTagged('stalker-old')).toBe(false);
    });

    it('pruneExpiredTags() keeps fresh tags', () => {
        ws.tagEnemy('stalker-fresh');
        ws.pruneExpiredTags();
        expect(ws.isEnemyTagged('stalker-fresh')).toBe(true);
    });

    it('Phase 4.5: tagEnemy(id, r, c) stores real cell coordinates & timestamp and updates via updateTaggedEnemyLocation', () => {
        ws.tagEnemy('stalker-real', 12, 34);
        const locs1 = ws.getTaggedLocations();
        expect(locs1).toHaveLength(1);
        expect(locs1[0]).toMatchObject({ id: 'stalker-real', r: 12, c: 34 });
        const initialTs = locs1[0].timestamp;

        ws.updateTaggedEnemyLocation('stalker-real', 15, 36);
        const locs2 = ws.getTaggedLocations();
        expect(locs2[0]).toMatchObject({ id: 'stalker-real', r: 15, c: 36, timestamp: initialTs });
    });

    it('D14: blightSurge(3) prefers unprotected HUMAN frontier cells and protects Hollow Haven core', () => {
        const grid = ws.getGrid();
        for (let r = 0; r < 100; r++) {
            for (let c = 0; c < 100; c++) {
                grid[r][c].owner = Owner.BLIGHT;
            }
        }
        ws.initializeBaseZone(); // [48..52, 48..52] protected
        ws.updateCell(10, 10, Owner.HUMAN, false);
        ws.updateCell(10, 11, Owner.HUMAN, false);
        ws.updateCell(10, 12, Owner.HUMAN, false);

        ws.blightSurge(3);

        expect(ws.getCell(10, 10)?.owner).toBe(Owner.BLIGHT);
        expect(ws.getCell(10, 11)?.owner).toBe(Owner.BLIGHT);
        expect(ws.getCell(10, 12)?.owner).toBe(Owner.BLIGHT);
        expect(ws.getCell(50, 50)?.owner).toBe(Owner.HUMAN);
    });

    it('D13 & Phase 4.4: purifyArtery sets pendingBlightNight and autoLootFilter toggles persist through serialize/deserialize', () => {
        expect(ws.isBlightNightPending()).toBe(false);
        const { allPurified } = ws.purifyArtery(55, 55, 6);
        expect(allPurified).toBe(false);
        expect(ws.isBlightNightPending()).toBe(true);

        expect(ws.getAutoLootFilter()).toEqual({ scrap: true, wood: true, rubble: true });
        expect(ws.toggleAutoLootFilter('wood')).toBe(false);
        ws.tagEnemy('stalker-99', 42, 43);

        const data = ws.serialize();
        const ws2 = new WorldState();
        ws2.deserialize(data);

        expect(ws2.isBlightNightPending()).toBe(true);
        expect(ws2.getAutoLootFilter()).toEqual({ scrap: true, wood: false, rubble: true });
        expect(ws2.getTaggedLocations()[0]).toMatchObject({ id: 'stalker-99', r: 42, c: 43 });
    });
});

// ─── V1.2: World Age ──────────────────────────────────────────────────────────

describe('WorldState — World Age (V1.2)', () => {
    let ws: WorldState;
    beforeEach(() => { ws = new WorldState(); });

    it('starts at 0', () => {
        expect(ws.getWorldAgeMs()).toBe(0);
    });

    it('advances correctly', () => {
        ws.advanceWorldAge(3600000); // 1 hour
        ws.advanceWorldAge(3600000); // 1 hour
        expect(ws.getWorldAgeMs()).toBe(7200000);
    });
});

// ─── V1.2: Serialize / Deserialize round-trip ────────────────────────────────

describe('WorldState — Serialize / Deserialize round-trip (V1.2)', () => {
    it('preserves all V1.2 fields across a round-trip', () => {
        const ws = new WorldState();

        // Set some state
        ws.damageHeartStone(40);
        ws.decrementBlightPopulation(5);
        ws.tagEnemy('stalker-99');
        ws.addStructure(new Wall().toRecord(47, 50));
        ws.advanceWorldAge(86400000); // 1 day

        const data = ws.serialize();

        // Hydrate a fresh instance
        const ws2 = new WorldState();
        ws2.deserialize(data);

        expect(ws2.getHeartStoneHp()).toBe(60);
        expect(ws2.getIsHeartStoneFallen()).toBe(false);
        expect(ws2.getTotalBlightPopulation()).toBe(ws.getTotalBlightPopulation());
        expect(ws2.isEnemyTagged('stalker-99')).toBe(true);
        expect(ws2.getStructures()).toContainEqual(expect.objectContaining({ id: 'wall-47-50', type: 'wall' }));
        expect(ws2.getWorldAgeMs()).toBe(86400000);
    });

    it('serializes taggedEnemyIds as an array (JSON-safe)', () => {
        const ws = new WorldState();
        ws.tagEnemy('enemy-a');
        ws.tagEnemy('enemy-b');

        const data = ws.serialize();

        expect(Array.isArray(data.taggedEnemyIds)).toBe(true);
        expect(data.taggedEnemyIds).toContain('enemy-a');
        expect(data.taggedEnemyIds).toContain('enemy-b');
    });
});

describe('WorldState — Soft Game Over helpers', () => {
    it('finds a respawn cell at the map edge far from the base', () => {
        const ws = new WorldState();
        const cell = ws.findRespawnCellFarFromBase();

        expect(cell).not.toBeNull();
        expect(cell?.owner).not.toBe(Owner.MOUNTAIN);
        expect(cell?.owner).not.toBe(Owner.WATER);

        const center = 50;
        const distance = Math.sqrt((cell!.row - center) ** 2 + (cell!.col - center) ** 2);
        expect(distance).toBeGreaterThan(30);
    });

    it('corrupts the base zone back to BLIGHT', () => {
        const ws = new WorldState();
        ws.corruptBaseZone();

        for (let r = 48; r < 52; r++) {
            for (let c = 48; c < 52; c++) {
                expect(ws.getCell(r, c)?.owner).toBe(Owner.BLIGHT);
            }
        }
    });

    it('identifies base perimeter cells for fortification placement', () => {
        const ws = new WorldState();
        expect(ws.isBasePerimeterCell(47, 50)).toBe(true);
        expect(ws.isBasePerimeterCell(50, 50)).toBe(false);
        expect(ws.isBasePerimeterCell(30, 30)).toBe(false);
    });
});
