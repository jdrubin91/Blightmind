import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { SfxKey } from '../config/AssetManifest';
import { GameSettingsData, loadGameSettings } from '../core/GameSettings';

export type ProceduralMusicMood = 'title' | 'sanctuary' | 'overworld' | 'dungeon' | 'boss' | 'victory';

export interface CustomMusicSlot {
    key: string;
    volume?: number;
    loop?: boolean;
}

export type MusicSlot = ProceduralMusicMood | CustomMusicSlot;

export interface PlaySfxOptions {
    volume?: number;
    rate?: number;
    detune?: number;
    x?: number;
    y?: number;
    listenerX?: number;
    listenerY?: number;
    maxRange?: number;
    cooldownMs?: number;
    bypassCooldown?: boolean;
    nowMs?: number;
}

export interface AudioBusVolumes {
    master: number;
    sfx: number;
    ambience: number;
    effectiveSfx: number;
    effectiveAmbience: number;
}

export interface AudioSystemOptions {
    game?: Phaser.Game | { events?: any; registry?: any; sound?: any };
    scene?: Phaser.Scene;
    settings?: Partial<GameSettingsData>;
    audioContextFactory?: () => AudioContext | null;
    nowProvider?: () => number;
}

const REGISTRY_KEY = 'audioSystem';

const MOTIF_FREQUENCIES: Record<ProceduralMusicMood, readonly number[]> = {
    title: [293.66, 329.63, 349.23, 440.0, 523.25],
    sanctuary: [329.63, 369.99, 440.0, 493.88, 659.25],
    overworld: [293.66, 329.63, 349.23, 440.0, 523.25],
    dungeon: [277.18, 311.13, 329.63, 415.3, 493.88],
    boss: [146.83, 155.56, 220.0, 233.08, 293.66],
    victory: [293.66, 369.99, 440.0, 587.33, 659.25]
};

const DRONE_ROOT_HZ: Record<ProceduralMusicMood, number> = {
    title: 73.42,
    sanctuary: 82.41,
    overworld: 73.42,
    dungeon: 69.3,
    boss: 55.0,
    victory: 98.0
};

const FALLBACK_DSP_TONES: Record<string, { freq: number; endFreq: number; dur: number; type: OscillatorType; lpf: number }> = {
    sfx_draw: { freq: 150, endFreq: 210, dur: 0.14, type: 'triangle', lpf: 750 },
    sfx_release: { freq: 290, endFreq: 120, dur: 0.12, type: 'triangle', lpf: 1200 },
    sfx_release_full: { freq: 440, endFreq: 220, dur: 0.22, type: 'sine', lpf: 1800 },
    sfx_hit: { freq: 165, endFreq: 58, dur: 0.1, type: 'sine', lpf: 620 },
    sfx_hit_tagged: { freq: 780, endFreq: 520, dur: 0.16, type: 'sine', lpf: 2000 },
    sfx_tag: { freq: 520, endFreq: 780, dur: 0.16, type: 'sine', lpf: 2200 },
    sfx_dodge: { freq: 140, endFreq: 70, dur: 0.11, type: 'triangle', lpf: 500 },
    sfx_stumble: { freq: 110, endFreq: 45, dur: 0.18, type: 'triangle', lpf: 360 },
    sfx_hurt: { freq: 210, endFreq: 68, dur: 0.15, type: 'triangle', lpf: 750 },
    sfx_death: { freq: 145, endFreq: 49, dur: 0.48, type: 'triangle', lpf: 420 },
    sfx_sparky_chirp: { freq: 640, endFreq: 960, dur: 0.12, type: 'sine', lpf: 2400 },
    sfx_sparky_zap: { freq: 860, endFreq: 240, dur: 0.11, type: 'triangle', lpf: 1900 },
    sfx_panic_stun: { freq: 180, endFreq: 52, dur: 0.35, type: 'sine', lpf: 900 },
    sfx_enemy_alert: { freq: 165, endFreq: 240, dur: 0.16, type: 'triangle', lpf: 820 },
    sfx_enemy_die: { freq: 190, endFreq: 58, dur: 0.22, type: 'triangle', lpf: 560 },
    sfx_trap_vine: { freq: 250, endFreq: 95, dur: 0.14, type: 'triangle', lpf: 900 },
    sfx_trap_glass: { freq: 1320, endFreq: 880, dur: 0.14, type: 'sine', lpf: 2800 },
    sfx_trap_noise: { freq: 698, endFreq: 688, dur: 0.25, type: 'sine', lpf: 1800 },
    sfx_pickup: { freq: 587, endFreq: 880, dur: 0.13, type: 'sine', lpf: 2200 },
    sfx_pickup_pure: { freq: 587, endFreq: 1174, dur: 0.28, type: 'sine', lpf: 2600 },
    sfx_build: { freq: 140, endFreq: 60, dur: 0.16, type: 'triangle', lpf: 520 },
    sfx_repair: { freq: 340, endFreq: 520, dur: 0.16, type: 'sine', lpf: 1400 },
    sfx_turret: { freq: 500, endFreq: 140, dur: 0.1, type: 'triangle', lpf: 1500 },
    sfx_heartstone_hit: { freq: 130, endFreq: 54, dur: 0.2, type: 'sine', lpf: 620 },
    sfx_heartstone_shatter: { freq: 130, endFreq: 36, dur: 0.52, type: 'triangle', lpf: 480 },
    sfx_door_membrane: { freq: 92, endFreq: 138, dur: 0.26, type: 'triangle', lpf: 440 },
    sfx_plate: { freq: 165, endFreq: 76, dur: 0.11, type: 'triangle', lpf: 600 },
    sfx_boss_roar: { freq: 92, endFreq: 54, dur: 0.45, type: 'triangle', lpf: 420 },
    sfx_boss_slam: { freq: 120, endFreq: 36, dur: 0.34, type: 'sine', lpf: 360 },
    sfx_vessel_break: { freq: 240, endFreq: 56, dur: 0.34, type: 'triangle', lpf: 920 },
    sfx_ui_move: { freq: 620, endFreq: 420, dur: 0.04, type: 'sine', lpf: 1400 },
    sfx_ui_select: { freq: 540, endFreq: 880, dur: 0.08, type: 'sine', lpf: 1600 },
    sfx_ui_back: { freq: 410, endFreq: 230, dur: 0.08, type: 'sine', lpf: 1100 },
    // V3-M2.3 Procedural DSP Cues (zero extra .wav preload requests!)
    sfx_forge: { freq: 523.25, endFreq: 783.99, dur: 0.24, type: 'triangle', lpf: 2400 },
    sfx_relic: { freq: 440, endFreq: 659.25, dur: 0.42, type: 'sine', lpf: 2600 },
    sfx_quest_complete: { freq: 493.88, endFreq: 739.99, dur: 0.34, type: 'sine', lpf: 2800 },
    sfx_barricade_break: { freq: 155, endFreq: 46, dur: 0.28, type: 'triangle', lpf: 780 },
    // V3-M3.3 Boss #1 (The Sunken Conductor) Synthesized DSP Cues
    sfx_conductor_cleave: { freq: 260, endFreq: 85, dur: 0.24, type: 'triangle', lpf: 1200 },
    sfx_conductor_shockwave: { freq: 135, endFreq: 38, dur: 0.42, type: 'sawtooth', lpf: 640 },
    sfx_conductor_stagger: { freq: 580, endFreq: 210, dur: 0.36, type: 'sine', lpf: 1900 },
    sfx_artery_severed: { freq: 220, endFreq: 659.25, dur: 0.62, type: 'sine', lpf: 2600 }
};

