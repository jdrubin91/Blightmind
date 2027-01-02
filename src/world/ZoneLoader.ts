import Phaser from 'phaser';
import { hasValidV3Texture, V3_ASSET_KEYS } from '../config/V3Assets';
import {
    buildCollisionGrid,
    buildMergedWallRects,
    tileToWorldCenter
} from './CollisionUtil';
import {
    V3_AVENUE_PROP_FRAME,
    V3_HUB_STATION_FRAME,
    V3_PROP_FRAME,
    V3_RAILYARD_PROP_FRAME,
    V3_SUBWAY_PROP_FRAME,
    V3_TILE,
    ZoneDefinition,
    ZoneDestructibleDefinition,
    ZoneInteractableDefinition
} from './ZoneTypes';

export interface LoadedDestructible {
    def: ZoneDestructibleDefinition;
    sprite: Phaser.GameObjects.Sprite;
    colliderBody?: Phaser.GameObjects.Zone;
    broken: boolean;
    x: number;
    y: number;
}

export interface LoadedInteractable {
    def: ZoneInteractableDefinition;
    sprite: Phaser.GameObjects.Sprite;
    glow?: Phaser.GameObjects.Arc;
    x: number;
    y: number;
    used: boolean;
}

export interface LoadedGate {
    id: string;
    isOpen: boolean;
    colliders: Phaser.GameObjects.Zone[];
    tiles: Array<{ col: number; row: number }>;
    openTileIndex: number;
}

export interface SwayingGrassProp {
    sprite: Phaser.GameObjects.Sprite;
    x: number;
    y: number;
    phase: number;
    rustleDeg: number;
    rustleVel: number;
    lastRustledMs: number;
}

export interface LoadedZone {
    zone: ZoneDefinition;
    widthPx: number;
    heightPx: number;
    collisionGrid: boolean[][];
    solidGroup: Phaser.Physics.Arcade.StaticGroup;
    gates: Map<string, LoadedGate>;
    destructibles: LoadedDestructible[];
    interactables: LoadedInteractable[];
    swayingGrass: SwayingGrassProp[];
    lanternHalos: Array<{ halo: Phaser.GameObjects.Arc; x: number; y: number }>;
    heartStonePos: { x: number; y: number } | null;
    gateLayer: Phaser.Tilemaps.TilemapLayer | null;
    openGate: (gateId: string) => boolean;
    getRegionAt: (x: number, y: number) => string | null;
}

export interface ZoneLoadOptions {
    openGateIds?: ReadonlySet<string>;
    openedChestIds?: ReadonlySet<string>;
    pulledLeverIds?: ReadonlySet<string>;
    flags?: Readonly<Record<string, boolean>>;
}

/**
 * ZoneLoader — Multi-Layer Tilemap, Merged Static Colliders, Cover, Props & Interactables
 *
 * Uses static Phaser Tilemap layers (zero per-frame redraws) and greedy horizontal
 * merged wall colliders for snag-free movement and crisp 60 FPS performance.
 */
