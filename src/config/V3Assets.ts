import Phaser from 'phaser';
import type { AssetEntry } from './AssetManifest';

export const V3_ASSET_KEYS = Object.freeze({
    TILES_AVENUE: 'v3_tiles_avenue',
    TILES_AVENUE_EXTRUDED: 'v3_tiles_avenue_extruded',
    PROPS: 'v3_props',
    PROP_CAR: 'v3_prop_car',
    SLASH_ARC: 'v3_slash_arc',
    IMPACTS: 'v3_impacts',
    TELEGRAPH_RING: 'v3_telegraph_ring',
    SPORE_LOBBER: 'v3_spore_lobber',
    // V3-M1B/C/D High-Craft Animation Sheets
    WEAVER_IDLE: 'v3_weaver_idle',
    WEAVER_RUN: 'v3_weaver_run',
    WEAVER_BOW: 'v3_weaver_bow',
    WEAVER_DASH: 'v3_weaver_dash',
    WEAVER_ROLL: 'v3_weaver_roll',
    SOOT_LUNGER_COMBAT: 'v3_soot_lunger_combat',
    ASH_BRUTE_COMBAT: 'v3_ash_brute_combat',
    ENEMY_DISSOLVE: 'v3_enemy_dissolve',
    // V3-ART-08 Sanctuary Hub NPCs, Portraits & Stations
    ARCHIVIST_NPC: 'v3_archivist_npc',
    LOOM_KEEPER_NPC: 'v3_loom_keeper_npc',
    HUB_PORTRAITS: 'v3_hub_portraits',
    HUB_STATIONS: 'v3_hub_stations',
    // V3-ART-09a Overgrown Avenue Props & Subway Sump Descent
    SUBWAY_ENTRANCE: 'v3_subway_entrance',
    AVENUE_PROPS: 'v3_avenue_props',
    // V3-ART-09b Subway Sump Tileset, Props & Sunken Conductor
    TILES_SUBWAY_EXTRUDED: 'v3_tiles_subway_extruded',
    SUBWAY_PROPS: 'v3_subway_props',
    SUNKEN_CONDUCTOR: 'v3_sunken_conductor',
    // V3-ART-09 (Part 1) Sunken Rail Yard Tileset, Props & Zone 2 Enemies
    TILES_RAILYARD_EXTRUDED: 'v3_tiles_railyard_extruded',
    RAILYARD_PROPS: 'v3_railyard_props',
    STITCH_STALKER: 'v3_stitch_stalker',
    SIGNAL_ALPHA_V3: 'v3_signal_alpha_v3'
});

/**
 * V3-M1B animation sheets queued opportunistically in PreloadScene while art-ux-director
 * renders & quantizes them; gracefully falls back to existing sheets when absent.
 */
export const V3_OPTIONAL_ANIM_ASSETS: readonly AssetEntry[] = Object.freeze([]);

/**
 * Shared V3 asset contract matching art-ux-director PNG specifications.
 * Kept out of AssetManifest.ts until PNGs land on disk so AssetManifest.test.ts stays green;
 * loaded opportunistically in PreloadScene and seamlessly backed by crisp procedural fallbacks
 * whenever a texture is not yet present on disk.
 */
export const V3_OPTIONAL_ASSETS: readonly AssetEntry[] = Object.freeze([
    {
        key: V3_ASSET_KEYS.TILES_AVENUE,
        type: 'image',
        path: 'assets/sprites/v3/world_tileset_avenue.png'
    },
    {
        key: V3_ASSET_KEYS.PROPS,
        type: 'spritesheet',
        path: 'assets/sprites/v3/ruin_props_destructibles.png',
        frameWidth: 32,
        frameHeight: 32
    },
    {
        key: V3_ASSET_KEYS.PROP_CAR,
        type: 'image',
        path: 'assets/sprites/v3/prop_car.png'
    },
    {
        key: V3_ASSET_KEYS.SLASH_ARC,
        type: 'spritesheet',
        path: 'assets/sprites/v3/slash_arc.png',
        frameWidth: 48,
        frameHeight: 48
    },
    {
        key: V3_ASSET_KEYS.IMPACTS,
        type: 'spritesheet',
        path: 'assets/sprites/v3/impacts.png',
        frameWidth: 32,
        frameHeight: 32
    },
    {
        key: V3_ASSET_KEYS.TELEGRAPH_RING,
        type: 'spritesheet',
        path: 'assets/sprites/v3/telegraph_ring.png',
        frameWidth: 32,
        frameHeight: 32
    },
    {
        key: V3_ASSET_KEYS.SPORE_LOBBER,
        type: 'spritesheet',
        path: 'assets/sprites/v3/spore_lobber.png',
        frameWidth: 64,
        frameHeight: 64
    }
]);

export function queueV3OptionalAssets(scene: Phaser.Scene): void {
    if (!scene?.load) return;
    for (const asset of V3_OPTIONAL_ANIM_ASSETS) {
        if (asset.type === 'image') {
            scene.load.image(asset.key, asset.path);
        } else if (asset.type === 'spritesheet') {
            scene.load.spritesheet(asset.key, asset.path, {
                frameWidth: asset.frameWidth ?? 32,
                frameHeight: asset.frameHeight ?? 32
            });
        }
    }
}

export function hasValidV3Texture(scene: Phaser.Scene, key: string): boolean {
    if (!scene?.textures?.exists?.(key)) return false;
    const tex = scene.textures.get(key);
    if (!tex || tex.key === '__MISSING') return false;
    return true;
}

function hasValidTexture(scene: Phaser.Scene, key: string): boolean {
    return hasValidV3Texture(scene, key);
}

function createCanvasSpritesheet(
    scene: Phaser.Scene,
    key: string,
    width: number,
    height: number,
    frameWidth: number,
    frameHeight: number,
    draw: (ctx: CanvasRenderingContext2D) => void
): void {
    if (!scene?.textures || typeof (scene.textures as any).createCanvas !== 'function') return;
    const canvasTex = scene.textures.createCanvas(key, width, height);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    if (!ctx) return;
    draw(ctx);
    canvasTex.refresh();

    // Slice grid frames cleanly onto the CanvasTexture
    const cols = Math.floor(width / frameWidth);
    const rows = Math.floor(height / frameHeight);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            canvasTex.add(idx, 0, c * frameWidth, r * frameHeight, frameWidth, frameHeight);
            idx++;
        }
    }
}

