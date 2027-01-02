import { describe, it, expect, vi, afterEach } from 'vitest';
import { SUNKEN_RAILYARD_ZONE } from '../../world/zones/sunken_railyard';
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
import { V3_RAILYARD_PROP_FRAME, V3_RAILYARD_TILE, V3_PROP_FRAME } from '../../world/ZoneTypes';
import { ZoneLoader } from '../../world/ZoneLoader';
import { AssetManifest, V3_BOOT_ASSET_KEYS } from '../../config/AssetManifest';
import { registerV3Animations, V3_ASSET_KEYS } from '../../config/V3Assets';
import {
    computeActiveObjective,
    computeDerivedPlayerStats,
    evaluateQuestChapters,
    V3_BESTIARY_ENTRIES,
    V3_CODEX_ENTRIES,
    V3_RELICS
} from '../../config/V3Data';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import { PlayerStateMachine } from '../../combat/PlayerStateMachine';
import { EnemyV3, isRalliedBySignalAlpha } from '../../ai/EnemyV3';
import { EncounterDirector } from '../../ai/EncounterDirector';
import { PlayScene } from '../../scenes/PlayScene';
import { V3HudScene } from '../../scenes/V3HudScene';
import { MetaModalOverlay } from '../../ui/MetaModalOverlay';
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

function createMockEnemyScene(): any {
    const makeDisplayObj = (x = 0, y = 0) => ({
        x,
        y,
        alpha: 1,
        visible: true,
        flipX: false,
        body: {
            setSize: vi.fn(),
            setOffset: vi.fn(),
            setVelocity: vi.fn(),
            enable: true,
            velocity: { x: 0, y: 0 }
        },
        setOrigin: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setCollideWorldBounds: vi.fn().mockReturnThis(),
        setAlpha: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setVisible: vi.fn(function (this: any, v: boolean) {
            this.visible = v;
            return this;
        }),
        setActive: vi.fn().mockReturnThis(),
        setFlipX: vi.fn(function (this: any, fx: boolean) {
            this.flipX = fx;
            return this;
        }),
        setTint: vi.fn().mockReturnThis(),
        clearTint: vi.fn().mockReturnThis(),
        setFrame: vi.fn().mockReturnThis(),
        setPosition: vi.fn(function (this: any, nx: number, ny: number) {
            this.x = nx;
            this.y = ny;
            return this;
        }),
        setText: vi.fn().mockReturnThis(),
        setColor: vi.fn().mockReturnThis(),
        setVelocity: vi.fn(function (this: any, vx: number, vy: number) {
            this.body.velocity.x = vx;
            this.body.velocity.y = vy;
            return this;
        }),
        play: vi.fn().mockReturnThis(),
        once: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
        clear: vi.fn().mockReturnThis(),
        fillStyle: vi.fn().mockReturnThis(),
        lineStyle: vi.fn().mockReturnThis(),
        fillRect: vi.fn().mockReturnThis(),
        fillCircle: vi.fn().mockReturnThis(),
        strokeCircle: vi.fn().mockReturnThis(),
        lineBetween: vi.fn().mockReturnThis(),
        beginPath: vi.fn().mockReturnThis(),
        moveTo: vi.fn().mockReturnThis(),
        lineTo: vi.fn().mockReturnThis(),
        closePath: vi.fn().mockReturnThis(),
        fillPath: vi.fn().mockReturnThis()
    });

    const animsSet = new Set([
        'stalker_prowl',
        'stalker_telegraph',
        'stalker_lunge',
        'stalker_recover',
        'sigalpha_stride',
        'sigalpha_windup',
        'sigalpha_pulse',
        'sigalpha_stagger'
    ]);

    return {
        textures: {
            exists: vi.fn(() => true),
            get: vi.fn((key: string) => ({ key }))
        },
        anims: {
            exists: vi.fn((key: string) => animsSet.has(key)),
            stop: vi.fn()
        },
        physics: {
            add: {
                existing: vi.fn((obj: any) => {
                    obj.body = {
                        ...(obj.body ?? {}),
                        setSize: vi.fn(),
                        setOffset: vi.fn(),
                        setVelocity: vi.fn(),
                        enable: true,
                        velocity: obj.body?.velocity ?? { x: 0, y: 0 }
                    };
                    obj.setFlipX = obj.setFlipX ?? function (this: any, fx: boolean) {
                        this.flipX = fx;
                        return this;
                    };
                    obj.play = obj.play ?? vi.fn().mockReturnThis();
                    obj.setFrame = obj.setFrame ?? vi.fn().mockReturnThis();
                })
            }
        },
        add: {
            existing: vi.fn(),
            image: vi.fn((x: number, y: number) => makeDisplayObj(x, y)),
            sprite: vi.fn((x: number, y: number) => makeDisplayObj(x, y)),
            graphics: vi.fn(() => makeDisplayObj(0, 0)),
            text: vi.fn((x: number, y: number) => makeDisplayObj(x, y))
        },
        tweens: { add: vi.fn() },
        time: { delayedCall: vi.fn() },
        cameras: { main: { shake: vi.fn() } },
        registry: { get: vi.fn() },
        game: { events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } }
    };
}

