import Phaser from 'phaser';
import {
    PLAYER_DIRECTIONS,
    PLAYER_IDLE_FRAME_COUNT,
    PLAYER_WALK_FRAME_COUNT,
    PLAYER_DODGE_FRAME_COUNT,
    PLAYER_HURT_FRAME_COUNT,
    PLAYER_STUMBLE_FRAME_COUNT,
    PLAYER_DEATH_FRAME_COUNT,
    playerFrameKey,
    playerFramePath
} from '../core/PlayerSpriteConfig';

export interface AssetEntry {
    key: string;
    type: 'image' | 'spritesheet' | 'json' | 'audio';
    path: string;
    frameWidth?: number;
    frameHeight?: number;
}

const normalTiles = [
    'bush1', 'bush2', 'bush3',
    'dirt1',
    'grass1', 'grass2',
    'rocks1', 'rocks2',
    'sapling1',
    'shortgrass1',
    'smallflowers1',
    'tallgrass1',
    'tree1',
    'youngtree1'
];

const blightTiles = [
    'blightboulder1',
    'blightplant1', 'blightplant2', 'blightplant3', 'blightplant4', 'blightplant5', 'blightplant6',
    'blightrift1', 'blightrift2', 'blightrift3', 'blightrift4',
    'blightshortgrass1',
    'blightshroom1', 'blightshroom2',
    'blighttree1', 'blighttree2', 'blighttree3', 'blighttree4'
];

export const SFX_KEYS = [
    'sfx_draw',
    'sfx_release',
    'sfx_release_full',
    'sfx_hit',
    'sfx_hit_tagged',
    'sfx_tag',
    'sfx_dodge',
    'sfx_stumble',
    'sfx_hurt',
    'sfx_death',
    'sfx_sparky_chirp',
    'sfx_sparky_zap',
    'sfx_panic_stun',
    'sfx_enemy_alert',
    'sfx_enemy_die',
    'sfx_trap_vine',
    'sfx_trap_glass',
    'sfx_trap_noise',
    'sfx_pickup',
    'sfx_pickup_pure',
    'sfx_build',
    'sfx_repair',
    'sfx_turret',
    'sfx_heartstone_hit',
    'sfx_heartstone_shatter',
    'sfx_door_membrane',
    'sfx_plate',
    'sfx_boss_roar',
    'sfx_boss_slam',
    'sfx_vessel_break',
    'sfx_ui_move',
    'sfx_ui_select',
    'sfx_ui_back'
] as const;

export type SfxKey = typeof SFX_KEYS[number];

export const UI_ICON_FRAMES = Object.freeze({
    vine_snare: 0,
    glass_spikes: 1,
    noisemaker: 2,
    damage_arrow: 3,
    tracking_arrow: 4,
    threads: 5,
    pure_thread: 6,
    sparky: 7,
    leg_servos: 8,
    capacitor: 9,
    deep_scan: 10,
    momentum: 11,
    silent_thread: 12,
    heart_stone: 13,
    beacon: 14,
    wall: 15,
    turret: 16,
    spike_pit: 17,
    pit: 18
});

