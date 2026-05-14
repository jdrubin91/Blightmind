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

## 6 BLIGHT NIGHT: ENEMY DYNAMICS & THE KITING LOOP
* **The Horde (Non-Pack Entities)**:
    * **Movement Profile**: Unlike the lean, fast "Pack" predators found in the wild, the entities that appear during Blight Night are heavy and sluggish.
    * **The Speed Advantage**: For the only time in the game, the Weaver is naturally **faster** than the enemy. This allows players to "kite" the horde, leading them away from base walls and into turret fire.
* **The Sentry-Kiting Synergy**:
    * **Crowd Control**: Players use their superior speed to circle the base, drawing the attention of "Signal-Alphas" while the sentry turrets whittle down the smaller units.
    * **The "Panic Stun" Safety**: Because this isn't a dungeon boss, Sparky’s **Auto-Stun** remains active. If a Weaver is cornered while kiting, Sparky triggers the stun and speed buff (1.5x) to allow for a quick repositioning.
* **High-Value Elite Targets**:
    * **Signal-Alphas**: These units move slightly faster than the base horde and provide armor buffs to nearby enemies.
    * **The Bounty Hunt**: These elites are the only units during the siege that drop "Pure Scarf-Thread" and high-tier loot. Players must break formation and use their speed to "snipe" these units before they retreat.
* **Maintenance & Repair**:
    * **The Soft Loop**: Since the combat is less lethal, mobile players can focus on "Turret Health" and wall repairs.
    * **Resource Management**: If a turret is overwhelmed by the slow-moving crowd, a Weaver must use a **Noisemaker** trap to lure the mass away so repairs can begin.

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

## 10. TWIN-STICK MOVEMENT & ANIMATION

### **Movement Model**
* **Input**: True 360° omni-directional movement. Left stick / WASD controls the Weaver's movement vector. Right stick / Mouse cursor controls the **aim vector** independently.
* **Decoupled Axes**: The Weaver can run north while aiming south. Movement and facing are no longer coupled.

### **Sprite Architecture: Two Free Sprites (No Container)**
The Weaver is rendered as two independent `Phaser.Physics.Arcade.Sprite` objects positioned at the same world coordinate each frame — **not** a `Phaser.Container`. Containers add a per-frame matrix recalculation that scales poorly on low-end mobile GPUs when multiplied across 16 players + companions.

* **Legs Sprite** (`player_legs_atlas`):
    * Plays a walk cycle animation whose **frame rate scales with velocity magnitude** (idle → walk → run).
    * Uses **8-direction snap rendering**: 5 hand-drawn directions (N, NE, E, SE, S) × mirroring = 8 visual angles. The sprite selects the closest snap-angle to the velocity vector using `Math.round(angle / (PI/4))`.
    * When velocity is zero, the legs show an idle pose (frame 0 of the current direction).

* **Torso Sprite** (`player_torso_atlas`):
    * Rendered on top of legs at the same `(x, y)` but **faces the aim direction independently**.
    * Uses the same **8-direction snap** technique (5 drawn angles + 3 mirrored).
    * Shows the bow draw state: a tinted or alternate frame set when `drawHeld` is active.

### **Why Snap Frames Instead of `setAngle()` Rotation**
* Runtime `setAngle()` rotation causes **sub-pixel aliasing** on low-resolution pixel art, producing blurry/crunchy edges — especially noticeable on mobile screens at native DPI.
* 8-direction snap looks intentionally crisp and is consistent with the art style.
* Total art requirement: **5 directions × ~6 walk frames × 2 layers = 60 frames**, stored in two small atlas spritesheets. This is cheaper than a single large rotated atlas.

### **Aim Input by Platform**
* **Keyboard + Mouse (PC)**: Aim vector = `atan2(mouseWorldY - playerY, mouseWorldX - playerX)`. Updated every frame from `scene.input.activePointer`.
* **Gamepad (Steam Deck / Controllers)**: Aim vector = right stick `(rightStick.x, rightStick.y)`. Falls back to movement direction when right stick is idle.
* **Mobile (Touch)**: Aim vector = right-side virtual joystick. Left half = movement, right half = aim + draw. Releasing the right joystick fires the arrow (replaces the `drawRelease` key-up event).