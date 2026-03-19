import { insertCoin, isHost, myPlayer, onPlayerJoin, getState, setState, RPC } from 'playroomkit';

/**
 * NetworkManager (Multiplayer Synchronization)
 * 
 * Uses Playroom Kit to sync game state between the host and guest players.
 * For Phase 1, we stub this out correctly so the UI can transition seamlessly
 * to real co-op later.
 */
export class NetworkManager {
    public static async initialize() {
        try {
            await insertCoin({
                skipLobby: true,
                gameId: 'blightmind-demo-91'
            });
            console.log('[Network] Playroom Session Active.', isHost() ? '(Host)' : '(Guest)');
        } catch (e) {
            console.warn('[Network] Playroom failed to initialize, running in offline mode.', e);
        }
    }

    public static isHost(): boolean {
        return isHost();
    }

    public static broadcastGridState(state: any) {
        if (isHost()) {
            setState('world_grid', state, true);
        }
    }

    public static onGridUpdate(callback: (state: any) => void) {
        onPlayerJoin(() => {
            const state = getState('world_grid');
            if (state) callback(state);
        });
    }

    public static me() {
        const player = myPlayer();
        return player ? player.id : 'offline-player';
    }
}
