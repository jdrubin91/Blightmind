import { GunAdapter } from './GunAdapter';
import { IPlatform } from '../platform/IPlatform';

/**
 * ReceiptGossip — mesh receipt broadcasting service
 *
 * Gossip client that broadcasts store receipts to verify player nodes in the mesh.
 */
export class ReceiptGossip {
    constructor(
        private readonly platform: IPlatform,
        private readonly network: typeof GunAdapter
    ) {}

    /**
     * Broadcasts the local node's cryptographic platform receipt to the mesh.
     */
    public async broadcastReceipt(): Promise<void> {
        try {
            const receipt = await this.platform.getSignedReceipt();
            const myId = this.network.me();
            const gossipPath = `${this.network.getNamespacePath('players', myId)}/receipt`;

            console.log(`[ReceiptGossip] Gossiping platform ticket to mesh: ${gossipPath}`);
            const gun = this.network.getGunInstance();
            if (gun) {
                gun.get(gossipPath).put({
                    playerId: myId,
                    receipt,
                    timestamp: Date.now()
                });
            }
        } catch (error) {
            console.error('[ReceiptGossip] Gossip transmission failed:', error);
        }
    }
}
