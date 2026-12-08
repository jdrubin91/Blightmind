import { IPlatform } from './IPlatform';

/**
 * MobilePlatform — Capacitor / native mobile integrations
 */
export class MobilePlatform implements IPlatform {
    public async getSignedReceipt(): Promise<string> {
        console.log('[MobilePlatform] Querying native transaction manager (StoreKit/Google Play billing)');
        return 'mobile-app-store-receipt-payload';
    }

    public async showAchievement(id: string): Promise<void> {
        console.log(`[MobilePlatform] Submitting score/achievement to Play Games / Game Center: ${id}`);
    }

    public async triggerHaptic(durationMs: number): Promise<void> {
        console.log(`[MobilePlatform] Invoking Capacitor Haptics plugin: ${durationMs}ms`);
        // e.g. Haptics.vibrate({ duration: durationMs });
    }

    public getPlayerName(): string {
        return 'Weaver-Handheld';
    }
}