/**
 * Generates deterministic, Style Board v2 palette-harmonized fallback textures ONLY
 * for any V3 asset key not already loaded from disk.
 */
export function ensureV3FallbackTextures(scene: Phaser.Scene): void {
    if (!scene?.textures || typeof (scene.textures as any).createCanvas !== 'function') return;

    // 1. world_tileset_avenue (256x128, 8x4 @ 32x32)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.TILES_AVENUE)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.TILES_AVENUE, 256, 128, 32, 32, (ctx) => {
            const tile = (idx: number, fn: (ox: number, oy: number) => void) => {
                const ox = (idx % 8) * 32;
                const oy = Math.floor(idx / 8) * 32;
                ctx.save();
                ctx.beginPath();
                ctx.rect(ox, oy, 32, 32);
                ctx.clip();
                fn(ox, oy);
                ctx.restore();
            };

            // Row 0: Walkable ground (0..7)
            // 0: cobble_clean
            tile(0, (ox, oy) => {
                ctx.fillStyle = '#38343d';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#48434e';
                for (let r = 0; r < 4; r++) {
                    const shift = (r % 2) * 8;
                    for (let c = -1; c < 3; c++) {
                        ctx.fillRect(ox + c * 16 + shift + 1, oy + r * 8 + 1, 14, 6);
                    }
                }
                ctx.fillStyle = '#56505c';
                ctx.fillRect(ox + 2, oy + 2, 10, 2);
                ctx.fillRect(ox + 18, oy + 18, 10, 2);
            });

            // 1: cobble_moss
            tile(1, (ox, oy) => {
                ctx.fillStyle = '#36353a';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#47434d';
                for (let r = 0; r < 4; r++) {
                    const shift = (r % 2) * 8;
                    for (let c = -1; c < 3; c++) {
                        ctx.fillRect(ox + c * 16 + shift + 1, oy + r * 8 + 1, 14, 6);
                    }
                }
                ctx.fillStyle = '#35523d';
                ctx.fillRect(ox + 2, oy + 6, 8, 4);
                ctx.fillRect(ox + 20, oy + 14, 10, 5);
                ctx.fillStyle = '#4d7353';
                ctx.fillRect(ox + 4, oy + 7, 4, 2);
                ctx.fillRect(ox + 22, oy + 15, 5, 2);
            });

            // 2: asphalt_clean
            tile(2, (ox, oy) => {
                ctx.fillStyle = '#27262f';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#302f3a';
                for (let i = 0; i < 14; i++) {
                    ctx.fillRect(ox + ((i * 11) % 30), oy + ((i * 7) % 30), 2, 2);
                }
                ctx.fillStyle = '#1e1d25';
                for (let i = 0; i < 10; i++) {
                    ctx.fillRect(ox + ((i * 13 + 3) % 30), oy + ((i * 9 + 5) % 30), 2, 2);
                }
            });

            // 3: asphalt_crack
            tile(3, (ox, oy) => {
                ctx.fillStyle = '#27262f';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#15141c';
                ctx.fillRect(ox + 6, oy + 4, 2, 10);
                ctx.fillRect(ox + 8, oy + 12, 8, 2);
                ctx.fillRect(ox + 16, oy + 14, 2, 12);
                ctx.fillStyle = '#3b5740';
                ctx.fillRect(ox + 9, oy + 11, 5, 2);
            });

            // 4: dirt_path
            tile(4, (ox, oy) => {
                ctx.fillStyle = '#4a3d33';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#5c4c3f';
                ctx.fillRect(ox + 3, oy + 5, 8, 4);
                ctx.fillRect(ox + 18, oy + 18, 9, 5);
                ctx.fillStyle = '#3a2f27';
                ctx.fillRect(ox + 14, oy + 8, 6, 3);
            });

            // 5: moss_grass
            tile(5, (ox, oy) => {
                ctx.fillStyle = '#2c4232';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#3a5941';
                ctx.fillRect(ox + 2, oy + 4, 8, 5);
                ctx.fillRect(ox + 16, oy + 12, 10, 6);
                ctx.fillRect(ox + 6, oy + 22, 12, 5);
                ctx.fillStyle = '#4f7655';
                ctx.fillRect(ox + 5, oy + 5, 3, 2);
                ctx.fillRect(ox + 20, oy + 13, 4, 2);
            });

            // 6: puddle
            tile(6, (ox, oy) => {
                ctx.fillStyle = '#27262f';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#284556';
                ctx.fillRect(ox + 4, oy + 7, 24, 18);
                ctx.fillStyle = '#396277';
                ctx.fillRect(ox + 7, oy + 10, 18, 12);
                ctx.fillStyle = '#75a8b8';
                ctx.fillRect(ox + 9, oy + 11, 8, 2);
            });

            // 7: blight_floor
            tile(7, (ox, oy) => {
                ctx.fillStyle = '#241a2b';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#3a2347';
                ctx.fillRect(ox + 3, oy + 6, 12, 6);
                ctx.fillRect(ox + 15, oy + 16, 12, 8);
                ctx.fillStyle = '#6c347a';
                ctx.fillRect(ox + 6, oy + 8, 6, 2);
                ctx.fillRect(ox + 18, oy + 19, 6, 2);
            });

            // Row 1: Collidable walls/obstacles (8..15)
            // 8: wall_top
            tile(8, (ox, oy) => {
                ctx.fillStyle = '#1b1822';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#2c2735';
                ctx.fillRect(ox + 2, oy + 2, 28, 28);
                ctx.fillStyle = '#3b3545';
                ctx.fillRect(ox + 2, oy + 2, 28, 3);
                ctx.fillStyle = '#14111a';
                ctx.fillRect(ox, oy + 29, 32, 3);
            });

            // 9: wall_front
            tile(9, (ox, oy) => {
                ctx.fillStyle = '#36303d';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#4a4352';
                for (let r = 0; r < 4; r++) {
                    const shift = (r % 2) * 8;
                    for (let c = -1; c < 3; c++) {
                        ctx.fillRect(ox + c * 16 + shift + 1, oy + r * 8 + 1, 14, 6);
                    }
                }
                ctx.fillStyle = '#221d28';
                ctx.fillRect(ox, oy + 28, 32, 4);
            });

            // 10: wall_front_moss
            tile(10, (ox, oy) => {
                ctx.fillStyle = '#36303d';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#4a4352';
                for (let r = 0; r < 4; r++) {
                    const shift = (r % 2) * 8;
                    for (let c = -1; c < 3; c++) {
                        ctx.fillRect(ox + c * 16 + shift + 1, oy + r * 8 + 1, 14, 6);
                    }
                }
                ctx.fillStyle = '#35573e';
                ctx.fillRect(ox + 4, oy, 10, 14);
                ctx.fillRect(ox + 20, oy, 7, 18);
                ctx.fillStyle = '#4e7855';
                ctx.fillRect(ox + 6, oy + 2, 4, 8);
                ctx.fillStyle = '#221d28';
                ctx.fillRect(ox, oy + 28, 32, 4);
            });

            // 11: wall_curb_n
            tile(11, (ox, oy) => {
                ctx.fillStyle = '#2a2832';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#5a5461';
                ctx.fillRect(ox, oy + 12, 32, 12);
                ctx.fillStyle = '#736c7a';
                ctx.fillRect(ox, oy + 12, 32, 3);
                ctx.fillStyle = '#1b1822';
                ctx.fillRect(ox, oy + 24, 32, 4);
            });

            // 12: pillar_top
            tile(12, (ox, oy) => {
                ctx.fillStyle = '#2c2735';
                ctx.fillRect(ox + 4, oy + 4, 24, 28);
                ctx.fillStyle = '#5c5464';
                ctx.fillRect(ox + 2, oy + 2, 28, 12);
                ctx.fillStyle = '#756d7e';
                ctx.fillRect(ox + 4, oy + 4, 24, 4);
            });

            // 13: pillar_base
            tile(13, (ox, oy) => {
                ctx.fillStyle = '#413a49';
                ctx.fillRect(ox + 5, oy, 22, 26);
                ctx.fillStyle = '#5c5464';
                ctx.fillRect(ox + 3, oy + 20, 26, 10);
                ctx.fillStyle = '#221d28';
                ctx.fillRect(ox + 3, oy + 28, 26, 4);
            });

            // 14: fence_iron
            tile(14, (ox, oy) => {
                ctx.fillStyle = '#1a1821';
                ctx.fillRect(ox, oy + 10, 32, 3);
                ctx.fillRect(ox, oy + 24, 32, 3);
                ctx.fillStyle = '#474553';
                for (let x = 3; x < 32; x += 7) {
                    ctx.fillRect(ox + x, oy + 4, 3, 26);
                    ctx.fillStyle = '#6e6a7a';
                    ctx.fillRect(ox + x, oy + 4, 1, 24);
                    ctx.fillStyle = '#474553';
                }
            });

            // 15: water_deep
            tile(15, (ox, oy) => {
                ctx.fillStyle = '#142636';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#1f3b52';
                ctx.fillRect(ox + 4, oy + 8, 14, 3);
                ctx.fillRect(ox + 12, oy + 20, 14, 3);
            });

            // Row 2: Details & Gates (16..23)
            // 16: wall_shadow_s
            tile(16, (ox, oy) => {
                ctx.fillStyle = 'rgba(10, 8, 16, 0.42)';
                ctx.fillRect(ox, oy, 32, 10);
                ctx.fillStyle = 'rgba(10, 8, 16, 0.18)';
                ctx.fillRect(ox, oy + 10, 32, 6);
            });

            // 17: wall_shadow_e
            tile(17, (ox, oy) => {
                ctx.fillStyle = 'rgba(10, 8, 16, 0.35)';
                ctx.fillRect(ox, oy, 10, 32);
            });

            // 18: stairs_stone
            tile(18, (ox, oy) => {
                ctx.fillStyle = '#3b3542';
                ctx.fillRect(ox, oy, 32, 32);
                for (let s = 0; s < 4; s++) {
                    ctx.fillStyle = '#5c5563';
                    ctx.fillRect(ox + 2, oy + s * 8 + 1, 28, 5);
                    ctx.fillStyle = '#25202b';
                    ctx.fillRect(ox + 2, oy + s * 8 + 6, 28, 2);
                }
            });

            // 19: gate_closed (brass iron shortcut gate)
            tile(19, (ox, oy) => {
                ctx.fillStyle = '#1f1b24';
                ctx.fillRect(ox, oy + 2, 32, 28);
                ctx.fillStyle = '#8b6838';
                ctx.fillRect(ox, oy + 4, 32, 4);
                ctx.fillRect(ox, oy + 22, 32, 4);
                for (let x = 3; x < 32; x += 7) {
                    ctx.fillStyle = '#b6894a';
                    ctx.fillRect(ox + x, oy + 2, 3, 28);
                }
                ctx.fillStyle = '#e5bd73';
                ctx.fillRect(ox + 12, oy + 12, 8, 8);
            });

            // 20: gate_open
            tile(20, (ox, oy) => {
                ctx.fillStyle = '#38343d';
                ctx.fillRect(ox, oy, 32, 32);
                ctx.fillStyle = '#6b4e28';
                ctx.fillRect(ox, oy + 2, 4, 28);
                ctx.fillRect(ox + 28, oy + 2, 4, 28);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 1, oy + 14, 2, 4);
                ctx.fillRect(ox + 29, oy + 14, 2, 4);
            });

            // 21..23: arch_top_l, arch_top_m, arch_top_r
            tile(21, (ox, oy) => {
                ctx.fillStyle = '#4a4352';
                ctx.fillRect(ox, oy + 2, 32, 24);
                ctx.fillStyle = '#6c6475';
                ctx.fillRect(ox, oy + 2, 32, 5);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 4, oy + 12, 28, 3);
            });
            tile(22, (ox, oy) => {
                ctx.fillStyle = '#4a4352';
                ctx.fillRect(ox, oy + 2, 32, 18);
                ctx.fillStyle = '#6c6475';
                ctx.fillRect(ox, oy + 2, 32, 5);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox, oy + 12, 32, 3);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 13, oy + 8, 6, 8);
            });
            tile(23, (ox, oy) => {
                ctx.fillStyle = '#4a4352';
                ctx.fillRect(ox, oy + 2, 32, 24);
                ctx.fillStyle = '#6c6475';
                ctx.fillRect(ox, oy + 2, 32, 5);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox, oy + 12, 28, 3);
            });

            // Row 3: Decals (24..31)
            // 24: decal_cracks
            tile(24, (ox, oy) => {
                ctx.fillStyle = 'rgba(18, 15, 24, 0.7)';
                ctx.fillRect(ox + 8, oy + 6, 2, 10);
                ctx.fillRect(ox + 10, oy + 14, 10, 2);
                ctx.fillRect(ox + 18, oy + 16, 2, 8);
            });
            // 25: decal_leaves
            tile(25, (ox, oy) => {
                ctx.fillStyle = '#8b5e34';
                ctx.fillRect(ox + 6, oy + 8, 4, 3);
                ctx.fillRect(ox + 20, oy + 14, 4, 3);
                ctx.fillStyle = '#a8763e';
                ctx.fillRect(ox + 13, oy + 22, 4, 3);
                ctx.fillRect(ox + 22, oy + 6, 3, 3);
            });
            // 26: decal_blight_vein
            tile(26, (ox, oy) => {
                ctx.fillStyle = '#5a286e';
                ctx.fillRect(ox + 4, oy + 14, 24, 3);
                ctx.fillRect(ox + 12, oy + 6, 3, 20);
                ctx.fillStyle = '#9d4edd';
                ctx.fillRect(ox + 12, oy + 14, 4, 3);
            });
            // 27: sanctuary_mosaic
            tile(27, (ox, oy) => {
                ctx.fillStyle = 'rgba(182, 137, 74, 0.35)';
                ctx.fillRect(ox + 2, oy + 2, 28, 28);
                ctx.strokeStyle = '#b6894a';
                ctx.lineWidth = 2;
                ctx.strokeRect(ox + 4, oy + 4, 24, 24);
                ctx.fillStyle = 'rgba(158, 240, 230, 0.32)';
                ctx.fillRect(ox + 11, oy + 11, 10, 10);
            });
            // 28: curb_edge_s
            tile(28, (ox, oy) => {
                ctx.fillStyle = '#5a5461';
                ctx.fillRect(ox, oy + 26, 32, 6);
                ctx.fillStyle = '#332f3a';
                ctx.fillRect(ox, oy + 30, 32, 2);
            });
            // 29: rubble_decal
            tile(29, (ox, oy) => {
                ctx.fillStyle = '#5a5461';
                ctx.fillRect(ox + 5, oy + 18, 8, 6);
                ctx.fillRect(ox + 16, oy + 10, 7, 5);
                ctx.fillStyle = '#3c3744';
                ctx.fillRect(ox + 13, oy + 22, 6, 4);
            });
            // 30: white_root_bloom
            tile(30, (ox, oy) => {
                ctx.fillStyle = '#3b6649';
                ctx.fillRect(ox + 10, oy + 12, 12, 10);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 13, oy + 10, 6, 6);
                ctx.fillStyle = '#e8fffb';
                ctx.fillRect(ox + 15, oy + 11, 2, 3);
            });
            // 31: void_dark
            tile(31, (ox, oy) => {
                ctx.fillStyle = '#0b0a10';
                ctx.fillRect(ox, oy, 32, 32);
            });
        });
    }

    // 2. ruin_props_destructibles (512x32, 16 frames @ 32x32)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.PROPS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.PROPS, 512, 32, 32, 32, (ctx) => {
            const frame = (idx: number, fn: (ox: number) => void) => {
                const ox = idx * 32;
                ctx.save();
                ctx.beginPath();
                ctx.rect(ox, 0, 32, 32);
                ctx.clip();
                fn(ox);
                ctx.restore();
            };

            // 0: crate_intact
            frame(0, (ox) => {
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(ox + 5, oyOffset(24), 22, 6);
                ctx.fillStyle = '#6e4c30';
                ctx.fillRect(ox + 5, 6, 22, 20);
                ctx.fillStyle = '#8c6340';
                ctx.fillRect(ox + 7, 8, 18, 16);
                ctx.fillStyle = '#4a321e';
                ctx.fillRect(ox + 5, 14, 22, 3);
                ctx.fillRect(ox + 14, 6, 3, 20);
            });
            // 1: crate_broken
            frame(1, (ox) => {
                ctx.fillStyle = '#5a3d26';
                ctx.fillRect(ox + 5, 20, 10, 5);
                ctx.fillRect(ox + 17, 18, 10, 4);
                ctx.fillStyle = '#8c6340';
                ctx.fillRect(ox + 9, 15, 7, 3);
            });
            // 2: canister_intact (Old Engineer teal battery canister)
            frame(2, (ox) => {
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(ox + 8, 24, 16, 5);
                ctx.fillStyle = '#46525e';
                ctx.fillRect(ox + 9, 6, 14, 20);
                ctx.fillStyle = '#68d8cc';
                ctx.fillRect(ox + 11, 11, 10, 8);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 9, 6, 14, 3);
                ctx.fillRect(ox + 9, 23, 14, 3);
            });
            // 3: canister_broken
            frame(3, (ox) => {
                ctx.fillStyle = '#38424d';
                ctx.fillRect(ox + 7, 20, 12, 6);
                ctx.fillStyle = '#4da69e';
                ctx.fillRect(ox + 17, 22, 7, 4);
            });
            // 4: chest_closed
            frame(4, (ox) => {
                ctx.fillStyle = 'rgba(0,0,0,0.4)';
                ctx.fillRect(ox + 3, 24, 26, 5);
                ctx.fillStyle = '#4d3523';
                ctx.fillRect(ox + 4, 8, 24, 18);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 4, 8, 24, 4);
                ctx.fillRect(ox + 4, 16, 24, 2);
                ctx.fillStyle = '#f2d9a2';
                ctx.fillRect(ox + 13, 14, 6, 6);
            });
            // 5: chest_open
            frame(5, (ox) => {
                ctx.fillStyle = '#4d3523';
                ctx.fillRect(ox + 4, 12, 24, 14);
                ctx.fillStyle = '#24170f';
                ctx.fillRect(ox + 6, 13, 20, 6);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 10, 14, 12, 3);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 4, 5, 24, 5);
            });
            // 6: lever_off
            frame(6, (ox) => {
                ctx.fillStyle = '#4c4654';
                ctx.fillRect(ox + 8, 18, 16, 10);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 10, 8, 4, 12);
                ctx.fillStyle = '#c83748';
                ctx.fillRect(ox + 8, 6, 8, 5);
            });
            // 7: lever_on
            frame(7, (ox) => {
                ctx.fillStyle = '#4c4654';
                ctx.fillRect(ox + 8, 18, 16, 10);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 18, 8, 4, 12);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 16, 6, 8, 5);
            });
            // 8: terminal_idle
            frame(8, (ox) => {
                ctx.fillStyle = '#3b3745';
                ctx.fillRect(ox + 6, 4, 20, 24);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 6, 4, 20, 3);
                ctx.fillStyle = '#18363b';
                ctx.fillRect(ox + 8, 8, 16, 10);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 10, 10, 10, 2);
                ctx.fillRect(ox + 10, 14, 7, 2);
            });
            // 9: lamp_post_lit
            frame(9, (ox) => {
                ctx.fillStyle = '#3c3a44';
                ctx.fillRect(ox + 14, 10, 4, 20);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 10, 4, 12, 8);
                ctx.fillStyle = '#ffe399';
                ctx.fillRect(ox + 12, 6, 8, 5);
            });
            // 10: sapling_glow
            frame(10, (ox) => {
                ctx.fillStyle = '#5e4c3b';
                ctx.fillRect(ox + 14, 16, 4, 12);
                ctx.fillStyle = '#4d7c58';
                ctx.fillRect(ox + 8, 8, 16, 10);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 12, 10, 8, 5);
            });
            // 11: planter_moss
            frame(11, (ox) => {
                ctx.fillStyle = '#5a5461';
                ctx.fillRect(ox + 4, 12, 24, 16);
                ctx.fillStyle = '#3a5e42';
                ctx.fillRect(ox + 6, 8, 20, 10);
                ctx.fillStyle = '#56855d';
                ctx.fillRect(ox + 9, 9, 10, 5);
            });
            // 12: grass_tuft_1
            frame(12, (ox) => {
                ctx.fillStyle = '#3c6144';
                ctx.fillRect(ox + 10, 16, 3, 10);
                ctx.fillRect(ox + 15, 13, 3, 13);
                ctx.fillRect(ox + 20, 17, 3, 9);
            });
            // 13: grass_tuft_2
            frame(13, (ox) => {
                ctx.fillStyle = '#4d7a54';
                ctx.fillRect(ox + 8, 18, 3, 8);
                ctx.fillRect(ox + 14, 15, 4, 11);
                ctx.fillRect(ox + 21, 16, 3, 10);
            });
            // 14: vine_hang_1
            frame(14, (ox) => {
                ctx.fillStyle = '#35593e';
                ctx.fillRect(ox + 8, 0, 4, 22);
                ctx.fillRect(ox + 18, 0, 4, 16);
                ctx.fillStyle = '#51805b';
                ctx.fillRect(ox + 9, 8, 3, 6);
            });
            // 15: bench_ruin
            frame(15, (ox) => {
                ctx.fillStyle = '#5a4332';
                ctx.fillRect(ox + 3, 14, 26, 7);
                ctx.fillStyle = '#3b2b20';
                ctx.fillRect(ox + 5, 21, 4, 6);
                ctx.fillRect(ox + 23, 21, 4, 6);
            });
        });
    }

    // 3. prop_car (64x48 solid rusted car cover)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.PROP_CAR)) {
        const carTex = scene.textures.createCanvas(V3_ASSET_KEYS.PROP_CAR, 64, 48);
        const ctx = carTex?.getContext();
        if (carTex && ctx) {
            ctx.fillStyle = 'rgba(0,0,0,0.42)';
            ctx.fillRect(4, 34, 56, 10);
            ctx.fillStyle = '#6b3e2e';
            ctx.fillRect(4, 16, 56, 20);
            ctx.fillStyle = '#8a503a';
            ctx.fillRect(8, 18, 48, 12);
            ctx.fillStyle = '#4c3832';
            ctx.fillRect(16, 8, 30, 12);
            ctx.fillStyle = '#2c4654';
            ctx.fillRect(19, 10, 10, 8);
            ctx.fillRect(33, 10, 10, 8);
            ctx.fillStyle = '#35573e'; // moss on hood
            ctx.fillRect(6, 18, 10, 6);
            ctx.fillStyle = '#1d1a21'; // wheels
            ctx.fillRect(10, 32, 10, 8);
            ctx.fillRect(44, 32, 10, 8);
            carTex.refresh();
        }
    }

    // 4. slash_arc (192x48, 4 frames @ 48x48)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.SLASH_ARC)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.SLASH_ARC, 192, 48, 48, 48, (ctx) => {
            for (let f = 0; f < 4; f++) {
                const cx = f * 48 + 18;
                const cy = 24;
                const alpha = 1 - f * 0.22;
                ctx.save();
                ctx.strokeStyle = f === 0 ? `rgba(255, 245, 220, ${alpha})` : `rgba(226, 84, 96, ${alpha})`;
                ctx.lineWidth = Math.max(2, 7 - f * 1.5);
                ctx.beginPath();
                ctx.arc(cx, cy, 18 + f * 2, -Math.PI * 0.45, Math.PI * 0.45);
                ctx.stroke();

                ctx.strokeStyle = `rgba(158, 240, 230, ${alpha * 0.7})`;
                ctx.lineWidth = Math.max(1, 3 - f * 0.5);
                ctx.beginPath();
                ctx.arc(cx + 2, cy, 15 + f * 2, -Math.PI * 0.35, Math.PI * 0.35);
                ctx.stroke();
                ctx.restore();
            }
        });
    }

    // 5. impacts (128x32, 4 frames @ 32x32)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.IMPACTS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.IMPACTS, 128, 32, 32, 32, (ctx) => {
            for (let f = 0; f < 4; f++) {
                const cx = f * 32 + 16;
                const cy = 16;
                const r = 4 + f * 3.2;
                ctx.strokeStyle = f < 2 ? '#fff4d6' : '#9ef0e6';
                ctx.lineWidth = Math.max(1, 3 - f * 0.6);
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.stroke();
            }
        });
    }

    // 6. telegraph_ring (128x32, 4 frames @ 32x32)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.TELEGRAPH_RING)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.TELEGRAPH_RING, 128, 32, 32, 32, (ctx) => {
            for (let f = 0; f < 4; f++) {
                const cx = f * 32 + 16;
                const cy = 16;
                const r = 6 + f * 3;
                ctx.strokeStyle = f >= 2 ? '#ff6b4a' : '#f2b84b';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = 'rgba(255, 107, 74, 0.16)';
                ctx.fill();
            }
        });
    }

    // 7. spore_lobber (256x128, 8 frames @ 64x64: 0..3 idle, 4..7 telegraph/spit)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.SPORE_LOBBER)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.SPORE_LOBBER, 256, 128, 64, 64, (ctx) => {
            for (let f = 0; f < 8; f++) {
                const ox = (f % 4) * 64;
                const oy = Math.floor(f / 4) * 64;
                const isTelegraph = f >= 4;
                const pulse = Math.sin((f % 4) * 1.4) * 2;
                const cx = ox + 32;
                const cy = oy + 36;

                // Shadow
                ctx.fillStyle = 'rgba(0,0,0,0.4)';
                ctx.beginPath();
                ctx.ellipse(cx, cy + 14, 15, 6, 0, 0, Math.PI * 2);
                ctx.fill();

                // Stalk body
                ctx.fillStyle = '#33243f';
                ctx.fillRect(cx - 10, cy - 8, 20, 22);

                // Bulbous spore sac
                ctx.fillStyle = isTelegraph ? '#d46a2c' : '#5e2f78';
                ctx.beginPath();
                ctx.ellipse(cx, cy - 8 - pulse * 0.5, isTelegraph ? 17 + (f - 4) : 14, 13 + pulse * 0.5, 0, 0, Math.PI * 2);
                ctx.fill();

                // Glowing spore nodes
                ctx.fillStyle = isTelegraph ? '#ffe169' : '#c084fc';
                ctx.fillRect(cx - 8, cy - 13, 5, 5);
                ctx.fillRect(cx + 4, cy - 11, 5, 5);
                ctx.fillRect(cx - 2, cy - 18, 4, 4);
            }
        });
    }

    // 8. V3-ART-08 Sanctuary NPCs, Portraits & Hub Stations (procedural fallbacks when headless)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.ARCHIVIST_NPC)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.ARCHIVIST_NPC, 128, 32, 32, 32, (ctx) => {
            for (let f = 0; f < 4; f++) {
                const ox = f * 32;
                const bob = f % 2 === 1 ? -1 : 0;
                ctx.fillStyle = '#3a3444';
                ctx.fillRect(ox + 9, 10 + bob, 14, 18);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 10, 8 + bob, 12, 4);
                ctx.fillStyle = '#9ef0e6';
                ctx.fillRect(ox + 13, 14 + bob, 6, 4);
            }
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.LOOM_KEEPER_NPC)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.LOOM_KEEPER_NPC, 128, 32, 32, 32, (ctx) => {
            for (let f = 0; f < 4; f++) {
                const ox = f * 32;
                const bob = f % 2 === 1 ? -1 : 0;
                ctx.fillStyle = '#4e333c';
                ctx.fillRect(ox + 8, 9 + bob, 16, 19);
                ctx.fillStyle = '#f2d9a2';
                ctx.fillRect(ox + 11, 13 + bob, 10, 4);
                ctx.fillStyle = '#c83748';
                ctx.fillRect(ox + 10, 19 + bob, 12, 6);
            }
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.HUB_PORTRAITS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.HUB_PORTRAITS, 96, 48, 48, 48, (ctx) => {
            // Frame 0: Archivist-Unit 04
            ctx.fillStyle = '#181425';
            ctx.fillRect(0, 0, 48, 48);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(10, 8, 28, 32);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(16, 18, 16, 8);
            // Frame 1: Loom-Keeper Automaton
            ctx.fillStyle = '#181425';
            ctx.fillRect(48, 0, 48, 48);
            ctx.fillStyle = '#c83748';
            ctx.fillRect(58, 10, 28, 30);
            ctx.fillStyle = '#f2d9a2';
            ctx.fillRect(64, 18, 16, 8);
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.HUB_STATIONS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.HUB_STATIONS, 128, 32, 32, 32, (ctx) => {
            // 0: Workbench
            ctx.fillStyle = '#6e4c30';
            ctx.fillRect(4, 10, 24, 16);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(4, 8, 24, 4);
            // 1: Loom-Altar
            ctx.fillStyle = '#3a3444';
            ctx.fillRect(36, 8, 24, 18);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(42, 12, 12, 6);
            // 2: Zone Portal Plinth
            ctx.fillStyle = '#474252';
            ctx.fillRect(70, 6, 20, 22);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(75, 10, 10, 14);
            // 3: Blight Vine Barricade
            ctx.fillStyle = '#3b2447';
            ctx.fillRect(98, 4, 28, 24);
            ctx.fillStyle = '#7e3a96';
            ctx.fillRect(102, 8, 20, 16);
        });
    }

    // 9. V3-ART-09a Overgrown Avenue Props & Subway Entrance (procedural fallbacks when headless)
    if (!hasValidTexture(scene, V3_ASSET_KEYS.AVENUE_PROPS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.AVENUE_PROPS, 128, 32, 32, 32, (ctx) => {
            // 0: Jersey Barrier
            ctx.fillStyle = '#5a5461';
            ctx.fillRect(3, 12, 26, 14);
            ctx.fillStyle = '#756e7d';
            ctx.fillRect(5, 10, 22, 4);
            // 1: Shattered Bus-Stop Kiosk
            ctx.fillStyle = '#3a4654';
            ctx.fillRect(36, 6, 24, 22);
            ctx.fillStyle = '#8ecae6';
            ctx.fillRect(40, 10, 16, 10);
            // 2: White-Root Conduit Pylon
            ctx.fillStyle = '#474252';
            ctx.fillRect(74, 4, 12, 24);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(77, 8, 6, 12);
            // 3: Boulevard Signpost
            ctx.fillStyle = '#4a4552';
            ctx.fillRect(110, 6, 4, 22);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(100, 8, 22, 8);
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.SUBWAY_ENTRANCE)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.SUBWAY_ENTRANCE, 128, 64, 64, 64, (ctx) => {
            for (let f = 0; f < 2; f++) {
                const ox = f * 64;
                ctx.fillStyle = '#2d2836';
                ctx.fillRect(ox + 6, 10, 52, 46);
                ctx.fillStyle = '#0e0b14';
                ctx.fillRect(ox + 14, 22, 36, 30);
                ctx.fillStyle = f === 1 ? '#9d4edd' : '#5e2f78';
                ctx.fillRect(ox + 18, 28, 28, 16);
                ctx.fillStyle = '#b6894a';
                ctx.fillRect(ox + 10, 12, 44, 6);
            }
        });
    }

    // 10. V3-ART-09b Subway Sump Tileset (extruded 272x136), Subway Props & Sunken Conductor
    if (!hasValidTexture(scene, V3_ASSET_KEYS.TILES_SUBWAY_EXTRUDED)) {
        const subTex = scene.textures.createCanvas(V3_ASSET_KEYS.TILES_SUBWAY_EXTRUDED, 272, 136);
        const ctx = subTex?.getContext();
        if (subTex && ctx) {
            const tileColors: Record<number, string> = {
                0: '#2d313d', 1: '#272a36', 2: '#3f3b32', 3: '#3f3b32',
                4: '#243a47', 5: '#353a46', 6: '#281c36', 7: '#3b2452',
                8: '#122c3b', 9: '#193b4d', 10: '#21222b', 11: '#21222b',
                12: '#464954', 13: '#464954', 14: '#3b5763', 15: '#0b0a10',
                16: '#171520', 17: '#4d4a44', 18: '#374a3e', 19: '#392847',
                20: '#353140', 21: '#4a4554', 22: '#0f0d16', 23: '#0f0d16',
                24: '#5e2f78', 25: '#3b424c', 26: '#6b4e28', 27: '#2d313d',
                28: '#38464d', 29: '#1d1a24', 30: '#344f3c', 31: '#b6894a'
            };
            for (let idx = 0; idx < 32; idx++) {
                const col = idx % 8;
                const row = Math.floor(idx / 8);
                const ox = 1 + col * 34;
                const oy = 1 + row * 34;
                ctx.fillStyle = tileColors[idx] ?? '#2d313d';
                ctx.fillRect(ox - 1, oy - 1, 34, 34);
            }
            subTex.refresh();
        }
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.SUBWAY_PROPS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.SUBWAY_PROPS, 128, 32, 32, 32, (ctx) => {
            // 0: capacitor_switch_off
            ctx.fillStyle = '#3b3745';
            ctx.fillRect(8, 8, 16, 20);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(10, 6, 12, 4);
            ctx.fillStyle = '#ffd166';
            ctx.fillRect(13, 12, 6, 8);
            // 1: capacitor_switch_on
            ctx.fillStyle = '#3b3745';
            ctx.fillRect(40, 8, 16, 20);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(42, 6, 12, 4);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(44, 11, 8, 10);
            // 2: conduit_plinth
            ctx.fillStyle = '#353140';
            ctx.fillRect(72, 6, 16, 22);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(76, 10, 8, 12);
            // 3: blight_cyst
            ctx.fillStyle = '#3d1f4d';
            ctx.fillRect(102, 8, 20, 18);
            ctx.fillStyle = '#9d4edd';
            ctx.fillRect(106, 10, 12, 12);
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.SUNKEN_CONDUCTOR)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 384, 192, 64, 64, (ctx) => {
            for (let f = 0; f < 18; f++) {
                const ox = (f % 6) * 64;
                const oy = Math.floor(f / 6) * 64;
                ctx.fillStyle = '#2d1c3d';
                ctx.fillRect(ox + 16, oy + 12, 32, 42);
                ctx.fillStyle = f >= 6 && f <= 11 ? '#ff7b54' : '#9ef0e6';
                ctx.fillRect(ox + 26, oy + 20, 12, 8);
            }
        });
    }

    // 11. V3-ART-09 (Part 1) Sunken Rail Yard Tileset (extruded 272x136), Props & Zone 2 Enemies
    if (!hasValidTexture(scene, V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED)) {
        const railTex = scene.textures.createCanvas(V3_ASSET_KEYS.TILES_RAILYARD_EXTRUDED, 272, 136);
        const ctx = railTex?.getContext();
        if (railTex && ctx) {
            const tileColors: Record<number, string> = {
                0: '#2d2d36', 1: '#3d414d', 2: '#4d3b2c', 3: '#253c4a',
                4: '#364538', 5: '#2b1e38', 6: '#363b47', 7: '#594b34',
                8: '#132d3d', 9: '#1b3e52', 10: '#23242e', 11: '#23242e',
                12: '#4e505c', 13: '#4e505c', 14: '#465e69', 15: '#0b0a10',
                16: '#1f1d28', 17: '#2d575c', 18: '#7a5733', 19: '#392847',
                20: '#3c3847', 21: '#524c5c', 22: '#0f0d16', 23: '#0f0d16',
                24: '#5e2f78', 25: '#3b4852', 26: '#78562b', 27: '#2d2d36',
                28: '#3b4a52', 29: '#1f1c26', 30: '#37523e', 31: '#b6894a'
            };
            for (let idx = 0; idx < 32; idx++) {
                const col = idx % 8;
                const row = Math.floor(idx / 8);
                const ox = 1 + col * 34;
                const oy = 1 + row * 34;
                ctx.fillStyle = tileColors[idx] ?? '#2d2d36';
                ctx.fillRect(ox - 1, oy - 1, 34, 34);
            }
            railTex.refresh();
        }
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.RAILYARD_PROPS)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.RAILYARD_PROPS, 128, 32, 32, 32, (ctx) => {
            // 0: crossing_signal_off
            ctx.fillStyle = '#2c2a35';
            ctx.fillRect(8, 6, 16, 22);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(8, 6, 16, 4);
            ctx.fillStyle = '#ff9f43';
            ctx.fillRect(13, 12, 6, 6);
            // 1: crossing_signal_on
            ctx.fillStyle = '#2c2a35';
            ctx.fillRect(40, 6, 16, 22);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(40, 6, 16, 4);
            ctx.fillStyle = '#9ef0e6';
            ctx.fillRect(44, 11, 8, 8);
            // 2: freight_crate
            ctx.fillStyle = '#6e4c30';
            ctx.fillRect(69, 6, 22, 22);
            ctx.fillStyle = '#b6894a';
            ctx.fillRect(69, 6, 4, 4);
            ctx.fillRect(87, 6, 4, 4);
            // 3: blight_drum
            ctx.fillStyle = '#2d2e38';
            ctx.fillRect(102, 6, 20, 22);
            ctx.fillStyle = '#9d4edd';
            ctx.fillRect(107, 10, 10, 12);
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.STITCH_STALKER)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.STITCH_STALKER, 384, 64, 64, 64, (ctx) => {
            for (let f = 0; f < 6; f++) {
                const ox = f * 64;
                ctx.fillStyle = '#241830';
                ctx.fillRect(ox + 18, 28, 28, 20);
                ctx.fillStyle = f === 2 ? '#ffd166' : f === 3 || f === 4 ? '#9ef0e6' : '#e2d7c5';
                ctx.fillRect(ox + 16, 26, 10, 12);
            }
        });
    }

    if (!hasValidTexture(scene, V3_ASSET_KEYS.SIGNAL_ALPHA_V3)) {
        createCanvasSpritesheet(scene, V3_ASSET_KEYS.SIGNAL_ALPHA_V3, 384, 64, 64, 64, (ctx) => {
            for (let f = 0; f < 6; f++) {
                const ox = f * 64;
                ctx.fillStyle = '#311a42';
                ctx.fillRect(ox + 18, 16, 28, 38);
                ctx.fillStyle = f >= 2 && f <= 4 ? '#9ef0e6' : '#c084fc';
                ctx.fillRect(ox + 26, 10, 12, 10);
            }
        });
    }
}

