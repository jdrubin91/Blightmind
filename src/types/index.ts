import type { FortificationRecord } from '../entities/Fortification';

/**
 * Core type definitions for Blightmind.
 * 
 * We use a "Territory Grid" model where each 10x10 cell can be owned by
 * Humans, the Blight, or be in a Contested state (current battle).
 */

export enum Owner {
    HUMAN = 'human',
    BLIGHT = 'blight',
    CONTESTED = 'contested',
    MOUNTAIN = 'mountain',
    WATER = 'water'
}

export enum DamageType {
    SLASH = 'slash',
    PIERCE = 'pierce',
    BLUNT = 'blunt',
    FIRE = 'fire',
    HOLY = 'holy'
}

export interface TerritoryCell {
    row: number;
    col: number;
    owner: Owner;
    discovered: boolean;
    capturedAt: number; // Unix timestamp
}

export interface DamageTelemetry {
    [key: string]: number; // Map of DamageType -> total accumulated damage
}

export interface PlayerProfile {
    maxScarf: number;
    currentMaxScarf: number;
    scarf: number;
    neuralSkills: string[];
    sparky: {
        lastStunTriggeredAt: number;
        upgrades: {
            legServos: number;
            capacitorTweak: number;
            deepScan: boolean;
        };
    };
    traps: {
        vineSnare: number;
        glassSpikes: number;
        noisemaker: number;
    };
    trackingArrows: number;
    fragment: { x: number; y: number } | null;
    lastPos: { x: number; y: number } | null;
    stats: {
        kills: number;
        deaths: number;
        tunnelsPurified: number;
        playTimeMs: number;
    };
    autoLootFilter?: {
        scrap: boolean;
        wood: boolean;
        rubble: boolean;
    };
    tutorialProgress?: TutorialProgress;
}

export interface TutorialProgress {
    currentStep: number;
    completed: boolean;
    skipped: boolean;
}

export interface PackRecord {
    id: string;
    homeR: number;
    homeC: number;
    alive: number;
    alphaAlive: boolean;
    crippled: { speedMul: number }[];
}

export interface WorldStateData {
    grid: TerritoryCell[][];
    lastSaved: number;
    telemetry: DamageTelemetry;
    inventory: { threads: number, relics: number };
    beacons: { r: number, c: number }[];
    structures: FortificationRecord[];
    tunnels: { r: number, c: number }[];
    purifiedZones: { r: number, c: number }[];
    // V1.2 additions
    heartStoneHp: number;
    isHeartStoneFallen: boolean;
    totalBlightPopulation: number;
    taggedEnemyIds: string[];
    taggedLocations?: Array<{ id: string; r: number; c: number; timestamp: number }>;
    worldAgeMs: number;
    playerProfile?: PlayerProfile;
    // V1.3 Pack & World Seed additions
    worldSeed?: number;
    packs?: PackRecord[];
    arteryProgress?: Record<string, any>;
    pendingBlightNight?: boolean;
}

export interface InputState {
    moveX: number;
    moveY: number;
    /** Aim vector X — from mouse world position or right stick. Defaults to facingX when no aim source active. */
    aimX: number;
    /** Aim vector Y — from mouse world position or right stick. Defaults to facingY when no aim source active. */
    aimY: number;
    /** True while the bow draw key is held down. */
    drawHeld: boolean;
    /** True on the frame the bow draw key is released (fires arrow). */
    drawRelease: boolean;
    /** True on the frame the dodge key is pressed. */
    dodge: boolean;
    interact: boolean;
    /** Opens the Weaver's Watch UI. */
    watch: boolean;
    map: boolean;
    /** Frame the switch arrow button/key is pressed. */
    switchArrow: boolean;
    /** Selected quick trap slot (1, 2, or 3) if pressed this frame. */
    selectTrap: 1 | 2 | 3 | null;
    /** True on the frame trap placement is triggered. */
    placeTrap: boolean;
}
