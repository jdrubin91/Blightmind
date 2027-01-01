import { GameConfig } from './GameConfig';
import { V3EnemyArchetype } from '../world/ZoneTypes';

export type V3RelicId =
    | 'static_dash'
    | 'thread_siphon'
    | 'split_shaft'
    | 'sparky_overclock'
    | 'conduit_arc_coil'
    | 'conductor_resonator';
export type V3UpgradeTrack = 'bowLevel' | 'spoolLevel' | 'cloakLevel';
export type V3StationMode = 'workbench' | 'altar' | 'journal' | 'bestiary';

export interface V3UpgradeState {
    bowLevel: number;
    spoolLevel: number;
    cloakLevel: number;
}

export interface V3RelicDefinition {
    id: V3RelicId;
    name: string;
    shortTag: string;
    description: string;
    hint: string;
    accentHex: string;
}

export interface V3UpgradeTrackDefinition {
    id: V3UpgradeTrack;
    name: string;
    maxLevel: number;
    costs: readonly number[];
    describeLevel: (level: number) => string;
    describeNext: (level: number) => string;
}

export interface V3BestiaryEntry {
    id: V3EnemyArchetype;
    name: string;
    classification: string;
    lore: string;
    tactics: string;
}

export interface V3CodexEntry {
    id: string;
    title: string;
    source: string;
    body: string;
}

export interface V3QuestChapterView {
    id: string;
    title: string;
    completed: boolean;
    steps: Array<{ label: string; done: boolean }>;
}

export interface V3DerivedPlayerStats {
    maxHp: number;
    bonusMaxHp: number;
    maxSpoolCharges: number;
    maxDashCharges: number;
    bowDamageMultiplier: number;
    postureDamageMul: number;
    sparkyCooldownMs: number;
    sparkyRadiusPx: number;
    shockBoltChainTargets: number;
    shockBoltChainDamage: number;
    shockBoltChainRadiusPx: number;
    hasStaticDash: boolean;
    hasThreadSiphon: boolean;
    hasSplitShaft: boolean;
    hasSparkyOverclock: boolean;
    hasArcCoil: boolean;
    hasConductorResonator: boolean;
}

export const V3_RELICS: readonly V3RelicDefinition[] = Object.freeze([
    {
        id: 'static_dash',
        name: 'Static Dash Coil',
        shortTag: 'STATIC DASH',
        description: 'Rolling discharges an Old Engineer shock-spark (12 dmg + brief stagger) at roll launch & recovery.',
        hint: 'Hidden inside the Hollow Haven Northeast Alcove chest.',
        accentHex: '#ffd166'
    },
    {
        id: 'thread_siphon',
        name: 'Thread Siphon',
        shortTag: 'THREAD SIPHON',
        description: 'Full-draw White-Root hits mend +6 Scarf HP and siphon +10 bonus Thread Energy.',
        hint: 'Guarded by the Ash-Brute in the Collapsed Cloister of Hollow Courtyard.',
        accentHex: '#9ef0e6'
    },
    {
        id: 'split_shaft',
        name: 'Split-Shaft Loom',
        shortTag: 'SPLIT-SHAFT',
        description: 'Every full-draw release weaves 2 flanking micro-needle shafts (45% dmg each, ±10° spread).',
        hint: 'Earned by clearing the Overgrown Plaza skirmish in Hollow Courtyard.',
        accentHex: '#5fe39b'
    },
    {
        id: 'sparky_overclock',
        name: 'Sparky Overclock Cell',
        shortTag: 'OVERCLOCK',
        description: 'Reduces Sparky Auto-Stun cooldown by 35% (5.0s → 3.25s) and widens Arc-Pulse radius by +30px.',
        hint: 'Entrusted by the Loom-Keeper Automaton inside Hollow Haven.',
        accentHex: '#f2d9a2'
    },
    {
        id: 'conduit_arc_coil',
        name: "Old Engineer's Arc Coil",
        shortTag: 'ARC COIL',
        description: 'Shock-Bolt arrows arc to +1 extra target (+16 bonus dmg), and Shock-Bolt / Sparky stun pulses gain +18% radius.',
        hint: 'Sealed inside the North-East Pump Relic Vault of the Subway Sump.',
        accentHex: '#7ef9ff'
    },
    {
        id: 'conductor_resonator',
        name: "Conductor's Brass Resonator",
        shortTag: 'RESONATOR',
        description: 'Grants +10 Max HP Vitality, full-draw arrows deal +22% Posture damage, and Mending Spool grants brief Ward & Stagger pulse.',
        hint: 'Claimed by defeating The Sunken Conductor in Platform Zero Vault.',
        accentHex: '#ff9f43'
    }
]);