function clamp01(val: number): number {
    if (!Number.isFinite(val)) return 0;
    return Math.max(0, Math.min(1, val));
}

/**
 * Pure distance attenuation helper for spatialized SFX.
 * Returns 1 at distance 0, 0 at or beyond maxRange, smooth rolloff in between.
 */
export function calculateDistanceAttenuation(
    distance: number,
    maxRange: number = GameConfig.audio.defaultMaxRangePx
): number {
    if (!Number.isFinite(distance) || !Number.isFinite(maxRange) || maxRange <= 0) {
        return 0;
    }
    if (distance <= 0) return 1;
    if (distance >= maxRange) return 0;
    const linear = 1 - distance / maxRange;
    return Math.round(linear * linear * 10000) / 10000;
}

/**
 * Computes normalized 0..1 proximity intensity for the 60 bpm Deep-Pulse.
 */
export function computeDeepPulseProximity(
    minDistanceCells: number,
    maxRadiusCells: number = GameConfig.world.deepPulseRadiusCells,
    options: {
        inDungeon?: boolean;
        isBossActive?: boolean;
        isBossDefeated?: boolean;
        isBlightNightActive?: boolean;
        isBlightNightWarning?: boolean;
    } = {}
): number {
    if (options.isBossDefeated) return 0;
    let proximity = 0;

    if (Number.isFinite(minDistanceCells) && Number.isFinite(maxRadiusCells) && maxRadiusCells > 0 && minDistanceCells < maxRadiusCells) {
        proximity = Math.max(0, Math.min(1, 1 - minDistanceCells / maxRadiusCells));
    }

    if (options.inDungeon) {
        proximity = Math.max(proximity, options.isBossActive ? 1.0 : 0.72);
    }
    if (options.isBlightNightActive) {
        proximity = Math.max(proximity, 0.85);
    } else if (options.isBlightNightWarning) {
        proximity = Math.max(proximity, 0.45);
    }

    return clamp01(proximity);
}

/**
 * AudioSystem — Phase 8 / D24 Moody Atmospheric & Tactical Audio Engine
 *
 * - Dual volume buses (SFX & Ambience) scaled by Master Volume with live SETTINGS_CHANGED sync
 * - Autoplay-safe browser unlock (pointerdown / keydown) and headless-safe WebAudio fallback
 * - Spatial distance attenuation and per-key cooldown rate-limiting
 * - Procedural dark ruin drone, HLD-inspired sparse minor/suspended motifs, and 60 bpm Deep-Pulse
 * - Clean music slot swap API (`setMusicSlot`) for CC0/composer replacement
 */
export class AudioSystem {
    private game: any = null;
    private activeScene: Phaser.Scene | null = null;
    private attachedScenes = new Set<Phaser.Scene>();

    private masterVolume: number;
    private sfxVolume: number;
    private ambienceVolume: number;

    private audioContextFactory: () => AudioContext | null;
    private nowProvider: () => number;
    private audioContext: AudioContext | null = null;
    private sfxGainNode: GainNode | null = null;
    private ambienceGainNode: GainNode | null = null;
    private droneOsc: OscillatorNode | null = null;
    private droneSubOsc: OscillatorNode | null = null;
    private droneFilter: BiquadFilterNode | null = null;
    private windSource: AudioBufferSourceNode | null = null;
    private windGain: GainNode | null = null;
    private droneLevelGain: GainNode | null = null;

    private unlocked: boolean = false;
    private unlockListenersBound: boolean = false;
    private destroyed: boolean = false;

    private lastPlayedMs = new Map<string, number>();
    private activeCustomMusic: { key: string; sound: any; volume: number } | null = null;
    private currentMusicSlot: MusicSlot = 'overworld';