function buildAssetManifest(): AssetEntry[] {
    const manifest: AssetEntry[] = [
        {
            key: 'player_atlas',
            type: 'spritesheet',
            path: 'assets/sprites/childv2_resized_512.png',
            frameWidth: 512,
            frameHeight: 512
        },
        {
            key: 'weaver_idle',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/weaver_idle.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'weaver_walk',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/weaver_walk.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'weaver_dodge',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/weaver_dodge.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'weaver_hurt',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/weaver_hurt.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'weaver_stumble',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/weaver_stumble.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'weaver_death',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/weaver_death.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'bow_overlay',
            type: 'spritesheet',
            path: 'assets/sprites/weaver/bow_overlay.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'sootwalker',
            type: 'spritesheet',
            path: 'assets/sprites/enemies/sootwalker.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'alpha',
            type: 'spritesheet',
            path: 'assets/sprites/enemies/alpha.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'horde',
            type: 'spritesheet',
            path: 'assets/sprites/enemies/horde.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'signal_alpha',
            type: 'spritesheet',
            path: 'assets/sprites/enemies/signal_alpha.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'sparky',
            type: 'spritesheet',
            path: 'assets/sprites/sparky/sparky.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'sparky_perched',
            type: 'spritesheet',
            path: 'assets/sprites/sparky/sparky_perched.png',
            frameWidth: 24,
            frameHeight: 24
        },
        {
            key: 'panic_ring',
            type: 'spritesheet',
            path: 'assets/sprites/fx/panic_ring.png',
            frameWidth: 128,
            frameHeight: 128
        },
        {
            key: 'tag_marker',
            type: 'spritesheet',
            path: 'assets/sprites/fx/tag_marker.png',
            frameWidth: 16,
            frameHeight: 16
        },
        {
            key: 'alert_icons',
            type: 'spritesheet',
            path: 'assets/sprites/fx/alert_icons.png',
            frameWidth: 16,
            frameHeight: 16
        },
        {
            key: 'blight_creep',
            type: 'spritesheet',
            path: 'assets/sprites/tiles/blight_creep.png',
            frameWidth: 40,
            frameHeight: 40
        },
        {
            key: 'fog',
            type: 'spritesheet',
            path: 'assets/sprites/tiles/fog.png',
            frameWidth: 40,
            frameHeight: 40
        },
        {
            key: 'beacon',
            type: 'spritesheet',
            path: 'assets/sprites/props/beacon.png',
            frameWidth: 32,
            frameHeight: 64
        },
        {
            key: 'tunnel_mouth',
            type: 'spritesheet',
            path: 'assets/sprites/props/tunnel_mouth.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'resource_nodes',
            type: 'spritesheet',
            path: 'assets/sprites/props/resource_nodes.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'scarf_fragment',
            type: 'spritesheet',
            path: 'assets/sprites/props/scarf_fragment.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'threads_pickup',
            type: 'spritesheet',
            path: 'assets/sprites/props/threads_pickup.png',
            frameWidth: 16,
            frameHeight: 16
        },
        {
            key: 'pure_thread_pickup',
            type: 'spritesheet',
            path: 'assets/sprites/props/pure_thread_pickup.png',
            frameWidth: 16,
            frameHeight: 16
        },
        {
            key: 'trap_vine',
            type: 'spritesheet',
            path: 'assets/sprites/props/trap_vine.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'trap_glass',
            type: 'spritesheet',
            path: 'assets/sprites/props/trap_glass.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'trap_noise',
            type: 'spritesheet',
            path: 'assets/sprites/props/trap_noise.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'heart_stone',
            type: 'spritesheet',
            path: 'assets/sprites/props/heart_stone.png',
            frameWidth: 48,
            frameHeight: 48
        },
        { key: 'heart_stone_glow', type: 'image', path: 'assets/sprites/props/heart_stone_glow.png' },
        {
            key: 'fortifications',
            type: 'spritesheet',
            path: 'assets/sprites/props/fortifications.png',
            frameWidth: 40,
            frameHeight: 40
        },
        {
            key: 'turret_head',
            type: 'spritesheet',
            path: 'assets/sprites/props/turret_head.png',
            frameWidth: 32,
            frameHeight: 32
        },
        { key: 'turret_bolt', type: 'image', path: 'assets/sprites/fx/turret_bolt.png' },
        {
            key: 'strain_heart',
            type: 'spritesheet',
            path: 'assets/sprites/boss/strain_heart.png',
            frameWidth: 192,
            frameHeight: 192
        },
        { key: 'strain_heart_meta', type: 'json', path: 'assets/sprites/boss/strain_heart.json' },
        {
            key: 'vessel',
            type: 'spritesheet',
            path: 'assets/sprites/boss/vessel.png',
            frameWidth: 64,
            frameHeight: 64
        },
        { key: 'vessel_meta', type: 'json', path: 'assets/sprites/boss/vessel.json' },
        {
            key: 'boss_spore',
            type: 'spritesheet',
            path: 'assets/sprites/boss/boss_spore.png',
            frameWidth: 16,
            frameHeight: 16
        },
        { key: 'slam_telegraph', type: 'image', path: 'assets/sprites/boss/slam_telegraph.png' },
        { key: 'blight_fog', type: 'image', path: 'assets/sprites/fx/blight_fog.png' },
        {
            key: 'dungeon_tiles',
            type: 'spritesheet',
            path: 'assets/sprites/tiles/dungeon_tiles.png',
            frameWidth: 32,
            frameHeight: 32
        },
        { key: 'dungeon_tiles_meta', type: 'json', path: 'assets/sprites/tiles/dungeon_tiles.json' },
        { key: 'shadow', type: 'image', path: 'assets/sprites/fx/shadow.png' },
        { key: 'damage_arrow', type: 'image', path: 'assets/sprites/fx/damage_arrow.png' },
        { key: 'white_root_arrow', type: 'image', path: 'assets/sprites/fx/white_root_arrow.png' },
        { key: 'tracking_arrow', type: 'image', path: 'assets/sprites/fx/tracking_arrow.png' },
        {
            key: 'arrows',
            type: 'spritesheet',
            path: 'assets/sprites/fx/arrows.png',
            frameWidth: 16,
            frameHeight: 16
        },
        { key: 'particle_blight', type: 'image', path: 'assets/sprites/fx/particle_blight.png' },
        { key: 'particle_ash', type: 'image', path: 'assets/sprites/fx/particle_ash.png' },
        { key: 'particle_ember', type: 'image', path: 'assets/sprites/fx/particle_ember.png' },
        { key: 'particle_thread', type: 'image', path: 'assets/sprites/fx/particle_thread.png' },
        { key: 'particle_dust', type: 'image', path: 'assets/sprites/fx/particle_dust.png' },
        { key: 'child', type: 'image', path: 'assets/sprites/child.png' },
        { key: 'spider_bot', type: 'image', path: 'assets/sprites/spider_bot.png' },
        { key: 'stalker', type: 'image', path: 'assets/sprites/stalker.png' },
        { key: 'weeping_mass', type: 'image', path: 'assets/sprites/weeping_mass.png' },
        { key: 'tileset', type: 'image', path: 'assets/tiles/tileset.png' },
        { key: 'map_bg', type: 'image', path: 'assets/tiles/map.png' },
        { key: 'map_grid', type: 'json', path: 'map_grid.json' },
        { key: 'style_board', type: 'image', path: 'assets/style/style_board.png' },
        { key: 'blightmind_palette', type: 'image', path: 'assets/palette/blightmind.png' },
        // ART-07 Phase 7 Brass UI & Key Art Pack
        { key: 'ui_title_bg', type: 'image', path: 'assets/ui/title_bg.png' },
        { key: 'ui_ending_bg', type: 'image', path: 'assets/ui/ending_bg.png' },
        { key: 'ui_logo', type: 'image', path: 'assets/ui/logo.png' },
        { key: 'ui_watch_frame', type: 'image', path: 'assets/ui/watch_frame.png' },
        { key: 'ui_panel_9slice', type: 'image', path: 'assets/ui/panel_9slice.png' },
        {
            key: 'ui_buttons',
            type: 'spritesheet',
            path: 'assets/ui/buttons.png',
            frameWidth: 48,
            frameHeight: 16
        },
        {
            key: 'ui_icons',
            type: 'spritesheet',
            path: 'assets/ui/icons.png',
            frameWidth: 16,
            frameHeight: 16
        },
        {
            key: 'ui_reticle',
            type: 'spritesheet',
            path: 'assets/ui/reticle.png',
            frameWidth: 32,
            frameHeight: 32
        },
        { key: 'ui_joystick_base', type: 'image', path: 'assets/ui/joystick_base.png' },
        { key: 'ui_joystick_knob', type: 'image', path: 'assets/ui/joystick_knob.png' },
        // V3-M1 Hollow Courtyard Tileset, Props, Cover, VFX & Spore-Lobber
        { key: 'v3_tiles_avenue', type: 'image', path: 'assets/sprites/v3/world_tileset_avenue.png' },
        {
            key: 'v3_props',
            type: 'spritesheet',
            path: 'assets/sprites/v3/ruin_props_destructibles.png',
            frameWidth: 32,
            frameHeight: 32
        },
        { key: 'v3_prop_car', type: 'image', path: 'assets/sprites/v3/prop_car.png' },
        {
            key: 'v3_slash_arc',
            type: 'spritesheet',
            path: 'assets/sprites/v3/slash_arc.png',
            frameWidth: 48,
            frameHeight: 48
        },
        {
            key: 'v3_impacts',
            type: 'spritesheet',
            path: 'assets/sprites/v3/impacts.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'v3_telegraph_ring',
            type: 'spritesheet',
            path: 'assets/sprites/v3/telegraph_ring.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'v3_spore_lobber',
            type: 'spritesheet',
            path: 'assets/sprites/v3/spore_lobber.png',
            frameWidth: 64,
            frameHeight: 64
        },
        // V3-M1B/C High-Craft Character & Enemy Animation Sheets
        {
            key: 'v3_weaver_idle',
            type: 'spritesheet',
            path: 'assets/sprites/v3/weaver_idle.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_weaver_run',
            type: 'spritesheet',
            path: 'assets/sprites/v3/weaver_run.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_weaver_bow',
            type: 'spritesheet',
            path: 'assets/sprites/v3/weaver_bow.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_weaver_dash',
            type: 'spritesheet',
            path: 'assets/sprites/v3/weaver_dash.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_soot_lunger_combat',
            type: 'spritesheet',
            path: 'assets/sprites/v3/soot_lunger_combat.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_ash_brute_combat',
            type: 'spritesheet',
            path: 'assets/sprites/v3/ash_brute_combat.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_enemy_dissolve',
            type: 'spritesheet',
            path: 'assets/sprites/v3/enemy_dissolve.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_weaver_roll',
            type: 'spritesheet',
            path: 'assets/sprites/v3/weaver_roll.png',
            frameWidth: 64,
            frameHeight: 64
        },
        // V3-ART-08 Sanctuary Hub NPCs, Portraits, Stations & 1px Extruded Tileset
        {
            key: 'v3_tiles_avenue_extruded',
            type: 'image',
            path: 'assets/sprites/v3/world_tileset_avenue_extruded.png'
        },
        {
            key: 'v3_archivist_npc',
            type: 'spritesheet',
            path: 'assets/sprites/v3/archivist_npc.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'v3_loom_keeper_npc',
            type: 'spritesheet',
            path: 'assets/sprites/v3/loom_keeper_npc.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'v3_hub_portraits',
            type: 'spritesheet',
            path: 'assets/sprites/v3/hub_portraits.png',
            frameWidth: 48,
            frameHeight: 48
        },
        {
            key: 'v3_hub_stations',
            type: 'spritesheet',
            path: 'assets/sprites/v3/hub_stations.png',
            frameWidth: 32,
            frameHeight: 32
        },
        // V3-ART-09a Overgrown Avenue Props & Subway Sump Descent
        {
            key: 'v3_subway_entrance',
            type: 'spritesheet',
            path: 'assets/sprites/v3/subway_entrance.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_avenue_props',
            type: 'spritesheet',
            path: 'assets/sprites/v3/avenue_props.png',
            frameWidth: 32,
            frameHeight: 32
        },
        // V3-ART-09b Subway Sump Tileset, Props & Sunken Conductor
        {
            key: 'v3_tiles_subway_extruded',
            type: 'image',
            path: 'assets/sprites/v3/world_tileset_subway_extruded.png'
        },
        {
            key: 'v3_subway_props',
            type: 'spritesheet',
            path: 'assets/sprites/v3/subway_props.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'v3_sunken_conductor',
            type: 'spritesheet',
            path: 'assets/sprites/v3/sunken_conductor.png',
            frameWidth: 64,
            frameHeight: 64
        },
        // V3-ART-09 (Part 1) Sunken Rail Yard Tileset, Props & Zone 2 Enemies
        {
            key: 'v3_tiles_railyard_extruded',
            type: 'image',
            path: 'assets/sprites/v3/world_tileset_railyard_extruded.png'
        },
        {
            key: 'v3_railyard_props',
            type: 'spritesheet',
            path: 'assets/sprites/v3/railyard_props.png',
            frameWidth: 32,
            frameHeight: 32
        },
        {
            key: 'v3_stitch_stalker',
            type: 'spritesheet',
            path: 'assets/sprites/v3/stitch_stalker.png',
            frameWidth: 64,
            frameHeight: 64
        },
        {
            key: 'v3_signal_alpha_v3',
            type: 'spritesheet',
            path: 'assets/sprites/v3/signal_alpha_v3.png',
            frameWidth: 64,
            frameHeight: 64
        }
    ];

    // Player individual directional animation frames
    for (const direction of PLAYER_DIRECTIONS) {
        for (let frame = 0; frame < PLAYER_IDLE_FRAME_COUNT; frame++) {
            manifest.push({
                key: playerFrameKey('idle', direction, frame),
                type: 'image',
                path: playerFramePath('idle', direction, frame)
            });
        }

        for (let frame = 0; frame < PLAYER_WALK_FRAME_COUNT; frame++) {
            manifest.push({
                key: playerFrameKey('walk', direction, frame),
                type: 'image',
                path: playerFramePath('walk', direction, frame)
            });
        }
    }

    // Normal tiles
    for (const tile of normalTiles) {
        manifest.push({
            key: tile,
            type: 'image',
            path: `assets/tiles/${tile}.png`
        });
    }

    // Blight tiles
    for (const tile of blightTiles) {
        manifest.push({
            key: tile,
            type: 'image',
            path: `assets/tiles/${tile}.png`
        });
    }

    // Phase 8 Audio SFX (D24)
    for (const sfxKey of SFX_KEYS) {
        manifest.push({
            key: sfxKey,
            type: 'audio',
            path: `assets/audio/sfx/${sfxKey}.wav`
        });
    }

    return manifest;
}