export const V3_UPGRADE_TRACKS: readonly V3UpgradeTrackDefinition[] = Object.freeze([
    {
        id: 'bowLevel',
        name: 'White-Root Bow Tension',
        maxLevel: GameConfig.v3.upgrades.bowCosts.length,
        costs: GameConfig.v3.upgrades.bowCosts,
        describeLevel: (lv) => `+${Math.round(lv * GameConfig.v3.upgrades.bowDamageBonusPerLevel * 100)}% Bow Damage`,
        describeNext: (lv) => `Next: +${Math.round((lv + 1) * GameConfig.v3.upgrades.bowDamageBonusPerLevel * 100)}% Bow Damage`
    },
    {
        id: 'spoolLevel',
        name: 'Mending Spool Bandolier',
        maxLevel: GameConfig.v3.upgrades.spoolCosts.length,
        costs: GameConfig.v3.upgrades.spoolCosts,
        describeLevel: (lv) => `${GameConfig.v3.healSpool.maxCharges + lv * GameConfig.v3.upgrades.spoolBonusPerLevel} Max Spools`,
        describeNext: (lv) => `Next: ${GameConfig.v3.healSpool.maxCharges + (lv + 1) * GameConfig.v3.upgrades.spoolBonusPerLevel} Max Spools`
    },
    {
        id: 'cloakLevel',
        name: 'Woven Crimson Cloak',
        maxLevel: GameConfig.v3.upgrades.cloakCosts.length,
        costs: GameConfig.v3.upgrades.cloakCosts,
        describeLevel: (lv) =>
            `${GameConfig.v3.player.maxHealth + lv * GameConfig.v3.upgrades.cloakHpBonusPerLevel} Max HP` +
            (lv >= 2 ? ' · 3 Roll Pips' : ' · 2 Roll Pips'),
        describeNext: (lv) =>
            lv === 0
                ? `Next: ${GameConfig.v3.player.maxHealth + GameConfig.v3.upgrades.cloakHpBonusPerLevel} Max HP`
                : `Next: ${GameConfig.v3.player.maxHealth + 2 * GameConfig.v3.upgrades.cloakHpBonusPerLevel} Max HP + 1 Roll Pip`
    }
]);

export const V3_BESTIARY_ENTRIES: readonly V3BestiaryEntry[] = Object.freeze([
    {
        id: 'soot_lunger',
        name: 'Soot-Lunger',
        classification: 'Echo-Mind Striker',
        lore: 'Ash-knitted silhouettes left behind by The Unravelling. They hunt in coordinated flanking pairs, never crowding a single lane.',
        tactics: 'Watch for the amber crouch & danger lane (450ms). Roll sideways for a Perfect Roll (+20E), or let Sparky interrupt their lunge.'
    },
    {
        id: 'spore_lobber',
        name: 'Spore-Lobber',
        classification: 'Blight Mortar',
        lore: 'Swollen spore-carriers rooted to the Blight Arteries. They arc volatile ash pods over rusted car cover to flush Weavers out.',
        tactics: 'Step out of the pulsing amber target ring before impact, then punish their recovery with a piercing full-draw White-Root shot.'
    },
    {
        id: 'ash_brute',
        name: 'Ash-Brute',
        classification: 'Signal-Alpha Enforcer',
        lore: 'Dense husks fused with rusted Old Engineer rebar. They guard vital thresholds and shatter stone with seismic ground slams.',
        tactics: 'Full-draw White-Root arrows and Shock-Bolts break its posture, opening a 1.25× stagger window. Roll clear of the crimson shockwave.'
    },
    {
        id: 'sunken_conductor',
        name: 'The Sunken Conductor',
        classification: 'Artery #1 Strain Heart',
        lore: 'An overgrown Old Engineer transit sentinel assimilated into Blight Artery #1. Its brass rail-cleaver and violet core regulate the Echo-Mind beneath Overgrown Avenue.',
        tactics: 'Roll sideways through its Rail-Cleave lane and out of the Conduit Shockwave ring. Break its 120 Posture with full-draw shots for a 1.5× Core Exposed window.'
    }
]);

