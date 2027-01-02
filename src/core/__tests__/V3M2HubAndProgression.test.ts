import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AWAKENING_APPROACH_ZONE } from '../../world/zones/awakening_approach';
import { HOLLOW_HAVEN_ZONE } from '../../world/zones/hollow_haven';
import { HOLLOW_COURTYARD_ZONE } from '../../world/zones/hollow_courtyard';
import { getZoneById } from '../../world/ZoneRegistry';
import { buildCollisionGrid, isSolidAtTile } from '../../world/CollisionUtil';
import { V3_TILE } from '../../world/ZoneTypes';
import {
    canPurchaseUpgrade,
    computeActiveObjective,
    computeDerivedPlayerStats,
    evaluateQuestChapters,
    getNextUpgradeCost,
    V3_BESTIARY_ENTRIES,
    V3_CODEX_ENTRIES,
    V3_RELICS
} from '../../config/V3Data';
import { V3_BOOT_ASSET_KEYS } from '../../config/AssetManifest';
import { PlayerStateMachine } from '../../combat/PlayerStateMachine';
import { createDefaultV3Save, migrateV3Save, SaveManagerV3 } from '../../state/SaveManagerV3';
import { AudioSystem } from '../../systems/AudioSystem';
import { formatVoyagePlayTime, formatZoneDisplayName, TitleScene } from '../../scenes/TitleScene';
import { GameConfig } from '../../config/GameConfig';