    private deepPulseProximity01: number = 0;
    private combatIntensity01: number = 0;
    private deepPulseAccumulatorMs: number = 0;
    private deepPulseBeatCount: number = 0;
    private nextMotifAtMs: number = 0;
    private motifStepIndex: number = 0;

    private settingsChangedHandler?: (settings: Partial<GameSettingsData>) => void;
    private gameAudioHandlers: Array<{ event: string; fn: (...args: any[]) => void }> = [];
    private domUnlockHandler?: () => void;

    constructor(options: AudioSystemOptions = {}) {
        this.game = options.game ?? options.scene?.game ?? null;
        this.nowProvider = options.nowProvider ?? (() => Date.now());
        this.audioContextFactory = options.audioContextFactory ?? (() => AudioSystem.createDefaultAudioContext());

        const registry = options.game?.registry ?? options.scene?.registry;
        const initialSettings = options.settings
            ? { ...loadGameSettings(registry), ...options.settings }
            : loadGameSettings(registry);

        this.masterVolume = clamp01(initialSettings.masterVolume);
        this.sfxVolume = clamp01(initialSettings.sfxVolume);
        this.ambienceVolume = clamp01(initialSettings.ambienceVolume);

        this.bindGameEvents();
        this.bindAutoplayUnlock();

        if (options.scene) {
            this.attachScene(options.scene);
        }
    }

    /**
     * Retrieves or creates the shared AudioSystem stored on Phaser's game registry.
     */
    public static getInstance(scene?: Phaser.Scene): AudioSystem {
        const registry = scene?.registry ?? (scene?.game as any)?.registry;
        const existing = registry?.get?.(REGISTRY_KEY);
        if (existing instanceof AudioSystem && !existing.isDestroyed()) {
            if (scene) existing.attachScene(scene);
            return existing;
        }

        const created = new AudioSystem({ game: scene?.game, scene });
        registry?.set?.(REGISTRY_KEY, created);
        return created;
    }

    /**
     * Convenience helper for entities/systems to play an SFX cue cleanly via the scene's AudioSystem.
     */
    public static playFromScene(scene: Phaser.Scene | undefined, key: SfxKey | string, options: PlaySfxOptions = {}): boolean {
        if (!scene) return false;
        const registry = scene.registry ?? (scene.game as any)?.registry;
        const existing = registry?.get?.(REGISTRY_KEY);
        if (existing instanceof AudioSystem && !existing.isDestroyed()) {
            return existing.playSfx(key, options);
        }
        // Only auto-create if the scene looks like a live/mounted game scene with registry or sound
        if ((registry && typeof registry.set === 'function') || Boolean((scene as any).sound)) {
            return AudioSystem.getInstance(scene).playSfx(key, options);
        }
        return false;
    }

    private static createDefaultAudioContext(): AudioContext | null {
        try {
            if (typeof window === 'undefined') return null;
            const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
            if (typeof Ctor !== 'function') return null;
            return new Ctor();
        } catch {
            return null;
        }
    }

    public attachScene(scene: Phaser.Scene): void {
        if (this.destroyed || !scene) return;
        this.activeScene = scene;
        this.attachedScenes.add(scene);

        if (!this.game && scene.game) {
            this.game = scene.game;
            this.bindGameEvents();
        }

        // Sync Phaser sound unlock if available
        const soundAny = (scene as any).sound;
        if (soundAny && typeof soundAny.once === 'function' && soundAny.locked) {
            soundAny.once('unlocked', () => {
                this.unlock();
            });
        }

        // Re-sync registry singleton
        const registry = scene.registry ?? (scene.game as any)?.registry;
        if (registry && typeof registry.get === 'function' && !registry.get(REGISTRY_KEY)) {
            registry.set?.(REGISTRY_KEY, this);
        }
    }

    public detachScene(scene: Phaser.Scene): void {
        if (!scene) return;
        this.attachedScenes.delete(scene);
        if (this.activeScene === scene) {
            const remaining = Array.from(this.attachedScenes);
            this.activeScene = remaining.length > 0 ? remaining[remaining.length - 1] : null;
        }
    }

    private bindGameEvents(): void {
        const events = this.game?.events;
        if (!events || typeof events.on !== 'function' || this.settingsChangedHandler) return;

        this.settingsChangedHandler = (next: Partial<GameSettingsData>) => {
            this.applySettings(next);
        };
        events.on(Events.SETTINGS_CHANGED, this.settingsChangedHandler);

        const addGameAudio = (event: string, fn: (...args: any[]) => void) => {
            events.on(event, fn);
            this.gameAudioHandlers.push({ event, fn });
        };

        addGameAudio(Events.BEACON_PLACED, () => {
            this.playSfx('sfx_build');
        });
        addGameAudio(Events.BLIGHT_NIGHT_STARTED, () => {
            this.playSfx('sfx_boss_roar');
        });
        addGameAudio(Events.BLIGHT_NIGHT_ENDED, () => {
            this.playSfx('sfx_pickup_pure');
        });
        addGameAudio(Events.SCARF_MENDED, () => {
            this.playSfx('sfx_repair');
        });
    }