export const V3_CODEX_ENTRIES: readonly V3CodexEntry[] = Object.freeze([
    {
        id: 'unravelling',
        title: 'The Unravelling',
        source: 'Archivist-Unit 04 · Fragment 01',
        body: 'The cities did not fall to fire. They dissolved into ash and grey silence as the Loom fractured, leaving concrete avenues entangled in Blight Arteries.'
    },
    {
        id: 'heart_stone',
        title: 'The Heart-Stone',
        source: 'Hollow Haven Core Log',
        body: 'An Old Engineer resonance anchor woven with living White-Root. So long as a Weaver attunes its pulse, Hollow Haven stays sheltered from the Echo-Mind.'
    },
    {
        id: 'old_engineers',
        title: 'The Old Engineers',
        source: 'Relay #04 Archive',
        body: 'Builders of the brass terminals, Sparky automatons, and Loom-Altars. Their salvaged coils still channel Thread Energy through Weaver arrows.'
    },
    {
        id: 'echo_mind',
        title: 'The Echo-Mind',
        source: 'Archivist-Unit 04 · Warning',
        body: 'The collective memory of the Blight. Every Soot-Walker and Strain Heart shares its steady rhythm—yet severed nodes stay dark once purified.'
    },
    {
        id: 'subway_sump_warning',
        title: 'Artery #1: The Subway Sump',
        source: 'Overgrown Avenue Concourse Log',
        body: 'Beneath the sunken metro stairs, a Blight Artery feeds the entire boulevard. Ignite the Heart-Beacon above before descending into its flooded tunnels.'
    },
    {
        id: 'artery_1_severed',
        title: 'Artery #1 Severed',
        source: 'Hollow Haven Heart-Stone',
        body: 'With The Sunken Conductor silenced in Platform Zero Vault, White-Root blossoms reclaim Hollow Haven. Beyond lies the northern Sunken Rail Yard viaduct.'
    }
]);

export function getRelicById(id: string): V3RelicDefinition | undefined {
    return V3_RELICS.find((r) => r.id === id);
}

export function getUpgradeTrack(track: V3UpgradeTrack): V3UpgradeTrackDefinition {
    return V3_UPGRADE_TRACKS.find((t) => t.id === track) ?? V3_UPGRADE_TRACKS[0];
}

export function getNextUpgradeCost(track: V3UpgradeTrack, currentLevel: number): number | null {
    const def = getUpgradeTrack(track);
    const lv = Math.max(0, Math.floor(currentLevel));
    if (lv >= def.maxLevel) return null;
    return def.costs[lv] ?? null;
}

export function canPurchaseUpgrade(threads: number, upgrades: V3UpgradeState, track: V3UpgradeTrack): boolean {
    const cost = getNextUpgradeCost(track, upgrades[track]);
    return cost !== null && threads >= cost;
}

export function sanitizeUpgrades(raw?: Partial<V3UpgradeState> | null): V3UpgradeState {
    const clamp = (val: unknown, max: number): number => {
        if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
        return Math.max(0, Math.min(max, Math.floor(val)));
    };
    return {
        bowLevel: clamp(raw?.bowLevel, GameConfig.v3.upgrades.bowCosts.length),
        spoolLevel: clamp(raw?.spoolLevel, GameConfig.v3.upgrades.spoolCosts.length),
        cloakLevel: clamp(raw?.cloakLevel, GameConfig.v3.upgrades.cloakCosts.length)
    };
}