export const AssetManifest: AssetEntry[] = buildAssetManifest();

/**
 * Lean V3 boot asset set loaded by PreloadScene (~33 lightweight PNG/spritesheet assets,
 * ZERO `.wav` audio files and ZERO multi-MB legacy map/ending sheets).
 * Eliminates Safari/WebKit pre-gesture `decodeAudioData()` deadlocks at 98% loading!
 */
export const V3_BOOT_ASSET_KEYS: ReadonlySet<string> = new Set<string>([
    // Title & HUD Brass UI
    'ui_title_bg',
    'ui_logo',
    'ui_icons',
    // All V3 Hollow Courtyard, Sanctuary Hub & High-Craft Character/Enemy Sheets
    'v3_tiles_avenue',
    'v3_tiles_avenue_extruded',
    'v3_props',
    'v3_prop_car',
    'v3_slash_arc',
    'v3_impacts',
    'v3_telegraph_ring',
    'v3_spore_lobber',
    'v3_weaver_idle',
    'v3_weaver_run',
    'v3_weaver_bow',
    'v3_weaver_dash',
    'v3_weaver_roll',
    'v3_soot_lunger_combat',
    'v3_ash_brute_combat',
    'v3_enemy_dissolve',
    'v3_archivist_npc',
    'v3_loom_keeper_npc',
    'v3_hub_portraits',
    'v3_hub_stations',
    'v3_subway_entrance',
    'v3_avenue_props',
    'v3_tiles_subway_extruded',
    'v3_subway_props',
    'v3_sunken_conductor',
    'v3_tiles_railyard_extruded',
    'v3_railyard_props',
    'v3_stitch_stalker',
    'v3_signal_alpha_v3',
    // Shared V3 Gameplay Sprites & Lightweight FX
    'beacon',
    'heart_stone',
    'heart_stone_glow',
    'sparky',
    'white_root_arrow',
    'damage_arrow',
    'bow_overlay',
    'weaver_hurt',
    'weaver_death',
    'sootwalker',
    'alpha',
    'shadow',
    'particle_blight',
    'particle_thread',
    'particle_dust',
    'particle_ember',
    'particle_ash'
]);