describe('V3-M4.1 Zone 2 — Sunken Rail Yard, Stitch-Stalker, Signal-Alpha & Relics #7/#8', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('registers V3-ART-09 (Part 1) assets in lean boot manifest (zero .wav) and registers Stitch-Stalker & Signal-Alpha animations', () => {
        for (const key of [
            V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED,
            V3_ASSET_KEYS.RAILYARD_PROPS,
            V3_ASSET_KEYS.STITCH_STALKER,
            V3_ASSET_KEYS.SIGNAL_ALPHA_V3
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

        expect(createdAnims.get('stalker_prowl')?.frames.length).toBe(2);
        expect(createdAnims.get('stalker_telegraph')?.frames.length).toBe(1);
        expect(createdAnims.get('stalker_lunge')?.frames.length).toBe(2);
        expect(createdAnims.get('stalker_recover')?.frames.length).toBe(1);

        expect(createdAnims.get('sigalpha_stride')?.frames.length).toBe(2);
        expect(createdAnims.get('sigalpha_windup')?.frames.length).toBe(2);
        expect(createdAnims.get('sigalpha_pulse')?.frames.length).toBe(1);
        expect(createdAnims.get('sigalpha_stagger')?.frames.length).toBe(1);
    });

    it('supports tileset-aware railyard collision and ZoneLoader extruded tileset + railyard_props wiring', () => {
        for (let t = 0; t <= 7; t++) {
            expect(isWallTileIndex(t, 'railyard'), `Tile ${t} should be walkable`).toBe(false);
        }
        for (const t of [
            V3_RAILYARD_TILE.EMPTY,
            V3_RAILYARD_TILE.RAIL_BRIDGE_H,
            V3_RAILYARD_TILE.RAIL_BARRIER_OPEN,
            V3_RAILYARD_TILE.VIADUCT_ARCH_PORTAL,
            V3_RAILYARD_TILE.DECAL_BLIGHT_SPORE_VEIN,
            V3_RAILYARD_TILE.RAIL_CONDUIT_STRIP,
            V3_RAILYARD_TILE.DECAL_GRAVEL_CRACKS,
            V3_RAILYARD_TILE.DECAL_MOSS_WEEDS
        ]) {
            expect(isWallTileIndex(t, 'railyard'), `Tile ${t} should be walkable`).toBe(false);
        }

        for (const t of [
            V3_RAILYARD_TILE.FLOODED_WATER,
            V3_RAILYARD_TILE.FLOODED_WATER_RIPPLE,
            V3_RAILYARD_TILE.RAIL_TRACK_H,
            V3_RAILYARD_TILE.RAIL_TRACK_V,
            V3_RAILYARD_TILE.VIADUCT_CURB_N,
            V3_RAILYARD_TILE.VIADUCT_CURB_S,
            V3_RAILYARD_TILE.VOID_TRENCH,
            V3_RAILYARD_TILE.BOXCAR_WALL_TOP,
            V3_RAILYARD_TILE.CARGO_WALL_TEAL,
            V3_RAILYARD_TILE.CARGO_WALL_OCHRE,
            V3_RAILYARD_TILE.RETAINING_WALL_BLIGHT,
            V3_RAILYARD_TILE.GANTRY_PILLAR_TOP,
            V3_RAILYARD_TILE.GANTRY_PILLAR_BASE,
            V3_RAILYARD_TILE.RAIL_BARRIER_CLOSED
        ]) {
            expect(isWallTileIndex(t, 'railyard'), `Tile ${t} should be solid`).toBe(true);
        }

        const addTilesetSpy = vi.fn(() => ({}));
        const makeObj = () => ({
            setDepth: vi.fn().mockReturnThis(),
            setOrigin: vi.fn().mockReturnThis(),
            setPosition: vi.fn().mockReturnThis(),
            setFlipX: vi.fn().mockReturnThis(),
            setBlendMode: vi.fn().mockReturnThis(),
            setTint: vi.fn().mockReturnThis(),
            setAlpha: vi.fn().mockReturnThis(),
            setVisible: vi.fn().mockReturnThis(),
            play: vi.fn().mockReturnThis()
        });
        const spriteCalls: Array<{ key: string; frame: number }> = [];
        const mockScene: any = {
            textures: { exists: vi.fn(() => true), get: vi.fn((k: string) => ({ key: k })) },
            anims: { exists: vi.fn(() => false) },
            tweens: { add: vi.fn() },
            make: {
                tilemap: vi.fn(() => ({
                    addTilesetImage: addTilesetSpy,
                    createLayer: vi.fn(() => ({ setDepth: vi.fn(), putTileAt: vi.fn() }))
                }))
            },
            physics: {
                add: {
                    staticGroup: vi.fn(() => ({ add: vi.fn(), remove: vi.fn() })),
                    existing: vi.fn()
                }
            },
            add: {
                zone: vi.fn(() => makeObj()),
                image: vi.fn(() => makeObj()),
                sprite: vi.fn((_x: number, _y: number, key: string, frame: number) => {
                    spriteCalls.push({ key, frame });
                    return makeObj();
                }),
                circle: vi.fn(() => makeObj())
            }
        };

        ZoneLoader.load(mockScene, SUNKEN_RAILYARD_ZONE);
        expect(addTilesetSpy).toHaveBeenCalledWith(
            V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED,
            V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED,
            32,
            32,
            1,
            2
        );
        expect(
            spriteCalls.some(
                (s) => s.key === V3_ASSET_KEYS.RAILYARD_PROPS && s.frame === V3_RAILYARD_PROP_FRAME.SIGNAL_OFF
            )
        ).toBe(true);
        expect(
            spriteCalls.some(
                (s) => s.key === V3_ASSET_KEYS.RAILYARD_PROPS && s.frame === V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE
            )
        ).toBe(true);
        expect(
            spriteCalls.some(
                (s) => s.key === V3_ASSET_KEYS.RAILYARD_PROPS && s.frame === V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM
            )
        ).toBe(true);
    });

    it('validates 56x36 Sunken Rail Yard layout, walkable entities, LOS shielding, and Overgrown Avenue North Viaduct Portal lock/unlock', () => {
        const zone = SUNKEN_RAILYARD_ZONE;
        expect(getZoneById('sunken_railyard').id).toBe('sunken_railyard');
        expect(formatZoneDisplayName('sunken_railyard')).toBe('Sunken Rail Yard');
        expect(zone.tileset).toBe('railyard');
        expect(zone.musicSlot).toBe('overworld');
        expect(zone.widthTiles).toBe(56);
        expect(zone.heightTiles).toBe(36);
        expect(zone.regions.length).toBe(5);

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
            expect(zone.walls[p.row][p.col], `Prop ${p.id} inside wall tile`).toBe(V3_RAILYARD_TILE.EMPTY);
        }

        const gateKeys = new Set<string>();
        for (const g of zone.gates) {
            for (const t of g.tiles) gateKeys.add(`${t.col},${t.row}`);
        }
        expect(buildMergedWallRects(zone, gateKeys).length).toBeGreaterThan(15);

        // Spawn shielded from Corridor Stitch-Stalker & Tower Signal-Alpha LOS
        const spawnW = tileToWorldCenter(zone.spawnTile.col, zone.spawnTile.row, zone.tileSize);
        const towerAlpha = zone.enemies.find((e) => e.id === 'railyard_tower_alpha')!;
        const towerAlphaW = tileToWorldCenter(towerAlpha.col, towerAlpha.row, zone.tileSize);
        expect(hasLineOfSight(grid, spawnW.x, spawnW.y, towerAlphaW.x, towerAlphaW.y, zone.tileSize)).toBe(false);

        // Bidirectional North Viaduct Portal link with Overgrown Avenue (requires artery_1_severed!)
        const aveGrid = buildCollisionGrid(OVERGROWN_AVENUE_ZONE);
        const northPortal = OVERGROWN_AVENUE_ZONE.interactables.find((i) => i.id === 'avenue_to_railyard_portal')!;
        expect(northPortal).toBeDefined();
        expect(northPortal.col).toBe(29);
        expect(northPortal.row).toBe(4);
        expect(northPortal.targetZoneId).toBe('sunken_railyard');
        expect(northPortal.targetCol).toBe(5);
        expect(northPortal.targetRow).toBe(30);
        expect(northPortal.requiresFlag).toBe('artery_1_severed');
        expect(isSolidAtTile(aveGrid, northPortal.col, northPortal.row)).toBe(false);
        expect(isSolidAtTile(grid, northPortal.targetCol!, northPortal.targetRow!)).toBe(false);

        const returnPortal = zone.interactables.find((i) => i.id === 'railyard_to_avenue_portal')!;
        expect(returnPortal.targetZoneId).toBe('overgrown_avenue');
        expect(isSolidAtTile(aveGrid, returnPortal.targetCol!, returnPortal.targetRow!)).toBe(false);

        // Verify PlayScene blocks avenue_to_railyard_portal without artery_1_severed and transitions when severed
        const ps = new PlayScene() as any;
        const transitionMock = vi.fn();
        const emitMock = vi.fn();
        ps.saveData = { flags: {} };
        ps.game = { events: { emit: emitMock } };
        ps.transitionToZone = transitionMock;

        ps.triggerInteractable({ def: northPortal });
        expect(transitionMock).not.toHaveBeenCalled();
        expect(emitMock).toHaveBeenCalledWith(Events.V3_TOAST, northPortal.lockedToast);

        ps.saveData.flags.artery_1_severed = true;
        ps.triggerInteractable({ def: northPortal });
        expect(transitionMock).toHaveBeenCalledWith('sunken_railyard', 5, 30);
    });

    it('proves full BFS reachability across Signal A -> Rail Bridge -> Signal B -> Relic Alcoves -> Heart-Beacon -> Return Shortcut', () => {
        const zone = SUNKEN_RAILYARD_ZONE;
        const sigA = zone.interactables.find((i) => i.id === 'railyard_signal_a')!;
        const sigB = zone.interactables.find((i) => i.id === 'railyard_signal_b')!;
        const beacon = zone.interactables.find((i) => i.id === 'railyard_heart_beacon')!;
        const lever = zone.interactables.find((i) => i.id === 'railyard_shortcut_lever')!;
        const stitchChest = zone.interactables.find((i) => i.id === 'railyard_stitch_chest')!;
        const signalChest = zone.interactables.find((i) => i.id === 'railyard_signal_chest')!;
        const bulkhead = zone.interactables.find((i) => i.id === 'railyard_concourse_bulkhead')!;

        // Phase 1: All gates closed -> Arrival, Corridor & Switch Tower reachable; East Yard & Alcoves blocked
        const reach1 = bfsReachable(buildCollisionGrid(zone, new Set()), zone.spawnTile.col, zone.spawnTile.row);
        expect(reach1.has(`${sigA.col},${sigA.row}`)).toBe(true);
        expect(reach1.has(`${sigB.col},${sigB.row}`)).toBe(false);
        expect(reach1.has(`${beacon.col},${beacon.row}`)).toBe(false);
        expect(reach1.has(`${lever.col},${lever.row}`)).toBe(false);
        expect(reach1.has(`${stitchChest.col},${stitchChest.row}`)).toBe(false);
        expect(reach1.has(`${signalChest.col},${signalChest.row}`)).toBe(false);

        // Phase 2: Energize Crossing Signal A -> Rail Bridge extends -> Beacon, Signal B & Return Lever reachable; Alcoves still sealed
        const reach2 = bfsReachable(
            buildCollisionGrid(zone, new Set(['railyard_bridge_west'])),
            zone.spawnTile.col,
            zone.spawnTile.row
        );
        expect(reach2.has(`${beacon.col},${beacon.row}`)).toBe(true);
        expect(reach2.has(`${sigB.col},${sigB.row}`)).toBe(true);
        expect(reach2.has(`${lever.col},${lever.row}`)).toBe(true);
        expect(reach2.has(`${stitchChest.col},${stitchChest.row}`)).toBe(false);
        expect(reach2.has(`${signalChest.col},${signalChest.row}`)).toBe(false);

        // Phase 3: Energize Crossing Signal B -> Freight Concourse Barrier opens -> Both Relic Alcoves & Bulkhead reachable!
        const reach3 = bfsReachable(
            buildCollisionGrid(zone, new Set(['railyard_bridge_west', 'railyard_vault_barrier'])),
            zone.spawnTile.col,
            zone.spawnTile.row
        );
        expect(reach3.has(`${stitchChest.col},${stitchChest.row}`)).toBe(true);
        expect(reach3.has(`${signalChest.col},${signalChest.row}`)).toBe(true);
        expect(reach3.has(`${bulkhead.col},${bulkhead.row}`)).toBe(true);

        // Phase 4: Pull Viaduct Return Lever -> Direct return from lever straight to Arrival spawn without crossing the Rail Bridge!
        const reachReturn = bfsReachable(
            buildCollisionGrid(zone, new Set(['railyard_return_gate'])),
            lever.col,
            lever.row
        );
        expect(reachReturn.has(`${zone.spawnTile.col},${zone.spawnTile.row}`)).toBe(true);
    });

    it('implements Stitch-Stalker & Signal-Alpha stats, Relay Aura rally (+18%), Pulse Slam + 2 lateral Echo-Orbs, and PlayScene railyard switches/destructibles', () => {
        const mockScene = createMockEnemyScene();
        const director = new EncounterDirector();
        const grid = Array.from({ length: 24 }, () => Array.from({ length: 24 }, () => false));

        const stalker = new EnemyV3(mockScene, 'st1', 'enc1', 'stitch_stalker', 200, 200);
        const alpha = new EnemyV3(mockScene, 'al1', 'enc1', 'signal_alpha', 280, 200);

        expect(stalker.maxHp).toBe(58);
        expect(stalker.maxPosture).toBe(45);
        expect(stalker.threadsDrop).toBe(16);

        expect(alpha.maxHp).toBe(145);
        expect(alpha.maxPosture).toBe(90);
        expect(alpha.threadsDrop).toBe(32);

        // Signal-Alpha Rally Aura rallies Stitch-Stalker within 210px, stops when staggered!
        expect(isRalliedBySignalAlpha(stalker, [stalker, alpha])).toBe(true);
        expect(isRalliedBySignalAlpha(alpha, [stalker, alpha])).toBe(false);
        alpha.applyStunOrStagger(800, director, false);
        expect(isRalliedBySignalAlpha(stalker, [stalker, alpha])).toBe(false);

        // Recover Alpha and drive Signal Pulse Slam + 2 lateral arcing Echo-Orbs
        alpha.aiState = 'approach';
        const slamCalls: any[] = [];
        const mortarCalls: any[] = [];
        const meleeCalls: any[] = [];
        const ctxBase = {
            playerX: 340,
            playerY: 200,
            playerDead: false,
            collisionGrid: grid,
            neighbors: [],
            flankingIds: [],
            director,
            nowMs: 1000,
            deltaMs: 16,
            onMeleeHitPlayer: (_e: EnemyV3, dmg: number) => meleeCalls.push(dmg),
            onLobSporeMortar: (_e: EnemyV3, tx: number, ty: number, dmg: number) => mortarCalls.push({ tx, ty, dmg }),
            onBruteSlam: (_e: EnemyV3, cx: number, cy: number, r: number, dmg: number) => slamCalls.push({ cx, cy, r, dmg })
        };

        alpha.updateAI(ctxBase); // within 136px -> enters windup_telegraph
        expect(alpha.aiState).toBe('windup_telegraph');
        alpha.updateAI({ ...ctxBase, deltaMs: GameConfig.v3.enemies.signalAlpha.windupMs });
        expect(slamCalls.length).toBe(1);
        expect(slamCalls[0].r).toBe(112);
        expect(slamCalls[0].dmg).toBe(20);
        expect(mortarCalls.length).toBe(2); // 2 lateral arcing Echo-Orbs!

        // Stitch-Stalker coiled telegraph -> razor dash lunge (335 speed, 15 dmg)
        stalker.aiState = 'approach';
        stalker.updateAI({ ...ctxBase, playerX: 280, playerY: 200, pursuitSpeedMul: 1.18 });
        expect(stalker.aiState).toBe('windup_telegraph');
        stalker.updateAI({ ...ctxBase, playerX: 280, playerY: 200, deltaMs: GameConfig.v3.enemies.stitchStalker.windupMs });
        expect(stalker.aiState).toBe('attack_active');
        stalker.updateAI({ ...ctxBase, playerX: 220, playerY: 200, deltaMs: 20 });
        expect(meleeCalls).toContain(15);

        // PlayScene Rail Yard Crossing Signal keeps railyard_props frame 1 & breaks freight_crate/blight_drum cleanly
        const ps = new PlayScene() as any;
        const openGateMock = vi.fn(() => true);
        const switchInter: any = {
            def: {
                id: 'railyard_signal_a',
                kind: 'capacitor_switch',
                col: 16,
                row: 6,
                promptLabel: 'Energize Crossing Signal A',
                targetGateId: 'railyard_bridge_west',
                flagKey: 'railyard_bridge_active'
            },
            sprite: { texture: { key: V3_ASSET_KEYS.RAILYARD_PROPS }, setFrame: vi.fn(), setTexture: vi.fn(), setDepth: vi.fn() },
            glow: { setFillStyle: vi.fn(), setRadius: vi.fn() },
            x: 528,
            y: 208,
            used: false
        };
        const crateDest: any = {
            def: {
                id: 'railyard_crate_arrival',
                kind: 'freight_crate',
                sheet: 'railyard_props',
                col: 12,
                row: 32,
                intactFrame: V3_RAILYARD_PROP_FRAME.FREIGHT_CRATE,
                brokenFrame: V3_PROP_FRAME.CRATE_BROKEN,
                threadsDrop: 14
            },
            sprite: { setTexture: vi.fn(), setFrame: vi.fn(), setDepth: vi.fn() },
            broken: false,
            x: 400,
            y: 1040
        };
        const drumDest: any = {
            def: {
                id: 'railyard_drum_tower',
                kind: 'blight_drum',
                sheet: 'railyard_props',
                col: 4,
                row: 6,
                intactFrame: V3_RAILYARD_PROP_FRAME.BLIGHT_DRUM,
                brokenFrame: V3_PROP_FRAME.CANISTER_BROKEN,
                threadsDrop: 16
            },
            sprite: { setTexture: vi.fn(), setFrame: vi.fn(), setDepth: vi.fn() },
            broken: false,
            x: 144,
            y: 208
        };

        ps.loadedZone = { openGate: openGateMock, solidGroup: { remove: vi.fn() } };
        ps.saveData = { pulledLevers: [], flags: {}, discoveredEnemies: [], defeatedEncounters: [], threads: 0, relics: [] };
        ps.player = { x: 500, y: 208, fsm: { gainThreadEnergy: vi.fn() }, isSparkyAwakened: () => false };
        ps.pickups = [];
        ps.cameras = { main: { shake: vi.fn() } };
        ps.game = { events: { emit: vi.fn() } };
        ps.add = {
            circle: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setStrokeStyle: vi.fn().mockReturnThis(), setBlendMode: vi.fn().mockReturnThis() })),
            text: vi.fn(() => ({ setOrigin: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(), destroy: vi.fn() }))
        };
        ps.tweens = { add: vi.fn() };
        ps.spawnFloatingNumber = vi.fn();
        ps.syncHudImmediate = vi.fn();
        ps.persistSave = vi.fn();

        ps.activateCapacitorSwitch(switchInter);
        expect(switchInter.sprite.setFrame).toHaveBeenCalledWith(V3_RAILYARD_PROP_FRAME.SIGNAL_ON);
        expect(openGateMock).toHaveBeenCalledWith('railyard_bridge_west');
        expect(ps.saveData.flags.railyard_bridge_active).toBe(true);

        ps.breakDestructible(crateDest);
        expect(crateDest.sprite.setTexture).toHaveBeenCalledWith(V3_ASSET_KEYS.PROPS, V3_PROP_FRAME.CRATE_BROKEN);
        ps.breakDestructible(drumDest);
        expect(drumDest.sprite.setTexture).toHaveBeenCalledWith(V3_ASSET_KEYS.PROPS, V3_PROP_FRAME.CANISTER_BROKEN);

        // Bestiary logs both stitch_stalker and signal_alpha on hit
        ps.spawnImpactVfx = vi.fn();
        ps.onEnemyDamagedVisuals(stalker, 16, false, false, false);
        ps.onEnemyDamagedVisuals(alpha, 24, false, false, true);
        expect(ps.saveData.discoveredEnemies).toContain('stitch_stalker');
        expect(ps.saveData.discoveredEnemies).toContain('signal_alpha');
    });

    it('computes Relics #7 (stitch_stride) & #8 (signal_breaker), Chapter VI progression, Fast Travel, and MetaModalOverlay 1280x720 non-clipping layout', () => {
        expect(V3_RELICS.length).toBe(8);
        expect(V3_BESTIARY_ENTRIES.length).toBe(6);
        expect(V3_CODEX_ENTRIES.length).toBe(7);

        // Relic #7: Stitch-Stalker Spur (+15% move speed for 1.8s post-roll & +10E on Perfect Roll)
        const strideStats = computeDerivedPlayerStats({ bowLevel: 0, spoolLevel: 0, cloakLevel: 0 }, ['stitch_stride']);
        expect(strideStats.hasStitchStride).toBe(true);
        expect(strideStats.rollMoveSpeedMul).toBeCloseTo(1.15, 4);
        expect(strideStats.rollMoveSpeedDurationMs).toBe(1800);
        expect(strideStats.perfectRollBonusEnergy).toBe(10);

        const fsm = new PlayerStateMachine();
        fsm.applyMetaStats(strideStats);
        fsm.threadEnergy = 0;
        fsm.step({
            moveX: 1, moveY: 0, aimX: 1, aimY: 0,
            bowHeld: false, bowReleased: false, dashPressed: true, healPressed: false, sparkyPressed: false,
            deltaMs: 16, nowMs: 1000
        });
        // Perfect Roll awards base 20 + 10 = 30E!
        const dmgRes = fsm.takeDamage(14, 1050);
        expect(dmgRes.perfectDash).toBe(true);
        expect(fsm.threadEnergy).toBeGreaterThanOrEqual(30);

        // Complete roll -> +15% post-roll move speed active for 1800ms!
        const postOut = fsm.step({
            moveX: 1, moveY: 0, aimX: 1, aimY: 0,
            bowHeld: false, bowReleased: false, dashPressed: false, healPressed: false, sparkyPressed: false,
            deltaMs: GameConfig.v3.player.dashDurationMs, nowMs: 1300
        });
        expect(postOut.state).toBe('move');
        expect(fsm.getRollSpeedBuffRemainingMs()).toBe(1800);
        expect(fsm.getEffectiveMoveSpeed()).toBeCloseTo(GameConfig.v3.player.moveSpeed * 1.15, 2);

        // Relic #8: Signal-Breaker Capacitor (+25% Posture dmg vs Elites/Bosses & +40% Vine-Barb root duration)
        const breakerStats = computeDerivedPlayerStats({ bowLevel: 0, spoolLevel: 0, cloakLevel: 0 }, ['signal_breaker']);
        expect(breakerStats.hasSignalBreaker).toBe(true);
        expect(breakerStats.elitePostureDamageMul).toBeCloseTo(1.25, 4);
        expect(breakerStats.vineRootDurationMul).toBeCloseTo(1.4, 4);

        // Objectives & Quest Chapter VI
        expect(computeActiveObjective('overgrown_avenue', { artery_1_severed: true }, [])).toContain('Sunken Rail Yard');
        expect(computeActiveObjective('sunken_railyard', {}, [])).toContain('Crossing Signal A');
        expect(computeActiveObjective('sunken_railyard', { railyard_bridge_active: true }, [])).toContain('Heart-Beacon');
        expect(computeActiveObjective('sunken_railyard', { railyard_bridge_active: true, railyard_beacon_lit: true }, [])).toContain('Return Lever');
        expect(
            computeActiveObjective('sunken_railyard', {
                railyard_bridge_active: true, railyard_beacon_lit: true, railyard_shortcut_open: true
            }, [])
        ).toContain('Crossing Signal B');

        const ch6 = evaluateQuestChapters(
            {
                entered_sunken_railyard: true,
                railyard_bridge_active: true,
                railyard_beacon_lit: true,
                railyard_shortcut_open: true,
                railyard_vault_barrier_open: true
            },
            ['stitch_stride']
        ).find((c) => c.id === 'ch6_railyard');
        expect(ch6?.completed).toBe(true);
        expect(evaluateQuestChapters({}, []).length).toBe(6);

        // V3HudScene Pause Fast Travel updates when railyard_beacon_lit is set
        const hud = new V3HudScene() as any;
        hud.fastTravelBtn = { setVisible: vi.fn(), setText: vi.fn() };
        hud.lastState = { zoneId: 'hollow_haven', flags: { railyard_beacon_lit: true } };
        hud.syncFastTravelButton();
        expect(hud.fastTravelBtn.setVisible).toHaveBeenCalledWith(true);
        expect(hud.fastTravelBtn.setText).toHaveBeenCalledWith('FAST TRAVEL → RAIL YARD BEACON');

        // MetaModalOverlay 1280x720 bounds check: ZERO vertical clipping/overflow on all 4 tabs!
        const drawnBoxes: Array<{ y: number; h: number }> = [];
        const drawnTexts: Array<{ y: number; text: string }> = [];
        const makeModalObj = (x = 0, y = 0, txt = '') => ({
            x,
            y,
            text: txt,
            setOrigin: vi.fn().mockReturnThis(),
            setDepth: vi.fn().mockReturnThis(),
            setVisible: vi.fn().mockReturnThis(),
            setInteractive: vi.fn().mockReturnThis(),
            setColor: vi.fn().mockReturnThis(),
            setText: vi.fn(function (this: any, t: string) {
                this.text = t;
                return this;
            }),
            on: vi.fn().mockReturnThis(),
            destroy: vi.fn()
        });
        const mockModalScene: any = {
            cameras: { main: { width: 1280, height: 720 } },
            registry: { set: vi.fn(), get: vi.fn() },
            time: { now: 1000 },
            input: { keyboard: { on: vi.fn(), off: vi.fn() } },
            game: { events: { emit: vi.fn() } },
            add: {
                rectangle: vi.fn((x: number, y: number) => makeModalObj(x, y)),
                graphics: vi.fn(() => ({
                    clear: vi.fn().mockReturnThis(),
                    fillStyle: vi.fn().mockReturnThis(),
                    lineStyle: vi.fn().mockReturnThis(),
                    fillRoundedRect: vi.fn((_x: number, y: number, _w: number, h: number) => {
                        drawnBoxes.push({ y, h });
                    }),
                    strokeRoundedRect: vi.fn().mockReturnThis()
                })),
                text: vi.fn((x: number, y: number, txt: string) => {
                    drawnTexts.push({ y, text: txt });
                    return makeModalObj(x, y, txt);
                }),
                container: vi.fn(() => ({
                    add: vi.fn(),
                    removeAll: vi.fn(),
                    setDepth: vi.fn().mockReturnThis(),
                    setVisible: vi.fn().mockReturnThis()
                }))
            }
        };

        const modal = new MetaModalOverlay(mockModalScene) as any;
        const bottomBound = modal.boxY + modal.boxH - 6;
        const snap = {
            zoneId: 'hollow_haven',
            threads: 120,
            upgrades: { bowLevel: 1, spoolLevel: 1, cloakLevel: 1 },
            relics: V3_RELICS.map((r) => r.id),
            equippedRelics: ['stitch_stride', 'signal_breaker'],
            flags: { avenue_beacon_lit: true, railyard_beacon_lit: true },
            discoveredEnemies: V3_BESTIARY_ENTRIES.map((b) => b.id),
            unlockedCodex: V3_CODEX_ENTRIES.map((c) => c.id)
        };

        for (const tab of ['workbench', 'altar', 'journal', 'bestiary'] as const) {
            drawnBoxes.length = 0;
            drawnTexts.length = 0;
            modal.open(tab, snap);
            for (const b of drawnBoxes) {
                expect(b.y + b.h, `${tab} card overflows modal bottom (${b.y + b.h} > ${bottomBound})`).toBeLessThanOrEqual(bottomBound);
            }
            for (const t of drawnTexts) {
                expect(t.y, `${tab} text overflows modal bottom (${t.y} > ${bottomBound})`).toBeLessThanOrEqual(bottomBound);
            }
        }

        // Zero dev/WIP placeholder strings in Sunken Rail Yard dialogue
        const allDialogue = SUNKEN_RAILYARD_ZONE.interactables
            .flatMap((i) => i.dialoguePages ?? [])
            .join(' ')
            .toLowerCase();
        expect(allDialogue).not.toContain('todo');
        expect(allDialogue).not.toContain('coming soon');
        expect(allDialogue).not.toContain('not implemented');
    });
});
