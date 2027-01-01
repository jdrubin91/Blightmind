import { describe, it, expect, vi } from 'vitest';
import { SUBWAY_SUMP_ZONE } from '../../world/zones/subway_sump';
import { OVERGROWN_AVENUE_ZONE } from '../../world/zones/overgrown_avenue';
import { getZoneById } from '../../world/ZoneRegistry';
import {
    buildCollisionGrid,
    buildMergedWallRects,
    hasLineOfSight,
    isSolidAtTile,
    isWallTileIndex,
    tileToWorldCenter
} from '../../world/CollisionUtil';
import { V3_SUBWAY_TILE } from '../../world/ZoneTypes';
import { ZoneLoader } from '../../world/ZoneLoader';
import { AssetManifest, V3_BOOT_ASSET_KEYS } from '../../config/AssetManifest';
import { registerV3Animations, V3_ASSET_KEYS } from '../../config/V3Assets';
import { computeActiveObjective, computeDerivedPlayerStats, evaluateQuestChapters } from '../../config/V3Data';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import { V3HudScene } from '../../scenes/V3HudScene';
import { PlayScene } from '../../scenes/PlayScene';
import { formatZoneDisplayName } from '../../scenes/TitleScene';

function bfsReachable(
    grid: boolean[][],
    startCol: number,
    startRow: number
): Set<string> {
    const visited = new Set<string>();
    if (isSolidAtTile(grid, startCol, startRow)) return visited;
    const queue: Array<[number, number]> = [[startCol, startRow]];
    visited.add(`${startCol},${startRow}`);

    const dirs: ReadonlyArray<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (queue.length > 0) {
        const [c, r] = queue.shift()!;
        for (const [dc, dr] of dirs) {
            const nc = c + dc;
            const nr = r + dr;
            const key = `${nc},${nr}`;
            if (visited.has(key)) continue;
            if (!isSolidAtTile(grid, nc, nr)) {
                visited.add(key);
                queue.push([nc, nr]);
            }
        }
    }
    return visited;
}

