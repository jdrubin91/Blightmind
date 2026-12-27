import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { createDefaultV3Save, migrateV3Save, SaveManagerV3 } from '../../state/SaveManagerV3';
import { GameConfig } from '../../config/GameConfig';

describe('SaveManagerV3 (V3-M1 3-Slot Persistence)', () => {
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

    it('starts empty, persists across 3 independent slots, and deletes slots cleanly', () => {
        expect(SaveManagerV3.hasAnySave()).toBe(false);
        expect(SaveManagerV3.listSlots().every((s) => !s.exists)).toBe(true);

        const s0 = createDefaultV3Save(0);
        s0.threads = 85;
        s0.relics = ['thread_siphon'];
        s0.flags['cloister_gate_open'] = true;
        s0.openedChests = ['cloister_relic_chest'];
        s0.pulledLevers = ['cloister_gate_lever'];
        expect(SaveManagerV3.saveSlot(0, s0)).toBe(true);

        const s2 = createDefaultV3Save(2);
        s2.threads = 12;
        expect(SaveManagerV3.saveSlot(2, s2)).toBe(true);

        expect(SaveManagerV3.hasAnySave()).toBe(true);
        expect(SaveManagerV3.getActiveSlot()).toBe(2);

        const restored0 = SaveManagerV3.loadSlot(0)!;
        expect(restored0.threads).toBe(85);
        expect(restored0.relics).toEqual(['thread_siphon']);
        expect(restored0.flags['cloister_gate_open']).toBe(true);
        expect(restored0.openedChests).toEqual(['cloister_relic_chest']);
        expect(restored0.pulledLevers).toEqual(['cloister_gate_lever']);

        const summaries = SaveManagerV3.listSlots();
        expect(summaries[0]).toMatchObject({ slotIndex: 0, exists: true, threads: 85, relicCount: 1 });
        expect(summaries[1]).toMatchObject({ slotIndex: 1, exists: false });
        expect(summaries[2]).toMatchObject({ slotIndex: 2, exists: true, threads: 12, relicCount: 0 });

        SaveManagerV3.deleteSlot(0);
        expect(SaveManagerV3.hasSlot(0)).toBe(false);
        expect(SaveManagerV3.hasAnySave()).toBe(true);
    });

    it('backwards-compatibly migrates partial and out-of-bounds save payloads safely', () => {
        const migrated = migrateV3Save(
            {
                hp: 9999,
                maxHp: 100,
                threadEnergy: -20,
                spoolCharges: 99,
                threads: -5,
                relics: ['thread_siphon', 'thread_siphon', 42],
                flags: { cloister_gate_open: true, badFlag: 'nope' }
            },
            1
        );

        expect(migrated.slotIndex).toBe(1);
        expect(migrated.schemaVersion).toBe(GameConfig.v3.save.schemaVersion);
        expect(migrated.hp).toBe(100);
        expect(migrated.threadEnergy).toBe(0);
        expect(migrated.spoolCharges).toBe(GameConfig.v3.healSpool.maxCharges);
        expect(migrated.threads).toBe(0);
        expect(migrated.relics).toEqual(['thread_siphon']);
        expect(migrated.flags).toEqual({ cloister_gate_open: true });
        expect(migrated.zoneId).toBe('hollow_courtyard');
    });
});
