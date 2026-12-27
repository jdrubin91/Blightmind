import { GameConfig } from '../config/GameConfig';

export interface GameSettingsData {
    masterVolume: number;
    sfxVolume: number;
    ambienceVolume: number;
    screenShake: boolean;
    mobileAimSnap: boolean;
    showTutorial: boolean;
}

export const DEFAULT_GAME_SETTINGS: Readonly<GameSettingsData> = Object.freeze({
    masterVolume: 0.8,
    sfxVolume: 0.8,
    ambienceVolume: 0.6,
    screenShake: GameConfig.ui.screenShakeDefault,
    mobileAimSnap: GameConfig.ui.mobileAimSnapDefault,
    showTutorial: true
});

function clamp01(value: unknown, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

export function normalizeGameSettings(raw?: Partial<GameSettingsData> | null): GameSettingsData {
    return {
        masterVolume: clamp01(raw?.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume),
        sfxVolume: clamp01(raw?.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume),
        ambienceVolume: clamp01(raw?.ambienceVolume, DEFAULT_GAME_SETTINGS.ambienceVolume),
        screenShake: typeof raw?.screenShake === 'boolean' ? raw.screenShake : DEFAULT_GAME_SETTINGS.screenShake,
        mobileAimSnap: typeof raw?.mobileAimSnap === 'boolean' ? raw.mobileAimSnap : DEFAULT_GAME_SETTINGS.mobileAimSnap,
        showTutorial: typeof raw?.showTutorial === 'boolean' ? raw.showTutorial : DEFAULT_GAME_SETTINGS.showTutorial
    };
}

export function loadGameSettings(registry?: { get?: (key: string) => any; set?: (key: string, val: any) => any }): GameSettingsData {
    const regSettings = registry?.get?.('settings');
    if (regSettings && typeof regSettings === 'object') {
        return normalizeGameSettings(regSettings);
    }

    let parsed: Partial<GameSettingsData> | null = null;
    try {
        if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(GameConfig.ui.settingsStorageKey);
            if (raw) {
                parsed = JSON.parse(raw);
            }
        }
    } catch {
        parsed = null;
    }

    const normalized = normalizeGameSettings(parsed);
    registry?.set?.('settings', normalized);
    return normalized;
}

export function saveGameSettings(
    settings: Partial<GameSettingsData>,
    registry?: { get?: (key: string) => any; set?: (key: string, val: any) => any }
): GameSettingsData {
    const current = loadGameSettings(registry);
    const merged = normalizeGameSettings({ ...current, ...settings });
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(GameConfig.ui.settingsStorageKey, JSON.stringify(merged));
        }
    } catch {
        // Ignore storage quota/headless errors
    }
    registry?.set?.('settings', merged);
    return merged;
}

export async function loadGameFonts(timeoutMs: number = 1500): Promise<void> {
    try {
        if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const fontLoad = Promise.all([
                document.fonts.load('16px "Pixelify Sans"'),
                document.fonts.load('600 16px "Pixelify Sans"'),
                document.fonts.load('700 16px "Pixelify Sans"')
            ]);
            const timeout = new Promise<void>((resolve) => {
                timer = setTimeout(resolve, timeoutMs);
            });
            try {
                await Promise.race([fontLoad, timeout]);
            } finally {
                if (timer !== undefined) clearTimeout(timer);
            }
        }
    } catch {
        // Safe fallback when FontFaceSet is unavailable in headless environments
    }
}
