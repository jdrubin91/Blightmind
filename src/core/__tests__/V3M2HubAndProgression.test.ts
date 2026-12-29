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
import { migrateV3Save, SaveManagerV3 } from '../../state/SaveManagerV3';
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

    it('computes Workbench upgrade scaling, 4 Relics, and applies them directly onto PlayerStateMachine', () => {
        expect(V3_RELICS.map((r) => r.id)).toEqual(['static_dash', 'thread_siphon', 'split_shaft', 'sparky_overclock']);
        expect(V3_BESTIARY_ENTRIES.length).toBe(3);
        expect(V3_CODEX_ENTRIES.length).toBe(4);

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
                courtyard_cleared: true
            },
            ['thread_siphon']
        );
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
});
