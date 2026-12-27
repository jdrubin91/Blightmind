import { describe, it, expect, vi } from 'vitest';
import {
    AssetManifest,
    V3_BOOT_ASSET_KEYS,
    loadV3BootManifest,
    loadSfxManifest,
    registerAnimations
} from '../../config/AssetManifest';
import { PreloadScene } from '../../scenes/PreloadScene';
import fs from 'fs';
import path from 'path';

describe('AssetManifest (Phase 1.1 / Phase 2.5)', () => {
    it('contains unique keys across all manifest entries', () => {
        const keys = AssetManifest.map(entry => entry.key);
        const uniqueKeys = new Set(keys);
        expect(uniqueKeys.size).toBe(keys.length);
    });

    it('asserts every manifest file exists on disk', () => {
        const rootDir = path.resolve(__dirname, '../../..');

        for (const entry of AssetManifest) {
            let fullPath = path.resolve(rootDir, entry.path);
            if (!fs.existsSync(fullPath)) {
                // Check if it's served from public directory (e.g. public/map_grid.json)
                const publicPath = path.resolve(rootDir, 'public', entry.path);
                if (fs.existsSync(publicPath)) {
                    fullPath = publicPath;
                }
            }
            expect(fs.existsSync(fullPath), `Missing file for asset key "${entry.key}": ${entry.path}`).toBe(true);
        }
    });

    it('ART-04: registers all 5 overworld sheets and beacon/tunnel animations', () => {
        const expected = [
            { key: 'blight_creep', frameWidth: 40, frameHeight: 40 },
            { key: 'fog', frameWidth: 40, frameHeight: 40 },
            { key: 'beacon', frameWidth: 32, frameHeight: 64 },
            { key: 'tunnel_mouth', frameWidth: 64, frameHeight: 64 },
            { key: 'resource_nodes', frameWidth: 32, frameHeight: 32 }
        ];
        for (const spec of expected) {
            const found = AssetManifest.find(e => e.key === spec.key);
            expect(found).toMatchObject({ type: 'spritesheet', ...spec });
        }

        const createdAnims = new Map<string, any>();
        const mockScene: any = {
            textures: { exists: () => true },
            anims: {
                exists: () => false,
                generateFrameNumbers: vi.fn((key: string, cfg: { start: number; end: number }) =>
                    Array.from({ length: cfg.end - cfg.start + 1 }, (_, i) => ({ key, frame: cfg.start + i }))
                ),
                create: vi.fn((cfg: any) => createdAnims.set(cfg.key, cfg))
            }
        };
        registerAnimations(mockScene);

        expect(createdAnims.get('beacon_lit')).toMatchObject({ frameRate: 6, repeat: -1 });
        expect(createdAnims.get('beacon_unlit')).toMatchObject({ frames: [{ key: 'beacon', frame: 4 }] });
        expect(createdAnims.get('tunnel_active')).toMatchObject({ frameRate: 5, repeat: -1 });
        expect(createdAnims.get('tunnel_purified')).toMatchObject({ frames: [{ key: 'tunnel_mouth', frame: 4 }] });
    });

    it('ART-05: registers horde and signal_alpha 64x64 spritesheets and 8-dir float animations', () => {
        for (const key of ['horde', 'signal_alpha'] as const) {
            const entry = AssetManifest.find(e => e.key === key);
            expect(entry).toMatchObject({
                key,
                type: 'spritesheet',
                path: `assets/sprites/enemies/${key}.png`,
                frameWidth: 64,
                frameHeight: 64
            });
        }

        const createdAnims = new Map<string, any>();
        const mockScene: any = {
            textures: { exists: () => true },
            anims: {
                exists: () => false,
                generateFrameNumbers: vi.fn((key: string, cfg: { start: number; end: number }) =>
                    Array.from({ length: cfg.end - cfg.start + 1 }, (_, i) => ({ key, frame: cfg.start + i }))
                ),
                create: vi.fn((cfg: any) => createdAnims.set(cfg.key, cfg))
            }
        };
        registerAnimations(mockScene);

        expect(createdAnims.get('horde_float_south')).toMatchObject({ frameRate: 6, repeat: -1 });
        expect(createdAnims.get('horde_float_west')).toMatchObject({ frameRate: 6, repeat: -1 });
        expect(createdAnims.get('signal_alpha_float_south')).toMatchObject({ frameRate: 6, repeat: -1 });
        expect(createdAnims.get('signal_alpha_float_north-east')).toMatchObject({ frameRate: 6, repeat: -1 });
    });

    it('ART-07: registers all 10 Phase 7 Brass UI & Key Art assets and verifies files exist on disk', () => {
        const rootDir = path.resolve(__dirname, '../../..');
        const expectedUi = [
            { key: 'ui_title_bg', type: 'image', path: 'assets/ui/title_bg.png' },
            { key: 'ui_ending_bg', type: 'image', path: 'assets/ui/ending_bg.png' },
            { key: 'ui_logo', type: 'image', path: 'assets/ui/logo.png' },
            { key: 'ui_watch_frame', type: 'image', path: 'assets/ui/watch_frame.png' },
            { key: 'ui_panel_9slice', type: 'image', path: 'assets/ui/panel_9slice.png' },
            { key: 'ui_buttons', type: 'spritesheet', path: 'assets/ui/buttons.png', frameWidth: 48, frameHeight: 16 },
            { key: 'ui_icons', type: 'spritesheet', path: 'assets/ui/icons.png', frameWidth: 16, frameHeight: 16 },
            { key: 'ui_reticle', type: 'spritesheet', path: 'assets/ui/reticle.png', frameWidth: 32, frameHeight: 32 },
            { key: 'ui_joystick_base', type: 'image', path: 'assets/ui/joystick_base.png' },
            { key: 'ui_joystick_knob', type: 'image', path: 'assets/ui/joystick_knob.png' }
        ];

        for (const spec of expectedUi) {
            const found = AssetManifest.find(e => e.key === spec.key);
            expect(found, `Missing ART-07 manifest entry: ${spec.key}`).toMatchObject(spec);
            expect(fs.existsSync(path.resolve(rootDir, spec.path)), `Missing ART-07 file on disk: ${spec.path}`).toBe(true);
        }
    });

    it('V3 Boot Loader: loads ONLY lightweight V3 image/spritesheet assets (zero .wav audio, zero map.png) and defers SFX cleanly', () => {
        const queuedKeys: string[] = [];
        const queuedAudioKeys: string[] = [];

        const mockScene: any = {
            cache: { audio: { exists: () => false } },
            load: {
                image: vi.fn((key: string) => queuedKeys.push(key)),
                spritesheet: vi.fn((key: string) => queuedKeys.push(key)),
                json: vi.fn((key: string) => queuedKeys.push(key)),
                audio: vi.fn((key: string) => queuedAudioKeys.push(key))
            }
        };

        const bootCount = loadV3BootManifest(mockScene);
        expect(bootCount).toBe(V3_BOOT_ASSET_KEYS.size);
        expect(queuedAudioKeys).toEqual([]); // ZERO blocking .wav audio during boot!

        // Must include all essential V3 & shared gameplay keys
        for (const requiredKey of [
            'v3_weaver_roll',
            'v3_weaver_idle',
            'v3_weaver_run',
            'v3_weaver_bow',
            'v3_tiles_avenue',
            'v3_props',
            'v3_prop_car',
            'v3_spore_lobber',
            'ui_title_bg',
            'ui_logo',
            'ui_icons',
            'heart_stone',
            'sparky',
            'white_root_arrow',
            'sootwalker',
            'alpha'
        ]) {
            expect(V3_BOOT_ASSET_KEYS.has(requiredKey), `Missing V3 boot key: ${requiredKey}`).toBe(true);
            expect(queuedKeys, `loadV3BootManifest did not queue ${requiredKey}`).toContain(requiredKey);
        }

        // Must NOT load heavy unused legacy assets
        expect(queuedKeys).not.toContain('map_bg');
        expect(queuedKeys).not.toContain('ui_ending_bg');
        expect(queuedKeys).not.toContain('player_atlas');

        // Background SFX loader queues ONLY audio files
        const sfxCount = loadSfxManifest(mockScene);
        expect(sfxCount).toBeGreaterThanOrEqual(30);
        expect(queuedAudioKeys.length).toBe(sfxCount);
        expect(queuedAudioKeys).toContain('sfx_dodge');
        expect(queuedAudioKeys).toContain('sfx_release_full');
    });

    it('PreloadScene stall watchdog recovers automatically instead of freezing forever at 98%', async () => {
        vi.useFakeTimers();
        try {
            const preload = new PreloadScene() as any;
            const loadEvents = new Map<string, (...args: any[]) => void>();
            preload.cameras = { main: { width: 1280, height: 720 } };
            preload.add = {
                graphics: vi.fn(() => ({
                    fillStyle: vi.fn().mockReturnThis(),
                    fillRect: vi.fn().mockReturnThis(),
                    clear: vi.fn().mockReturnThis(),
                    destroy: vi.fn()
                })),
                text: vi.fn(() => ({
                    setOrigin: vi.fn().mockReturnThis(),
                    setText: vi.fn().mockReturnThis(),
                    destroy: vi.fn()
                }))
            };
            preload.load = {
                maxParallelDownloads: 32,
                xhr: { timeout: 0 },
                image: vi.fn(),
                spritesheet: vi.fn(),
                json: vi.fn(),
                audio: vi.fn(),
                reset: vi.fn(),
                on: vi.fn((ev: string, fn: (...args: any[]) => void) => loadEvents.set(ev, fn))
            };
            preload.events = { once: vi.fn() };
            preload.registry = { get: vi.fn(() => undefined) };
            preload.cache = { json: { get: vi.fn(() => null) } };
            preload.textures = { exists: vi.fn(() => true) };
            preload.anims = { exists: vi.fn(() => true) };
            preload.scene = { start: vi.fn() };

            preload.preload();

            // Verify safe mobile loader configuration
            expect(preload.load.maxParallelDownloads).toBe(8);
            expect(preload.load.xhr.timeout).toBe(8000);
            expect(preload.load.audio).not.toHaveBeenCalled();

            // Simulate loader stalling at 98% and never emitting 'complete'
            loadEvents.get('progress')?.(0.98);
            await vi.advanceTimersByTimeAsync(5600);

            expect(preload.load.reset).toHaveBeenCalled();
            expect(preload.scene.start).toHaveBeenCalledWith('TitleScene');
        } finally {
            vi.useRealTimers();
        }
    });
});
