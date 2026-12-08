/**
 * GunAdapter — Future P2P Gun.js sync adapter
 *
 * Exposes the namespaced, session-aware sync interface for P2P mesh state.
 * Currently stubbed to allow local mesh fallback testing without changing callers.
 *
 * To integrate fully, run:
 *   npm install gun
 * And initialize gun instance with local/public relays.
 */
export class GunAdapter {
    private static gunInstance: any = null;
    private static sessionId: string = 'offline-session';
    private static playerId: string = 'offline-player';

    public static async initialize(sessionId: string = 'offline-session', options: { peers?: string[] } = {}) {
        this.sessionId = sessionId;
        console.log(`[GunAdapter] Initializing P2P Mesh at blightmind/${this.sessionId}`);

        if (options.peers && options.peers.length > 0) {
            console.log(`[GunAdapter] Configuring P2P peers: ${options.peers.join(', ')}`);
        }

        // Mock Gun instance for platform stubbing
        this.gunInstance = {
            get: (key: string) => {
                console.log(`[GunAdapter] gun.get('${key}')`);
                return {
                    put: (data: any) => console.log(`[GunAdapter] gun.get('${key}').put()`, data),
                    on: (_cb: any) => console.log(`[GunAdapter] gun.get('${key}').on() bound`)
                };
            }
        };
    }

    public static getGunInstance(): any {
        return this.gunInstance;
    }

    public static isHost(): boolean {
        // P2P/mesh architecture: every client is a node in the mesh,
        // but one node can act as host coordinator for NPC tick simulation.
        return true;
    }

    public static me(): string {
        return this.playerId;
    }

    public static getNamespacePath(scope: 'world' | 'players', playerId?: string): string {
        if (scope === 'world') {
            return `blightmind/${this.sessionId}/world`;
        }
        return `blightmind/${this.sessionId}/players/${playerId ?? this.playerId}`;
    }
}
