export interface HandshakeRecord {
    sessionId: string;
    peerId: string;
    publishedAt: number;
}

export class HandshakeClient {
    private records = new Map<string, HandshakeRecord>();

    public async publishHandshake(sessionId: string, peerId: string): Promise<HandshakeRecord> {
        const record = { sessionId, peerId, publishedAt: Date.now() };
        this.records.set(sessionId, record);
        return record;
    }

    public async fetchHandshake(sessionId: string): Promise<HandshakeRecord | null> {
        return this.records.get(sessionId) ?? null;
    }
}