function queueAssetEntries(scene: Phaser.Scene, entries: readonly AssetEntry[]): void {
    if (!scene?.load) return;
    for (const asset of entries) {
        if (asset.type === 'image') {
            scene.load.image(asset.key, asset.path);
        } else if (asset.type === 'spritesheet') {
            scene.load.spritesheet(asset.key, asset.path, {
                frameWidth: asset.frameWidth ?? 32,
                frameHeight: asset.frameHeight ?? 32
            });
        } else if (asset.type === 'json') {
            scene.load.json(asset.key, asset.path);
        } else if (asset.type === 'audio') {
            if (scene.cache?.audio?.exists?.(asset.key)) continue;
            scene.load.audio(asset.key, asset.path);
        }
    }
}

/**
 * Loads all assets in the full manifest into the given Phaser scene loader (used by legacy scenes & tests).
 */
export function loadAssetManifest(scene: Phaser.Scene): void {
    queueAssetEntries(scene, AssetManifest);
}

/**
 * Fast V3 essential boot loader: queues ONLY the lightweight image/spritesheet assets required
 * by TitleScene, PlayScene, and V3HudScene (zero blocking audio files!).
 */
export function loadV3BootManifest(scene: Phaser.Scene): number {
    const entries = AssetManifest.filter(
        (asset) => asset.type !== 'audio' && V3_BOOT_ASSET_KEYS.has(asset.key)
    );
    queueAssetEntries(scene, entries);
    return entries.length;
}

