#!/usr/bin/env node
/**
 * tools/audio/make_sfx.mjs
 *
 * Zero-dependency procedural PCM DSP synthesizer for Blightmind (Phase 8 / D24).
 * Generates compact mono 16-bit PCM WAV files at 22050 Hz in assets/audio/sfx/.
 *
 * Design philosophy (D24):
 * - Moody, organic, tactile: filtered envelopes, shaped noise, damped harmonic plucks,
 *   warm sub-thuds, soft saturation. Never harsh raw 8-bit square beeps.
 * - Deterministic PRNG for reproducible builds.
 * - Clean attack & tail cosine fade so zero clicks/pops or DC offset.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT_DIR, 'assets/audio/sfx');

const SAMPLE_RATE = 22050;
const TAU = Math.PI * 2;

// ─── Deterministic PRNG ─────────────────────────────────────────────────────

function createRng(seed = 0x5f3759df) {
    let s = seed >>> 0;
    return () => {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        return ((s >>> 0) / 0xffffffff) * 2 - 1;
    };
}

// ─── DSP Primitives ─────────────────────────────────────────────────────────

function makeBuffer(durationSec) {
    return new Float64Array(Math.max(1, Math.round(durationSec * SAMPLE_RATE)));
}

function softClip(x, drive = 1.2) {
    return Math.tanh(x * drive) / Math.tanh(drive);
}

function triWave(phase) {
    const p = ((phase % 1) + 1) % 1;
    return 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25));
}

function softSaw(phase, harmonics = 5) {
    let sum = 0;
    for (let k = 1; k <= harmonics; k++) {
        sum += Math.sin(phase * TAU * k) / k;
    }
    return (sum * 2) / Math.PI;
}

function expEnv(t, attackSec, decaySec) {
    if (t < 0) return 0;
    const atk = attackSec <= 0 ? 1 : Math.min(1, t / attackSec);
    const dec = Math.exp(-t / Math.max(0.001, decaySec));
    return atk * dec;
}

function onePoleLowPass(buf, cutoffHzOrFn) {
    const out = new Float64Array(buf.length);
    let y = 0;
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        const fc = typeof cutoffHzOrFn === 'function' ? cutoffHzOrFn(t) : cutoffHzOrFn;
        const rc = 1 / (TAU * Math.max(20, Math.min(SAMPLE_RATE * 0.45, fc)));
        const dt = 1 / SAMPLE_RATE;
        const alpha = dt / (rc + dt);
        y += alpha * (buf[i] - y);
        out[i] = y;
    }
    return out;
}

function onePoleHighPass(buf, cutoffHz) {
    const out = new Float64Array(buf.length);
    const rc = 1 / (TAU * Math.max(10, cutoffHz));
    const dt = 1 / SAMPLE_RATE;
    const alpha = rc / (rc + dt);
    let y = 0;
    let prevX = 0;
    for (let i = 0; i < buf.length; i++) {
        y = alpha * (y + buf[i] - prevX);
        prevX = buf[i];
        out[i] = y;
    }
    return out;
}

function bandPass(buf, lowHz, highHzOrFn) {
    return onePoleHighPass(onePoleLowPass(buf, highHzOrFn), lowHz);
}

function mixInto(dst, src, gain = 1.0, offsetSec = 0) {
    const offsetSamples = Math.round(offsetSec * SAMPLE_RATE);
    for (let i = 0; i < src.length; i++) {
        const di = i + offsetSamples;
        if (di >= 0 && di < dst.length) {
            dst[di] += src[i] * gain;
        }
    }
}

function renderTone(durationSec, opts) {
    const buf = makeBuffer(durationSec);
    const {
        freqStart,
        freqEnd = freqStart,
        freqCurve = 1,
        attack = 0.004,
        decay = durationSec * 0.45,
        wave = 'sine',
        harmonics = 4,
        gain = 1.0
    } = opts;

    let phase = 0;
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        const p = Math.min(1, t / Math.max(0.001, durationSec));
        const freq = freqStart + (freqEnd - freqStart) * Math.pow(p, freqCurve);
        phase += freq / SAMPLE_RATE;

        let s = 0;
        if (wave === 'sine') s = Math.sin(phase * TAU);
        else if (wave === 'tri') s = triWave(phase);
        else if (wave === 'softsaw') s = softSaw(phase, harmonics);
        else if (wave === 'fm') {
            const mod = Math.sin(phase * TAU * (opts.modRatio ?? 2)) * (opts.modIndex ?? 1.2) * Math.exp(-t / (decay * 0.5));
            s = Math.sin(phase * TAU + mod);
        }

        buf[i] = s * expEnv(t, attack, decay) * gain;
    }
    return buf;
}

function renderNoise(durationSec, rng, envFn) {
    const buf = makeBuffer(durationSec);
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        buf[i] = rng() * (envFn ? envFn(t) : 1);
    }
    return buf;
}

function finalizeBuffer(buf, peakTarget = 0.84) {
    // 1. Remove DC offset
    let mean = 0;
    for (let i = 0; i < buf.length; i++) mean += buf[i];
    mean /= buf.length;
    for (let i = 0; i < buf.length; i++) buf[i] -= mean;

    // 2. Clean cosine fade-in (2ms) and tail fade-out (14ms) for zero click/pop
    const fadeInSamples = Math.min(Math.floor(buf.length / 4), Math.round(0.002 * SAMPLE_RATE));
    const fadeOutSamples = Math.min(Math.floor(buf.length / 2), Math.round(0.014 * SAMPLE_RATE));
    for (let i = 0; i < fadeInSamples; i++) {
        const w = 0.5 * (1 - Math.cos((Math.PI * i) / fadeInSamples));
        buf[i] *= w;
    }
    for (let i = 0; i < fadeOutSamples; i++) {
        const idx = buf.length - 1 - i;
        const w = 0.5 * (1 - Math.cos((Math.PI * i) / fadeOutSamples));
        buf[idx] *= w;
    }

    // 3. Soft saturation + peak normalize
    let maxAbs = 0;
    for (let i = 0; i < buf.length; i++) {
        buf[i] = softClip(buf[i], 1.15);
        const a = Math.abs(buf[i]);
        if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs > 1e-6) {
        const scale = peakTarget / maxAbs;
        for (let i = 0; i < buf.length; i++) {
            buf[i] *= scale;
        }
    }
    return buf;
}

function encodeWav16Mono(samples) {
    const numSamples = samples.length;
    const dataBytes = numSamples * 2;
    const buffer = Buffer.alloc(44 + dataBytes);

    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(36 + dataBytes, 4);
    buffer.write('WAVE', 8, 'ascii');
    buffer.write('fmt ', 12, 'ascii');
    buffer.writeUInt32LE(16, 16); // PCM chunk size
    buffer.writeUInt16LE(1, 20); // PCM format
    buffer.writeUInt16LE(1, 22); // Mono
    buffer.writeUInt32LE(SAMPLE_RATE, 24);
    buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // Byte rate
    buffer.writeUInt16LE(2, 32); // Block align
    buffer.writeUInt16LE(16, 34); // Bits per sample
    buffer.write('data', 36, 'ascii');
    buffer.writeUInt32LE(dataBytes, 40);

    for (let i = 0; i < numSamples; i++) {
        const clamped = Math.max(-1, Math.min(1, samples[i]));
        buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
    }
    return buffer;
}

// ─── Sound Recipes (33 Moody Tactical SFX) ──────────────────────────────────

const RECIPES = {
    // Bow & Arrow
    sfx_draw: (rng) => {
        const dur = 0.24;
        const out = makeBuffer(dur);
        const creak = onePoleLowPass(
            renderTone(dur, { freqStart: 130, freqEnd: 215, wave: 'softsaw', harmonics: 4, attack: 0.03, decay: 0.16, gain: 0.55 }),
            (t) => 380 + t * 1400
        );
        const friction = bandPass(
            renderNoise(dur, rng, (t) => Math.sin(Math.min(1, t / dur) * Math.PI) * 0.35),
            650,
            2400
        );
        mixInto(out, creak, 0.85);
        mixInto(out, friction, 0.5);
        return finalizeBuffer(out, 0.65);
    },

    sfx_release: (rng) => {
        const dur = 0.19;
        const out = makeBuffer(dur);
        const snap = onePoleLowPass(
            renderTone(dur, { freqStart: 320, freqEnd: 110, freqCurve: 0.5, wave: 'tri', attack: 0.002, decay: 0.06, gain: 0.9 }),
            1800
        );
        const air = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.005, 0.075)),
            700,
            (t) => 3400 - t * 9000
        );
        mixInto(out, snap, 0.85);
        mixInto(out, air, 0.7);
        return finalizeBuffer(out, 0.82);
    },

    sfx_release_full: (rng) => {
        const dur = 0.36;
        const out = makeBuffer(dur);
        const twang = renderTone(dur, { freqStart: 440, freqEnd: 196, freqCurve: 0.45, wave: 'fm', modRatio: 1.5, modIndex: 1.4, attack: 0.002, decay: 0.11, gain: 0.8 });
        const rootShimmer = renderTone(dur, { freqStart: 587.33, freqEnd: 587.33, wave: 'sine', attack: 0.008, decay: 0.18, gain: 0.45 });
        const octave = renderTone(dur, { freqStart: 880, freqEnd: 874, wave: 'sine', attack: 0.012, decay: 0.14, gain: 0.25 });
        const air = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.004, 0.11)),
            850,
            (t) => 4600 - t * 7500
        );
        mixInto(out, twang, 0.8);
        mixInto(out, rootShimmer, 0.65);
        mixInto(out, octave, 0.45);
        mixInto(out, air, 0.65);
        return finalizeBuffer(out, 0.86);
    },

    sfx_hit: (rng) => {
        const dur = 0.16;
        const out = makeBuffer(dur);
        const thud = onePoleLowPass(
            renderTone(dur, { freqStart: 175, freqEnd: 56, freqCurve: 0.4, wave: 'sine', attack: 0.001, decay: 0.065, gain: 1.0 }),
            650
        );
        const grit = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.001, 0.035)),
            450,
            2600
        );
        mixInto(out, thud, 0.95);
        mixInto(out, grit, 0.55);
        return finalizeBuffer(out, 0.86);
    },

    sfx_hit_tagged: (rng) => {
        const dur = 0.26;
        const out = makeBuffer(dur);
        const thud = onePoleLowPass(
            renderTone(dur, { freqStart: 195, freqEnd: 62, freqCurve: 0.4, wave: 'sine', attack: 0.001, decay: 0.065, gain: 0.9 }),
            750
        );
        const markPing = renderTone(dur, { freqStart: 784, freqEnd: 780, wave: 'sine', attack: 0.003, decay: 0.11, gain: 0.5 });
        const harmonic = renderTone(dur, { freqStart: 1174.66, freqEnd: 1174.66, wave: 'sine', attack: 0.004, decay: 0.09, gain: 0.28 });
        const grit = bandPass(renderNoise(dur, rng, (t) => expEnv(t, 0.001, 0.035)), 600, 2800);
        mixInto(out, thud, 0.85);
        mixInto(out, markPing, 0.7);
        mixInto(out, harmonic, 0.5);
        mixInto(out, grit, 0.45);
        return finalizeBuffer(out, 0.85);
    },

    sfx_tag: () => {
        const dur = 0.28;
        const out = makeBuffer(dur);
        const p1 = renderTone(0.14, { freqStart: 523.25, freqEnd: 659.25, freqCurve: 0.6, wave: 'sine', attack: 0.004, decay: 0.09, gain: 0.75 });
        const p2 = renderTone(0.22, { freqStart: 783.99, freqEnd: 783.99, wave: 'sine', attack: 0.005, decay: 0.14, gain: 0.6 });
        mixInto(out, p1, 0.8, 0);
        mixInto(out, p2, 0.75, 0.055);
        return finalizeBuffer(out, 0.78);
    },

    // Player Movement & Survival
    sfx_dodge: (rng) => {
        const dur = 0.21;
        const out = makeBuffer(dur);
        const cloth = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.015, 0.07)),
            240,
            (t) => 1800 - t * 4200
        );
        const step = onePoleLowPass(
            renderTone(0.1, { freqStart: 120, freqEnd: 58, wave: 'sine', attack: 0.002, decay: 0.045, gain: 0.65 }),
            360
        );
        mixInto(out, cloth, 0.85);
        mixInto(out, step, 0.65);
        return finalizeBuffer(out, 0.78);
    },

    sfx_stumble: (rng) => {
        const dur = 0.26;
        const out = makeBuffer(dur);
        const thud = onePoleLowPass(
            renderTone(dur, { freqStart: 115, freqEnd: 42, freqCurve: 0.45, wave: 'tri', attack: 0.003, decay: 0.095, gain: 0.95 }),
            320
        );
        const scrape = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.01, 0.085)),
            180,
            900
        );
        mixInto(out, thud, 0.9);
        mixInto(out, scrape, 0.55, 0.02);
        return finalizeBuffer(out, 0.84);
    },

    sfx_hurt: (rng) => {
        const dur = 0.24;
        const out = makeBuffer(dur);
        const punch = onePoleLowPass(
            renderTone(dur, { freqStart: 220, freqEnd: 62, freqCurve: 0.35, wave: 'softsaw', harmonics: 4, attack: 0.002, decay: 0.085, gain: 0.9 }),
            850
        );
        const tear = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.002, 0.06)),
            500,
            2400
        );
        mixInto(out, punch, 0.9);
        mixInto(out, tear, 0.65);
        return finalizeBuffer(out, 0.86);
    },

    sfx_death: (rng) => {
        const dur = 0.78;
        const out = makeBuffer(dur);
        const sub = onePoleLowPass(
            renderTone(dur, { freqStart: 146.83, freqEnd: 49.0, freqCurve: 0.65, wave: 'softsaw', harmonics: 5, attack: 0.015, decay: 0.34, gain: 0.9 }),
            (t) => 650 * Math.exp(-t * 2.4) + 120
        );
        const fifth = onePoleLowPass(
            renderTone(dur, { freqStart: 220, freqEnd: 73.42, freqCurve: 0.7, wave: 'tri', attack: 0.02, decay: 0.28, gain: 0.45 }),
            500
        );
        const wind = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.06, 0.32)),
            180,
            950
        );
        mixInto(out, sub, 0.9);
        mixInto(out, fifth, 0.65);
        mixInto(out, wind, 0.5);
        return finalizeBuffer(out, 0.86);
    },

    // Sparky Companion
    sfx_sparky_chirp: () => {
        const dur = 0.22;
        const out = makeBuffer(dur);
        const n1 = renderTone(0.09, { freqStart: 620, freqEnd: 760, wave: 'sine', attack: 0.004, decay: 0.045, gain: 0.65 });
        const n2 = renderTone(0.14, { freqStart: 880, freqEnd: 1020, wave: 'sine', attack: 0.004, decay: 0.07, gain: 0.55 });
        const click = onePoleLowPass(
            renderTone(0.03, { freqStart: 1400, freqEnd: 500, wave: 'tri', attack: 0.001, decay: 0.012, gain: 0.4 }),
            2000
        );
        mixInto(out, click, 0.6, 0);
        mixInto(out, n1, 0.8, 0.01);
        mixInto(out, n2, 0.75, 0.075);
        return finalizeBuffer(out, 0.76);
    },

    sfx_sparky_zap: (rng) => {
        const dur = 0.18;
        const out = makeBuffer(dur);
        const arc = bandPass(
            renderTone(dur, { freqStart: 920, freqEnd: 240, freqCurve: 0.4, wave: 'fm', modRatio: 2.3, modIndex: 2.2, attack: 0.001, decay: 0.055, gain: 0.8 }),
            280,
            3200
        );
        const crackle = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.001, 0.04)),
            1200,
            4200
        );
        mixInto(out, arc, 0.85);
        mixInto(out, crackle, 0.65);
        return finalizeBuffer(out, 0.84);
    },

    sfx_panic_stun: (rng) => {
        const dur = 0.56;
        const out = makeBuffer(dur);
        const boom = onePoleLowPass(
            renderTone(dur, { freqStart: 180, freqEnd: 46, freqCurve: 0.45, wave: 'sine', attack: 0.003, decay: 0.22, gain: 0.95 }),
            480
        );
        const shimmer1 = renderTone(dur, { freqStart: 587.33, freqEnd: 880, freqCurve: 0.5, wave: 'sine', attack: 0.01, decay: 0.24, gain: 0.5 });
        const shimmer2 = renderTone(dur, { freqStart: 880, freqEnd: 1174.66, freqCurve: 0.6, wave: 'sine', attack: 0.02, decay: 0.22, gain: 0.35 });
        const whoosh = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.01, 0.18)),
            300,
            2600
        );
        mixInto(out, boom, 0.95);
        mixInto(out, shimmer1, 0.65);
        mixInto(out, shimmer2, 0.5);
        mixInto(out, whoosh, 0.45);
        return finalizeBuffer(out, 0.88);
    },

    // Enemies
    sfx_enemy_alert: (rng) => {
        const dur = 0.25;
        const out = makeBuffer(dur);
        const growl = onePoleLowPass(
            renderTone(dur, { freqStart: 155, freqEnd: 240, freqCurve: 0.65, wave: 'fm', modRatio: 1.4, modIndex: 1.8, attack: 0.012, decay: 0.11, gain: 0.7 }),
            900
        );
        const hiss = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.015, 0.095)),
            750,
            2900
        );
        mixInto(out, growl, 0.8);
        mixInto(out, hiss, 0.6);
        return finalizeBuffer(out, 0.78);
    },

    sfx_enemy_die: (rng) => {
        const dur = 0.32;
        const out = makeBuffer(dur);
        const drop = onePoleLowPass(
            renderTone(dur, { freqStart: 210, freqEnd: 54, freqCurve: 0.5, wave: 'tri', attack: 0.004, decay: 0.12, gain: 0.8 }),
            580
        );
        const ash = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.015, 0.14)),
            360,
            (t) => 2200 * Math.exp(-t * 4) + 350
        );
        mixInto(out, drop, 0.8);
        mixInto(out, ash, 0.75);
        return finalizeBuffer(out, 0.82);
    },

    // Traps
    sfx_trap_vine: (rng) => {
        const dur = 0.24;
        const out = makeBuffer(dur);
        const lash = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.003, 0.08)),
            340,
            (t) => 2600 - t * 6000
        );
        const snap = onePoleLowPass(
            renderTone(0.14, { freqStart: 260, freqEnd: 95, wave: 'tri', attack: 0.002, decay: 0.055, gain: 0.85 }),
            900
        );
        mixInto(out, snap, 0.8);
        mixInto(out, lash, 0.8);
        return finalizeBuffer(out, 0.82);
    },

    sfx_trap_glass: (rng) => {
        const dur = 0.28;
        const out = makeBuffer(dur);
        const freqs = [1480, 1980, 2640, 3120];
        freqs.forEach((f, idx) => {
            const p = renderTone(0.16, {
                freqStart: f,
                freqEnd: f * 0.94,
                wave: 'sine',
                attack: 0.001,
                decay: 0.045 + idx * 0.015,
                gain: 0.35
            });
            mixInto(out, p, 0.75, idx * 0.016);
        });
        const crunch = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.001, 0.055)),
            1400,
            4800
        );
        mixInto(out, crunch, 0.55);
        return finalizeBuffer(out, 0.82);
    },

    sfx_trap_noise: () => {
        const dur = 0.42;
        const out = makeBuffer(dur);
        const bell1 = renderTone(dur, { freqStart: 698.46, freqEnd: 696, wave: 'fm', modRatio: 2.0, modIndex: 0.7, attack: 0.003, decay: 0.18, gain: 0.7 });
        const bell2 = renderTone(dur, { freqStart: 1046.5, freqEnd: 1044, wave: 'sine', attack: 0.004, decay: 0.14, gain: 0.4 });
        mixInto(out, bell1, 0.85);
        mixInto(out, bell2, 0.55);
        return finalizeBuffer(out, 0.78);
    },

    // Pickups
    sfx_pickup: () => {
        const dur = 0.2;
        const out = makeBuffer(dur);
        const n1 = renderTone(0.12, { freqStart: 587.33, freqEnd: 587.33, wave: 'sine', attack: 0.004, decay: 0.06, gain: 0.6 });
        const n2 = renderTone(0.16, { freqStart: 880, freqEnd: 880, wave: 'sine', attack: 0.004, decay: 0.08, gain: 0.55 });
        mixInto(out, n1, 0.8, 0);
        mixInto(out, n2, 0.8, 0.045);
        return finalizeBuffer(out, 0.72);
    },

    sfx_pickup_pure: () => {
        const dur = 0.46;
        const out = makeBuffer(dur);
        const notes = [587.33, 739.99, 880, 1174.66];
        notes.forEach((f, i) => {
            const t = renderTone(0.32, { freqStart: f, freqEnd: f, wave: 'sine', attack: 0.006, decay: 0.15, gain: 0.45 });
            mixInto(out, t, 0.8, i * 0.042);
        });
        return finalizeBuffer(out, 0.78);
    },

    // Structures & Fortifications
    sfx_build: (rng) => {
        const dur = 0.24;
        const out = makeBuffer(dur);
        const thud = onePoleLowPass(
            renderTone(0.16, { freqStart: 145, freqEnd: 55, wave: 'tri', attack: 0.002, decay: 0.07, gain: 0.95 }),
            480
        );
        const latch = renderTone(0.08, { freqStart: 520, freqEnd: 340, wave: 'sine', attack: 0.001, decay: 0.03, gain: 0.45 });
        const dust = bandPass(renderNoise(0.14, rng, (t) => expEnv(t, 0.003, 0.045)), 300, 1600);
        mixInto(out, thud, 0.95);
        mixInto(out, dust, 0.45);
        mixInto(out, latch, 0.65, 0.055);
        return finalizeBuffer(out, 0.84);
    },

    sfx_repair: () => {
        const dur = 0.28;
        const out = makeBuffer(dur);
        const tap1 = onePoleLowPass(
            renderTone(0.09, { freqStart: 320, freqEnd: 140, wave: 'tri', attack: 0.002, decay: 0.035, gain: 0.7 }),
            1100
        );
        const tap2 = onePoleLowPass(
            renderTone(0.11, { freqStart: 420, freqEnd: 180, wave: 'tri', attack: 0.002, decay: 0.04, gain: 0.7 }),
            1300
        );
        const chime = renderTone(0.2, { freqStart: 659.25, freqEnd: 659.25, wave: 'sine', attack: 0.006, decay: 0.09, gain: 0.4 });
        mixInto(out, tap1, 0.85, 0);
        mixInto(out, tap2, 0.85, 0.085);
        mixInto(out, chime, 0.6, 0.11);
        return finalizeBuffer(out, 0.78);
    },

    sfx_turret: (rng) => {
        const dur = 0.15;
        const out = makeBuffer(dur);
        const pulse = onePoleLowPass(
            renderTone(dur, { freqStart: 520, freqEnd: 130, freqCurve: 0.4, wave: 'fm', modRatio: 1.5, modIndex: 1.1, attack: 0.001, decay: 0.05, gain: 0.85 }),
            2000
        );
        const puff = bandPass(renderNoise(dur, rng, (t) => expEnv(t, 0.002, 0.035)), 600, 2800);
        mixInto(out, pulse, 0.9);
        mixInto(out, puff, 0.45);
        return finalizeBuffer(out, 0.82);
    },

    // Heart-Stone
    sfx_heartstone_hit: (rng) => {
        const dur = 0.28;
        const out = makeBuffer(dur);
        const knock = onePoleLowPass(
            renderTone(dur, { freqStart: 130, freqEnd: 48, wave: 'sine', attack: 0.002, decay: 0.1, gain: 0.9 }),
            420
        );
        const crystal = renderTone(dur, { freqStart: 640, freqEnd: 610, wave: 'sine', attack: 0.003, decay: 0.12, gain: 0.4 });
        const crunch = bandPass(renderNoise(0.14, rng, (t) => expEnv(t, 0.002, 0.04)), 400, 1900);
        mixInto(out, knock, 0.9);
        mixInto(out, crystal, 0.6);
        mixInto(out, crunch, 0.45);
        return finalizeBuffer(out, 0.86);
    },

    sfx_heartstone_shatter: (rng) => {
        const dur = 0.85;
        const out = makeBuffer(dur);
        const collapse = onePoleLowPass(
            renderTone(dur, { freqStart: 130, freqEnd: 34, freqCurve: 0.55, wave: 'softsaw', harmonics: 5, attack: 0.004, decay: 0.42, gain: 0.95 }),
            380
        );
        [980, 1340, 1790].forEach((f, i) => {
            const shard = renderTone(0.35, { freqStart: f, freqEnd: f * 0.85, wave: 'sine', attack: 0.002, decay: 0.12, gain: 0.3 });
            mixInto(out, shard, 0.7, i * 0.035);
        });
        const rumble = bandPass(renderNoise(dur, rng, (t) => expEnv(t, 0.005, 0.34)), 120, 1800);
        mixInto(out, collapse, 0.9);
        mixInto(out, rumble, 0.75);
        return finalizeBuffer(out, 0.9);
    },

    // Dungeon Mechanisms & Boss
    sfx_door_membrane: (rng) => {
        const dur = 0.36;
        const out = makeBuffer(dur);
        const swell = onePoleLowPass(
            renderTone(dur, { freqStart: 88, freqEnd: 132, freqCurve: 0.6, wave: 'tri', attack: 0.03, decay: 0.18, gain: 0.8 }),
            420
        );
        const wet = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.025, 0.14)),
            220,
            (t) => 1100 + Math.sin(t * 24) * 350
        );
        mixInto(out, swell, 0.8);
        mixInto(out, wet, 0.7);
        return finalizeBuffer(out, 0.8);
    },

    sfx_plate: () => {
        const dur = 0.16;
        const out = makeBuffer(dur);
        const stone = onePoleLowPass(
            renderTone(dur, { freqStart: 165, freqEnd: 72, wave: 'tri', attack: 0.002, decay: 0.055, gain: 0.9 }),
            600
        );
        const detent = renderTone(0.06, { freqStart: 480, freqEnd: 310, wave: 'sine', attack: 0.001, decay: 0.02, gain: 0.45 });
        mixInto(out, stone, 0.9);
        mixInto(out, detent, 0.65, 0.02);
        return finalizeBuffer(out, 0.8);
    },

    sfx_boss_roar: (rng) => {
        const dur = 0.72;
        const out = makeBuffer(dur);
        const bellowA = onePoleLowPass(
            renderTone(dur, { freqStart: 92, freqEnd: 54, freqCurve: 0.7, wave: 'softsaw', harmonics: 6, attack: 0.04, decay: 0.36, gain: 0.85 }),
            (t) => 420 + Math.sin(t * 14) * 140
        );
        const bellowB = onePoleLowPass(
            renderTone(dur, { freqStart: 97, freqEnd: 56, freqCurve: 0.7, wave: 'softsaw', harmonics: 5, attack: 0.05, decay: 0.34, gain: 0.75 }),
            460
        );
        const breath = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.05, 0.3)),
            140,
            820
        );
        mixInto(out, bellowA, 0.85);
        mixInto(out, bellowB, 0.75);
        mixInto(out, breath, 0.55);
        return finalizeBuffer(out, 0.88);
    },

    sfx_boss_slam: (rng) => {
        const dur = 0.48;
        const out = makeBuffer(dur);
        const sub = onePoleLowPass(
            renderTone(dur, { freqStart: 125, freqEnd: 34, freqCurve: 0.35, wave: 'sine', attack: 0.002, decay: 0.2, gain: 1.0 }),
            340
        );
        const impact = bandPass(
            renderNoise(dur, rng, (t) => expEnv(t, 0.002, 0.14)),
            120,
            (t) => 1800 * Math.exp(-t * 6) + 240
        );
        mixInto(out, sub, 0.95);
        mixInto(out, impact, 0.75);
        return finalizeBuffer(out, 0.9);
    },

    sfx_vessel_break: (rng) => {
        const dur = 0.54;
        const out = makeBuffer(dur);
        const core = onePoleLowPass(
            renderTone(dur, { freqStart: 240, freqEnd: 52, freqCurve: 0.45, wave: 'softsaw', harmonics: 5, attack: 0.003, decay: 0.22, gain: 0.85 }),
            900
        );
        const glass1 = renderTone(0.28, { freqStart: 1120, freqEnd: 880, wave: 'sine', attack: 0.002, decay: 0.11, gain: 0.4 });
        const glass2 = renderTone(0.26, { freqStart: 1560, freqEnd: 1240, wave: 'sine', attack: 0.003, decay: 0.09, gain: 0.32 });
        const burst = bandPass(renderNoise(dur, rng, (t) => expEnv(t, 0.002, 0.16)), 400, 3200);
        mixInto(out, core, 0.9);
        mixInto(out, glass1, 0.65);
        mixInto(out, glass2, 0.55, 0.025);
        mixInto(out, burst, 0.65);
        return finalizeBuffer(out, 0.88);
    },

    // UI (Pocket-watch brass detents)
    sfx_ui_move: () => {
        const dur = 0.055;
        const out = makeBuffer(dur);
        const tick = onePoleLowPass(
            renderTone(dur, { freqStart: 680, freqEnd: 420, wave: 'sine', attack: 0.001, decay: 0.016, gain: 0.6 }),
            1600
        );
        mixInto(out, tick, 0.8);
        return finalizeBuffer(out, 0.5);
    },

    sfx_ui_select: () => {
        const dur = 0.12;
        const out = makeBuffer(dur);
        const detent = onePoleLowPass(
            renderTone(0.06, { freqStart: 540, freqEnd: 320, wave: 'tri', attack: 0.001, decay: 0.02, gain: 0.6 }),
            1500
        );
        const chime = renderTone(0.11, { freqStart: 880, freqEnd: 880, wave: 'sine', attack: 0.003, decay: 0.045, gain: 0.45 });
        mixInto(out, detent, 0.75);
        mixInto(out, chime, 0.65, 0.012);
        return finalizeBuffer(out, 0.65);
    },

    sfx_ui_back: () => {
        const dur = 0.11;
        const out = makeBuffer(dur);
        const latch = onePoleLowPass(
            renderTone(dur, { freqStart: 420, freqEnd: 230, wave: 'sine', attack: 0.002, decay: 0.04, gain: 0.65 }),
            1100
        );
        mixInto(out, latch, 0.8);
        return finalizeBuffer(out, 0.6);
    }
};

function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const entries = Object.entries(RECIPES);
    let totalBytes = 0;

    entries.forEach(([key, fn], idx) => {
        const rng = createRng(0x9e3779b9 + idx * 7919);
        const samples = fn(rng);
        const wav = encodeWav16Mono(samples);
        const filePath = path.join(OUT_DIR, `${key}.wav`);
        fs.writeFileSync(filePath, wav);
        totalBytes += wav.length;
    });

    console.log(`[make_sfx] Generated ${entries.length} WAV files in ${path.relative(ROOT_DIR, OUT_DIR)} (${(totalBytes / 1024).toFixed(1)} KB total).`);
}

main();
