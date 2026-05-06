# 📜 BLIGHT: COMPREHENSIVE GAME DESIGN DOCUMENT (V1.2)

## 1. VISION & CORE PILLARS
* **Vulnerability & Precision**: Players are "Weaver" children, physically outmatched by the Blight. Survival depends on stealth, tactical trap placement, and Sparky's assistance.
* **The Companion (Sparky)**: A physical, autonomous Spider-Bot that manages automation and life-saving defense.
* **Persistent High Stakes**: A finite enemy population and a "Soft Game Over" ensure every victory and defeat is meaningful.
* **Distributed Architecture**: A serverless, 1–16 player experience with full cross-play between PC (Steam) and Mobile (iOS/Android).

---

## 2. THE WEAVER (PROTAGONIST)
### **Movement & Speed**
* **Natural Disadvantage**: Weavers are natively slower than Blight creatures. In a direct chase, the enemy will always win unless the Weaver uses a stun or environment.
* **Dodge Roll**: Uses a "feel-based" cooldown with no UI icon. Over-use triggers a "stumble" animation, leaving the Weaver vulnerable.
* **Neural Skills (Lost on Death)**:
    * **Momentum**: Chain dodges faster.
    * **Silent Thread**: Reduced noise footprint for stealth.

### **Combat & Tracking**
* **Infinite Ammo Bow**: High draw-time requires careful positioning.
* **Tracking Arrows**: Specialized arrows that "tag" enemies. Sparky pulses red when within proximity of a tagged target.
* **Tracking UI**: Tagged packs appear as blurred "Heat Zones" on the physical map table at the base, rather than precise mini-map icons.

---

## 3. SPARKY (THE WEAVER-BOT)
Sparky is a physical entity managed via the **Weaver’s Watch**.

### **Behavioral Logic**
* **Active Looting**: Sparky physically detaches to gather resources (wood, metal, stone) based on Watch filters. There is no passive "magnet" looting.
* **The Panic Stun (Passive Guardian)**:
    * **Trigger**: Automatically fires exactly before the Weaver takes lethal damage.
    * **Proximity Rule**: Guaranteed protection only when Sparky is on the Weaver's back. If detached, it only fires if Sparky is within a specific distance.
    * **Buff**: Grants the Weaver a temporary **Movement Speed Multiplier** (1.5x) to facilitate escape.
    * **Cost**: A **4-hour real-time cooldown** applies once triggered.
    * **Boss Restriction**: Sparky’s stun is **disabled** during Boss encounters.

### **Permanent Upgrades (Inherited)**
* **Leg Servos**: Increases scuttling/gathering speed.
* **Capacitor Tweak**: Reduces the 4-hour cooldown.
* **Deep-Scan**: Detects "Blight Veins" (dungeons) and hidden vents.

---

## 4. ATTRITION & TRAP SYSTEM
Weavers utilize a "Long Game" strategy to whittle down the finite Blight population.

* **Fixed Inventory**: Every Weaver carries exactly **one of each** trap type (1x Vine-Snare, 1x Glass-Spike, 1x Noisemaker). No crafting is permitted mid-dungeon.
* **Permanent Crippling**: Traps cause permanent damage/slowing to enemies. A solo player can repeatedly lure a pack into traps over several days to eventually win.
* **Trap Roles**:
    * **Vine-Snare**: Roots an enemy for 5 seconds.
    * **Glass-Spikes**: Permanently damages feet, reducing movement speed.
    * **Noisemaker**: Lures packs away or into environmental hazards.

---

## 5. THE BLIGHT HIVE (AI)
### **Pack Intelligence**
* **Coordination**: Packs use "Engagement Slots" to flank and surround players.
* **The Alpha**: The central intelligence of a pack. If killed, subordinates revert to simple, non-tactical AI.
* **Evolution**: If a lone survivor from a pack escapes, it can evolve into a new **Feral Alpha** and rebuild a pack over 2–3 in-game days.

### **Scaling (1–16 Players)**
* **Blight Storm**: High player density triggers heavy fog/darkness, reducing visibility to force coordination.
* **Alpha Mutators**: As player count rises, Alphas grant subordinates **Hardened Bark** (extra hits required) or **Shadow-Step** (dash-dodging).

---

## 6. BASE & BLIGHT NIGHT

### **Blight Night (Weekly Friday Event)**
* **Mechanic**: A siege by non-pack "Horde" enemies. Difficulty scales with world age, not player count.
* **Opt-In Rewards**: Physical defense earns **Pure Scarf-Thread**. This is dropped randomly by enemies during the event. Automated fortifications (walls, spikes, pits) can defend the base while players are offline.
* **Soft Game Over**: If the **Heart-Stone** core is destroyed, players respawn at random, distant map edges. Reclaiming the base requires a "Dungeon Crawl" through their own corrupted halls.

---

## 7. DUNGEONS (BLIGHT ARTERIES) & BOSSES
### **Organic Scaling**
* **Solo Play**: Hidden vents and crawlspaces open for solo players to bypass large "Raid" packs via stealth. Sparky can be commanded to hold pressure plates while the Weaver crosses.
* **Multiplayer Raids**: Requires "Synchro-Coordination" where squads must split up to activate simultaneous triggers.

### **The Strain Heart (Boss)**
* **Segmented Vessels**: Boss health is tied to three physical vessels. Breaking one creates a **permanent checkpoint**.
* **Escalation**: The boss mutates with every broken vessel, gaining speed, new attacks, or "Blight-Fog" abilities.
* **Regeneration**: While players are away, the active vessel slowly heals (5%/hour), requiring players to re-engage quickly after a wipe.

---

## 8. TECHNICAL STACK & MULTIPLAYER

* **Platform**: PC (Steam), iOS, and Android.
* **P2P State Management**: **Gun.js** for decentralized, serverless data syncing between devices.
* **Persistence**: **CRDT** (Conflict-free Replicated Data Types) for merging offline/online changes (e.g., world deltas, trap placement, pack tagging).

---

## 9. MASS-SCALE ROBUSTNESS & MONETIZATION
* **Zero-Cost Scaling**: The game utilizes "Cellular Scaling." Each 16-player instance is an isolated P2P mesh. Total player count does not increase infrastructure costs.
* **Discovery Tiers**:
    * **Steam Players**: Utilize Steam Matchmaking Lobbies for P2P discovery.
    * **Mobile Players**: Utilize Firebase (Free Tier) or PeerJS for signaling.
* **Aesthetic Verification**: Signed Store Receipts (Apple/Google/Steam) are gossiped via Gun.js to other players to validate owned skins without a central database.
* **Network Resilience**: Automatic "Master" reelection via CRDT log consensus in the event of a host disconnect.