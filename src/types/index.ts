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
    worldAgeMs: number;
}

export interface InputState {
    moveX: number;
    moveY: number;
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
}