describe('V3-M3.2 Subway Sump (Blight Artery Dungeon #1), V3-ART-09b & HUD Layout', () => {
    it('registers V3-ART-09b sheets in lean V3 boot manifest (zero .wav) and registers all 6 sunken_conductor anims', () => {
        for (const key of [
            V3_ASSET_KEYS.TILES_SUBWAY_EXTRUDED,
            V3_ASSET_KEYS.SUBWAY_PROPS,
            V3_ASSET_KEYS.SUNKEN_CONDUCTOR
        ]) {
            expect(V3_BOOT_ASSET_KEYS.has(key), `Missing boot key ${key}`).toBe(true);
            const entry = AssetManifest.find((e) => e.key === key);
            expect(entry, `Missing AssetManifest entry ${key}`).toBeDefined();
            expect(entry?.type).not.toBe('audio');
        }

        const createdAnims = new Map<string, any>();
        const mockScene: any = {
            textures: {
                exists: () => true,
                get: (key: string) => ({ key })
            },
            anims: {
                exists: () => false,
                generateFrameNumbers: vi.fn((key: string, cfg: { start: number; end: number }) =>
                    Array.from({ length: cfg.end - cfg.start + 1 }, (_, i) => ({ key, frame: cfg.start + i }))
                ),
                create: vi.fn((cfg: any) => createdAnims.set(cfg.key, cfg))
            }
        };
        registerV3Animations(mockScene);

        expect(createdAnims.get('conductor_idle')?.frames.length).toBe(6);
        expect(createdAnims.get('conductor_telegraph')?.frames.length).toBe(3);
        expect(createdAnims.get('conductor_cleave')?.frames.length).toBe(3);
        expect(createdAnims.get('conductor_shockwave')?.frames.length).toBe(2);
        expect(createdAnims.get('conductor_stagger')?.frames.length).toBe(2);
        expect(createdAnims.get('conductor_dissolve')?.frames.length).toBe(2);
    });

    it('supports tileset-aware subway collision (walkable floors & bridge vs solid sump water, rails, masonry & bulkheads)', () => {
        // Walkable subway tiles
        for (let t = 0; t <= 7; t++) {
            expect(isWallTileIndex(t, 'subway'), `Tile ${t} should be walkable`).toBe(false);
        }
        for (const t of [
            V3_SUBWAY_TILE.EMPTY,
            V3_SUBWAY_TILE.CONDUIT_BRIDGE_H,
            V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN,
            V3_SUBWAY_TILE.CONDUIT_VENT,
            V3_SUBWAY_TILE.BULKHEAD_OPEN,
            V3_SUBWAY_TILE.EXIT_HATCH,
            V3_SUBWAY_TILE.DECAL_CRACKS,
            V3_SUBWAY_TILE.DECAL_GRIME_MOSS
        ]) {
            expect(isWallTileIndex(t, 'subway'), `Tile ${t} should be walkable`).toBe(false);
        }

        // Solid subway tiles
        for (const t of [
            V3_SUBWAY_TILE.SUMP_WATER,
            V3_SUBWAY_TILE.SUMP_WATER_RIPPLE,
            V3_SUBWAY_TILE.RAIL_TRACK_H,
            V3_SUBWAY_TILE.RAIL_TRACK_V,
            V3_SUBWAY_TILE.TRENCH_CURB_N,
            V3_SUBWAY_TILE.TRENCH_CURB_S,
            V3_SUBWAY_TILE.VOID_SUMP,
            V3_SUBWAY_TILE.WALL_TOP,
            V3_SUBWAY_TILE.WALL_TILE_CREAM,
            V3_SUBWAY_TILE.WALL_TILE_MOSS,
            V3_SUBWAY_TILE.WALL_TILE_BLIGHT,
            V3_SUBWAY_TILE.PILLAR_TOP,
            V3_SUBWAY_TILE.PILLAR_BASE,
            V3_SUBWAY_TILE.BULKHEAD_CLOSED
        ]) {
            expect(isWallTileIndex(t, 'subway'), `Tile ${t} should be solid`).toBe(true);
        }
    });

    it('validates 48x36 Subway Sump layout, walkable entities, LOS shielding, and Overgrown Avenue <-> Sump portals', () => {
        const zone = SUBWAY_SUMP_ZONE;
        expect(getZoneById('subway_sump').id).toBe('subway_sump');
        expect(formatZoneDisplayName('subway_sump')).toBe('Subway Sump');
        expect(zone.tileset).toBe('subway');
        expect(zone.musicSlot).toBe('dungeon');
        expect(zone.widthTiles).toBe(48);
        expect(zone.heightTiles).toBe(36);
        expect(zone.regions.length).toBe(7);

        const grid = buildCollisionGrid(zone);
        expect(isSolidAtTile(grid, zone.spawnTile.col, zone.spawnTile.row)).toBe(false);

        for (const e of zone.enemies) {
            expect(isSolidAtTile(grid, e.col, e.row), `Enemy ${e.id} inside solid tile`).toBe(false);
            for (const wp of e.patrolWaypoints ?? []) {
                expect(isSolidAtTile(grid, wp.col, wp.row), `Enemy ${e.id} waypoint inside solid tile`).toBe(false);
            }
        }
        for (const d of zone.destructibles) {
            expect(isSolidAtTile(grid, d.col, d.row), `Destructible ${d.id} inside solid tile`).toBe(false);
        }
        for (const inter of zone.interactables) {
            expect(isSolidAtTile(grid, inter.col, inter.row), `Interactable ${inter.id} inside solid tile`).toBe(false);
        }
        for (const p of zone.props) {
            expect(zone.walls[p.row][p.col], `Prop ${p.id} inside wall tile`).toBe(V3_SUBWAY_TILE.EMPTY);
        }

        // Static wall rects merge cleanly and exclude dynamic bridge/bulkhead gates
        const gateKeys = new Set<string>();
        for (const g of zone.gates) {
            for (const t of g.tiles) gateKeys.add(`${t.col},${t.row}`);
        }
        const rects = buildMergedWallRects(zone, gateKeys);
        expect(rects.length).toBeGreaterThan(15);

        // Zero wall-blind LOS from Entry Mezzanine spawn to NW Ash-Brute or SE Ash-Brute
        const spawnW = tileToWorldCenter(zone.spawnTile.col, zone.spawnTile.row, zone.tileSize);
        const nwBrute = zone.enemies.find((e) => e.id === 'sump_nw_brute')!;
        const nwBruteW = tileToWorldCenter(nwBrute.col, nwBrute.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnW.x, spawnW.y, nwBruteW.x, nwBruteW.y, zone.tileSize)).toBe(false);

        const seBrute = zone.enemies.find((e) => e.id === 'sump_drowned_brute')!;
        const seBruteW = tileToWorldCenter(seBrute.col, seBrute.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnW.x, spawnW.y, seBruteW.x, seBruteW.y, zone.tileSize)).toBe(false);

        // Bidirectional portal links with Overgrown Avenue
        const aveGrid = buildCollisionGrid(OVERGROWN_AVENUE_ZONE);
        const aveEntrance = OVERGROWN_AVENUE_ZONE.interactables.find((i) => i.id === 'avenue_subway_entrance')!;
        expect(aveEntrance.targetZoneId).toBe('subway_sump');
        expect(isSolidAtTile(grid, aveEntrance.targetCol!, aveEntrance.targetRow!)).toBe(false);

        const sumpExit = zone.interactables.find((i) => i.id === 'sump_exit_hatch')!;
        expect(sumpExit.targetZoneId).toBe('overgrown_avenue');
        expect(isSolidAtTile(aveGrid, sumpExit.targetCol!, sumpExit.targetRow!)).toBe(false);
    });

    it('proves full BFS reachability from spawn -> Switch A -> Conduit Bridge -> Switch B -> Relic Vault -> Heart-Beacon -> Return Shortcut', () => {
        const zone = SUBWAY_SUMP_ZONE;
        const capA = zone.interactables.find((i) => i.id === 'sump_capacitor_a')!;
        const capB = zone.interactables.find((i) => i.id === 'sump_capacitor_b')!;
        const chest = zone.interactables.find((i) => i.id === 'sump_relic_chest')!;
        const beacon = zone.interactables.find((i) => i.id === 'sump_heart_beacon')!;
        const lever = zone.interactables.find((i) => i.id === 'sump_shortcut_lever')!;
        const exitHatch = zone.interactables.find((i) => i.id === 'sump_exit_hatch')!;

        // Phase 1: All gates closed -> Entry, West Concourse, and Capacitor Switch A reachable; East & Vault blocked
        const gridClosed = buildCollisionGrid(zone, new Set());
        const reach1 = bfsReachable(gridClosed, zone.spawnTile.col, zone.spawnTile.row);
        expect(reach1.has(`${exitHatch.col},${exitHatch.row}`)).toBe(true);
        expect(reach1.has(`${capA.col},${capA.row}`)).toBe(true);
        expect(reach1.has(`${capB.col},${capB.row}`)).toBe(false);
        expect(reach1.has(`${chest.col},${chest.row}`)).toBe(false);
        expect(reach1.has(`${beacon.col},${beacon.row}`)).toBe(false);
        expect(reach1.has(`${lever.col},${lever.row}`)).toBe(false);

        // Phase 2: Energize Capacitor Switch A -> Conduit Bridge opens -> Capacitor Switch B, Heart-Beacon & Shortcut Lever reachable; Relic Vault still sealed
        const gridBridge = buildCollisionGrid(zone, new Set(['sump_bridge_west']));
        const reach2 = bfsReachable(gridBridge, zone.spawnTile.col, zone.spawnTile.row);
        expect(reach2.has(`${capB.col},${capB.row}`)).toBe(true);
        expect(reach2.has(`${beacon.col},${beacon.row}`)).toBe(true);
        expect(reach2.has(`${lever.col},${lever.row}`)).toBe(true);
        expect(reach2.has(`${chest.col},${chest.row}`)).toBe(false);

        // Phase 3: Energize Capacitor Switch B -> North Pump Bulkhead opens -> Relic Chest #4 reachable!
        const gridVault = buildCollisionGrid(zone, new Set(['sump_bridge_west', 'sump_north_bulkhead']));
        const reach3 = bfsReachable(gridVault, zone.spawnTile.col, zone.spawnTile.row);
        expect(reach3.has(`${chest.col},${chest.row}`)).toBe(true);

        // Phase 4: Pull Return Bulkhead Lever -> Direct shortcut across (15, 29) back to Entry Mezzanine without crossing North Bridge!
        const gridReturnOnly = buildCollisionGrid(zone, new Set(['sump_return_bulkhead']));
        const reachReturn = bfsReachable(gridReturnOnly, lever.col, lever.row);
        expect(reachReturn.has(`${zone.spawnTile.col},${zone.spawnTile.row}`)).toBe(true);
        expect(reachReturn.has(`${exitHatch.col},${exitHatch.row}`)).toBe(true);
    });

    it('computes Old Engineers Arc Coil stats, Chapter V Quest Progression, and zero dev/WIP placeholder strings', () => {
        const stats = computeDerivedPlayerStats({ bowLevel: 0, spoolLevel: 0, cloakLevel: 0 }, ['conduit_arc_coil']);
        expect(stats.hasArcCoil).toBe(true);
        expect(stats.shockBoltChainTargets).toBe(GameConfig.v3.bow.shockBolt.chainMaxTargets + 1);
        expect(stats.shockBoltChainDamage).toBe(GameConfig.v3.bow.shockBolt.chainDamage + 16);
        expect(stats.shockBoltChainRadiusPx).toBe(Math.round(GameConfig.v3.bow.shockBolt.chainRadiusPx * 1.18));
        expect(stats.sparkyRadiusPx).toBe(Math.round(GameConfig.v3.sparky.arcPulseRadiusPx * 1.18));

        expect(computeActiveObjective('subway_sump', {}, [])).toContain('Capacitor Switch A');
        expect(computeActiveObjective('subway_sump', { sump_bridge_active: true }, [])).toContain('Capacitor Switch B');
        expect(computeActiveObjective('subway_sump', { sump_bridge_active: true, sump_north_bulkhead_open: true }, [])).toContain('Relic');
        expect(computeActiveObjective('subway_sump', { sump_bridge_active: true, sump_north_bulkhead_open: true }, ['conduit_arc_coil'])).toContain('Heart-Beacon');
        expect(computeActiveObjective('subway_sump', { sump_bridge_active: true, sump_north_bulkhead_open: true, subway_beacon_lit: true }, ['conduit_arc_coil'])).toContain('Platform Zero');

        const ch5 = evaluateQuestChapters(
            {
                entered_subway_sump: true,
                sump_bridge_active: true,
                subway_beacon_lit: true,
                boss_sunken_conductor_defeated: true,
                artery_1_severed: true,
                returned_blooming_haven: true
            },
            ['conduit_arc_coil']
        ).find((c) => c.id === 'ch5_subway_sump');
        expect(ch5?.completed).toBe(true);

        // Lore check: zero dev/WIP placeholder strings in Subway Sump dialogue
        const allDialogue = SUBWAY_SUMP_ZONE.interactables
            .flatMap((i) => i.dialoguePages ?? [])
            .join(' ');
        expect(allDialogue.toLowerCase()).not.toContain('not implemented');
        expect(allDialogue.toLowerCase()).not.toContain('coming soon');
        expect(allDialogue.toLowerCase()).not.toContain('todo');
    });

    it('fixes P2 Minor: V3HudScene right-aligns 3-digit & 4-digit Threads cleanly left of [ESC] with zero overlap on desktop & compact mobile', () => {
        const testLayout = (viewportW: number, viewportH: number, threadsVal: number) => {
            const hud = new V3HudScene() as any;
            hud.cameras = { main: { width: viewportW, height: viewportH, setZoom: vi.fn() } };
            hud.registry = { set: vi.fn(), get: vi.fn() };
            hud.game = { events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() } };
            hud.events = { on: vi.fn() };
            hud.textures = {
                exists: vi.fn(() => true),
                get: vi.fn((key: string) => ({ key }))
            };
            hud.input = { keyboard: { on: vi.fn(), off: vi.fn() } };
            hud.tweens = { killTweensOf: vi.fn(), add: vi.fn() };
            hud.time = { delayedCall: vi.fn() };

            const makeDisplayObj = (x: number, y: number, initTxt = '') => {
                const obj: any = {
                    x,
                    y,
                    text: initTxt,
                    originX: 0.5,
                    scaleX: 1,
                    width: initTxt ? initTxt.length * 8 + 16 : 20,
                    setOrigin: vi.fn(function (this: any, ox: number) { this.originX = ox; return this; }),
                    setScale: vi.fn(function (this: any, s: number) { this.scaleX = s; return this; }),
                    setDepth: vi.fn().mockReturnThis(),
                    setInteractive: vi.fn().mockReturnThis(),
                    setPadding: vi.fn(function (this: any, l: number, _t: number, r: number) {
                        this.width = (this.text.length * 8) + l + r;
                        return this;
                    }),
                    setPosition: vi.fn(function (this: any, nx: number, ny: number) { this.x = nx; this.y = ny; return this; }),
                    setText: vi.fn(function (this: any, t: string) {
                        this.text = t;
                        this.width = Math.max(12, t.length * 10);
                        return this;
                    }),
                    setColor: vi.fn().mockReturnThis(),
                    setVisible: vi.fn().mockReturnThis(),
                    setAlpha: vi.fn().mockReturnThis(),
                    setFontSize: vi.fn().mockReturnThis(),
                    on: vi.fn().mockReturnThis()
                };
                return obj;
            };

            hud.add = {
                graphics: vi.fn(() => ({
                    setDepth: vi.fn().mockReturnThis(),
                    clear: vi.fn().mockReturnThis(),
                    fillStyle: vi.fn().mockReturnThis(),
                    fillRect: vi.fn().mockReturnThis(),
                    fillRoundedRect: vi.fn().mockReturnThis(),
                    fillCircle: vi.fn().mockReturnThis(),
                    lineStyle: vi.fn().mockReturnThis(),
                    strokeRect: vi.fn().mockReturnThis(),
                    strokeRoundedRect: vi.fn().mockReturnThis(),
                    strokeCircle: vi.fn().mockReturnThis(),
                    lineBetween: vi.fn().mockReturnThis(),
                    beginPath: vi.fn().mockReturnThis(),
                    moveTo: vi.fn().mockReturnThis(),
                    lineTo: vi.fn().mockReturnThis(),
                    closePath: vi.fn().mockReturnThis(),
                    fillPath: vi.fn().mockReturnThis(),
                    strokePath: vi.fn().mockReturnThis()
                })),
                rectangle: vi.fn(() => makeDisplayObj(0, 0)),
                image: vi.fn((x: number, y: number) => makeDisplayObj(x, y)),
                text: vi.fn((x: number, y: number, txt: string) => makeDisplayObj(x, y, txt)),
                container: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setAlpha: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis() }))
            };

            hud.create();
            hud.lastState = { ...hud.lastState, threads: threadsVal };
            hud.redrawHud();

            const pauseBtn = hud.pauseBtn;
            const threadsText = hud.threadsText;
            const threadsIcon = hud.threadsIcon;

            const pauseLeftEdge = pauseBtn.x - pauseBtn.width;
            expect(threadsText.originX).toBe(1);
            expect(threadsText.x).toBeLessThan(pauseLeftEdge);
            expect(threadsIcon.x).toBeLessThan(threadsText.x - threadsText.width);
        };

        testLayout(1280, 720, 125);
        testLayout(1280, 720, 9999);
        testLayout(390, 844, 125);
        testLayout(390, 844, 1000);
    });

    it('PlayScene activates Capacitor Switch both by arrow hit and by direct interaction, opening the gate & granting +15E', () => {
        const scene = new PlayScene() as any;
        const openGateMock = vi.fn(() => true);
        const gainEnergyMock = vi.fn();
        const syncHudMock = vi.fn();
        const persistMock = vi.fn();
        const emitMock = vi.fn();

        const capInter: any = {
            id: 'sump_capacitor_a',
            def: {
                id: 'sump_capacitor_a',
                kind: 'capacitor_switch',
                col: 16,
                row: 5,
                promptLabel: 'Energize Capacitor Switch A',
                targetGateId: 'sump_bridge_west',
                flagKey: 'sump_bridge_active'
            },
            sprite: {
                texture: { key: V3_ASSET_KEYS.SUBWAY_PROPS },
                setFrame: vi.fn()
            },
            glow: { setFillStyle: vi.fn(), setRadius: vi.fn() },
            x: 528,
            y: 176,
            used: false
        };

        scene.loadedZone = {
            openGate: openGateMock,
            destructibles: [],
            interactables: [capInter],
            collisionGrid: [[false]]
        };
        scene.saveData = {
            pulledLevers: [],
            flags: {},
            threads: 0,
            unlockedCodex: []
        };
        scene.player = {
            x: 500,
            y: 176,
            fsm: { gainThreadEnergy: gainEnergyMock },
            isSparkyAwakened: () => false
        };
        scene.enemies = [];
        scene.cameras = { main: { shake: vi.fn() } };
        scene.game = { events: { emit: emitMock } };
        scene.add = {
            circle: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setBlendMode: vi.fn().mockReturnThis() })),
            text: vi.fn(() => ({ setOrigin: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(), destroy: vi.fn() }))
        };
        scene.tweens = { add: vi.fn() };
        scene.spawnImpactVfx = vi.fn();
        scene.spawnFloatingNumber = vi.fn();
        scene.syncHudImmediate = syncHudMock;
        scene.persistSave = persistMock;

        // 1. Trigger via direct interaction
        scene.triggerInteractable(capInter);
        expect(capInter.used).toBe(true);
        expect(capInter.sprite.setFrame).toHaveBeenCalledWith(1);
        expect(openGateMock).toHaveBeenCalledWith('sump_bridge_west');
        expect(scene.saveData.flags.sump_bridge_active).toBe(true);
        expect(scene.saveData.pulledLevers).toContain('sump_capacitor_a');
        expect(gainEnergyMock).toHaveBeenCalledWith(15);
        expect(emitMock).toHaveBeenCalledWith(Events.V3_GATE_OPENED, { gateId: 'sump_bridge_west' });

        // 2. Trigger Switch B via arrow hit in updateArrows
        const capB: any = {
            id: 'sump_capacitor_b',
            def: {
                id: 'sump_capacitor_b',
                kind: 'capacitor_switch',
                col: 33,
                row: 5,
                promptLabel: 'Energize Capacitor Switch B',
                targetGateId: 'sump_north_bulkhead',
                flagKey: 'sump_north_bulkhead_open'
            },
            sprite: {
                texture: { key: V3_ASSET_KEYS.SUBWAY_PROPS },
                setFrame: vi.fn()
            },
            glow: { setFillStyle: vi.fn(), setRadius: vi.fn() },
            x: 200,
            y: 200,
            used: false
        };
        scene.loadedZone.interactables = [capB];
        scene.loadedZone.collisionGrid = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => false));
        scene.arrows = [
            {
                sprite: { setPosition: vi.fn(), destroy: vi.fn() },
                arrowType: 'white_root',
                x: 196,
                y: 200,
                vx: 500,
                vy: 0,
                damage: 16,
                postureDamage: 14,
                knockback: 100,
                charged: false,
                pierceRemaining: 0,
                hitIds: new Set(),
                lifeMs: 500,
                trailAccumMs: 0
            }
        ];

        scene.updateArrows(16);
        expect(capB.used).toBe(true);
        expect(openGateMock).toHaveBeenCalledWith('sump_north_bulkhead');
        expect(scene.saveData.flags.sump_north_bulkhead_open).toBe(true);
        expect(scene.arrows.length).toBe(0);
    });

    it('P2 visual polish: hides sump_exit_hatch plinth sprite while keeping glow, caps (15,34) with WALL_TOP, breaks up blight floor, and separates toast/banner Y', () => {
        // 1. sump_exit_hatch has hideSprite: true and ZoneLoader hides its sprite cleanly while keeping glow
        const sumpExit = SUBWAY_SUMP_ZONE.interactables.find((i) => i.id === 'sump_exit_hatch')!;
        expect(sumpExit.hideSprite).toBe(true);
        expect(SUBWAY_SUMP_ZONE.ground[sumpExit.row][sumpExit.col]).toBe(V3_SUBWAY_TILE.EXIT_HATCH);

        const makeObj = () => {
            const obj: any = {
                visible: true,
                setDepth: vi.fn().mockReturnThis(),
                setOrigin: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                setFlipX: vi.fn().mockReturnThis(),
                setBlendMode: vi.fn().mockReturnThis(),
                setTint: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                setVisible: vi.fn(function (this: any, v: boolean) {
                    this.visible = v;
                    return this;
                }),
                play: vi.fn().mockReturnThis()
            };
            return obj;
        };
        const mockScene: any = {
            textures: { exists: vi.fn(() => false) },
            anims: { exists: vi.fn(() => false) },
            tweens: { add: vi.fn() },
            physics: {
                add: {
                    staticGroup: vi.fn(() => ({ add: vi.fn(), remove: vi.fn() })),
                    existing: vi.fn()
                }
            },
            add: {
                zone: vi.fn(() => makeObj()),
                image: vi.fn(() => makeObj()),
                sprite: vi.fn(() => makeObj()),
                circle: vi.fn(() => makeObj())
            }
        };
        const loaded = ZoneLoader.load(mockScene, SUBWAY_SUMP_ZONE);
        const loadedExit = loaded.interactables.find((i) => i.def.id === 'sump_exit_hatch')!;
        expect(loadedExit.sprite).toBeDefined();
        expect(loadedExit.sprite.setVisible).toHaveBeenCalledWith(false);
        expect(loadedExit.sprite.visible).toBe(false);
        expect(loadedExit.glow).toBeDefined();

        // 2. Tile (15, 34) wall cap is WALL_TOP and NW/SE blight floor patches are broken up organically
        expect(SUBWAY_SUMP_ZONE.walls[34][15]).toBe(V3_SUBWAY_TILE.WALL_TOP);

        const seBlightTypes = new Set<number>();
        const seDecalTypes = new Set<number>();
        let pulseCountSE = 0;
        for (let r = 25; r <= 31; r++) {
            for (let c = 37; c <= 45; c++) {
                const g = SUBWAY_SUMP_ZONE.ground[r][c];
                seBlightTypes.add(g);
                if (g === V3_SUBWAY_TILE.BLIGHT_FLOOR_PULSE) pulseCountSE++;
                seDecalTypes.add(SUBWAY_SUMP_ZONE.decals[r][c]);
            }
        }
        expect(seBlightTypes.has(V3_SUBWAY_TILE.BLIGHT_FLOOR)).toBe(true);
        expect(seBlightTypes.has(V3_SUBWAY_TILE.BLIGHT_FLOOR_PULSE)).toBe(true);
        expect(seBlightTypes.has(V3_SUBWAY_TILE.PLATFORM_CRACKED)).toBe(true);
        expect(seDecalTypes.has(V3_SUBWAY_TILE.DECAL_BLIGHT_VEIN)).toBe(true);
        expect(pulseCountSE).toBeLessThan(16); // No solid 4x4 block of pulse tiles

        // 3. Toast vs Zone Banner vertical clearance on both desktop and compact mobile
        for (const [vw, vh] of [[1280, 720], [390, 844]] as const) {
            const hud = new V3HudScene() as any;
            hud.cameras = { main: { width: vw, height: vh, setZoom: vi.fn() } };
            hud.registry = { set: vi.fn(), get: vi.fn() };
            hud.game = { events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() } };
            hud.events = { on: vi.fn() };
            hud.textures = { exists: vi.fn(() => false) };
            hud.input = { keyboard: { on: vi.fn(), off: vi.fn() } };
            hud.tweens = { killTweensOf: vi.fn(), add: vi.fn() };
            hud.time = { delayedCall: vi.fn() };

            const fillRectCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
            const makeHudObj = (x: number, y: number, txt = '') => ({
                x, y, text: txt, width: 20,
                setOrigin: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setInteractive: vi.fn().mockReturnThis(),
                setPadding: vi.fn().mockReturnThis(),
                setPosition: vi.fn(function (this: any, nx: number, ny: number) { this.x = nx; this.y = ny; return this; }),
                setText: vi.fn(function (this: any, t: string) { this.text = t; return this; }),
                setColor: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                setFontSize: vi.fn().mockReturnThis(),
                on: vi.fn().mockReturnThis()
            });
            hud.add = {
                graphics: vi.fn(() => ({
                    setDepth: vi.fn().mockReturnThis(),
                    clear: vi.fn().mockReturnThis(),
                    fillStyle: vi.fn().mockReturnThis(),
                    fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
                        fillRectCalls.push({ x, y, w, h });
                    }),
                    fillRoundedRect: vi.fn().mockReturnThis(),
                    fillCircle: vi.fn().mockReturnThis(),
                    lineStyle: vi.fn().mockReturnThis(),
                    strokeRect: vi.fn().mockReturnThis(),
                    strokeRoundedRect: vi.fn().mockReturnThis(),
                    strokeCircle: vi.fn().mockReturnThis(),
                    lineBetween: vi.fn().mockReturnThis(),
                    beginPath: vi.fn().mockReturnThis(),
                    moveTo: vi.fn().mockReturnThis(),
                    lineTo: vi.fn().mockReturnThis(),
                    closePath: vi.fn().mockReturnThis(),
                    fillPath: vi.fn().mockReturnThis(),
                    strokePath: vi.fn().mockReturnThis()
                })),
                rectangle: vi.fn(() => makeHudObj(0, 0)),
                image: vi.fn((x: number, y: number) => makeHudObj(x, y)),
                text: vi.fn((x: number, y: number, txt: string) => makeHudObj(x, y, txt)),
                container: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setAlpha: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis() }))
            };
            hud.create();
            const bannerRect = fillRectCalls.find((r) => r.w === 420 && r.h === 48)!;
            expect(bannerRect).toBeDefined();
            // Toast center sits cleanly below objectiveText.y AND + ~20px half-height stays cleanly above banner top edge
            expect(hud.toastText.y).toBeGreaterThan(hud.objectiveText.y + 16);
            expect(hud.toastText.y + 20).toBeLessThan(bannerRect.y);
            expect(hud.bannerTitle.y).toBeGreaterThan(bannerRect.y);
        }
    });
});
