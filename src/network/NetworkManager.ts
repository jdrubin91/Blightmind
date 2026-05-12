type WorldStateListener = (data: unknown) => void;
type PlayerPosListener = (playerId: string, data: { x: number; y: number; timestamp: number }) => void;

/**
 * GunAdapter-compatible local fallback.
 *
 * This replaces the stale Playroom-only integration with a namespaced,
 * session-aware API surface that can later be backed by Gun.js without
 * changing callers again.
 */
export class NetworkManager {
    private static sessionId = 'offline-session';
    private static playerId = 'offline-player';
    private static worldState: unknown = null;
    private static playerPositions = new Map<string, { x: number; y: number; timestamp: number }>();
    private static worldListeners = new Set<WorldStateListener>();
    private static playerListeners = new Set<PlayerPosListener>();

    public static async initialize(sessionId: string = 'offline-session') {
        this.sessionId = sessionId;
        console.log(`[Network] Local mesh fallback active at blightmind/${this.sessionId}.`);
    }

    public static isHost(): boolean {
        return true;
    }

    public static me(): string {
        return this.playerId;
    }

    public static setWorldState(data: unknown) {
        this.worldState = data;
        this.worldListeners.forEach(listener => listener(data));
    }

    public static onWorldState(callback: WorldStateListener): () => void {
        this.worldListeners.add(callback);
        if (this.worldState !== null) {
            callback(this.worldState);
        }
        return () => this.worldListeners.delete(callback);
    }

    public static setPlayerPos(id: string, x: number, y: number, timestamp: number = Date.now()) {
        const next = { x, y, timestamp };
        this.playerPositions.set(id, next);
        this.playerListeners.forEach(listener => listener(id, next));
    }

    public static onPlayerPos(callback: PlayerPosListener): () => void {
        this.playerListeners.add(callback);
        this.playerPositions.forEach((value, key) => callback(key, value));
        return () => this.playerListeners.delete(callback);
    }

    public static getNamespacePath(scope: 'world' | 'players', playerId?: string): string {
        if (scope === 'world') {
            return `blightmind/${this.sessionId}/world`;
        }
        return `blightmind/${this.sessionId}/players/${playerId ?? this.playerId}`;
    }
}
