import { GameConfig } from '../config/GameConfig';
import { computeDerivedPlayerStats, sanitizeUpgrades, V3UpgradeState } from '../config/V3Data';
import { HOLLOW_COURTYARD_ZONE } from '../world/zones/hollow_courtyard';
import { AWAKENING_APPROACH_ZONE } from '../world/zones/awakening_approach';
import { getZoneById } from '../world/ZoneRegistry';
import { tileToWorldCenter } from '../world/CollisionUtil';

export type SaveSlotIndex = 0 | 1 | 2;

export interface SaveSlotDataV3 {
    schemaVersion: number;
    slotIndex: SaveSlotIndex;
    updatedAt: number;
    playTimeMs: number;
    zoneId: string;
    spawnX: number;
    spawnY: number;
    hp: number;
    maxHp: number;
    threadEnergy: number;
    spoolCharges: number;
    threads: number;
    relics: string[];
    equippedRelics: string[];
    upgrades: V3UpgradeState;
    discoveredEnemies: string[];
    unlockedCodex: string[];
    flags: Record<string, boolean>;
    openedChests: string[];
    pulledLevers: string[];
    defeatedEncounters: string[];
}

export interface SaveSlotSummary {
    slotIndex: SaveSlotIndex;
    exists: boolean;
    zoneId: string;
    threads: number;
    relicCount: number;
    updatedAt: number;
    playTimeMs: number;
}

function clampSlot(slot: number): SaveSlotIndex {
    if (slot === 1) return 1;
    if (slot === 2) return 2;
    return 0;
}

function getStorage(): Storage | null {
    try {
        if (typeof localStorage === 'undefined') return null;
        return localStorage;
    } catch {
        return null;
    }
}

export function createDefaultV3Save(
    slotIndex: SaveSlotIndex = 0,
    nowMs: number = Date.now(),
    startZoneId: string = HOLLOW_COURTYARD_ZONE.id
): SaveSlotDataV3 {
    const zone = getZoneById(startZoneId);
    const spawnPos = tileToWorldCenter(zone.spawnTile.col, zone.spawnTile.row, zone.tileSize);
    const initialFlags: Record<string, boolean> = {};
    if (zone.id === AWAKENING_APPROACH_ZONE.id) {
        initialFlags.sparky_awakened = false;
        initialFlags.haven_heartstone_attuned = false;
    }

    return {
        schemaVersion: GameConfig.v3.save.schemaVersion,
        slotIndex,
        updatedAt: nowMs,
        playTimeMs: 0,
        zoneId: zone.id,
        spawnX: spawnPos.x,
        spawnY: spawnPos.y,
        hp: GameConfig.v3.player.maxHealth,
        maxHp: GameConfig.v3.player.maxHealth,
        threadEnergy: 40,
        spoolCharges: GameConfig.v3.healSpool.maxCharges,
        threads: 0,
        relics: [],
        equippedRelics: [],
        upgrades: { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 },
        discoveredEnemies: [],
        unlockedCodex: ['unravelling'],
        flags: initialFlags,
        openedChests: [],
        pulledLevers: [],
        defeatedEncounters: []
    };
}

/**
 * Backwards-compatible migration & sanitization for V3 save payloads.
 * Hydrates any missing fields from older/partial saves and clamps invalid numeric values.
 */
export function migrateV3Save(raw: unknown, fallbackSlot: SaveSlotIndex = 0): SaveSlotDataV3 {
    const defaults = createDefaultV3Save(fallbackSlot);
    if (!raw || typeof raw !== 'object') return defaults;

    const src = raw as Record<string, unknown>;
    const upgrades = sanitizeUpgrades(
        src.upgrades && typeof src.upgrades === 'object' ? (src.upgrades as Partial<V3UpgradeState>) : undefined
    );

    const strArray = (val: unknown): string[] => {
        if (!Array.isArray(val)) return [];
        return Array.from(new Set(val.filter((item): item is string => typeof item === 'string')));
    };

    const relics = strArray(src.relics);
    const maxEquipped = GameConfig.v3.relics.maxEquipped;
    let equippedRelics: string[];
    if (Array.isArray(src.equippedRelics)) {
        equippedRelics = strArray(src.equippedRelics)
            .filter((r) => relics.includes(r))
            .slice(0, maxEquipped);
    } else {
        // Legacy M1 save without equippedRelics: automatically equip up to 2 owned relics
        equippedRelics = relics.slice(0, maxEquipped);
    }

    const derived = computeDerivedPlayerStats(upgrades, equippedRelics);
    const maxHp = typeof src.maxHp === 'number' && Number.isFinite(src.maxHp) && src.maxHp >= 30
        ? Math.max(derived.maxHp, Math.round(src.maxHp))
        : derived.maxHp;
    const hp = typeof src.hp === 'number' && Number.isFinite(src.hp)
        ? Math.max(1, Math.min(maxHp, Math.round(src.hp)))
        : maxHp;
    const threadEnergy = typeof src.threadEnergy === 'number' && Number.isFinite(src.threadEnergy)
        ? Math.max(0, Math.min(GameConfig.v3.player.maxThreadEnergy, Math.round(src.threadEnergy)))
        : defaults.threadEnergy;
    const spoolCharges = typeof src.spoolCharges === 'number' && Number.isFinite(src.spoolCharges)
        ? Math.max(0, Math.min(derived.maxSpoolCharges, Math.round(src.spoolCharges)))
        : derived.maxSpoolCharges;
    const threads = typeof src.threads === 'number' && Number.isFinite(src.threads)
        ? Math.max(0, Math.floor(src.threads))
        : 0;

    const flags: Record<string, boolean> = {};
    if (src.flags && typeof src.flags === 'object' && !Array.isArray(src.flags)) {
        for (const [k, v] of Object.entries(src.flags as Record<string, unknown>)) {
            if (typeof v === 'boolean') flags[k] = v;
        }
    }

    const discoveredEnemies = strArray(src.discoveredEnemies);
    const unlockedCodex = Array.isArray(src.unlockedCodex)
        ? Array.from(new Set(['unravelling', ...strArray(src.unlockedCodex)]))
        : ['unravelling'];

    return {
        schemaVersion: GameConfig.v3.save.schemaVersion,
        slotIndex: typeof src.slotIndex === 'number' ? clampSlot(src.slotIndex) : fallbackSlot,
        updatedAt: typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) ? src.updatedAt : defaults.updatedAt,
        playTimeMs: typeof src.playTimeMs === 'number' && Number.isFinite(src.playTimeMs) && src.playTimeMs >= 0 ? src.playTimeMs : 0,
        zoneId: typeof src.zoneId === 'string' && src.zoneId.length > 0 ? src.zoneId : defaults.zoneId,
        spawnX: typeof src.spawnX === 'number' && Number.isFinite(src.spawnX) ? src.spawnX : defaults.spawnX,
        spawnY: typeof src.spawnY === 'number' && Number.isFinite(src.spawnY) ? src.spawnY : defaults.spawnY,
        hp,
        maxHp,
        threadEnergy,
        spoolCharges,
        threads,
        relics,
        equippedRelics,
        upgrades,
        discoveredEnemies,
        unlockedCodex,
        flags,
        openedChests: strArray(src.openedChests),
        pulledLevers: strArray(src.pulledLevers),
        defeatedEncounters: strArray(src.defeatedEncounters)
    };
}

