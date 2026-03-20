import { insertCoin, isHost, myPlayer, onPlayerJoin, getState, setState } from 'playroomkit';

/**
 * NetworkManager (Multiplayer Synchronization)
 * 
 * Uses Playroom Kit to sync game state between the host and guest players.
 * For Phase 1, we stub this out correctly so the UI can transition seamlessly
 * to real co-op later.
 */
export class NetworkManager {
    public static async initialize() {
        console.log('[Network] Handshaking with Playroom...');
        
        // Timeout after 2 seconds to prevent black screen if playroom fails
        const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Playroom Timeout')), 2000));
        
        try {
            await Promise.race([
                insertCoin({
                    skipLobby: true,
                    gameId: 'blightmind-demo-91'
                }),
                timeout
            ]);
            console.log('[Network] Playroom Session Active.', isHost() ? '(Host)' : '(Guest)');
        } catch (e) {
            console.warn('[Network] Playroom skipped (Offline Mode):', e);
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