describe('V3-M2 Cold Open, Hollow Haven Sanctuary Hub, Relics & Workbench Progression', () => {
    let store: Record<string, string>;

    beforeEach(() => {
        store = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => (k in store ? store[k] : null)),
            setItem: vi.fn((k: string, v: string) => { store[k] = v; }),
            removeItem: vi.fn((k: string) => { delete store[k]; }),
            clear: vi.fn(() => { for (const k of Object.keys(store)) delete store[k]; })
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('validates Awakening Approach (28x18) & Hollow Haven Sanctuary (30x22) layouts, walkability, and ZoneRegistry', () => {
        expect(getZoneById('awakening_approach').id).toBe('awakening_approach');
        expect(getZoneById('hollow_haven').id).toBe('hollow_haven');
        expect(getZoneById('hollow_courtyard').id).toBe('hollow_courtyard');
        expect(getZoneById('unknown_zone').id).toBe(HOLLOW_COURTYARD_ZONE.id);

        // Awakening Approach checks
        const app = AWAKENING_APPROACH_ZONE;
        expect(app.widthTiles).toBe(28);
        expect(app.heightTiles).toBe(18);
        expect(app.sparkyStartsDormant).toBe(true);
        const appGrid = buildCollisionGrid(app);
        expect(isSolidAtTile(appGrid, app.spawnTile.col, app.spawnTile.row)).toBe(false);
        expect(app.destructibles.some((d) => d.kind === 'barricade' && d.blocksPassage)).toBe(true);
        expect(app.interactables.some((i) => i.kind === 'sparky_cradle')).toBe(true);
        expect(app.interactables.some((i) => i.kind === 'zone_portal' && i.targetZoneId === 'hollow_haven')).toBe(true);
        for (const e of app.enemies) {
            expect(isSolidAtTile(appGrid, e.col, e.row), `Enemy ${e.id} inside wall`).toBe(false);
        }
        for (const d of app.destructibles) {
            expect(isSolidAtTile(appGrid, d.col, d.row), `Destructible ${d.id} inside wall`).toBe(false);
        }
        for (const inter of app.interactables) {
            expect(isSolidAtTile(appGrid, inter.col, inter.row), `Interactable ${inter.id} inside wall`).toBe(false);
        }

        // Hollow Haven Sanctuary checks
        const haven = HOLLOW_HAVEN_ZONE;
        expect(haven.widthTiles).toBe(30);
        expect(haven.heightTiles).toBe(22);
        expect(haven.safeZone).toBe(true);
        expect(haven.enemies.length).toBe(0);
        const havenGrid = buildCollisionGrid(haven);
        expect(isSolidAtTile(havenGrid, haven.spawnTile.col, haven.spawnTile.row)).toBe(false);
        expect(haven.decals[11][15]).toBe(V3_TILE.SANCTUARY_MOSAIC);
        for (const kind of ['heart_stone', 'workbench', 'loom_altar', 'npc_archivist', 'npc_loom_keeper', 'relic_chest', 'zone_portal'] as const) {
            expect(haven.interactables.some((i) => i.kind === kind), `Hollow Haven missing ${kind}`).toBe(true);
        }
        for (const inter of haven.interactables) {
            expect(isSolidAtTile(havenGrid, inter.col, inter.row), `Haven interactable ${inter.id} inside wall`).toBe(false);
        }
    });

    it('computes Workbench upgrade scaling, 8 Relics, and applies them directly onto PlayerStateMachine', () => {
        expect(V3_RELICS.map((r) => r.id)).toEqual([
            'static_dash',
            'thread_siphon',
            'split_shaft',
            'sparky_overclock',
            'conduit_arc_coil',
            'conductor_resonator',
            'stitch_stride',
            'signal_breaker'
        ]);
        expect(V3_BESTIARY_ENTRIES.length).toBe(6);
        expect(V3_CODEX_ENTRIES.length).toBe(7);

        const baseUpgrades = { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 };
        expect(getNextUpgradeCost('bowLevel', 0)).toBe(30);
        expect(getNextUpgradeCost('bowLevel', 3)).toBeNull();
        expect(canPurchaseUpgrade(29, baseUpgrades, 'bowLevel')).toBe(false);
        expect(canPurchaseUpgrade(30, baseUpgrades, 'bowLevel')).toBe(true);

        const upgraded = { bowLevel: 2, spoolLevel: 2, cloakLevel: 2 };
        const derived = computeDerivedPlayerStats(upgraded, ['static_dash', 'sparky_overclock']);
        expect(derived.maxHp).toBe(140);
        expect(derived.maxSpoolCharges).toBe(5);
        expect(derived.maxDashCharges).toBe(3);
        expect(derived.bowDamageMultiplier).toBeCloseTo(1.3, 4);
        expect(derived.sparkyCooldownMs).toBe(3250);
        expect(derived.sparkyRadiusPx).toBe(GameConfig.v3.sparky.arcPulseRadiusPx + 30);
        expect(derived.hasStaticDash).toBe(true);
        expect(derived.hasSparkyOverclock).toBe(true);
        expect(derived.hasSplitShaft).toBe(false);

        // Apply directly onto PlayerStateMachine and verify scaled bow arrow damage & Sparky cooldown
        const fsm = new PlayerStateMachine();
        fsm.applyMetaStats(derived);
        expect(fsm.maxHp).toBe(140);
        expect(fsm.maxSpoolCharges).toBe(5);
        expect(fsm.maxDashCharges).toBe(3);

        fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: true,
            bowReleased: false,
            dashPressed: false,
            healPressed: false,
            sparkyPressed: false,
            deltaMs: 16,
            nowMs: 1000
        });
        const shotOut = fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: false,
            bowReleased: true,
            dashPressed: false,
            healPressed: false,
            sparkyPressed: false,
            deltaMs: 40,
            nowMs: 1040
        });
        // Snap white_root base 16 * 1.3 = 21
        expect(shotOut.emittedArrow?.damage).toBe(Math.round(GameConfig.v3.bow.whiteRoot.snapDamage * 1.3));
        expect(fsm.consumeSparkyAutoPulse()).toBe(true);
        expect(fsm.getSparkyCooldownRemainingMs()).toBe(3250);
    });

    it('tracks Quest Chapters, active objectives, V3-ART-08 boot keys, and backwards-compatible M2 save migration', () => {
        // V3-ART-08 keys are all included in lean V3 boot manifest
        for (const key of [
            'v3_tiles_avenue_extruded',
            'v3_archivist_npc',
            'v3_loom_keeper_npc',
            'v3_hub_portraits',
            'v3_hub_stations'
        ]) {
            expect(V3_BOOT_ASSET_KEYS.has(key), `Missing V3-ART-08 boot key ${key}`).toBe(true);
        }

        // Quest progression & active objective whisper
        expect(computeActiveObjective('awakening_approach', {}, [])).toContain('Barricade');
        expect(computeActiveObjective('awakening_approach', { approach_barricade_broken: true }, [])).toContain('Sparky');
        expect(computeActiveObjective('hollow_haven', {}, [])).toContain('Heart-Stone');
        expect(computeActiveObjective('hollow_haven', { haven_heartstone_attuned: true, met_loom_keeper: true }, [])).toContain('Hollow Courtyard');

        const chapters = evaluateQuestChapters(
            {
                approach_barricade_broken: true,
                sparky_awakened: true,
                reached_hollow_haven: true,
                haven_heartstone_attuned: true,
                met_archivist: true,
                met_loom_keeper: true,
                cloister_gate_open: true,
                courtyard_cleared: true,
                entered_overgrown_avenue: true,
                avenue_beacon_lit: true,
                avenue_shortcut_open: true,
                subway_sump_discovered: true,
                entered_subway_sump: true,
                sump_bridge_active: true,
                subway_beacon_lit: true,
                boss_sunken_conductor_defeated: true,
                artery_1_severed: true,
                returned_blooming_haven: true,
                entered_sunken_railyard: true,
                railyard_bridge_active: true,
                railyard_beacon_lit: true,
                railyard_shortcut_open: true,
                railyard_vault_barrier_open: true
            },
            ['thread_siphon', 'conduit_arc_coil', 'stitch_stride']
        );
        expect(chapters.length).toBe(6);
        expect(chapters.every((c) => c.completed)).toBe(true);

        // Fresh New Voyage starts in Awakening Approach Cold Open
        const newSave = SaveManagerV3.resetSlotForNewVoyage(0);
        expect(newSave.zoneId).toBe('awakening_approach');
        expect(newSave.flags.sparky_awakened).toBe(false);
        expect(newSave.upgrades).toEqual({ bowLevel: 0, spoolLevel: 0, cloakLevel: 0 });
        expect(newSave.unlockedCodex).toContain('unravelling');

        // Legacy M1 save lacking M2 fields migrates cleanly and auto-equips owned relics (capped at 2)
        const legacy = migrateV3Save(
            {
                zoneId: 'hollow_courtyard',
                relics: ['thread_siphon', 'static_dash', 'split_shaft'],
                threads: 75
            },
            1
        );
        expect(legacy.zoneId).toBe('hollow_courtyard');
        expect(legacy.equippedRelics).toEqual(['thread_siphon', 'static_dash']);
        expect(legacy.upgrades).toEqual({ bowLevel: 0, spoolLevel: 0, cloakLevel: 0 });
        expect(legacy.discoveredEnemies).toEqual([]);
        expect(legacy.unlockedCodex).toEqual(['unravelling']);
    });

    it('V3-M2.3: supports sanctuary music mood, reactive combatIntensity01, and Forge/Relic/Quest/Barricade DSP cues', () => {
        const createdOscs: any[] = [];
        const mockParam = () => ({
            value: 0,
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
            setTargetAtTime: vi.fn()
        });
        const mockCtx: any = {
            state: 'running',
            currentTime: 1.0,
            sampleRate: 22050,
            destination: {},
            resume: vi.fn(),
            createGain: vi.fn(() => ({ gain: mockParam(), connect: vi.fn(), disconnect: vi.fn() })),
            createBiquadFilter: vi.fn(() => ({ type: 'lowpass', frequency: mockParam(), connect: vi.fn(), disconnect: vi.fn() })),
            createOscillator: vi.fn(() => {
                const osc = { type: 'sine', frequency: mockParam(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
                createdOscs.push(osc);
                return osc;
            }),
            createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(256) })),
            createBufferSource: vi.fn(() => ({ buffer: null, loop: false, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }))
        };

        const audio = new AudioSystem({
            audioContextFactory: () => mockCtx,
            settings: { masterVolume: 1, sfxVolume: 1, ambienceVolume: 1 }
        });
        audio.unlock();

        audio.setMusicSlot('sanctuary');
        expect(audio.getMusicSlot()).toBe('sanctuary');

        audio.setCombatIntensity(0.85);
        expect(audio.getCombatIntensity()).toBeCloseTo(0.85, 3);
        audio.setCombatIntensity(5);
        expect(audio.getCombatIntensity()).toBe(1);
        audio.setCombatIntensity(-2);
        expect(audio.getCombatIntensity()).toBe(0);

        // Trigger procedural motif tick & verify all 4 new DSP SFX synthesize cleanly with zero .wav files
        audio.setCombatIntensity(0.75);
        audio.update(10000, 16);
        audio.update(30000, 16);

        const beforeOscs = createdOscs.length;
        expect(audio.playSfx('sfx_forge', { bypassCooldown: true })).toBe(true);
        expect(audio.playSfx('sfx_relic', { bypassCooldown: true })).toBe(true);
        expect(audio.playSfx('sfx_quest_complete', { bypassCooldown: true })).toBe(true);
        expect(audio.playSfx('sfx_barricade_break', { bypassCooldown: true })).toBe(true);
        // Each of the 4 cues spawns a primary + harmonic voice (8 oscillators total)
        expect(createdOscs.length - beforeOscs).toBe(8);

        audio.destroy();
    });

    it('V3-M2.3: TitleScene 3-Slot Save Select modal lists slots 1..3, switches active slot, and erases cleanly without touching others', () => {
        expect(formatVoyagePlayTime(125000)).toBe('02:05');
        expect(formatZoneDisplayName('hollow_haven')).toBe('Hollow Haven');
        expect(formatZoneDisplayName('awakening_approach')).toBe('Awakening Approach');

        // Populate Slot 1 (index 0) and Slot 3 (index 2), leaving Slot 2 (index 1) empty
        const slot0 = createDefaultV3Save(0, Date.now(), 'hollow_haven');
        slot0.threads = 95;
        slot0.relics = ['static_dash'];
        slot0.playTimeMs = 185000;
        SaveManagerV3.saveSlot(0, slot0);

        const slot2 = createDefaultV3Save(2, Date.now(), 'hollow_courtyard');
        slot2.threads = 42;
        slot2.playTimeMs = 65000;
        SaveManagerV3.saveSlot(2, slot2);

        const renderedTexts: string[] = [];
        const kbHandlers = new Map<string, Function>();
        const title = new TitleScene() as any;
        title.cameras = { main: { width: 1280, height: 720 } };
        title.registry = { get: vi.fn(() => undefined), set: vi.fn() };
        title.cache = { json: { get: vi.fn(() => null) } };
        title.scene = { start: vi.fn(), launch: vi.fn() };
        title.textures = { exists: vi.fn(() => false) };
        title.events = { on: vi.fn() };
        title.input = {
            keyboard: {
                on: vi.fn((ev: string, fn: Function) => kbHandlers.set(ev, fn)),
                off: vi.fn()
            }
        };
        title.add = {
            graphics: vi.fn(() => ({
                fillStyle: vi.fn().mockReturnThis(),
                fillRect: vi.fn().mockReturnThis(),
                fillRoundedRect: vi.fn().mockReturnThis(),
                lineStyle: vi.fn().mockReturnThis(),
                strokeRoundedRect: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            container: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            text: vi.fn((_x: number, _y: number, txt: string) => {
                renderedTexts.push(txt);
                const obj: any = {
                    text: txt,
                    setOrigin: vi.fn(),
                    setStroke: vi.fn(),
                    setDepth: vi.fn(),
                    setInteractive: vi.fn(),
                    setColor: vi.fn(),
                    setBackgroundColor: vi.fn(),
                    on: vi.fn(),
                    destroy: vi.fn()
                };
                for (const k of Object.keys(obj)) {
                    if (typeof obj[k] === 'function' && k !== 'destroy') obj[k].mockReturnValue(obj);
                }
                return obj;
            })
        };

        title.create();
        expect(renderedTexts).toContain('VOYAGE SLOTS [1 / 2 / 3]');

        title.showSaveSlotsModal();
        expect(title.isSaveSlotsModalOpen()).toBe(true);
        expect(renderedTexts.some((t) => t.includes('SLOT 1'))).toBe(true);
        expect(renderedTexts.some((t) => t.includes('SLOT 2'))).toBe(true);
        expect(renderedTexts.some((t) => t.includes('SLOT 3'))).toBe(true);
        expect(renderedTexts.some((t) => t.includes('Hollow Haven') && t.includes('03:05'))).toBe(true);
        expect(renderedTexts.some((t) => t.includes('EMPTY THREAD'))).toBe(true);

        // Erase slot 2 (SLOT 3) -> leaves slot 0 (SLOT 1) intact!
        title.eraseSaveSlot(2);
        expect(SaveManagerV3.hasSlot(2)).toBe(false);
        expect(SaveManagerV3.hasSlot(0)).toBe(true);

        // ESC closes save slots modal cleanly
        kbHandlers.get('keydown-ESC')?.();
        expect(title.isSaveSlotsModalOpen()).toBe(false);

        // Selecting Slot 1 starts PlayScene in slot 0 and persists active slot
        title.selectSaveSlot(0, false);
        expect(SaveManagerV3.getActiveSlot()).toBe(0);
        expect(title.scene.start).toHaveBeenCalledWith('PlayScene', { slotIndex: 0, isNewVoyage: false });
    });
});