function oyOffset(v: number): number {
    return v;
}

export function registerV3Animations(scene: Phaser.Scene): void {
    if (!scene?.anims || typeof scene.anims.generateFrameNumbers !== 'function') return;

    const ensureAnim = (key: string, sheetKey: string, start: number, end: number, frameRate: number, repeat: number) => {
        if (scene.anims.exists(key)) return;
        if (!hasValidTexture(scene, sheetKey)) return;
        const frames = scene.anims.generateFrameNumbers(sheetKey, { start, end });
        if (!frames || frames.length === 0) return;
        scene.anims.create({ key, frames, frameRate, repeat });
    };

    ensureAnim('v3_slash_arc_play', V3_ASSET_KEYS.SLASH_ARC, 0, 3, 24, 0);
    ensureAnim('v3_impacts_play', V3_ASSET_KEYS.IMPACTS, 0, 3, 22, 0);
    ensureAnim('v3_telegraph_ring_pulse', V3_ASSET_KEYS.TELEGRAPH_RING, 0, 3, 10, -1);
    ensureAnim('v3_spore_lobber_idle', V3_ASSET_KEYS.SPORE_LOBBER, 0, 3, 5, -1);
    ensureAnim('v3_spore_lobber_spit', V3_ASSET_KEYS.SPORE_LOBBER, 4, 7, 8, 0);

    // V3-M1B/C High-Craft Animation Sheets (registered automatically when PNGs are present)
    ensureAnim('v3_weaver_idle_south', V3_ASSET_KEYS.WEAVER_IDLE, 0, 5, 6, -1);
    ensureAnim('v3_weaver_idle_east', V3_ASSET_KEYS.WEAVER_IDLE, 6, 11, 6, -1);
    ensureAnim('v3_weaver_idle_north', V3_ASSET_KEYS.WEAVER_IDLE, 12, 17, 6, -1);
    ensureAnim('v3_weaver_run_south', V3_ASSET_KEYS.WEAVER_RUN, 0, 7, 13, -1);
    ensureAnim('v3_weaver_run_east', V3_ASSET_KEYS.WEAVER_RUN, 8, 15, 13, -1);
    ensureAnim('v3_weaver_run_north', V3_ASSET_KEYS.WEAVER_RUN, 16, 23, 13, -1);
    ensureAnim('v3_enemy_dissolve_play', V3_ASSET_KEYS.ENEMY_DISSOLVE, 0, 5, 16, 0);

    // V3-ART-08 Sanctuary NPC Idle Loops
    ensureAnim('v3_archivist_idle', V3_ASSET_KEYS.ARCHIVIST_NPC, 0, 3, 4, -1);
    ensureAnim('v3_loom_keeper_idle', V3_ASSET_KEYS.LOOM_KEEPER_NPC, 0, 3, 4, -1);

    // V3-ART-09a Subway Sump Entrance Spore-Breath Pulse
    ensureAnim('v3_subway_entrance_pulse', V3_ASSET_KEYS.SUBWAY_ENTRANCE, 0, 1, 2.5, -1);

    // V3-ART-09b Sunken Conductor Boss Animations (18 frames @ 64x64)
    ensureAnim('conductor_idle', V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 0, 5, 6, -1);
    ensureAnim('conductor_telegraph', V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 6, 8, 6, 0);
    ensureAnim('conductor_cleave', V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 9, 11, 10, 0);
    ensureAnim('conductor_shockwave', V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 12, 13, 8, 0);
    ensureAnim('conductor_stagger', V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 14, 15, 6, -1);
    ensureAnim('conductor_dissolve', V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 16, 17, 4, 0);

    // V3-ART-09 (Part 1) Stitch-Stalker & Signal-Alpha Animations (6 frames @ 64x64)
    ensureAnim('stalker_prowl', V3_ASSET_KEYS.STITCH_STALKER, 0, 1, 6, -1);
    ensureAnim('stalker_telegraph', V3_ASSET_KEYS.STITCH_STALKER, 2, 2, 6, 0);
    ensureAnim('stalker_lunge', V3_ASSET_KEYS.STITCH_STALKER, 3, 4, 12, 0);
    ensureAnim('stalker_recover', V3_ASSET_KEYS.STITCH_STALKER, 5, 5, 6, 0);

    ensureAnim('sigalpha_stride', V3_ASSET_KEYS.SIGNAL_ALPHA_V3, 0, 1, 5, -1);
    ensureAnim('sigalpha_windup', V3_ASSET_KEYS.SIGNAL_ALPHA_V3, 2, 3, 6, 0);
    ensureAnim('sigalpha_pulse', V3_ASSET_KEYS.SIGNAL_ALPHA_V3, 4, 4, 10, 0);
    ensureAnim('sigalpha_stagger', V3_ASSET_KEYS.SIGNAL_ALPHA_V3, 5, 5, 5, 0);
}