export class ZoneLoader {
    public static load(
        scene: Phaser.Scene,
        zone: ZoneDefinition,
        options: ZoneLoadOptions = {}
    ): LoadedZone {
        const openGateIds = new Set<string>(options.openGateIds ?? []);
        const openedChestIds = options.openedChestIds ?? new Set<string>();
        const pulledLeverIds = options.pulledLeverIds ?? new Set<string>();
        const flags = options.flags ?? {};
        const ts = zone.tileSize;
        const widthPx = zone.widthTiles * ts;
        const heightPx = zone.heightTiles * ts;

        const collisionGrid = buildCollisionGrid(zone, openGateIds);

        // 1. Render static multi-layer tilemaps (prefer 1px extruded tileset to eliminate subpixel camera seams!)
        const isSubwayTileset = zone.tileset === 'subway';
        const isRailyardTileset = zone.tileset === 'railyard';
        const useExtrudedTileset = isRailyardTileset
            ? hasValidV3Texture(scene, V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED)
            : isSubwayTileset
                ? hasValidV3Texture(scene, V3_ASSET_KEYS.TILES_SUBWAY_EXTRUDED)
                : hasValidV3Texture(scene, V3_ASSET_KEYS.TILES_AVENUE_EXTRUDED);
        const tilesetKey = isRailyardTileset
            ? V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED
            : isSubwayTileset
                ? V3_ASSET_KEYS.TILES_SUBWAY_EXTRUDED
                : useExtrudedTileset
                    ? V3_ASSET_KEYS.TILES_AVENUE_EXTRUDED
                    : V3_ASSET_KEYS.TILES_AVENUE;
        const tileMargin = isRailyardTileset || isSubwayTileset || useExtrudedTileset ? 1 : 0;
        const tileSpacing = isRailyardTileset || isSubwayTileset || useExtrudedTileset ? 2 : 0;

        const createTileLayer = (data: number[][], depth: number): Phaser.Tilemaps.TilemapLayer | null => {
            if (!scene.make || typeof scene.make.tilemap !== 'function') return null;
            const map = scene.make.tilemap({ data, tileWidth: ts, tileHeight: ts });
            const tileset = map.addTilesetImage(tilesetKey, tilesetKey, ts, ts, tileMargin, tileSpacing);
            if (!tileset) return null;
            const layer = map.createLayer(0, tileset, 0, 0);
            layer?.setDepth(depth);
            return layer;
        };

        createTileLayer(zone.ground, 0);
        createTileLayer(zone.decals, 2);
        createTileLayer(zone.walls, 5);

        // Dedicated gate layer so gate tiles swap cleanly 19 -> 20 on lever pull
        const gateData: number[][] = Array.from({ length: zone.heightTiles }, () =>
            Array.from({ length: zone.widthTiles }, (): number => V3_TILE.EMPTY)
        );
        for (const gate of zone.gates) {
            const tileIdx = openGateIds.has(gate.id) ? gate.openTileIndex : gate.closedTileIndex;
            for (const t of gate.tiles) {
                gateData[t.row][t.col] = tileIdx;
            }
        }
        const gateLayer = createTileLayer(gateData, 6);

        // Details layer (shadows, stairs, arches)
        createTileLayer(zone.details, 7);

        // 2. Greedy-merged static wall physics colliders
        const solidGroup = scene.physics.add.staticGroup();
        const gateTileKeys = new Set<string>();
        for (const gate of zone.gates) {
            for (const t of gate.tiles) {
                gateTileKeys.add(`${t.col},${t.row}`);
            }
        }

        const addStaticColliderRect = (x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone => {
            const rectZone = scene.add.zone(x + w * 0.5, y + h * 0.5, w, h);
            scene.physics.add.existing(rectZone, true);
            solidGroup.add(rectZone);
            return rectZone;
        };

        const mergedWallRects = buildMergedWallRects(zone, gateTileKeys);
        for (const rect of mergedWallRects) {
            addStaticColliderRect(rect.x, rect.y, rect.width, rect.height);
        }

        // Dynamic gate colliders
        const gates = new Map<string, LoadedGate>();
        for (const gateDef of zone.gates) {
            const isOpen = openGateIds.has(gateDef.id);
            const colliders: Phaser.GameObjects.Zone[] = [];
            if (!isOpen) {
                for (const t of gateDef.tiles) {
                    colliders.push(addStaticColliderRect(t.col * ts, t.row * ts, ts, ts));
                }
            }
            gates.set(gateDef.id, {
                id: gateDef.id,
                isOpen,
                colliders,
                tiles: gateDef.tiles,
                openTileIndex: gateDef.openTileIndex
            });
        }

        // 3. Solid Rusted Car Covers (64x48)
        for (const car of zone.cars) {
            const cx = (car.col + 1) * ts;
            const cy = car.row * ts + ts * 0.5;
            const carSprite = scene.add.image(cx, cy - 4, V3_ASSET_KEYS.PROP_CAR);
            carSprite.setFlipX(Boolean(car.flipX));
            carSprite.setDepth(cy + 8);
            addStaticColliderRect(car.col * ts + 4, car.row * ts + 4, ts * 2 - 8, ts - 6);
        }

        const addBlendMode = (Phaser as unknown as { BlendModes?: { ADD?: number } }).BlendModes?.ADD;
        const applyAddBlend = (obj: { setBlendMode?: (mode: number) => unknown }): void => {
            if (addBlendMode !== undefined) {
                obj.setBlendMode?.(addBlendMode);
            }
        };

        // 4. Decorative & Atmospheric Props (lamps, saplings, planters, benches, avenue cover, reactive swaying grass)
        const swayingGrass: SwayingGrassProp[] = [];
        const lanternHalos: Array<{ halo: Phaser.GameObjects.Arc; x: number; y: number }> = [];
        for (const prop of zone.props) {
            const pos = tileToWorldCenter(prop.col, prop.row, ts);
            const useAvenueSheet = prop.sheet === 'avenue_props' && hasValidV3Texture(scene, V3_ASSET_KEYS.AVENUE_PROPS);
            const useSubwaySheet = prop.sheet === 'subway_props' && hasValidV3Texture(scene, V3_ASSET_KEYS.SUBWAY_PROPS);
            const useRailyardSheet = prop.sheet === 'railyard_props' && hasValidV3Texture(scene, V3_ASSET_KEYS.RAILYARD_PROPS);
            const sheetKey = useRailyardSheet
                ? V3_ASSET_KEYS.RAILYARD_PROPS
                : useSubwaySheet
                    ? V3_ASSET_KEYS.SUBWAY_PROPS
                    : useAvenueSheet
                        ? V3_ASSET_KEYS.AVENUE_PROPS
                        : V3_ASSET_KEYS.PROPS;
            const sprite = scene.add.sprite(pos.x, pos.y, sheetKey, prop.frame);
            const isGrass = !useAvenueSheet && !useSubwaySheet && !useRailyardSheet && (prop.frame === V3_PROP_FRAME.GRASS_TUFT_1 || prop.frame === V3_PROP_FRAME.GRASS_TUFT_2);
            sprite.setDepth(isGrass ? 3 : pos.y + (prop.depthOffset ?? 4));

            if (isGrass) {
                sprite.setOrigin(0.5, 0.85);
                sprite.setPosition(pos.x, pos.y + 10);
                swayingGrass.push({
                    sprite,
                    x: pos.x,
                    y: pos.y + 6,
                    phase: pos.x * 0.045 + pos.y * 0.02,
                    rustleDeg: 0,
                    rustleVel: 0,
                    lastRustledMs: 0
                });
            }

            if (prop.solid) {
                if (useAvenueSheet && prop.frame === V3_AVENUE_PROP_FRAME.BUS_KIOSK) {
                    addStaticColliderRect(pos.x - 14, pos.y - 9, 28, 18);
                } else if (useAvenueSheet && prop.frame === V3_AVENUE_PROP_FRAME.JERSEY_BARRIER) {
                    addStaticColliderRect(pos.x - 13, pos.y - 6, 26, 14);
                } else {
                    addStaticColliderRect(pos.x - 10, pos.y - 6, 20, 14);
                }
            }

            if (prop.glowColor !== undefined && prop.glowRadius) {
                const isLantern = !useAvenueSheet && !useSubwaySheet && !useRailyardSheet && prop.frame === V3_PROP_FRAME.LAMP_POST_LIT;
                const halo = scene.add.circle(pos.x, pos.y - 4, prop.glowRadius, prop.glowColor, isLantern ? 0.19 : 0.13);
                halo.setDepth(4);
                applyAddBlend(halo);
                if (isLantern) {
                    lanternHalos.push({ halo, x: pos.x, y: pos.y });
                } else {
                    scene.tweens?.add?.({
                        targets: halo,
                        alpha: { from: 0.09, to: 0.17 },
                        scale: { from: 0.96, to: 1.05 },
                        duration: 2200,
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut'
                    });
                }
            }
        }

        // 5. Destructible Crates, Teal Canisters, Blight Cysts & Vine Barricades
        const destructibles: LoadedDestructible[] = [];
        for (const d of zone.destructibles) {
            const pos = tileToWorldCenter(d.col, d.row, ts);
            const alreadyBroken = Boolean(d.setsFlagOnBreak && flags[d.setsFlagOnBreak]);
            const isBarricade = d.kind === 'barricade';
            const useRailyardSheet = !alreadyBroken && d.sheet === 'railyard_props' && hasValidV3Texture(scene, V3_ASSET_KEYS.RAILYARD_PROPS);
            const useSubwaySheet = !alreadyBroken && d.sheet === 'subway_props' && hasValidV3Texture(scene, V3_ASSET_KEYS.SUBWAY_PROPS);
            const useAvenueSheet = !alreadyBroken && d.sheet === 'avenue_props' && hasValidV3Texture(scene, V3_ASSET_KEYS.AVENUE_PROPS);
            const texKey = !alreadyBroken && isBarricade && hasValidV3Texture(scene, V3_ASSET_KEYS.HUB_STATIONS)
                ? V3_ASSET_KEYS.HUB_STATIONS
                : useRailyardSheet
                    ? V3_ASSET_KEYS.RAILYARD_PROPS
                    : useSubwaySheet
                        ? V3_ASSET_KEYS.SUBWAY_PROPS
                        : useAvenueSheet
                            ? V3_ASSET_KEYS.AVENUE_PROPS
                            : V3_ASSET_KEYS.PROPS;
            const frame = alreadyBroken
                ? d.brokenFrame
                : isBarricade
                    ? V3_HUB_STATION_FRAME.BARRICADE
                    : d.intactFrame;

            const sprite = scene.add.sprite(pos.x, pos.y, texKey, frame);
            sprite.setDepth(alreadyBroken ? 3 : pos.y + (isBarricade ? 4 : 0));

            let body: Phaser.GameObjects.Zone | undefined;
            if (!alreadyBroken) {
                body = isBarricade
                    ? addStaticColliderRect(d.col * ts, d.row * ts, ts, ts)
                    : addStaticColliderRect(pos.x - 10, pos.y - 8, 20, 18);
            }

            destructibles.push({
                def: d,
                sprite,
                colliderBody: body,
                broken: alreadyBroken,
                x: pos.x,
                y: pos.y
            });
        }

        // 6. Interactables (Shrines, NPCs, Hub Stations, Portals, Relic Chests, Levers, Sparky Cradle)
        const interactables: LoadedInteractable[] = [];
        for (const inter of zone.interactables) {
            const pos = tileToWorldCenter(inter.col, inter.row, ts);
            let sprite: Phaser.GameObjects.Sprite;
            let glow: Phaser.GameObjects.Arc | undefined;
            let used = false;

            if (inter.kind === 'heart_stone') {
                const texKey = scene.textures?.exists?.('heart_stone') ? 'heart_stone' : V3_ASSET_KEYS.PROPS;
                const frame = texKey === 'heart_stone' ? 0 : V3_PROP_FRAME.SAPLING_GLOW;
                sprite = scene.add.sprite(pos.x, pos.y - 4, texKey, frame);
                sprite.setDepth(pos.y + 4);
                addStaticColliderRect(pos.x - 12, pos.y - 8, 24, 18);
                glow = scene.add.circle(pos.x, pos.y, 44, 0x9ef0e6, 0.14);
                glow.setDepth(4);
                applyAddBlend(glow);
                scene.tweens?.add?.({
                    targets: glow,
                    alpha: { from: 0.1, to: 0.22 },
                    scale: { from: 0.94, to: 1.08 },
                    duration: 1800,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            } else if (inter.kind === 'npc_archivist') {
                const texKey = hasValidV3Texture(scene, V3_ASSET_KEYS.ARCHIVIST_NPC)
                    ? V3_ASSET_KEYS.ARCHIVIST_NPC
                    : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(pos.x, pos.y - 2, texKey, texKey === V3_ASSET_KEYS.ARCHIVIST_NPC ? 0 : V3_PROP_FRAME.TERMINAL_IDLE);
                sprite.setDepth(pos.y + 4);
                if (texKey === V3_ASSET_KEYS.ARCHIVIST_NPC && scene.anims?.exists?.('v3_archivist_idle')) {
                    sprite.play('v3_archivist_idle');
                }
                addStaticColliderRect(pos.x - 10, pos.y - 6, 20, 14);
                glow = scene.add.circle(pos.x, pos.y, 26, 0x9ef0e6, 0.12);
                glow.setDepth(4);
            } else if (inter.kind === 'npc_loom_keeper') {
                const texKey = hasValidV3Texture(scene, V3_ASSET_KEYS.LOOM_KEEPER_NPC)
                    ? V3_ASSET_KEYS.LOOM_KEEPER_NPC
                    : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(pos.x, pos.y - 2, texKey, texKey === V3_ASSET_KEYS.LOOM_KEEPER_NPC ? 0 : V3_PROP_FRAME.TERMINAL_IDLE);
                sprite.setDepth(pos.y + 4);
                if (texKey === V3_ASSET_KEYS.LOOM_KEEPER_NPC && scene.anims?.exists?.('v3_loom_keeper_idle')) {
                    sprite.play('v3_loom_keeper_idle');
                }
                addStaticColliderRect(pos.x - 10, pos.y - 6, 20, 14);
                glow = scene.add.circle(pos.x, pos.y, 26, 0xf2d9a2, 0.13);
                glow.setDepth(4);
            } else if (inter.kind === 'workbench') {
                const texKey = hasValidV3Texture(scene, V3_ASSET_KEYS.HUB_STATIONS)
                    ? V3_ASSET_KEYS.HUB_STATIONS
                    : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(
                    pos.x,
                    pos.y,
                    texKey,
                    texKey === V3_ASSET_KEYS.HUB_STATIONS ? V3_HUB_STATION_FRAME.WORKBENCH : V3_PROP_FRAME.TERMINAL_IDLE
                );
                sprite.setDepth(pos.y + 3);
                addStaticColliderRect(pos.x - 12, pos.y - 7, 24, 15);
                glow = scene.add.circle(pos.x, pos.y, 28, 0xffd166, 0.14);
                glow.setDepth(4);
            } else if (inter.kind === 'loom_altar') {
                const texKey = hasValidV3Texture(scene, V3_ASSET_KEYS.HUB_STATIONS)
                    ? V3_ASSET_KEYS.HUB_STATIONS
                    : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(
                    pos.x,
                    pos.y,
                    texKey,
                    texKey === V3_ASSET_KEYS.HUB_STATIONS ? V3_HUB_STATION_FRAME.LOOM_ALTAR : V3_PROP_FRAME.SAPLING_GLOW
                );
                sprite.setDepth(pos.y + 3);
                addStaticColliderRect(pos.x - 12, pos.y - 7, 24, 15);
                glow = scene.add.circle(pos.x, pos.y, 28, 0xc83748, 0.14);
                glow.setDepth(4);
            } else if (inter.kind === 'zone_portal') {
                const texKey = hasValidV3Texture(scene, V3_ASSET_KEYS.HUB_STATIONS)
                    ? V3_ASSET_KEYS.HUB_STATIONS
                    : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(
                    pos.x,
                    pos.y,
                    texKey,
                    texKey === V3_ASSET_KEYS.HUB_STATIONS ? V3_HUB_STATION_FRAME.PORTAL_PLINTH : V3_PROP_FRAME.SAPLING_GLOW
                );
                sprite.setDepth(pos.y + 2);
                glow = scene.add.circle(pos.x, pos.y - 2, 32, 0x9ef0e6, 0.18);
                glow.setDepth(4);
                applyAddBlend(glow);
                scene.tweens?.add?.({
                    targets: glow,
                    alpha: { from: 0.11, to: 0.25 },
                    scale: { from: 0.92, to: 1.1 },
                    duration: 1500,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            } else if (inter.kind === 'sparky_cradle') {
                used = Boolean(flags.sparky_awakened);
                const sparkyKey = scene.textures?.exists?.('sparky') ? 'sparky' : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(pos.x, pos.y, sparkyKey, sparkyKey === 'sparky' ? 0 : V3_PROP_FRAME.CANISTER_INTACT);
                sprite.setDepth(pos.y + 3);
                if (used) {
                    sprite.setVisible(false);
                } else {
                    sprite.setTint(0x9ef0e6);
                    glow = scene.add.circle(pos.x, pos.y, 26, 0x9ef0e6, 0.2);
                    glow.setDepth(4);
                    scene.tweens?.add?.({
                        targets: glow,
                        alpha: { from: 0.1, to: 0.28 },
                        scale: { from: 0.9, to: 1.14 },
                        duration: 950,
                        yoyo: true,
                        repeat: -1
                    });
                }
            } else if (inter.kind === 'heart_beacon') {
                const isLit = Boolean(flags[inter.flagKey ?? 'avenue_beacon_lit']);
                const hasBeaconTex = scene.textures?.exists?.('beacon');
                const texKey = hasBeaconTex ? 'beacon' : V3_ASSET_KEYS.PROPS;
                const startFrame = hasBeaconTex ? (isLit ? 0 : 4) : V3_PROP_FRAME.SAPLING_GLOW;
                sprite = scene.add.sprite(pos.x, pos.y + 6, texKey, startFrame);
                sprite.setOrigin(0.5, 0.78);
                sprite.setDepth(pos.y + 5);
                if (hasBeaconTex && isLit && scene.anims?.exists?.('beacon_lit')) {
                    sprite.play('beacon_lit');
                }
                addStaticColliderRect(pos.x - 10, pos.y - 6, 20, 16);
                glow = scene.add.circle(pos.x, pos.y - 4, isLit ? 54 : 26, isLit ? 0x9ef0e6 : 0xf2d9a2, isLit ? 0.2 : 0.1);
                glow.setDepth(4);
                applyAddBlend(glow);
                scene.tweens?.add?.({
                    targets: glow,
                    alpha: { from: isLit ? 0.14 : 0.06, to: isLit ? 0.26 : 0.14 },
                    scale: { from: 0.94, to: 1.08 },
                    duration: 1650,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            } else if (inter.kind === 'subway_entrance') {
                const hasSubwayTex = hasValidV3Texture(scene, V3_ASSET_KEYS.SUBWAY_ENTRANCE);
                const texKey = hasSubwayTex ? V3_ASSET_KEYS.SUBWAY_ENTRANCE : V3_ASSET_KEYS.PROPS;
                sprite = scene.add.sprite(pos.x, pos.y, texKey, hasSubwayTex ? 0 : V3_PROP_FRAME.TERMINAL_IDLE);
                sprite.setDepth(pos.y + 2);
                if (hasSubwayTex && scene.anims?.exists?.('v3_subway_entrance_pulse')) {
                    sprite.play('v3_subway_entrance_pulse');
                }
                glow = scene.add.circle(pos.x, pos.y + 4, 42, 0x9d4edd, 0.18);
                glow.setDepth(4);
                applyAddBlend(glow);
                scene.tweens?.add?.({
                    targets: glow,
                    alpha: { from: 0.12, to: 0.24 },
                    scale: { from: 0.94, to: 1.08 },
                    duration: 1400,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            } else if (inter.kind === 'lore_terminal') {
                sprite = scene.add.sprite(pos.x, pos.y, V3_ASSET_KEYS.PROPS, V3_PROP_FRAME.TERMINAL_IDLE);
                sprite.setDepth(pos.y + 2);
                addStaticColliderRect(pos.x - 10, pos.y - 8, 20, 16);
                glow = scene.add.circle(pos.x, pos.y - 2, 24, 0x9ef0e6, 0.14);
                glow.setDepth(4);
            } else if (inter.kind === 'relic_chest') {
                used = openedChestIds.has(inter.id);
                const frame = used ? V3_PROP_FRAME.CHEST_OPEN : V3_PROP_FRAME.CHEST_CLOSED;
                sprite = scene.add.sprite(pos.x, pos.y, V3_ASSET_KEYS.PROPS, frame);
                sprite.setDepth(pos.y + 2);
                addStaticColliderRect(pos.x - 11, pos.y - 7, 22, 14);
                if (!used) {
                    glow = scene.add.circle(pos.x, pos.y, 22, 0xf2d9a2, 0.16);
                    glow.setDepth(4);
                }
            } else if (inter.kind === 'shortcut_lever') {
                used = pulledLeverIds.has(inter.id) || (inter.targetGateId ? openGateIds.has(inter.targetGateId) : false);
                const frame = used ? V3_PROP_FRAME.LEVER_ON : V3_PROP_FRAME.LEVER_OFF;
                sprite = scene.add.sprite(pos.x, pos.y, V3_ASSET_KEYS.PROPS, frame);
                sprite.setDepth(pos.y + 2);
            } else if (inter.kind === 'capacitor_switch') {
                used = pulledLeverIds.has(inter.id) || (inter.targetGateId ? openGateIds.has(inter.targetGateId) : false);
                const useRailyardProps = isRailyardTileset && hasValidV3Texture(scene, V3_ASSET_KEYS.RAILYARD_PROPS);
                const hasSubwayProps = !isRailyardTileset && hasValidV3Texture(scene, V3_ASSET_KEYS.SUBWAY_PROPS);
                const texKey = useRailyardProps
                    ? V3_ASSET_KEYS.RAILYARD_PROPS
                    : hasSubwayProps
                        ? V3_ASSET_KEYS.SUBWAY_PROPS
                        : V3_ASSET_KEYS.PROPS;
                const frame = useRailyardProps
                    ? (used ? V3_RAILYARD_PROP_FRAME.SIGNAL_ON : V3_RAILYARD_PROP_FRAME.SIGNAL_OFF)
                    : hasSubwayProps
                        ? (used ? V3_SUBWAY_PROP_FRAME.CAPACITOR_ON : V3_SUBWAY_PROP_FRAME.CAPACITOR_OFF)
                        : (used ? V3_PROP_FRAME.LEVER_ON : V3_PROP_FRAME.LEVER_OFF);
                sprite = scene.add.sprite(pos.x, pos.y, texKey, frame);
                sprite.setDepth(pos.y + 3);
                addStaticColliderRect(pos.x - 10, pos.y - 6, 20, 14);
                glow = scene.add.circle(
                    pos.x,
                    pos.y - 2,
                    used ? 36 : 22,
                    used ? 0x9ef0e6 : 0xffd166,
                    used ? 0.24 : 0.14
                );
                glow.setDepth(4);
                applyAddBlend(glow);
            } else {
                // zone_archway marker (subtle glowing white-root bloom marker)
                sprite = scene.add.sprite(pos.x, pos.y, V3_ASSET_KEYS.PROPS, V3_PROP_FRAME.SAPLING_GLOW);
                sprite.setAlpha(0.01); // invisible anchor — archway itself is rendered on tilemap details layer
                sprite.setDepth(pos.y);
                glow = scene.add.circle(pos.x, pos.y - 12, 34, 0x9ef0e6, 0.14);
                glow.setDepth(4);
            }

            if (inter.hideSprite) {
                sprite.setVisible(false);
            }

            interactables.push({
                def: inter,
                sprite,
                glow,
                x: pos.x,
                y: pos.y,
                used
            });
        }

        const openGate = (gateId: string): boolean => {
            const gate = gates.get(gateId);
            if (!gate || gate.isOpen) return false;
            gate.isOpen = true;
            for (const c of gate.colliders) {
                solidGroup.remove(c, true, true);
            }
            gate.colliders = [];
            for (const t of gate.tiles) {
                if (collisionGrid[t.row]) {
                    collisionGrid[t.row][t.col] = false;
                }
                gateLayer?.putTileAt(gate.openTileIndex, t.col, t.row);
            }
            return true;
        };

        const getRegionAt = (x: number, y: number): string | null => {
            const col = Math.floor(x / ts);
            const row = Math.floor(y / ts);
            for (const reg of zone.regions) {
                if (col >= reg.minCol && col <= reg.maxCol && row >= reg.minRow && row <= reg.maxRow) {
                    return reg.name;
                }
            }
            return null;
        };

        let heartStonePos: { x: number; y: number } | null = null;
        for (const inter of interactables) {
            if (inter.def.kind === 'heart_stone') {
                heartStonePos = { x: inter.x, y: inter.y };
                break;
            }
        }

        return {
            zone,
            widthPx,
            heightPx,
            collisionGrid,
            solidGroup,
            gates,
            destructibles,
            interactables,
            swayingGrass,
            lanternHalos,
            heartStonePos,
            gateLayer,
            openGate,
            getRegionAt
        };
    }
}
