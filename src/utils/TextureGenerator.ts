import Phaser from 'phaser';

/**
 * TextureGenerator
 *
 * Programmatically generates fallback pixel art textures if image files
 * are not found in the cache. Ensures that missing textures never produce
 * black/green missing-texture boxes.
 */
export class TextureGenerator {
    public static generateFallbackTextures(scene: Phaser.Scene): void {
        if (!scene.textures) return;

        // 1. tracking_arrow (16x4 gold/amber bolt)
        if (!scene.textures.exists('tracking_arrow')) {
            const g = scene.make.graphics({}, false);
            // Fletching
            g.fillStyle(0x997a15, 1);
            g.fillRect(0, 0, 3, 4);
            // Shaft
            g.fillStyle(0xe6c850, 1);
            g.fillRect(3, 1, 10, 2);
            // Tip
            g.fillStyle(0xffffff, 1);
            g.fillRect(13, 1, 3, 2);
            g.generateTexture('tracking_arrow', 16, 4);
            g.destroy();
        }

        // 2. damage_arrow (16x4 steel/feather arrow)
        if (!scene.textures.exists('damage_arrow')) {
            const g = scene.make.graphics({}, false);
            // Fletching (red thread wrap)
            g.fillStyle(0xa63d40, 1);
            g.fillRect(0, 0, 3, 4);
            // Shaft (weathered wood)
            g.fillStyle(0x8a7967, 1);
            g.fillRect(3, 1, 10, 2);
            // Tip (sharpened scrap metal)
            g.fillStyle(0xdde3e8, 1);
            g.fillRect(13, 1, 3, 2);
            g.generateTexture('damage_arrow', 16, 4);
            g.destroy();
        }

        // 3. sparky (24x24 brass spider bot)
        if (!scene.textures.exists('sparky')) {
            const g = scene.make.graphics({}, false);
            // Legs (8 jointed struts)
            g.lineStyle(1, 0x8c6224, 1);
            g.lineBetween(12, 12, 3, 5);
            g.lineBetween(12, 12, 3, 10);
            g.lineBetween(12, 12, 3, 15);
            g.lineBetween(12, 12, 4, 20);
            g.lineBetween(12, 12, 21, 5);
            g.lineBetween(12, 12, 21, 10);
            g.lineBetween(12, 12, 21, 15);
            g.lineBetween(12, 12, 20, 20);
            // Brass chassis
            g.fillStyle(0xc8963e, 1);
            g.fillCircle(12, 12, 6);
            // Inner casing
            g.fillStyle(0xa67c2e, 1);
            g.fillCircle(12, 12, 4);
            // Blue sensor eye
            g.fillStyle(0x4aa8d8, 1);
            g.fillCircle(14, 11, 2);
            // Specular glint
            g.fillStyle(0xffffff, 1);
            g.fillRect(14, 10, 1, 1);
            g.generateTexture('sparky', 24, 24);
            g.destroy();
        }

        // 4. trap_vine (32x32 thorny green snare coil)
        if (!scene.textures.exists('trap_vine')) {
            const g = scene.make.graphics({}, false);
            // Shadow
            g.fillStyle(0x0f1d10, 0.6);
            g.fillCircle(16, 17, 12);
            // Snare outer coil
            g.lineStyle(3, 0x3a6332, 1);
            g.strokeCircle(16, 16, 10);
            // Snare inner coil
            g.lineStyle(2, 0x518446, 1);
            g.strokeCircle(16, 16, 6);
            // Sharp thorns
            g.fillStyle(0x1f381c, 1);
            g.fillTriangle(16, 4, 14, 8, 18, 8);
            g.fillTriangle(28, 16, 24, 14, 24, 18);
            g.fillTriangle(16, 28, 14, 24, 18, 24);
            g.fillTriangle(4, 16, 8, 14, 8, 18);
            g.generateTexture('trap_vine', 32, 32);
            g.destroy();
        }

        // 5. trap_glass (32x32 jagged pale glass shards)
        if (!scene.textures.exists('trap_glass')) {
            const g = scene.make.graphics({}, false);
            // Dark base
            g.fillStyle(0x1a2628, 0.5);
            g.fillCircle(16, 17, 12);
            // Glass shards
            g.fillStyle(0x88b8ba, 0.85);
            g.fillTriangle(6, 24, 16, 6, 22, 22);
            g.fillStyle(0xb0d8d8, 0.95);
            g.fillTriangle(12, 26, 20, 8, 26, 24);
            g.fillStyle(0xcce8e8, 0.9);
            g.fillTriangle(8, 20, 14, 10, 18, 22);
            // White glints
            g.lineStyle(1, 0xffffff, 1);
            g.lineBetween(14, 9, 16, 16);
            g.lineBetween(20, 12, 22, 18);
            g.generateTexture('trap_glass', 32, 32);
            g.destroy();
        }

        // 6. trap_noise (28x28 brass wind-up canister with pulse rings)
        if (!scene.textures.exists('trap_noise')) {
            const g = scene.make.graphics({}, false);
            // Soundwave outer ring
            g.lineStyle(1, 0x8cb8d0, 0.5);
            g.strokeCircle(14, 14, 12);
            g.lineStyle(1, 0xaed4e6, 0.8);
            g.strokeCircle(14, 14, 9);
            // Brass canister body
            g.fillStyle(0x8a6020, 1);
            g.fillRect(8, 8, 12, 12);
            g.fillStyle(0xc8963e, 1);
            g.fillRect(9, 9, 10, 10);
            // Mechanical coil / winder on top
            g.fillStyle(0xddb055, 1);
            g.fillRect(11, 5, 6, 3);
            g.fillRect(13, 3, 2, 3);
            // Center resonance core
            g.fillStyle(0xffffff, 1);
            g.fillCircle(14, 14, 2);
            g.generateTexture('trap_noise', 28, 28);
            g.destroy();
        }

        // 7. shadow (24x12 dark purple/black soft ellipse)
        if (!scene.textures.exists('shadow')) {
            const g = scene.make.graphics({}, false);
            g.fillStyle(0x0b0a10, 0.45);
            g.fillEllipse(12, 6, 22, 10);
            g.generateTexture('shadow', 24, 12);
            g.destroy();
        }

        // 8. tag_marker (16x16 glowing diamond / node)
        if (!scene.textures.exists('tag_marker')) {
            const g = scene.make.graphics({}, false);
            g.fillStyle(0xff6ef2, 0.9);
            g.fillTriangle(8, 2, 2, 8, 14, 8);
            g.fillTriangle(8, 14, 2, 8, 14, 8);
            g.fillStyle(0xffffff, 1);
            g.fillCircle(8, 8, 2);
            g.generateTexture('tag_marker', 16, 16);
            g.destroy();
        }

        // 9. bow_overlay (96x96 spritesheet = 3 cols x 3 rows of 32x32 frames)
        if (!scene.textures.exists('bow_overlay')) {
            const g = scene.make.graphics({}, false);
            // Rows: 0 = East, 1 = North-East, 2 = North
            // Cols: 0 = Rest, 1 = Half, 2 = Full

            for (let row = 0; row < 3; row++) {
                for (let col = 0; col < 3; col++) {
                    const cx = col * 32 + 16;
                    const cy = row * 32 + 16;

                    // Palette colors: wood #b08a4a, string #bff7ff / #ffffff, glow #ffd36b
                    const woodColor = 0xb08a4a;
                    const stringColor = col === 2 ? 0xffffff : 0xbff7ff;

                    if (row === 0) {
                        // East: bow curve pointing right, string on left
                        g.lineStyle(2, woodColor, 1);
                        g.beginPath();
                        g.arc(cx - 2, cy, 10, -Math.PI / 2.5, Math.PI / 2.5, false);
                        g.strokePath();

                        const pullBack = col === 0 ? 0 : (col === 1 ? 4 : 7);
                        g.lineStyle(1, stringColor, 1);
                        g.beginPath();
                        g.moveTo(cx + 2, cy - 9);
                        g.lineTo(cx + 2 - pullBack, cy);
                        g.lineTo(cx + 2, cy + 9);
                        g.strokePath();

                        if (col === 2) {
                            // Full draw glowing White-Root arrow
                            g.fillStyle(0xffffff, 1);
                            g.fillRect(cx - 5, cy - 1, 14, 2);
                            g.fillStyle(0xffd36b, 0.8);
                            g.fillCircle(cx + 9, cy, 3);
                        }
                    } else if (row === 1) {
                        // North-East: diagonal
                        g.lineStyle(2, woodColor, 1);
                        g.beginPath();
                        g.moveTo(cx - 6, cy + 8);
                        g.lineTo(cx + 8, cy - 6);
                        g.strokePath();

                        const pullBack = col === 0 ? 0 : (col === 1 ? 3 : 5);
                        g.lineStyle(1, stringColor, 1);
                        g.beginPath();
                        g.moveTo(cx - 6, cy + 8);
                        g.lineTo(cx - pullBack, cy - pullBack);
                        g.lineTo(cx + 8, cy - 6);
                        g.strokePath();

                        if (col === 2) {
                            g.fillStyle(0xffffff, 1);
                            g.fillRect(cx - 4, cy - 4, 10, 2);
                            g.fillStyle(0xffd36b, 0.8);
                            g.fillCircle(cx + 6, cy - 6, 3);
                        }
                    } else {
                        // North: horizontal curve pointing up, string on bottom
                        g.lineStyle(2, woodColor, 1);
                        g.beginPath();
                        g.arc(cx, cy + 2, 10, Math.PI * 0.9, Math.PI * 2.1, false);
                        g.strokePath();

                        const pullBack = col === 0 ? 0 : (col === 1 ? 4 : 7);
                        g.lineStyle(1, stringColor, 1);
                        g.beginPath();
                        g.moveTo(cx - 9, cy - 2);
                        g.lineTo(cx, cy - 2 + pullBack);
                        g.lineTo(cx + 9, cy - 2);
                        g.strokePath();

                        if (col === 2) {
                            g.fillStyle(0xffffff, 1);
                            g.fillRect(cx - 1, cy - 9, 2, 14);
                            g.fillStyle(0xffd36b, 0.8);
                            g.fillCircle(cx, cy - 9, 3);
                        }
                    }
                }
            }

            g.generateTexture('bow_overlay', 96, 96);
            g.destroy();
        }

        // 10. sparky_perched (24x24 compact folded bot)
        if (!scene.textures.exists('sparky_perched')) {
            const g = scene.make.graphics({}, false);
            // Folded brass legs tucked underneath
            g.fillStyle(0x8c6224, 1);
            g.fillRect(5, 14, 14, 5);
            // Brass chassis
            g.fillStyle(0xc8963e, 1);
            g.fillCircle(12, 11, 7);
            // Glass dome
            g.fillStyle(0xa67c2e, 1);
            g.fillCircle(12, 11, 5);
            // Glowing cyan core
            g.fillStyle(0x3fb6b0, 1);
            g.fillCircle(12, 11, 3);
            g.fillStyle(0xbff7ff, 1);
            g.fillRect(11, 10, 2, 2);
            g.generateTexture('sparky_perched', 24, 24);
            g.destroy();
        }

        // 11. panic_ring (128x128 Ancient Light pulse shockwave)
        if (!scene.textures.exists('panic_ring')) {
            const g = scene.make.graphics({}, false);
            g.lineStyle(3, 0x3fb6b0, 0.85);
            g.strokeCircle(64, 64, 58);
            g.lineStyle(2, 0xbff7ff, 0.95);
            g.strokeCircle(64, 64, 54);
            g.lineStyle(1, 0xffffff, 0.8);
            g.strokeCircle(64, 64, 50);
            g.generateTexture('panic_ring', 128, 128);
            g.destroy();
        }

        // 12. scarf_fragment (32x32 torn red scarf piece floating with rim pulse)
        if (!scene.textures.exists('scarf_fragment')) {
            const g = scene.make.graphics({}, false);
            // Soft glow
            g.fillStyle(0xff5a4f, 0.35);
            g.fillCircle(16, 16, 12);
            // Scarf knot
            g.fillStyle(0x7a1f24, 1);
            g.fillCircle(16, 15, 6);
            // Ribbon folds
            g.fillStyle(0xc4343a, 1);
            g.fillTriangle(14, 15, 8, 26, 16, 22);
            g.fillStyle(0xff5a4f, 1);
            g.fillTriangle(18, 15, 24, 28, 16, 22);
            // White highlight thread
            g.lineStyle(1, 0xffffff, 0.9);
            g.lineBetween(13, 14, 16, 20);
            g.generateTexture('scarf_fragment', 32, 32);
            g.destroy();
        }

        // 13. threads_pickup (16x16 spool of crimson thread)
        if (!scene.textures.exists('threads_pickup')) {
            const g = scene.make.graphics({}, false);
            g.fillStyle(0x7a1f24, 1);
            g.fillCircle(8, 8, 6);
            g.fillStyle(0xc4343a, 1);
            g.fillRect(4, 5, 8, 6);
            g.fillStyle(0xff5a4f, 1);
            g.fillRect(5, 6, 6, 4);
            g.fillStyle(0xffffff, 0.8);
            g.fillRect(6, 7, 2, 2);
            g.generateTexture('threads_pickup', 16, 16);
            g.destroy();
        }

        // 14. pure_thread_pickup (16x16 gold thread)
        if (!scene.textures.exists('pure_thread_pickup')) {
            const g = scene.make.graphics({}, false);
            g.fillStyle(0xb08a4a, 1);
            g.fillCircle(8, 8, 6);
            g.fillStyle(0xffd36b, 1);
            g.fillRect(4, 5, 8, 6);
            g.fillStyle(0xffffff, 1);
            g.fillRect(6, 6, 4, 3);
            g.generateTexture('pure_thread_pickup', 16, 16);
            g.destroy();
        }
    }
}
