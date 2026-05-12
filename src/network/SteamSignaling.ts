export class SteamSignaling {
    public async createLobbyStub() {
        return {
            platform: 'steam',
            status: 'stub',
            note: 'Implemented at build time via Steamworks integration.'
        } as const;
    }
}