export class SaveManagerV3 {
    private static slotKey(slot: SaveSlotIndex): string {
        return `${GameConfig.v3.save.keyPrefix}${slot}`;
    }

    public static getActiveSlot(): SaveSlotIndex {
        const storage = getStorage();
        if (!storage) return 0;
        try {
            const raw = storage.getItem(GameConfig.v3.save.activeSlotKey);
            if (raw === null) return 0;
            return clampSlot(Number(raw));
        } catch {
            return 0;
        }
    }

    public static setActiveSlot(slot: SaveSlotIndex): void {
        const storage = getStorage();
        if (!storage) return;
        try {
            storage.setItem(GameConfig.v3.save.activeSlotKey, String(clampSlot(slot)));
        } catch {
            // Safe no-op in private/quota-restricted browsing
        }
    }

    public static hasSlot(slot: SaveSlotIndex): boolean {
        const storage = getStorage();
        if (!storage) return false;
        try {
            return storage.getItem(this.slotKey(clampSlot(slot))) !== null;
        } catch {
            return false;
        }
    }

    public static hasAnySave(): boolean {
        return this.hasSlot(0) || this.hasSlot(1) || this.hasSlot(2);
    }

    public static loadSlot(slot: SaveSlotIndex): SaveSlotDataV3 | null {
        const storage = getStorage();
        if (!storage) return null;
        const clamped = clampSlot(slot);
        try {
            const raw = storage.getItem(this.slotKey(clamped));
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return migrateV3Save(parsed, clamped);
        } catch {
            return null;
        }
    }

    public static saveSlot(slot: SaveSlotIndex, data: SaveSlotDataV3): boolean {
        const storage = getStorage();
        if (!storage) return false;
        const clamped = clampSlot(slot);
        const sanitized = migrateV3Save(
            {
                ...data,
                slotIndex: clamped,
                schemaVersion: GameConfig.v3.save.schemaVersion,
                updatedAt: Date.now()
            },
            clamped
        );
        try {
            storage.setItem(this.slotKey(clamped), JSON.stringify(sanitized));
            this.setActiveSlot(clamped);
            return true;
        } catch {
            return false;
        }
    }

    public static deleteSlot(slot: SaveSlotIndex): void {
        const storage = getStorage();
        if (!storage) return;
        try {
            storage.removeItem(this.slotKey(clampSlot(slot)));
        } catch {
            // Ignore cleanup errors
        }
    }

    public static resetSlotForNewVoyage(
        slot: SaveSlotIndex = 0,
        startZoneId: string = AWAKENING_APPROACH_ZONE.id
    ): SaveSlotDataV3 {
        const fresh = createDefaultV3Save(clampSlot(slot), Date.now(), startZoneId);
        this.saveSlot(clampSlot(slot), fresh);
        return fresh;
    }

    public static listSlots(): SaveSlotSummary[] {
        const slots: SaveSlotIndex[] = [0, 1, 2];
        return slots.map((idx) => {
            const data = this.loadSlot(idx);
            if (!data) {
                return {
                    slotIndex: idx,
                    exists: false,
                    zoneId: '',
                    threads: 0,
                    relicCount: 0,
                    updatedAt: 0,
                    playTimeMs: 0
                };
            }
            return {
                slotIndex: idx,
                exists: true,
                zoneId: data.zoneId,
                threads: data.threads,
                relicCount: data.relics.length,
                updatedAt: data.updatedAt,
                playTimeMs: data.playTimeMs
            };
        });
    }
}