export function computeDerivedPlayerStats(
    upgrades: V3UpgradeState,
    equippedRelics: readonly string[]
): V3DerivedPlayerStats {
    const safe = sanitizeUpgrades(upgrades);
    const eq = new Set(equippedRelics);
    const hasSparkyOverclock = eq.has('sparky_overclock');
    const hasArcCoil = eq.has('conduit_arc_coil');
    const hasConductorResonator = eq.has('conductor_resonator');
    const bonusMaxHp = hasConductorResonator ? GameConfig.v3.relics.conductorResonatorBonusHp : 0;
    const postureDamageMul = hasConductorResonator ? GameConfig.v3.relics.conductorResonatorPostureMul : 1;
    const baseSparkyRadius =
        GameConfig.v3.sparky.arcPulseRadiusPx +
        (hasSparkyOverclock ? GameConfig.v3.relics.sparkyOverclockRadiusBonusPx : 0);
    return {
        maxHp: GameConfig.v3.player.maxHealth + safe.cloakLevel * GameConfig.v3.upgrades.cloakHpBonusPerLevel + bonusMaxHp,
        bonusMaxHp,
        maxSpoolCharges: GameConfig.v3.healSpool.maxCharges + safe.spoolLevel * GameConfig.v3.upgrades.spoolBonusPerLevel,
        maxDashCharges:
            GameConfig.v3.player.maxDashCharges +
            (safe.cloakLevel >= 2 ? GameConfig.v3.upgrades.cloakLv2BonusDashPip : 0),
        bowDamageMultiplier: 1 + safe.bowLevel * GameConfig.v3.upgrades.bowDamageBonusPerLevel,
        postureDamageMul,
        sparkyCooldownMs: Math.round(
            GameConfig.v3.sparky.arcPulseCooldownMs *
                (hasSparkyOverclock ? GameConfig.v3.relics.sparkyOverclockCooldownMul : 1)
        ),
        sparkyRadiusPx: Math.round(baseSparkyRadius * (hasArcCoil ? GameConfig.v3.relics.arcCoilRadiusMul : 1)),
        shockBoltChainTargets:
            GameConfig.v3.bow.shockBolt.chainMaxTargets +
            (hasArcCoil ? GameConfig.v3.relics.arcCoilBonusTargets : 0),
        shockBoltChainDamage:
            GameConfig.v3.bow.shockBolt.chainDamage +
            (hasArcCoil ? GameConfig.v3.relics.arcCoilBonusChainDamage : 0),
        shockBoltChainRadiusPx: Math.round(
            GameConfig.v3.bow.shockBolt.chainRadiusPx *
                (hasArcCoil ? GameConfig.v3.relics.arcCoilRadiusMul : 1)
        ),
        hasStaticDash: eq.has('static_dash'),
        hasThreadSiphon: eq.has('thread_siphon'),
        hasSplitShaft: eq.has('split_shaft'),
        hasSparkyOverclock,
        hasArcCoil,
        hasConductorResonator
    };
}

export function evaluateQuestChapters(
    flags: Readonly<Record<string, boolean>>,
    relics: readonly string[]
): V3QuestChapterView[] {
    const c1Steps = [
        { label: 'Shatter the Blight Vine Barricade with your Bow', done: Boolean(flags.approach_barricade_broken || flags.reached_hollow_haven) },
        { label: 'Reconnect Sparky at the Dormant Cradle', done: Boolean(flags.sparky_awakened) },
        { label: 'Pass through the Sanctuary Gate to Hollow Haven', done: Boolean(flags.reached_hollow_haven) }
    ];
    const c2Steps = [
        { label: 'Attune the Heart-Stone in Hollow Haven', done: Boolean(flags.haven_heartstone_attuned) },
        { label: 'Speak with Archivist-Unit 04 & Loom-Keeper', done: Boolean(flags.met_archivist && flags.met_loom_keeper) }
    ];
    const c3Steps = [
        { label: 'Pull the Cloister Lever to open the Shortcut Gate', done: Boolean(flags.cloister_gate_open) },
        { label: 'Recover the Thread Siphon Relic from the Cloister', done: relics.includes('thread_siphon') },
        { label: 'Unseal the North Avenue Archway', done: Boolean(flags.courtyard_cleared) }
    ];
    const c4Steps = [
        { label: 'Enter the Overgrown Avenue Boulevard', done: Boolean(flags.entered_overgrown_avenue) },
        { label: 'Ignite the Boulevard Heart-Beacon Outpost', done: Boolean(flags.avenue_beacon_lit) },
        { label: 'Unseal the Hollow Haven Shortcut Gate', done: Boolean(flags.avenue_shortcut_open) },
        { label: 'Locate the Subway Sump Descent', done: Boolean(flags.subway_sump_discovered) }
    ];
    const c5Steps = [
        { label: 'Descend into the Subway Sump below Overgrown Avenue', done: Boolean(flags.entered_subway_sump || flags.sump_bridge_active || flags.subway_beacon_lit || flags.artery_1_severed) },
        { label: 'Energize Capacitor Switches A & B and claim Arc Coil', done: Boolean(flags.sump_bridge_active && (flags.sump_north_bulkhead_open || relics.includes('conduit_arc_coil'))) },
        { label: 'Attune the Sump Heart-Beacon to breach Platform Zero Bulkhead', done: Boolean(flags.subway_beacon_lit || flags.artery_1_severed) },
        { label: 'Defeat Boss #1 (The Sunken Conductor) in Platform Zero Vault', done: Boolean(flags.boss_sunken_conductor_defeated || flags.artery_1_severed) },
        { label: 'Return to Blooming Hollow Haven Sanctuary', done: Boolean(flags.returned_blooming_haven) }
    ];

    return [
        {
            id: 'ch1_awaken',
            title: 'I. Awaken & Escape the Ruins',
            completed: c1Steps.every((s) => s.done),
            steps: c1Steps
        },
        {
            id: 'ch2_sanctuary',
            title: 'II. Sanctuary of the Heart-Stone',
            completed: c2Steps.every((s) => s.done),
            steps: c2Steps
        },
        {
            id: 'ch3_courtyard',
            title: 'III. Reclaim the Hollow Courtyard',
            completed: c3Steps.every((s) => s.done),
            steps: c3Steps
        },
        {
            id: 'ch4_avenue',
            title: 'IV. Zone 1 — Overgrown Avenue',
            completed: c4Steps.every((s) => s.done),
            steps: c4Steps
        },
        {
            id: 'ch5_subway_sump',
            title: 'V. Blight Artery #1 — The Subway Sump',
            completed: c5Steps.every((s) => s.done),
            steps: c5Steps
        }
    ];
}