/**
 * Queues ONLY `.wav` SFX assets for non-blocking, post-gesture background loading
 * so Safari/iOS WebKit never stalls `decodeAudioData()` during PreloadScene.
 */
export function loadSfxManifest(scene: Phaser.Scene): number {
    const entries = AssetManifest.filter(
        (asset) => asset.type === 'audio' && !scene.cache?.audio?.exists?.(asset.key)
    );
    queueAssetEntries(scene, entries);
    return entries.length;
}

/**
 * Registers global Phaser animations defined in the manifest or animation configs.
 */
export function registerAnimations(scene: Phaser.Scene): void {
    if (!scene.anims) return;
    if (scene.anims.exists('player_idle_south') || scene.anims.exists('sparky_idle_south')) return;

    const hasWeaverIdleSheet = scene.textures?.exists ? scene.textures.exists('weaver_idle') : false;
    const hasWeaverWalkSheet = scene.textures?.exists ? scene.textures.exists('weaver_walk') : false;
    const hasWeaverDodgeSheet = scene.textures?.exists ? scene.textures.exists('weaver_dodge') : false;
    const hasWeaverHurtSheet = scene.textures?.exists ? scene.textures.exists('weaver_hurt') : false;
    const hasWeaverStumbleSheet = scene.textures?.exists ? scene.textures.exists('weaver_stumble') : false;
    const hasWeaverDeathSheet = scene.textures?.exists ? scene.textures.exists('weaver_death') : false;

    PLAYER_DIRECTIONS.forEach((direction, dirIdx) => {
        const hasLegacyIdle = scene.textures?.exists
            ? scene.textures.exists(playerFrameKey('idle', direction, 0))
            : false;
        let idleFrames: Phaser.Types.Animations.AnimationFrame[] = [];
        if (hasWeaverIdleSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            idleFrames = scene.anims.generateFrameNumbers('weaver_idle', {
                start: dirIdx * PLAYER_IDLE_FRAME_COUNT,
                end: dirIdx * PLAYER_IDLE_FRAME_COUNT + (PLAYER_IDLE_FRAME_COUNT - 1)
            });
        }
        if ((!idleFrames || idleFrames.length === 0) && hasLegacyIdle) {
            idleFrames = [];
            for (let f = 0; f < PLAYER_IDLE_FRAME_COUNT; f++) {
                idleFrames.push({ key: playerFrameKey('idle', direction, f) });
            }
        }

        if (idleFrames.length > 0) {
            scene.anims.create({
                key: `player_idle_${direction}`,
                frames: idleFrames,
                frameRate: 4,
                repeat: -1
            });
        }

        const hasLegacyWalk = scene.textures?.exists
            ? scene.textures.exists(playerFrameKey('walk', direction, 0))
            : false;
        let walkFrames: Phaser.Types.Animations.AnimationFrame[] = [];
        if (hasWeaverWalkSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            walkFrames = scene.anims.generateFrameNumbers('weaver_walk', {
                start: dirIdx * PLAYER_WALK_FRAME_COUNT,
                end: dirIdx * PLAYER_WALK_FRAME_COUNT + (PLAYER_WALK_FRAME_COUNT - 1)
            });
        }
        if ((!walkFrames || walkFrames.length === 0) && hasLegacyWalk) {
            walkFrames = [];
            for (let f = 0; f < PLAYER_WALK_FRAME_COUNT; f++) {
                walkFrames.push({ key: playerFrameKey('walk', direction, f) });
            }
        }

        if (walkFrames.length > 0) {
            scene.anims.create({
                key: `player_walk_${direction}`,
                frames: walkFrames,
                frameRate: 8,
                repeat: -1
            });
        }

        // ── Weaver Dodge Roll (6 frames, 18 fps) ──
        if (hasWeaverDodgeSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            const dodgeFrames = scene.anims.generateFrameNumbers('weaver_dodge', {
                start: dirIdx * PLAYER_DODGE_FRAME_COUNT,
                end: dirIdx * PLAYER_DODGE_FRAME_COUNT + (PLAYER_DODGE_FRAME_COUNT - 1)
            });
            scene.anims.create({
                key: `player_dodge_${direction}`,
                frames: dodgeFrames,
                frameRate: 18,
                repeat: 0
            });
        }

        // ── Weaver Hurt Recoil (2 frames, 10 fps) ──
        if (hasWeaverHurtSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            const hurtFrames = scene.anims.generateFrameNumbers('weaver_hurt', {
                start: dirIdx * PLAYER_HURT_FRAME_COUNT,
                end: dirIdx * PLAYER_HURT_FRAME_COUNT + (PLAYER_HURT_FRAME_COUNT - 1)
            });
            scene.anims.create({
                key: `player_hurt_${direction}`,
                frames: hurtFrames,
                frameRate: 10,
                repeat: 0
            });
        }

        // ── Weaver Stumble (4 frames, 8 fps) ──
        if (hasWeaverStumbleSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            const stumbleFrames = scene.anims.generateFrameNumbers('weaver_stumble', {
                start: dirIdx * PLAYER_STUMBLE_FRAME_COUNT,
                end: dirIdx * PLAYER_STUMBLE_FRAME_COUNT + (PLAYER_STUMBLE_FRAME_COUNT - 1)
            });
            scene.anims.create({
                key: `player_stumble_${direction}`,
                frames: stumbleFrames,
                frameRate: 8,
                repeat: -1
            });
        }

        // ── Weaver Death Collapse (6 frames, 8 fps) ──
        if (hasWeaverDeathSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            const deathFrames = scene.anims.generateFrameNumbers('weaver_death', {
                start: dirIdx * PLAYER_DEATH_FRAME_COUNT,
                end: dirIdx * PLAYER_DEATH_FRAME_COUNT + (PLAYER_DEATH_FRAME_COUNT - 1)
            });
            scene.anims.create({
                key: `player_death_${direction}`,
                frames: deathFrames,
                frameRate: 8,
                repeat: 0
            });
        }
    });

    const hasSootwalker = scene.textures?.exists ? scene.textures.exists('sootwalker') : false;
    if (hasSootwalker && typeof scene.anims.generateFrameNumbers === 'function') {
        PLAYER_DIRECTIONS.forEach((direction, dirIdx) => {
            const floatFrames = scene.anims.generateFrameNumbers('sootwalker', {
                start: dirIdx * 4,
                end: dirIdx * 4 + 3
            });
            scene.anims.create({
                key: `sootwalker_float_${direction}`,
                frames: floatFrames,
                frameRate: 6,
                repeat: -1
            });
        });
    }

    const hasAlpha = scene.textures?.exists ? scene.textures.exists('alpha') : false;
    if (hasAlpha && typeof scene.anims.generateFrameNumbers === 'function') {
        PLAYER_DIRECTIONS.forEach((direction, dirIdx) => {
            const floatFrames = scene.anims.generateFrameNumbers('alpha', {
                start: dirIdx * 4,
                end: dirIdx * 4 + 3
            });
            scene.anims.create({
                key: `alpha_float_${direction}`,
                frames: floatFrames,
                frameRate: 6,
                repeat: -1
            });
        });
    }

    for (const enemyKey of ['horde', 'signal_alpha'] as const) {
        const hasSheet = scene.textures?.exists ? scene.textures.exists(enemyKey) : false;
        if (hasSheet && typeof scene.anims.generateFrameNumbers === 'function') {
            PLAYER_DIRECTIONS.forEach((direction, dirIdx) => {
                const floatFrames = scene.anims.generateFrameNumbers(enemyKey, {
                    start: dirIdx * 4,
                    end: dirIdx * 4 + 3
                });
                scene.anims.create({
                    key: `${enemyKey}_float_${direction}`,
                    frames: floatFrames,
                    frameRate: 6,
                    repeat: -1
                });
            });
        }
    }

    const hasSparky = scene.textures?.exists ? scene.textures.exists('sparky') : false;
    if (hasSparky && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'sparky_idle_south',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 0, end: 1 }),
            frameRate: 3,
            repeat: -1
        });
        scene.anims.create({
            key: 'sparky_idle_east',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 4, end: 5 }),
            frameRate: 3,
            repeat: -1
        });
        scene.anims.create({
            key: 'sparky_idle_north',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 8, end: 9 }),
            frameRate: 3,
            repeat: -1
        });
        scene.anims.create({
            key: 'sparky_idle_west',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 12, end: 13 }),
            frameRate: 3,
            repeat: -1
        });

        scene.anims.create({
            key: 'sparky_scuttle_south',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 16, end: 19 }),
            frameRate: 8,
            repeat: -1
        });
        scene.anims.create({
            key: 'sparky_scuttle_east',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 20, end: 23 }),
            frameRate: 8,
            repeat: -1
        });
        scene.anims.create({
            key: 'sparky_scuttle_north',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 24, end: 27 }),
            frameRate: 8,
            repeat: -1
        });
        scene.anims.create({
            key: 'sparky_scuttle_west',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 28, end: 31 }),
            frameRate: 8,
            repeat: -1
        });

        scene.anims.create({
            key: 'sparky_zap',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 32, end: 34 }),
            frameRate: 10,
            repeat: 0
        });

        scene.anims.create({
            key: 'sparky_loot',
            frames: scene.anims.generateFrameNumbers('sparky', { start: 36, end: 39 }),
            frameRate: 6,
            repeat: -1
        });
    }

    const hasSparkyPerched = scene.textures?.exists ? scene.textures.exists('sparky_perched') : false;
    if (hasSparkyPerched && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'sparky_perched_blink',
            frames: scene.anims.generateFrameNumbers('sparky_perched', { start: 0, end: 1 }),
            frameRate: 2,
            repeat: -1
        });
    }

    const hasPanicRing = scene.textures?.exists ? scene.textures.exists('panic_ring') : false;
    if (hasPanicRing && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'panic_ring_expand',
            frames: scene.anims.generateFrameNumbers('panic_ring', { start: 0, end: 5 }),
            frameRate: 20,
            repeat: 0
        });
    }

    const hasTagMarker = scene.textures?.exists ? scene.textures.exists('tag_marker') : false;
    if (hasTagMarker && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'tag_marker_pulse',
            frames: scene.anims.generateFrameNumbers('tag_marker', { start: 0, end: 3 }),
            frameRate: 6,
            repeat: -1
        });
    }

    const hasScarfFragment = scene.textures?.exists ? scene.textures.exists('scarf_fragment') : false;
    if (hasScarfFragment && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'scarf_fragment_flutter',
            frames: scene.anims.generateFrameNumbers('scarf_fragment', { start: 0, end: 3 }),
            frameRate: 6,
            repeat: -1
        });
    }

    const hasThreads = scene.textures?.exists ? scene.textures.exists('threads_pickup') : false;
    if (hasThreads && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'threads_pickup_shimmer',
            frames: scene.anims.generateFrameNumbers('threads_pickup', { start: 0, end: 2 }),
            frameRate: 6,
            repeat: -1
        });
    }

    const hasPureThread = scene.textures?.exists ? scene.textures.exists('pure_thread_pickup') : false;
    if (hasPureThread && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'pure_thread_pickup_gold',
            frames: scene.anims.generateFrameNumbers('pure_thread_pickup', { start: 0, end: 2 }),
            frameRate: 6,
            repeat: -1
        });
    }

    const hasTrapVine = scene.textures?.exists ? scene.textures.exists('trap_vine') : false;
    if (hasTrapVine && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'trap_vine_armed',
            frames: scene.anims.generateFrameNumbers('trap_vine', { start: 0, end: 1 }),
            frameRate: 2,
            repeat: -1
        });
        scene.anims.create({
            key: 'trap_vine_trigger',
            frames: scene.anims.generateFrameNumbers('trap_vine', { start: 4, end: 7 }),
            frameRate: 10,
            repeat: 0
        });
    }

    const hasTrapGlass = scene.textures?.exists ? scene.textures.exists('trap_glass') : false;
    if (hasTrapGlass && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'trap_glass_armed',
            frames: scene.anims.generateFrameNumbers('trap_glass', { start: 0, end: 1 }),
            frameRate: 2,
            repeat: -1
        });
        scene.anims.create({
            key: 'trap_glass_shatter',
            frames: scene.anims.generateFrameNumbers('trap_glass', { start: 4, end: 7 }),
            frameRate: 12,
            repeat: 0
        });
    }

    const hasTrapNoise = scene.textures?.exists ? scene.textures.exists('trap_noise') : false;
    if (hasTrapNoise && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'trap_noise_idle',
            frames: [{ key: 'trap_noise', frame: 0 }],
            frameRate: 1,
            repeat: -1
        });
        scene.anims.create({
            key: 'trap_noise_ringing',
            frames: scene.anims.generateFrameNumbers('trap_noise', { start: 4, end: 7 }),
            frameRate: 10,
            repeat: -1
        });
    }

    const hasStrainHeart = scene.textures?.exists ? scene.textures.exists('strain_heart') : false;
    if (hasStrainHeart && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'strain_heart_idle',
            frames: scene.anims.generateFrameNumbers('strain_heart', { start: 0, end: 5 }),
            frameRate: 8,
            repeat: -1
        });
        scene.anims.create({
            key: 'strain_heart_telegraph',
            frames: scene.anims.generateFrameNumbers('strain_heart', { start: 8, end: 11 }),
            frameRate: 8,
            repeat: 0
        });
        scene.anims.create({
            key: 'strain_heart_hurt',
            frames: scene.anims.generateFrameNumbers('strain_heart', { start: 16, end: 17 }),
            frameRate: 8,
            repeat: 0
        });
        scene.anims.create({
            key: 'strain_heart_mutate',
            frames: scene.anims.generateFrameNumbers('strain_heart', { start: 24, end: 27 }),
            frameRate: 8,
            repeat: 0
        });
        scene.anims.create({
            key: 'strain_heart_death',
            frames: scene.anims.generateFrameNumbers('strain_heart', { start: 32, end: 39 }),
            frameRate: 6,
            repeat: 0
        });
    }

    const hasBeacon = scene.textures?.exists ? scene.textures.exists('beacon') : false;
    if (hasBeacon && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'beacon_lit',
            frames: scene.anims.generateFrameNumbers('beacon', { start: 0, end: 3 }),
            frameRate: 6,
            repeat: -1
        });
        scene.anims.create({
            key: 'beacon_unlit',
            frames: [{ key: 'beacon', frame: 4 }],
            frameRate: 1,
            repeat: 0
        });
    }

    const hasTunnelMouth = scene.textures?.exists ? scene.textures.exists('tunnel_mouth') : false;
    if (hasTunnelMouth && typeof scene.anims.generateFrameNumbers === 'function') {
        scene.anims.create({
            key: 'tunnel_active',
            frames: scene.anims.generateFrameNumbers('tunnel_mouth', { start: 0, end: 3 }),
            frameRate: 5,
            repeat: -1
        });
        scene.anims.create({
            key: 'tunnel_purified',
            frames: [{ key: 'tunnel_mouth', frame: 4 }],
            frameRate: 1,
            repeat: 0
        });
    }
}
