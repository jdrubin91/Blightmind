import { IPlatform } from './IPlatform';

/**
 * WebPlatform — Standard Browser Implementation of IPlatform
 */
export class WebPlatform implements IPlatform {
    public async getSignedReceipt(): Promise<string> {
        console.log('[WebPlatform] Generating mock signed receipt for local browser node');
        return 'web-mock-receipt-jws-signature';
    }

    public async showAchievement(id: string): Promise<void> {
        console.log(`[WebPlatform] Achievement unlocked: ${id}`);
    }

    public async triggerHaptic(durationMs: number): Promise<void> {
        console.log(`[WebPlatform] Triggering browser vibration api: ${durationMs}ms`);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(durationMs);
        }
    }

    public getPlayerName(): string {
        return 'Weaver-Web';
    }
}
