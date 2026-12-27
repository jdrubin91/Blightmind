import { describe, it, expect } from 'vitest';
import { sampleWind } from '../../utils/WindField';
import { ScarfCloth } from '../../utils/ScarfCloth';
import { GameConfig } from '../../config/GameConfig';

describe('WindField & 14-Node ScarfCloth (V3-M1C)', () => {
    it('sampleWind produces finite twilight breeze with rolling spatial gusts in [0, 1]', () => {
        let minGust = Infinity;
        let maxGust = -Infinity;

        for (let t = 0; t <= 6000; t += 150) {
            const w = sampleWind(t, 320, 480);
            expect(Number.isFinite(w.vx)).toBe(true);
            expect(Number.isFinite(w.vy)).toBe(true);
            expect(w.gust01).toBeGreaterThanOrEqual(0);
            expect(w.gust01).toBeLessThanOrEqual(1);
            expect(w.vx).toBeGreaterThan(0); // Twilight breeze flows predominantly eastward
            if (w.gust01 < minGust) minGust = w.gust01;
            if (w.gust01 > maxGust) maxGust = w.gust01;
        }

        // Gust wave actually surges and subsides over a cycle
        expect(maxGust - minGust).toBeGreaterThan(0.4);

        // Spatial phase shift across courtyard
        const west = sampleWind(1200, 100, 400);
        const east = sampleWind(1200, 900, 400);
        expect(Math.abs(west.gust01 - east.gust01)).toBeGreaterThan(0.05);
    });

    it('ScarfCloth stays finite, non-NaN, anchored at collar, and vividly streams in idle wind & extreme dashes', () => {
        const scarf = new ScarfCloth(200, 300);
        expect(scarf.nodes.length).toBe(GameConfig.v3.scarf.nodeCount);

        // 1. Standing completely still -> scarf still ripples & streams eastward in twilight wind
        for (let step = 0; step < 60; step++) {
            scarf.step({
                anchorX: 200,
                anchorY: 300,
                playerVx: 0,
                playerVy: 0,
                facingX: 0,
                facingY: 1,
                bowCharge01: 0,
                isDashing: false,
                timeMs: step * 32,
                deltaMs: 32
            });
        }

        expect(scarf.nodes[0].x).toBe(200);
        expect(scarf.nodes[0].y).toBe(300);
        const tipIdle = scarf.nodes[scarf.nodes.length - 1];
        expect(tipIdle.x).toBeGreaterThan(215); // visibly billowing eastward in wind!

        // 2. Extreme velocity dashes & sudden reversals -> zero NaN, bounded segment constraints
        let px = 200;
        let py = 300;
        for (let step = 0; step < 40; step++) {
            const vx = step % 2 === 0 ? 1200 : -900;
            const vy = step % 3 === 0 ? -800 : 750;
            px += vx * 0.016;
            py += vy * 0.016;
            scarf.step({
                anchorX: px,
                anchorY: py,
                playerVx: vx,
                playerVy: vy,
                facingX: vx >= 0 ? 1 : -1,
                facingY: 0,
                bowCharge01: step % 4 === 0 ? 1 : 0,
                isDashing: step < 15,
                timeMs: 2000 + step * 16,
                deltaMs: 16
            });
        }

        expect(scarf.nodes[0].x).toBe(px);
        expect(scarf.nodes[0].y).toBe(py);
        for (let i = 0; i < scarf.nodes.length; i++) {
            expect(Number.isFinite(scarf.nodes[i].x)).toBe(true);
            expect(Number.isFinite(scarf.nodes[i].y)).toBe(true);
            if (i > 0) {
                const seg = Math.hypot(
                    scarf.nodes[i].x - scarf.nodes[i - 1].x,
                    scarf.nodes[i].y - scarf.nodes[i - 1].y
                );
                expect(seg).toBeLessThan(GameConfig.v3.scarf.segmentLengthPx * 2.5);
            }
        }
    });
});
