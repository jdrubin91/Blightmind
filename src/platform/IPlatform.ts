/**
 * IPlatform — Platform Abstraction Interface
 *
 * Defines the core hardware/platform integrations for achievements,
 * storage receipts, haptic feedback, and profile metadata.
 */
export interface IPlatform {
    /**
     * Retrieve the cryptographic receipt for proof-of-ownership.
     * Used for mesh verifications.
     */
    getSignedReceipt(): Promise<string>;

    /**
     * Unlock a platform-level achievement (e.g. Steam, Google Play Games).
     */
    showAchievement(id: string): Promise<void>;

    /**
     * Trigger controller or mobile device haptics.
     */
    triggerHaptic(durationMs: number): Promise<void>;

    /**
     * Get the player's profile name from the platform store client.
     */
    getPlayerName(): string;
}
