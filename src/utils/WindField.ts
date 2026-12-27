import { GameConfig } from '../config/GameConfig';

export interface WindSample {
    vx: number;
    vy: number;
    /** Normalized localized gust intensity [0..1] rolling across the courtyard */
    gust01: number;
}

/**
 * Shared Courtyard Wind Field
 *
 * Deterministic multi-harmonic twilight breeze with localized spatial gusts rolling
 * west-to-east every ~4.8s. Synchronizes the Weaver's 14-node Verlet scarf, reactive
 * grass tufts, drifting leaves/spores, and warm lantern flicker.
 */
export function sampleWind(timeMs: number, worldX: number = 0, worldY: number = 0): WindSample {
    const t = Number.isFinite(timeMs) ? timeMs : 0;
    const x = Number.isFinite(worldX) ? worldX : 0;
    const y = Number.isFinite(worldY) ? worldY : 0;

    const cfg = GameConfig.v3.wind;
    const cycleRad = (t / Math.max(1000, cfg.gustCycleMs)) * Math.PI * 2;

    // Spatial wave rolling ESE so gusts sweep visibly across grass & scarf in sequence
    const spatialPhase = x * 0.0044 + y * 0.0017;
    const primaryWave = Math.sin(cycleRad - spatialPhase);
    const secondaryWave = Math.sin(cycleRad * 1.63 - spatialPhase * 0.65 + 1.1);

    const primaryGust = Math.pow(Math.max(0, (primaryWave + 0.25) / 1.25), 2.3);
    const ripple = Math.max(0, secondaryWave) * 0.22;
    const gust01 = Math.max(0, Math.min(1, primaryGust * 0.85 + ripple));

    // Gentle directional sway in breeze angle
    const swirlX = Math.sin(t * 0.0021 + y * 0.006) * 8;
    const swirlY = Math.cos(t * 0.0029 + x * 0.005) * 7;

    const vx = cfg.baseVx + (cfg.gustPeakVx - cfg.baseVx) * gust01 + swirlX;
    const vy = cfg.baseVy + (cfg.gustPeakVy - cfg.baseVy) * gust01 + swirlY;

    return { vx, vy, gust01 };
}