    /**
     * Binds per-scene gameplay SFX listeners and returns a clean unbind callback for scene shutdown.
     */
    public bindSceneGameplayAudio(scene: Phaser.Scene): () => void {
        const events = scene?.events as any;
        if (!events || typeof events.on !== 'function') {
            return () => {};
        }

        const bound: Array<{ event: string; fn: (...args: any[]) => void }> = [];
        const on = (event: string, fn: (...args: any[]) => void) => {
            events.on(event, fn);
            bound.push({ event, fn });
        };

        on(Events.ARROW_FIRED, (data?: { charge01?: number }) => {
            this.playSfx((data?.charge01 ?? 0) >= 1.0 ? 'sfx_release_full' : 'sfx_release');
        });
        on(Events.ARROW_SWITCHED, () => {
            this.playSfx('sfx_ui_move');
        });
        on(Events.PLAYER_DODGE, () => {
            this.playSfx('sfx_dodge');
        });
        on(Events.PLAYER_DEATH, () => {
            this.playSfx('sfx_death');
        });
        on(Events.PANIC_STUN, () => {
            this.playSfx('sfx_panic_stun');
        });
        on(Events.SPIDER_BOT_ATTACK, (target?: { x?: number; y?: number }) => {
            this.playSfx('sfx_sparky_zap', target && typeof target.x === 'number' && typeof target.y === 'number'
                ? { x: target.x, y: target.y }
                : {});
        });
        on(Events.SPARKY_NODE_LOOTED, () => {
            this.playSfx('sfx_sparky_chirp');
        });
        on(Events.SPARKY_LOOT_DELIVERED, () => {
            this.playSfx('sfx_sparky_chirp');
        });
        on(Events.ENEMY_TAGGED, (data?: { x?: number; y?: number }) => {
            this.playSfx('sfx_tag', data && typeof data.x === 'number' && typeof data.y === 'number'
                ? { x: data.x, y: data.y }
                : {});
        });
        const onEnemyDefeated = (enemy?: { x?: number; y?: number }) => {
            this.playSfx('sfx_enemy_die', enemy && typeof enemy.x === 'number' && typeof enemy.y === 'number'
                ? { x: enemy.x, y: enemy.y }
                : {});
        };
        on(Events.STALKER_DEFEATED, onEnemyDefeated);
        on(Events.ALPHA_KILLED, onEnemyDefeated);
        on(Events.SIGNAL_ALPHA_DEFEATED, onEnemyDefeated);
        on(Events.HORDE_DEFEATED, onEnemyDefeated);
        on(Events.TRAP_SELECTED, () => {
            this.playSfx('sfx_ui_move');
        });
        on(Events.TRAP_PLACED, (data?: { x?: number; y?: number }) => {
            this.playSfx('sfx_build', data && typeof data.x === 'number' && typeof data.y === 'number'
                ? { x: data.x, y: data.y }
                : {});
        });
        on(Events.TRAP_TRIGGERED, (data?: { type?: string; x?: number; y?: number }) => {
            const key = data?.type === 'glassSpikes' ? 'sfx_trap_glass' : 'sfx_trap_vine';
            this.playSfx(key, data && typeof data.x === 'number' && typeof data.y === 'number'
                ? { x: data.x, y: data.y }
                : {});
        });
        on(Events.NOISEMAKER_PING, (data?: { x?: number; y?: number }) => {
            this.playSfx('sfx_trap_noise', data && typeof data.x === 'number' && typeof data.y === 'number'
                ? { x: data.x, y: data.y }
                : {});
        });
        on(Events.BOSS_SUMMON, () => {
            this.playSfx('sfx_boss_roar');
        });
        on(Events.BOSS_DEFEATED, () => {
            this.playSfx('sfx_vessel_break');
        });
        on(Events.DUNGEON_ROOM_CLEARED, () => {
            this.playSfx('sfx_door_membrane');
        });

        return () => {
            if (typeof events.off === 'function') {
                for (const { event, fn } of bound) {
                    events.off(event, fn);
                }
            }
            bound.length = 0;
        };
    }

    private bindAutoplayUnlock(): void {
        if (this.unlockListenersBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
            return;
        }
        this.unlockListenersBound = true;
        this.domUnlockHandler = () => {
            this.unlock();
        };
        try {
            window.addEventListener('pointerdown', this.domUnlockHandler, { passive: true });
            window.addEventListener('keydown', this.domUnlockHandler, { passive: true });
        } catch {
            // Safe fallback in restricted DOM environments
        }
    }

