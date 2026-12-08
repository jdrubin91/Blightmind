import { describe, it, expect, beforeEach } from 'vitest';
import { TelemetryBuffer } from '../TelemetryBuffer';
import { DamageType } from '../../types';

describe('TelemetryBuffer', () => {
    let tb: TelemetryBuffer;
    let initialMock: any;

    beforeEach(() => {
        initialMock = {
            [DamageType.SLASH]: 0,
            [DamageType.PIERCE]: 0,
            [DamageType.BLUNT]: 0,
            [DamageType.FIRE]: 0,
            [DamageType.HOLY]: 0
        };
        tb = new TelemetryBuffer(initialMock);
    });

    it('should initialize with zeros', () => {
        const data = tb.getTelemetryData();
        expect(data[DamageType.SLASH]).toBe(0);
    });

    it('should increase telemetry data when damage is logged', () => {
        tb.logDamage(DamageType.SLASH, 100);
        expect(tb.getTelemetryData()[DamageType.SLASH]).toBe(100);
    });

    it('should calculate a resistance profile based on frequency capped at GameConfig.telemetry.maxResistance', () => {
        tb.logDamage(DamageType.FIRE, 80);
        tb.logDamage(DamageType.SLASH, 20);
        
        const profile = tb.getResistanceProfile();
        // Fire is 80% (80/100), but profile cap is GameConfig.telemetry.maxResistance (0.35).
        expect(profile[DamageType.FIRE]).toBe(0.35);
        expect(profile[DamageType.SLASH]).toBe(0.2);
    });

    it('should return empty profile if no damage has been logged', () => {
        const profile = tb.getResistanceProfile();
        expect(Object.keys(profile).length).toBe(0);
    });
});
