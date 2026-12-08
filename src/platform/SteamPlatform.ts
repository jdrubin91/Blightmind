import { IPlatform } from './IPlatform';

/**
 * SteamPlatform — Electron/Steamworks SDK client integration stub
 */
export class SteamPlatform implements IPlatform {
    public async getSignedReceipt(): Promise<string> {
        console.log('[SteamPlatform] Requesting encrypted app ticket from Steam client...');
        if ((window as any).electronAPI?.steam?.getEncryptedAppTicket) {
            return await (window as any).electronAPI.steam.getEncryptedAppTicket();
        }
        return 'steam-mock-ticket-token';
    }

    public async showAchievement(id: string): Promise<void> {
        console.log(`[SteamPlatform] Setting steam achievement: ${id}`);
        if ((window as any).electronAPI?.steam?.setAchievement) {
            await (window as any).electronAPI.steam.setAchievement(id);
        }
    }

    public async triggerHaptic(durationMs: number): Promise<void> {
        console.log(`[SteamPlatform] Triggering Steam Input controller haptics: ${durationMs}ms`);
        if ((window as any).electronAPI?.steam?.triggerHaptic) {
            await (window as any).electronAPI.steam.triggerHaptic(durationMs);
        }
    }

    public getPlayerName(): string {
        if ((window as any).electronAPI?.steam?.getPersonaName) {
            return (window as any).electronAPI.steam.getPersonaName();
        }
        return 'Weaver-Steam';
    }
}
