export class FirebaseSignaling {
    public async publishOfferStub(sessionId: string, peerId: string) {
        return {
            platform: 'firebase',
            sessionId,
            peerId,
            status: 'stub',
            note: 'Implemented at build time via Firebase RTDB free-tier signaling.'
        } as const;
    }
}
