import { DamageType, DamageTelemetry } from '../types';

/**
 * TelemetryBuffer (Adaptive Intelligence)
 * 
 * Tracks player tactics (damage types) and calculates the Blight's 
 * resistance profile for future spawns.
 * 
 * Data Science Background: We calculate the relative frequency of 
 * each damage type and apply a resistance curve based on that frequency.
 */
export class TelemetryBuffer {
    private telemetry: DamageTelemetry;

    constructor(initialTelemetry: DamageTelemetry) {
        this.telemetry = initialTelemetry;
    }

    /**
     * Resistance Profiling Algorithm
     * 
     * If a player is spamming 'FIRE', the Blightmind will develop 
     * a resistance multiplier.
     */
    public getResistanceProfile(): { [key: string]: number } {
        const totalDmg = Object.values(this.telemetry).reduce((a, b) => a + b, 0);
        const profile: { [key: string]: number } = {};

        if (totalDmg === 0) return {};

        Object.keys(this.telemetry).forEach(type => {
            const frequency = this.telemetry[type] / totalDmg;
            
            // Logarithmic Scaling for Resistance
            // 50% usage = 0.5 (take 50% damage)
            // 80% usage = 0.8 (take 20% damage)
            profile[type] = Math.min(0.8, frequency);
        });

        return profile;
    }

    public logDamage(type: string, amount: number) {
        if (this.telemetry[type] !== undefined) {
            this.telemetry[type] += amount;
            console.log(`[Telemetry] Adaptive Learning: ${type} increased to ${this.telemetry[type]}.`);
        }
    }

    public getTelemetryData(): DamageTelemetry {
        return this.telemetry;
    }
}