export function computeActiveObjective(
    zoneId: string,
    flags: Readonly<Record<string, boolean>>,
    relics: readonly string[]
): string {
    if (zoneId === 'awakening_approach') {
        if (!flags.approach_barricade_broken) {
            return 'Drag to Shoot → Shatter the Blight Barricade';
        }
        if (!flags.sparky_awakened) {
            return 'Awaken Sparky at the Dormant Cradle';
        }
        return 'Clear the Causeway → Enter Hollow Haven';
    }

    if (zoneId === 'hollow_haven') {
        if (flags.artery_1_severed) {
            if (!flags.returned_blooming_haven) {
                return 'Artery #1 Severed — Speak with Archivist & Loom-Keeper';
            }
            return 'Artery #1 Severed — Hollow Haven Blooms! Prepare for the Viaduct';
        }
        if (!flags.haven_heartstone_attuned) {
            return 'Attune the Heart-Stone in Hollow Haven';
        }
        if (!flags.met_loom_keeper) {
            return 'Speak with Loom-Keeper or Enter the North Gate';
        }
        if (!flags.courtyard_cleared) {
            return 'Step through the North Gate → Hollow Courtyard';
        }
        if (!flags.subway_sump_discovered) {
            return 'Advance into Overgrown Avenue → Ignite Heart-Beacon';
        }
        return 'Subway Sump Located — Prepare Upgrades & Relics';
    }

    if (zoneId === 'overgrown_avenue') {
        if (flags.artery_1_severed) {
            return 'Artery #1 Severed — Return to Blooming Hollow Haven';
        }
        if (!flags.avenue_beacon_lit) {
            return 'Cross the Highway → Ignite the Boulevard Heart-Beacon';
        }
        if (!flags.avenue_shortcut_open) {
            return 'Beacon Lit → Pull the Avenue Shortcut Lever';
        }
        if (!flags.subway_sump_discovered) {
            return 'Advance to North Metro Concourse → Descend Subway Sump';
        }
        if (!flags.subway_beacon_lit) {
            return 'Descend the Metro Stairs → Explore the Subway Sump';
        }
        return 'Subway Sump Attuned — Breach Platform Zero Bulkhead Below';
    }

    if (zoneId === 'subway_sump') {
        if (flags.artery_1_severed) {
            return 'Artery #1 Severed — Return to Blooming Hollow Haven';
        }
        if (!flags.sump_bridge_active) {
            return 'NW Chamber → Energize Capacitor Switch A to Bridge the Sump';
        }
        if (!flags.sump_north_bulkhead_open) {
            return 'Cross Conduit Bridge → Energize Capacitor Switch B in Pump Gallery';
        }
        if (!relics.includes('conduit_arc_coil')) {
            return 'North Bulkhead Unsealed → Claim Relic in the Pump Vault';
        }
        if (!flags.subway_beacon_lit) {
            return 'Drowned Terminal (SE) → Attune the Sump Heart-Beacon';
        }
        return 'Platform Zero Bulkhead Unsealed → Confront The Sunken Conductor';
    }

    if (zoneId === 'platform_zero_vault') {
        if (!flags.artery_1_severed) {
            return 'Sever Artery #1 — Defeat The Sunken Conductor';
        }
        return 'Artery #1 Severed — Step into the East Portal to Hollow Haven';
    }

    // Hollow Courtyard
    if (flags.courtyard_cleared) {
        return 'Step North through Avenue Archway → Overgrown Avenue';
    }
    if (flags.cloister_gate_open) {
        return 'Cloister Shortcut Open → Advance to North Avenue Archway';
    }
    if (relics.includes('thread_siphon')) {
        return 'Relic Found → Pull the Cloister Lever to Link Hollow Haven';
    }
    return 'Explore the Hollow Courtyard → Open the Cloister Gate';
}
