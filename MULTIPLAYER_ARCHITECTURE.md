# 🛰️ MULTIPLAYER ARCHITECTURE: ZERO-COST P2P MESH

## 1. Philosophy: Serverless & Sovereign
To maintain a **$0 infrastructure cost** regardless of player count, Blightmind operates on a decentralized, P2P-first model using **Cellular Scaling**. There is no central authoritative game server. The "Game Server" is an ephemeral role negotiated between players in a 1–16 player "Cell."

---

## 2. Network Layer: Gun.js
**Gun.js** serves as the decentralized graph database and synchronization engine.
* **Storage**: Data is stored locally on each client (IndexedDB/LocalStorage) and synced via WebRTC.
* **Mesh Topology**: Clients form a partial mesh. Every message is signed and content-addressed to prevent tampering.
* **Relay**: In cases where symmetric NATs prevent P2P, a community Gun relay or a zero-cost fallback (like a GitHub Gist) is used to bridge the initial connection.

---

## 3. State Consistency: CRDTs
We use **Conflict-free Replicated Data Types (CRDTs)** to ensure that if two players perform an action simultaneously, the world converges to the same state without a central arbiter.

| Data Type | Strategy | Use Case |
|---|---|---|
| **Grow-only Set (G-Set)** | Additive only | Fog of War discovery, Trap placement |
| **Last-Write-Wins (LWW)** | Timestamp-based | Player positions, inventory counts |
| **Observed-Remove Set** | Add/Remove sync | Blight Pack tagging, Active quest markers |

> [!IMPORTANT]
> **Authoritative State Exceptions**: Not all data uses CRDT. High-consequence logic like **Boss Vessel HP**, enemy death rewards, and world-wide event triggers are **Authoritative**. These are computed only by the **Master Save Holder** to prevent race conditions and "double-kill" exploits.

---

## 4. Zero-Cost Signaling & Discovery
Since we cannot afford a central STUN/TURN or Matchmaking server, we leverage existing free platform APIs:

### Steam Discovery (PC)
* **API**: `Steamworks.Matchmaking`
* **Flow**: 
    1. Player creates a "Lobby" on Steam.
    2. Steam handles the NAT traversal and provides a `P2P_ID`.
    3. Blightmind uses this ID to bootstrap the Gun.js WebRTC connection.

### Mobile Discovery (iOS/Android)
* **API**: `Firebase Realtime Database (Free Tier)` or `PeerJS`.
* **Flow**:
    1. A small JSON object (SDP offer) is written to a shared Firebase path.
    2. Peer reads the offer and writes an answer.
    3. Connection is established; Firebase is no longer used for that session.
* **Fallback**: GitHub API "Handshake." The Master Save Holder writes their connection info to a hidden Gist; others poll it to join.

---

## 5. Session Authority: Master Save Holder
While the world is P2P, we designate one peer as the **Master Save Holder** to prevent "Double-Kill" bugs or logic race conditions.
* **Negotiation**: The peer with the oldest "Session Start" or the one identified via the GitHub Handshake metadata becomes the soft authority.
* **Role**: They calculate Boss AI, manage the weekly Blight Night trigger, and act as the "Source of Truth" for enemy health vessels.

---

## 6. Aesthetic Verification (Skins/IAP)
With no central database, we must verify purchases locally:
* **Mechanism**: When a player equips a skin, they gossip a **Signed Store Receipt** (JWS) from Apple, Google, or Steam over the Gun.js mesh.
* **Verification**: Other clients use the store's public keys (cached in the build) to verify the receipt's signature and the `product_id`.
* **Trust**: If the signature is valid, the skin is rendered. No server check required.

---

## 7. Cross-Play Build Targets
* **Steam**: Electron wrapper with `greenworks` for Steamworks integration.
* **Mobile**: Capacitor shell for native haptics, store receipts, and Firebase signaling.
* **Web**: Standard Vite build for dev/testing.

---

## 8. Network Resilience
* **Host Migration**: If the Master Save Holder disconnects, the mesh performs a "Consensus Election" based on the CRDT log height. The player with the most complete log becomes the new Master.
* **Offline Sync**: Upon reconnecting to the internet, Gun.js automatically diffs the local graph with the mesh and merges changes via CRDT rules.
