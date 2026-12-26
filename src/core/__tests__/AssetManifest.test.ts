import { describe, it, expect, vi } from 'vitest';
import { AssetManifest, registerAnimations } from '../../config/AssetManifest';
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
});
