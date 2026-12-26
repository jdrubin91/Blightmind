import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    AudioSystem,
    calculateDistanceAttenuation,
    computeDeepPulseProximity
} from '../../systems/AudioSystem';
import { Events } from '../../config/Events';
import { GameConfig } from '../../config/GameConfig';

function createMockEventBus() {
    const listeners = new Map<string, Set<Function>>();
    return {
        listeners,
        on: vi.fn((event: string, fn: Function) => {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event)!.add(fn);
        }),
        off: vi.fn((event: string, fn: Function) => {
            listeners.get(event)?.delete(fn);
        }),
        emit: vi.fn((event: string, ...args: any[]) => {
            listeners.get(event)?.forEach(fn => fn(...args));
        })
    };
}

function createMockAudioContext() {
    const makeGainNode = () => ({
        gain: {
            value: 1,
            setValueAtTime: vi.fn(),
            setTargetAtTime: vi.fn((v: number) => {
                // mirror value for assertions
                node.gain.value = v;
            }),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn()
        },
        connect: vi.fn(),
        disconnect: vi.fn()
    });
    const node = makeGainNode();

    const makeFilter = () => ({
        type: 'lowpass',
        frequency: { value: 300, setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn()
    });

    const makeOsc = () => ({
        type: 'sine',
        frequency: {
            value: 440,
            setValueAtTime: vi.fn(),
            setTargetAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn()
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn()
    });

    const makeBufferSource = () => ({
        buffer: null as any,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn()
    });

    const gainNodes: ReturnType<typeof makeGainNode>[] = [];

    return {
        gainNodes,
        ctx: {
            state: 'suspended',
            currentTime: 10,
            sampleRate: 22050,
            destination: {},
            resume: vi.fn(() => Promise.resolve()),
            createGain: vi.fn(() => {
                const g = makeGainNode();
                gainNodes.push(g);
                return g;
            }),
            createBiquadFilter: vi.fn(() => makeFilter()),
            createOscillator: vi.fn(() => makeOsc()),
            createBuffer: vi.fn((_ch: number, len: number) => ({
                getChannelData: () => new Float32Array(len)
            })),
            createBufferSource: vi.fn(() => makeBufferSource())
        } as unknown as AudioContext
    };
}

describe('AudioSystem (Phase 8 / D24)', () => {
    beforeEach(() => {
        try {
            localStorage.removeItem(GameConfig.ui.settingsStorageKey);
        } catch {
            // ignore
        }
    });

    describe('calculateDistanceAttenuation', () => {
        it('returns 1 at distance <= 0, 0 at distance >= maxRange, and rolls off monotonically', () => {
            expect(calculateDistanceAttenuation(0, 720)).toBe(1);
            expect(calculateDistanceAttenuation(-40, 720)).toBe(1);
            expect(calculateDistanceAttenuation(720, 720)).toBe(0);
            expect(calculateDistanceAttenuation(1200, 720)).toBe(0);
            expect(calculateDistanceAttenuation(100, 0)).toBe(0);

            const near = calculateDistanceAttenuation(180, 720);
            const mid = calculateDistanceAttenuation(360, 720);
            const far = calculateDistanceAttenuation(540, 720);

            expect(near).toBeGreaterThan(mid);
            expect(mid).toBeGreaterThan(far);
            expect(far).toBeGreaterThan(0);
            expect(near).toBeLessThan(1);
        });
    });

    describe('Volume buses & SETTINGS_CHANGED sync', () => {
        it('multiplies masterVolume with sfxVolume and ambienceVolume and updates live on SETTINGS_CHANGED', () => {
            const gameEvents = createMockEventBus();
            const mockAudio = createMockAudioContext();

            const audio = new AudioSystem({
                game: { events: gameEvents },
                settings: { masterVolume: 0.5, sfxVolume: 0.8, ambienceVolume: 0.6 },
                audioContextFactory: () => mockAudio.ctx
            });

            expect(audio.getBusVolumes()).toEqual({
                master: 0.5,
                sfx: 0.8,
                ambience: 0.6,
                effectiveSfx: 0.4,
                effectiveAmbience: 0.3
            });

            expect(audio.unlock()).toBe(true);

            gameEvents.emit(Events.SETTINGS_CHANGED, {
                masterVolume: 0.25,
                sfxVolume: 0.4,
                ambienceVolume: 0.8
            });

            expect(audio.getBusVolumes()).toEqual({
                master: 0.25,
                sfx: 0.4,
                ambience: 0.8,
                effectiveSfx: 0.1,
                effectiveAmbience: 0.2
            });

            // First two gain nodes created are sfxGainNode and ambienceGainNode
            expect(mockAudio.gainNodes[0].gain.setTargetAtTime).toHaveBeenCalledWith(0.1, expect.any(Number), expect.any(Number));
            expect(mockAudio.gainNodes[1].gain.setTargetAtTime).toHaveBeenCalledWith(0.2, expect.any(Number), expect.any(Number));

            audio.destroy();
        });
    });

    describe('60 bpm Deep-Pulse proximity scaling', () => {
        it('scales proximity cleanly for overworld distance, dungeons, boss active/defeated, and Blight Night', () => {
            expect(computeDeepPulseProximity(20, 15)).toBe(0);
            expect(computeDeepPulseProximity(7.5, 15)).toBeCloseTo(0.5, 4);
            expect(computeDeepPulseProximity(0, 15)).toBe(1);
            expect(computeDeepPulseProximity(20, 15, { inDungeon: true })).toBeCloseTo(0.72, 4);
            expect(computeDeepPulseProximity(20, 15, { inDungeon: true, isBossActive: true })).toBe(1);
            expect(computeDeepPulseProximity(0, 15, { inDungeon: true, isBossDefeated: true })).toBe(0);
            expect(computeDeepPulseProximity(20, 15, { isBlightNightActive: true })).toBeCloseTo(0.85, 4);
        });

        it('silences Deep-Pulse near 0 proximity and pulses at 60 bpm (1000ms) when near threat', () => {
            const mockAudio = createMockAudioContext();
            const audio = new AudioSystem({
                settings: { masterVolume: 1, sfxVolume: 1, ambienceVolume: 0.8 },
                audioContextFactory: () => mockAudio.ctx
            });
            audio.unlock();

            audio.setDeepPulseProximity(0.01);
            expect(audio.getDeepPulseGain()).toBe(0);
            audio.update(1000, 1000);
            audio.update(2000, 1000);
            expect(audio.getDeepPulseBeatCount()).toBe(0);

            audio.setDeepPulseProximity(1.0);
            expect(audio.getDeepPulseGain()).toBeCloseTo(0.8, 3);

            // 60 bpm -> 1 beat every 1000ms
            audio.update(3000, 500);
            expect(audio.getDeepPulseBeatCount()).toBe(0);
            audio.update(3500, 500);
            expect(audio.getDeepPulseBeatCount()).toBe(1);
            audio.update(4500, 1000);
            expect(audio.getDeepPulseBeatCount()).toBe(2);

            audio.destroy();
        });
    });

    describe('SFX playback, rate-limiting & spatial attenuation', () => {
        it('rate-limits rapid duplicate SFX cues unless cooldown elapsed or bypassed', () => {
            const soundPlay = vi.fn();
            const mockScene: any = {
                cache: { audio: { exists: vi.fn(() => true) } },
                sound: { play: soundPlay, unlocked: true },
                events: createMockEventBus(),
                game: { events: createMockEventBus() }
            };

            const audio = new AudioSystem({
                scene: mockScene,
                settings: { masterVolume: 0.5, sfxVolume: 0.8, ambienceVolume: 0.5 }
            });

            expect(audio.playSfx('sfx_hit', { nowMs: 1000 })).toBe(true);
            expect(audio.playSfx('sfx_hit', { nowMs: 1020 })).toBe(false); // within 65ms cooldown
            expect(audio.playSfx('sfx_hit', { nowMs: 1030, bypassCooldown: true })).toBe(true);
            expect(audio.playSfx('sfx_hit', { nowMs: 1100 })).toBe(true);

            expect(soundPlay).toHaveBeenCalledTimes(3);
            expect(soundPlay).toHaveBeenNthCalledWith(1, 'sfx_hit', expect.objectContaining({ volume: 0.4 }));

            audio.destroy();
        });

        it('applies spatial attenuation against listener position and suppresses out-of-range cues', () => {
            const soundPlay = vi.fn();
            const mockScene: any = {
                player: { x: 100, y: 100 },
                cache: { audio: { exists: vi.fn(() => true) } },
                sound: { play: soundPlay },
                events: createMockEventBus(),
                game: { events: createMockEventBus() }
            };

            const audio = new AudioSystem({
                scene: mockScene,
                settings: { masterVolume: 1, sfxVolume: 1, ambienceVolume: 0.5 }
            });

            // Half-range (360px / 720px -> linear 0.5 -> squared 0.25)
            expect(audio.playSfx('sfx_turret', { x: 460, y: 100, nowMs: 2000 })).toBe(true);
            expect(soundPlay).toHaveBeenCalledWith('sfx_turret', expect.objectContaining({ volume: 0.25 }));

            // Out of range (> 720px)
            expect(audio.playSfx('sfx_turret', { x: 900, y: 100, nowMs: 2500 })).toBe(false);
            expect(soundPlay).toHaveBeenCalledTimes(1);

            audio.destroy();
        });
    });

    describe('Headless safety & CC0 music swap slot', () => {
        it('never throws when AudioContext and Phaser sound are completely absent', () => {
            const gameEvents = createMockEventBus();
            const audio = new AudioSystem({
                game: { events: gameEvents },
                audioContextFactory: () => null
            });

            expect(() => audio.unlock()).not.toThrow();
            expect(audio.unlock()).toBe(false);
            expect(audio.playSfx('sfx_release')).toBe(false);
            expect(() => audio.setMusicSlot('dungeon')).not.toThrow();
            expect(() => audio.setDeepPulseProximity(0.9)).not.toThrow();
            expect(() => audio.update(1000, 1000)).not.toThrow();
            expect(() => audio.destroy()).not.toThrow();
        });

        it('swaps between procedural moods and custom CC0 audio tracks cleanly', () => {
            const customTrack = { play: vi.fn(), stop: vi.fn(), destroy: vi.fn(), setVolume: vi.fn() };
            const soundAdd = vi.fn(() => customTrack);
            const mockScene: any = {
                cache: { audio: { exists: vi.fn((k: string) => k === 'cc0_ruin_theme') } },
                sound: { add: soundAdd, play: vi.fn() },
                events: createMockEventBus(),
                game: { events: createMockEventBus() }
            };

            const audio = new AudioSystem({
                scene: mockScene,
                settings: { masterVolume: 0.5, sfxVolume: 0.8, ambienceVolume: 0.6 },
                audioContextFactory: () => null
            });

            audio.setMusicSlot({ key: 'cc0_ruin_theme', volume: 0.5, loop: true });
            expect(soundAdd).toHaveBeenCalledWith('cc0_ruin_theme', {
                loop: true,
                volume: 0.15 // 0.5 * (0.5 * 0.6)
            });
            expect(customTrack.play).toHaveBeenCalledTimes(1);

            audio.setMusicSlot('boss');
            expect(customTrack.stop).toHaveBeenCalledTimes(1);
            expect(customTrack.destroy).toHaveBeenCalledTimes(1);
            expect(audio.getMusicSlot()).toBe('boss');

            audio.destroy();
        });
    });

    describe('Shutdown & listener cleanup', () => {
        it('cleans up game.events listeners on destroy and scene listeners on unbind', () => {
            const gameEvents = createMockEventBus();
            const sceneEvents = createMockEventBus();
            const soundPlay = vi.fn();

            const mockScene: any = {
                cache: { audio: { exists: vi.fn(() => true) } },
                sound: { play: soundPlay },
                events: sceneEvents,
                game: { events: gameEvents }
            };

            const audio = new AudioSystem({
                game: { events: gameEvents },
                scene: mockScene,
                settings: { masterVolume: 1, sfxVolume: 1, ambienceVolume: 1 },
                audioContextFactory: () => null
            });

            const unbind = audio.bindSceneGameplayAudio(mockScene);
            sceneEvents.emit(Events.ARROW_FIRED, { charge01: 1.0 });
            expect(soundPlay).toHaveBeenCalledWith('sfx_release_full', expect.any(Object));

            // Unbind removes all scene listeners (no duplicate leaks across scene restarts)
            unbind();
            expect(sceneEvents.off).toHaveBeenCalled();
            soundPlay.mockClear();

            sceneEvents.emit(Events.ARROW_FIRED, { charge01: 1.0 });
            expect(soundPlay).not.toHaveBeenCalled();

            // Destroy removes SETTINGS_CHANGED and game-level listeners
            audio.destroy();
            expect(gameEvents.off).toHaveBeenCalledWith(Events.SETTINGS_CHANGED, expect.any(Function));
            expect(gameEvents.listeners.get(Events.SETTINGS_CHANGED)?.size ?? 0).toBe(0);
            expect(gameEvents.listeners.get(Events.BEACON_PLACED)?.size ?? 0).toBe(0);

            // Emitting SETTINGS_CHANGED after destroy is a no-op
            gameEvents.emit(Events.SETTINGS_CHANGED, { masterVolume: 0.1 });
            expect(audio.getBusVolumes().master).toBe(1);
        });
    });
});
