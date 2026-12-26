import { DamageTelemetry } from '../types';
import { GameConfig } from '../config/GameConfig';

const DAMAGE_TYPE_LABELS: Readonly<Record<string, string>> = Object.freeze({
    holy: 'WHITE-ROOT',
    pierce: 'PIERCE',
    slash: 'SLASH',
    blunt: 'BLUNT',
    fire: 'EMBER',
    shock: 'ARC'
});

/**
 * Formats an internal DamageType / telemetry key into BLIGHT_LORE.md player-facing copy
 * while keeping internal enum & save serialization keys unchanged.
 */
export function formatDamageTypeLabel(type: string): string {
    const normalized = (type || '').trim().toLowerCase();
    return DAMAGE_TYPE_LABELS[normalized] ?? normalized.toUpperCase();
}

/**
 * TelemetryBuffer (Adaptive Intelligence)
 * 
 * Tracks player tactics (damage types) and calculates the Blight's 
 * resistance profile for future spawns.
 * 
 * Data Science Background: We calculate the relative frequency of 
 * each damage type and apply a resistance curve based on that frequency.
 * Capped at GameConfig.telemetry.maxResistance (35%) so single-weapon
 * play remains viable while encouraging strategic adaptation.
 */
export class TelemetryBuffer {
    private telemetry: DamageTelemetry;

    constructor(initialTelemetry: DamageTelemetry) {
        this.telemetry = initialTelemetry;
    }

    /**
     * Resistance Profiling Algorithm
     * 
     * If a player is spamming a specific damage type, the Blightmind will develop 
     * a resistance multiplier up to GameConfig.telemetry.maxResistance.
     */
    public getResistanceProfile(): { [key: string]: number } {
        const totalDmg = Object.values(this.telemetry).reduce((a, b) => a + b, 0);
        const profile: { [key: string]: number } = {};

        if (totalDmg === 0) return {};

        const maxRes = GameConfig.telemetry.maxResistance;
        Object.keys(this.telemetry).forEach(type => {
            const frequency = this.telemetry[type] / totalDmg;
            profile[type] = Math.min(maxRes, frequency);
        });

        return profile;
    }

    public logDamage(type: string, amount: number) {
        this.telemetry[type] = (this.telemetry[type] || 0) + amount;
        console.log(`[Telemetry] Adaptive Learning: ${type} increased to ${this.telemetry[type]}.`);
    }

    public getTelemetryData(): DamageTelemetry {
        return this.telemetry;
    }

    public getDominantAdaptation(minThreshold: number = GameConfig.telemetry.adaptationDisplayThreshold): {
        type: string;
        resistance: number;
        percent: number;
    } | null {
        return TelemetryBuffer.getDominantAdaptationFrom(this.telemetry, minThreshold);
    }

    public static getDominantAdaptationFrom(
        telemetry: DamageTelemetry,
        minThreshold: number = GameConfig.telemetry.adaptationDisplayThreshold
    ): { type: string; resistance: number; percent: number } | null {
        const profile = new TelemetryBuffer(telemetry).getResistanceProfile();
        let bestType: string | null = null;
        let bestRes = 0;

        for (const [type, res] of Object.entries(profile)) {
            if (res > bestRes) {
                bestRes = res;
                bestType = type;
            }
        }

        if (!bestType || bestRes < minThreshold) {
            return null;
        }

        return {
            type: bestType,
            resistance: bestRes,
            percent: Math.round(bestRes * 100)
        };
    }
}
