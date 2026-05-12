export interface SessionPeer {
    id: string;
    logHeight: number;
    joinedAt: number;
}

export class SessionManager {
    private sessionId: string | null = null;
    private peers = new Map<string, SessionPeer>();

    public createSession(seed: string = Date.now().toString(36)): string {
        this.sessionId = `session-${seed}`;
        return this.sessionId;
    }

    public joinSession(id: string) {
        this.sessionId = id;
    }

    public getSessionId(): string | null {
        return this.sessionId;
    }

    public registerPeer(peer: SessionPeer) {
        this.peers.set(peer.id, peer);
    }

    public electMaster(): SessionPeer | null {
        const peers = [...this.peers.values()];
        if (peers.length === 0) return null;

        peers.sort((a, b) => {
            if (b.logHeight !== a.logHeight) return b.logHeight - a.logHeight;
            if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
            return a.id.localeCompare(b.id);
        });

        return peers[0];
    }
}