    private unbindAutoplayUnlock(): void {
        if (!this.unlockListenersBound || !this.domUnlockHandler) return;
        this.unlockListenersBound = false;
        try {
            if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
                window.removeEventListener('pointerdown', this.domUnlockHandler);
                window.removeEventListener('keydown', this.domUnlockHandler);
            }
        } catch {
            // Ignore cleanup errors
        }
        this.domUnlockHandler = undefined;
    }

    /**
     * Unlocks WebAudio and Phaser Sound Manager safely on first user gesture.
     */
    public unlock(): boolean {
        if (this.destroyed) return false;

        try {
            const phaserCtx = (this.activeScene as any)?.sound?.context as AudioContext | undefined;
            if (!this.audioContext) {
                this.audioContext = phaserCtx ?? this.audioContextFactory();
            }

            if (this.audioContext) {
                if (this.audioContext.state === 'suspended' && typeof this.audioContext.resume === 'function') {
                    void Promise.resolve(this.audioContext.resume()).catch(() => {});
                }
                this.ensureWebAudioGraph();
            }

            const soundAny = (this.activeScene as any)?.sound;
            if (soundAny && typeof soundAny.unlock === 'function') {
                soundAny.unlock();
            }

            this.unlocked = Boolean(this.audioContext || soundAny);
            if (this.unlocked) {
                this.unbindAutoplayUnlock();
                this.syncBusGains();
            }
            return this.unlocked;
        } catch {
            return false;
        }
    }

    private ensureWebAudioGraph(): void {
        const ctx = this.audioContext;
        if (!ctx || this.sfxGainNode) return;

        try {
            this.sfxGainNode = ctx.createGain();
            this.ambienceGainNode = ctx.createGain();
            this.sfxGainNode.connect(ctx.destination);
            this.ambienceGainNode.connect(ctx.destination);

            // Continuous filtered ruin wind buffer (allocated once, zero per-frame GC)
            if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
                const sampleRate = ctx.sampleRate || 22050;
                const length = Math.max(1, Math.floor(sampleRate * 3));
                const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
                const data = noiseBuffer.getChannelData(0);
                let lastOut = 0;
                for (let i = 0; i < length; i++) {
                    const white = Math.random() * 2 - 1;
                    lastOut = (lastOut + 0.03 * white) / 1.03;
                    data[i] = lastOut * 2.5;
                }
                // Crossfade edges for seamless loop
                const fadeSamples = Math.min(512, Math.floor(length / 8));
                for (let i = 0; i < fadeSamples; i++) {
                    const w = i / fadeSamples;
                    data[i] *= w;
                    data[length - 1 - i] *= w;
                }

                const windSource = ctx.createBufferSource();
                windSource.buffer = noiseBuffer;
                windSource.loop = true;

                const windFilter = ctx.createBiquadFilter();
                windFilter.type = 'lowpass';
                windFilter.frequency.value = 320;

                const windGain = ctx.createGain();
                windGain.gain.value = 0.14;

                windSource.connect(windFilter);
                windFilter.connect(windGain);
                windGain.connect(this.ambienceGainNode);
                windSource.start();

                this.windSource = windSource;
                this.windGain = windGain;
            }

            // Quiet detuned ruin sub-drone
            if (typeof ctx.createOscillator === 'function') {
                const mood = typeof this.currentMusicSlot === 'string' ? this.currentMusicSlot : 'overworld';
                const rootHz = DRONE_ROOT_HZ[mood];

                const droneFilter = ctx.createBiquadFilter();
                droneFilter.type = 'lowpass';
                droneFilter.frequency.value = 240;

                const droneGain = ctx.createGain();
                droneGain.gain.value = 0.07;

                const osc1 = ctx.createOscillator();
                osc1.type = 'triangle';
                osc1.frequency.value = rootHz;

                const osc2 = ctx.createOscillator();
                osc2.type = 'sine';
                osc2.frequency.value = rootHz * 1.498; // warm slightly-detuned fifth

                osc1.connect(droneFilter);
                osc2.connect(droneFilter);
                droneFilter.connect(droneGain);
                droneGain.connect(this.ambienceGainNode);

                osc1.start();
                osc2.start();

                this.droneOsc = osc1;
                this.droneSubOsc = osc2;
                this.droneFilter = droneFilter;
                this.droneLevelGain = droneGain;
            }

            this.syncBusGains();
        } catch {
            // Headless / stubbed AudioContext fallback
        }
    }

    public applySettings(settings: Partial<GameSettingsData>): void {
        if (typeof settings.masterVolume === 'number' && Number.isFinite(settings.masterVolume)) {
            this.masterVolume = clamp01(settings.masterVolume);
        }
        if (typeof settings.sfxVolume === 'number' && Number.isFinite(settings.sfxVolume)) {
            this.sfxVolume = clamp01(settings.sfxVolume);
        }
        if (typeof settings.ambienceVolume === 'number' && Number.isFinite(settings.ambienceVolume)) {
            this.ambienceVolume = clamp01(settings.ambienceVolume);
        }
        this.syncBusGains();
    }

    public getBusVolumes(): AudioBusVolumes {
        return {
            master: this.masterVolume,
            sfx: this.sfxVolume,
            ambience: this.ambienceVolume,
            effectiveSfx: Math.round(this.masterVolume * this.sfxVolume * 10000) / 10000,
            effectiveAmbience: Math.round(this.masterVolume * this.ambienceVolume * 10000) / 10000
        };
    }

    private syncBusGains(): void {
        const { effectiveSfx, effectiveAmbience } = this.getBusVolumes();
        const now = this.audioContext?.currentTime ?? 0;

        if (this.sfxGainNode?.gain) {
            if (typeof this.sfxGainNode.gain.setTargetAtTime === 'function') {
                this.sfxGainNode.gain.setTargetAtTime(effectiveSfx, now, 0.02);
            } else {
                this.sfxGainNode.gain.value = effectiveSfx;
            }
        }

        const hasCustomTrack = Boolean(this.activeCustomMusic);
        const proceduralGain = hasCustomTrack ? effectiveAmbience * 0.25 : effectiveAmbience;
        if (this.ambienceGainNode?.gain) {
            if (typeof this.ambienceGainNode.gain.setTargetAtTime === 'function') {
                this.ambienceGainNode.gain.setTargetAtTime(proceduralGain, now, 0.05);
            } else {
                this.ambienceGainNode.gain.value = proceduralGain;
            }
        }

        if (this.activeCustomMusic?.sound?.setVolume) {
            this.activeCustomMusic.sound.setVolume(this.activeCustomMusic.volume * effectiveAmbience);
        }
    }

    /**
     * Plays a sound effect through the SFX bus with optional distance attenuation and cooldown rate-limiting.
     */
    public playSfx(key: SfxKey | string, options: PlaySfxOptions = {}): boolean {
        if (this.destroyed || !key) return false;

        const nowMs = options.nowMs ?? this.nowProvider();
        const defaultCd = key === 'sfx_ui_move' ? GameConfig.audio.uiMoveCooldownMs : GameConfig.audio.sfxCooldownMs;
        const cooldownMs = options.cooldownMs ?? defaultCd;

        if (!options.bypassCooldown && cooldownMs > 0) {
            const last = this.lastPlayedMs.get(key);
            if (last !== undefined && nowMs - last < cooldownMs) {
                return false;
            }
        }

        // Spatial attenuation
        let attenuation = 1;
        if (typeof options.x === 'number' && typeof options.y === 'number') {
            let lx = options.listenerX;
            let ly = options.listenerY;
            if (lx === undefined || ly === undefined) {
                const listener = this.resolveActiveListenerPos();
                if (listener) {
                    lx = listener.x;
                    ly = listener.y;
                }
            }
            if (typeof lx === 'number' && typeof ly === 'number') {
                const dist = Math.hypot(options.x - lx, options.y - ly);
                attenuation = calculateDistanceAttenuation(dist, options.maxRange ?? GameConfig.audio.defaultMaxRangePx);
                if (attenuation <= 0) {
                    return false;
                }
            }
        }

        const { effectiveSfx } = this.getBusVolumes();
        const baseVol = options.volume !== undefined ? clamp01(options.volume) : 1;
        const finalVolume = clamp01(baseVol * attenuation * effectiveSfx);

        if (finalVolume <= 0.001) {
            return false;
        }

        this.lastPlayedMs.set(key, nowMs);

        // 1. Prefer Phaser decoded audio asset when available
        const sceneAny = this.activeScene as any;
        const hasPhaserSound = Boolean(sceneAny?.sound && typeof sceneAny.sound.play === 'function');
        const hasCachedAudio = Boolean(sceneAny?.cache?.audio?.exists?.(key));

        if (hasPhaserSound && hasCachedAudio) {
            try {
                sceneAny.sound.play(key, {
                    volume: finalVolume,
                    rate: options.rate ?? 1,
                    detune: options.detune ?? 0
                });
                return true;
            } catch {
                // Fall back to WebAudio DSP synthesis below
            }
        }

        // 2. Headless / non-decoded WebAudio DSP fallback
        if (this.audioContext && this.sfxGainNode) {
            this.playWebAudioSfxFallback(key, baseVol * attenuation, options.rate ?? 1);
            return true;
        }

        return false;
    }

    private resolveActiveListenerPos(): { x: number; y: number } | null {
        const sceneAny = this.activeScene as any;
        if (!sceneAny) return null;
        if (sceneAny.player && typeof sceneAny.player.x === 'number' && typeof sceneAny.player.y === 'number') {
            return { x: sceneAny.player.x, y: sceneAny.player.y };
        }
        const cam = sceneAny.cameras?.main;
        if (cam && typeof cam.scrollX === 'number' && typeof cam.scrollY === 'number') {
            return {
                x: cam.scrollX + (cam.width ?? 1280) * 0.5,
                y: cam.scrollY + (cam.height ?? 720) * 0.5
            };
        }
        return null;
    }

    private playWebAudioSfxFallback(key: string, localGain: number, rate: number): void {
        const ctx = this.audioContext;
        if (!ctx || !this.sfxGainNode) return;
        try {
            const spec = FALLBACK_DSP_TONES[key] ?? { freq: 320, endFreq: 180, dur: 0.12, type: 'sine' as OscillatorType, lpf: 1200 };
            const t0 = ctx.currentTime;
            const dur = Math.max(0.03, spec.dur / Math.max(0.5, rate));

            const osc = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const env = ctx.createGain();

            osc.type = spec.type;
            osc.frequency.setValueAtTime(spec.freq * rate, t0);
            osc.frequency.exponentialRampToValueAtTime(Math.max(25, spec.endFreq * rate), t0 + dur);

            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(spec.lpf, t0);

            env.gain.setValueAtTime(0.0001, t0);
            env.gain.linearRampToValueAtTime(clamp01(localGain * 0.45), t0 + 0.006);
            env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

            osc.connect(filter);
            filter.connect(env);
            env.connect(this.sfxGainNode);

            osc.start(t0);
            osc.stop(t0 + dur + 0.01);

            // Harmonic second voice for rich V3-M2.3 procedural DSP cues (Forge, Relic, Quest, Barricade)
            if (key === 'sfx_forge' || key === 'sfx_relic' || key === 'sfx_quest_complete' || key === 'sfx_barricade_break') {
                const osc2 = ctx.createOscillator();
                const env2 = ctx.createGain();
                const delay = key === 'sfx_forge' ? 0.08 : key === 'sfx_quest_complete' ? 0.11 : 0.04;
                const f2Start = key === 'sfx_barricade_break' ? 680 : spec.freq * 1.5;
                const f2End = key === 'sfx_barricade_break' ? 190 : spec.endFreq * 1.5;
                const d2 = key === 'sfx_barricade_break' ? 0.14 : dur * 0.9;

                osc2.type = key === 'sfx_barricade_break' ? 'triangle' : 'sine';
                osc2.frequency.setValueAtTime(f2Start * rate, t0 + delay);
                osc2.frequency.exponentialRampToValueAtTime(Math.max(40, f2End * rate), t0 + delay + d2);

                env2.gain.setValueAtTime(0.0001, t0 + delay);
                env2.gain.linearRampToValueAtTime(clamp01(localGain * 0.32), t0 + delay + 0.012);
                env2.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + d2);

                const filter2 = ctx.createBiquadFilter();
                filter2.type = 'lowpass';
                filter2.frequency.setValueAtTime(spec.lpf, t0 + delay);

                osc2.connect(filter2);
                filter2.connect(env2);
                env2.connect(this.sfxGainNode);
                osc2.start(t0 + delay);
                osc2.stop(t0 + delay + d2 + 0.01);
            }
        } catch {
            // Safe no-op in mocked environments
        }
    }

    // ─── Deep-Pulse (60 bpm), Reactive Combat Intensity & Procedural Ambience ───

    public setCombatIntensity(intensity01: number): void {
        const next = clamp01(intensity01);
        this.combatIntensity01 = next;

        const ctx = this.audioContext;
        if (!ctx) return;
        const now = ctx.currentTime ?? 0;
        const targetCutoff = 280 + next * 340; // 280 Hz calm exploration -> 620 Hz active combat
        const targetDroneGain = 0.07 + next * 0.045;
        try {
            this.droneFilter?.frequency?.setTargetAtTime?.(targetCutoff, now, 0.35);
            this.droneLevelGain?.gain?.setTargetAtTime?.(targetDroneGain, now, 0.35);
        } catch {
            // Headless-safe no-op
        }
    }

    public getCombatIntensity(): number {
        return this.combatIntensity01;
    }

    public setDeepPulseProximity(proximity01: number): void {
        this.deepPulseProximity01 = clamp01(proximity01);
    }

    public getDeepPulseProximity(): number {
        return this.deepPulseProximity01;
    }

    /**
     * Effective Deep-Pulse gain scaled by ambience bus and proximity threshold.
     */
    public getDeepPulseGain(): number {
        if (this.deepPulseProximity01 <= GameConfig.audio.deepPulseZeroThreshold) {
            return 0;
        }
        const { effectiveAmbience } = this.getBusVolumes();
        const shaped = Math.pow(this.deepPulseProximity01, 1.25);
        return Math.round(shaped * effectiveAmbience * 10000) / 10000;
    }

    public getDeepPulseBeatCount(): number {
        return this.deepPulseBeatCount;
    }

    /**
     * Swaps procedural mood preset or external CC0 audio track slot (D24).
     */
    public setMusicSlot(slot: MusicSlot): void {
        if (this.destroyed) return;
        this.currentMusicSlot = slot;

        // Stop previous custom track if switching away
        if (this.activeCustomMusic) {
            try {
                this.activeCustomMusic.sound?.stop?.();
                this.activeCustomMusic.sound?.destroy?.();
            } catch {
                // Ignore cleanup failure
            }
            this.activeCustomMusic = null;
        }

        if (typeof slot === 'string') {
            const rootHz = DRONE_ROOT_HZ[slot];
            const now = this.audioContext?.currentTime ?? 0;
            if (this.droneOsc?.frequency) {
                this.droneOsc.frequency.setTargetAtTime?.(rootHz, now, 0.25);
            }
            if (this.droneSubOsc?.frequency) {
                this.droneSubOsc.frequency.setTargetAtTime?.(rootHz * 1.498, now, 0.25);
            }
            this.syncBusGains();
            return;
        }

        const sceneAny = this.activeScene as any;
        const { effectiveAmbience } = this.getBusVolumes();
        const trackVol = clamp01(slot.volume ?? 0.7);
        if (sceneAny?.sound && typeof sceneAny.sound.add === 'function' && sceneAny?.cache?.audio?.exists?.(slot.key)) {
            try {
                const track = sceneAny.sound.add(slot.key, {
                    loop: slot.loop ?? true,
                    volume: trackVol * effectiveAmbience
                });
                track.play?.();
                this.activeCustomMusic = { key: slot.key, sound: track, volume: trackVol };
            } catch {
                this.activeCustomMusic = null;
            }
        }
        this.syncBusGains();
    }

    public getMusicSlot(): MusicSlot {
        return this.currentMusicSlot;
    }

    /**
     * Per-frame atmosphere tick:
     * - Drives 60 bpm (1000ms) Deep-Pulse heartbeat when proximity > threshold
     * - Schedules sparse HLD-style minor/suspended synth motifs at throttled intervals
     */
    public update(timeMs: number, deltaMs: number = 16.67): void {
        if (this.destroyed) return;
        const safeDelta = Number.isFinite(deltaMs) && deltaMs > 0 ? Math.min(deltaMs, 1000) : 0;

        // 1. 60 bpm Deep-Pulse (1000 ms interval)
        const pulseGain = this.getDeepPulseGain();
        if (pulseGain > 0.005) {
            this.deepPulseAccumulatorMs += safeDelta;
            if (this.deepPulseAccumulatorMs >= GameConfig.audio.deepPulseIntervalMs) {
                this.deepPulseAccumulatorMs %= GameConfig.audio.deepPulseIntervalMs;
                this.triggerDeepPulseBeat(pulseGain);
            }
        } else {
            this.deepPulseAccumulatorMs = 0;
        }

        // 2. Sparse procedural minor/suspended synth motifs (cadence tightens smoothly during combat!)
        const { effectiveAmbience } = this.getBusVolumes();
        if (effectiveAmbience > 0.01 && typeof this.currentMusicSlot === 'string') {
            const combatSpeedMul = 1 - this.combatIntensity01 * 0.45;
            const minInt = Math.round(GameConfig.audio.ambienceMotifMinIntervalMs * combatSpeedMul);
            const maxInt = Math.round(GameConfig.audio.ambienceMotifMaxIntervalMs * combatSpeedMul);
            if (this.nextMotifAtMs === 0) {
                this.nextMotifAtMs = timeMs + minInt;
            } else if (timeMs >= this.nextMotifAtMs) {
                this.triggerAmbientMotif(effectiveAmbience, this.currentMusicSlot);
                const span = Math.max(250, maxInt - minInt);
                this.nextMotifAtMs = timeMs + minInt + Math.random() * span;
            }
        }
    }

    public triggerDeepPulseBeat(gainOverride?: number): void {
        const gain = gainOverride ?? this.getDeepPulseGain();
        if (gain <= 0.005) return;

        this.deepPulseBeatCount++;
        const ctx = this.audioContext;
        if (!ctx || !this.ambienceGainNode) return;

        try {
            const t0 = ctx.currentTime;
            // Lub-dub sub heartbeat (48 Hz -> 34 Hz)
            const scheduleThump = (offsetSec: number, peakGain: number, startHz: number) => {
                const osc = ctx.createOscillator();
                const filter = ctx.createBiquadFilter();
                const env = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(startHz, t0 + offsetSec);
                osc.frequency.exponentialRampToValueAtTime(32, t0 + offsetSec + 0.16);

                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(125, t0 + offsetSec);

                env.gain.setValueAtTime(0.0001, t0 + offsetSec);
                env.gain.linearRampToValueAtTime(clamp01(peakGain), t0 + offsetSec + 0.018);
                env.gain.exponentialRampToValueAtTime(0.0001, t0 + offsetSec + 0.22);

                osc.connect(filter);
                filter.connect(env);
                env.connect(this.ambienceGainNode!);

                osc.start(t0 + offsetSec);
                osc.stop(t0 + offsetSec + 0.24);
            };

            const shapedGain = clamp01(gain * 0.55);
            scheduleThump(0, shapedGain, 48);
            scheduleThump(0.22, shapedGain * 0.62, 42);
        } catch {
            // Headless-safe no-op
        }
    }

    private triggerAmbientMotif(effectiveAmbience: number, mood: ProceduralMusicMood): void {
        const ctx = this.audioContext;
        if (!ctx || !this.ambienceGainNode) return;

        try {
            const scale = MOTIF_FREQUENCIES[mood];
            const idxA = this.motifStepIndex % scale.length;
            const idxB = (this.motifStepIndex + 2) % scale.length;
            this.motifStepIndex++;

            const notes = [scale[idxA], scale[idxB]];
            const t0 = ctx.currentTime;
            const noteGap = this.combatIntensity01 >= 0.45 ? 0.36 : 0.55;
            const filterHz = mood === 'sanctuary' ? 1150 : 920 + this.combatIntensity01 * 480;

            notes.forEach((freq, i) => {
                const start = t0 + i * noteGap;
                const osc = ctx.createOscillator();
                const filter = ctx.createBiquadFilter();
                const env = ctx.createGain();

                osc.type = i === 0 ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(freq, start);

                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(filterHz, start);

                env.gain.setValueAtTime(0.0001, start);
                env.gain.linearRampToValueAtTime(clamp01(effectiveAmbience * (0.08 + this.combatIntensity01 * 0.03)), start + 0.08);
                env.gain.exponentialRampToValueAtTime(0.0001, start + 1.85);

                osc.connect(filter);
                filter.connect(env);
                env.connect(this.ambienceGainNode!);

                osc.start(start);
                osc.stop(start + 1.9);
            });

            // Subtle combat low-octave pulse when actively engaged with threats (>= 0.45 intensity)
            if (this.combatIntensity01 >= 0.45 && mood !== 'sanctuary') {
                const pulseOsc = ctx.createOscillator();
                const pulseEnv = ctx.createGain();
                const pulseHz = (DRONE_ROOT_HZ[mood] ?? 73.42) * 2;
                pulseOsc.type = 'triangle';
                pulseOsc.frequency.setValueAtTime(pulseHz, t0);
                pulseEnv.gain.setValueAtTime(0.0001, t0);
                pulseEnv.gain.linearRampToValueAtTime(clamp01(effectiveAmbience * 0.055 * this.combatIntensity01), t0 + 0.04);
                pulseEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.52);
                pulseOsc.connect(pulseEnv);
                pulseEnv.connect(this.ambienceGainNode!);
                pulseOsc.start(t0);
                pulseOsc.stop(t0 + 0.55);
            }
        } catch {
            // Headless-safe no-op
        }
    }

    public isUnlocked(): boolean {
        return this.unlocked;
    }

    public isDestroyed(): boolean {
        return this.destroyed;
    }

    public destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;

        if (this.settingsChangedHandler && this.game?.events && typeof this.game.events.off === 'function') {
            this.game.events.off(Events.SETTINGS_CHANGED, this.settingsChangedHandler);
        }
        if (this.game?.events && typeof this.game.events.off === 'function') {
            for (const { event, fn } of this.gameAudioHandlers) {
                this.game.events.off(event, fn);
            }
        }
        this.gameAudioHandlers = [];
        this.settingsChangedHandler = undefined;
        this.unbindAutoplayUnlock();

        if (this.activeCustomMusic) {
            try {
                this.activeCustomMusic.sound?.stop?.();
                this.activeCustomMusic.sound?.destroy?.();
            } catch {
                // Ignore
            }
            this.activeCustomMusic = null;
        }

        try {
            this.windSource?.stop?.();
            this.windSource?.disconnect?.();
            this.droneOsc?.stop?.();
            this.droneOsc?.disconnect?.();
            this.droneSubOsc?.stop?.();
            this.droneSubOsc?.disconnect?.();
            this.droneFilter?.disconnect?.();
            this.droneLevelGain?.disconnect?.();
            this.windGain?.disconnect?.();
            this.sfxGainNode?.disconnect?.();
            this.ambienceGainNode?.disconnect?.();
        } catch {
            // Ignore WebAudio node teardown errors
        }

        this.windSource = null;
        this.droneOsc = null;
        this.droneSubOsc = null;
        this.droneFilter = null;
        this.droneLevelGain = null;
        this.windGain = null;
        this.sfxGainNode = null;
        this.ambienceGainNode = null;

        this.attachedScenes.clear();
        this.activeScene = null;
        this.lastPlayedMs.clear();
        this.deepPulseProximity01 = 0;
        this.combatIntensity01 = 0;
        this.deepPulseAccumulatorMs = 0;
    }
}
