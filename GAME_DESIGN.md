# 📜 BLIGHT: COMPREHENSIVE GAME DESIGN DOCUMENT (V1.2)

## 1. VISION & CORE PILLARS
* **Vulnerability & Precision**: Players are "Weaver" children, physically outmatched by the Blight. Survival depends on stealth, tactical trap placement, and Sparky's assistance.
* **The Companion (Sparky)**: A physical, autonomous Spider-Bot that manages automation and life-saving defense.
* **Persistent High Stakes**: A finite enemy population and a "Soft Game Over" ensure every victory and defeat is meaningful.
* **Distributed Architecture**: A serverless, 1–16 player experience with full cross-play between PC (Steam) and Mobile (iOS/Android).

---

## 2. THE WEAVER (PROTAGONIST)
### **Movement & Speed**
* **Predator Burst Vulnerability (D10)**: Wild Soot-Walkers roam slowly (~90) and stalk cautiously, then sprint faster than the Weaver (~175–185 vs 160) in short hunt bursts or when coordinated by an Alpha. Killing the Alpha or crippling feet with Glass-Spikes breaks their speed advantage—making stealth, traps, and environment essential without unfair instant deaths.
* **Dodge Roll**: Uses a "feel-based" cooldown with no UI icon. Over-use triggers a "stumble" animation, leaving the Weaver vulnerable.
* **Neural Skills (Permanent Unlocks — D14)**: Earned by purifying Blight Arteries; permanently unlocked (never wiped forever on death).
    * **Momentum**: Chain dodges faster.
    * **Silent Thread**: Reduced noise footprint for stealth.

### **Combat & Tracking**
* **Dual Arrow System**:
    * **Damage Arrows**: Infinite White-Root arrows. Hold-to-charge draw mechanic where damage (8–30) and speed scale with draw time. Full draw looses a penetrating Holy arrow.
    * **Tracking Arrows (D11)**: Limited to 3 charges per expedition, **recharged for free** at the Heart-Stone or any placed **Heart-Beacon**. Deals low damage but tags enemies.
* **Tracking Benefits**: Tagged enemies take +25% damage from all sources (cleanly countering Echo-Mind adaptive resistance). Sparky pulses red when in proximity and pulses tagged enemies through fog/on-screen alongside blurred Heat Zones on the minimap and Map Table.

---

## 3. SPARKY (THE WEAVER-BOT)
Sparky is a physical entity managed via the **Weaver’s Watch**.

### **Behavioral Logic**
* **Active Looting**: Sparky physically detaches to gather resources (wood, metal, stone) based on Watch filters. There is no passive "magnet" looting.
* **The Panic Stun (Passive Guardian)**:
    * **Trigger**: Automatically fires exactly before the Weaver takes lethal damage.
    * **Proximity Rule**: Guaranteed protection only when Sparky is on the Weaver's back. If detached, it only fires if Sparky is within a specific distance.
    * **Buff**: Grants the Weaver a temporary **Movement Speed Multiplier** (1.5x) to facilitate escape.
    * **Cost (D12)**: A **10–15 minute active-playtime cooldown** applies once triggered (upgradable down to ~5 minutes via Capacitor Tweak).
    * **Boss Restriction**: Sparky’s stun is **disabled** during Boss encounters.

### **Permanent Upgrades (Inherited)**
* **Leg Servos**: Increases scuttling/gathering speed.
* **Capacitor Tweak**: Reduces the Panic Stun active-play cooldown down toward ~5 minutes.
* **Deep-Scan**: Detects "Blight Veins" (dungeons) and hidden vents.

---

## 4. ATTRITION & TRAP SYSTEM
Weavers utilize a "Long Game" strategy to whittle down the finite Blight population.

* **Fixed Inventory & Forward Outposts (D11)**: Every Weaver carries **one of each** trap type (1x Vine-Snare, 1x Glass-Spike, 1x Noisemaker). No crafting is permitted mid-dungeon. Traps can be restocked at the Heart-Stone **or at any placed Heart-Beacon** (forward supply outposts), alongside free Tracking Arrow recharges.
* **Permanent Crippling**: Traps cause permanent damage/slowing to enemies (breaking wild Predator Burst speed). A solo player can repeatedly lure a pack into traps to whittle them down.
* **Trap Roles**:
    * **Vine-Snare**: Roots an enemy for 5 seconds.
    * **Glass-Spikes**: Permanently damages feet, reducing movement speed.
    * **Noisemaker**: Lures packs away or into environmental hazards.
* **Echo-Mind Adaptation (D15)**: Adaptive damage resistance (capped at 35%) is visibly telegraphed on adapted enemies (bark/metallic sheen) and via a HUD/Watch indicator (*"Echo-Mind adapting to Pierce"*), countered cleanly by Tracking Arrows, full-draw White-Root (`HOLY`), Sparky, or traps.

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
* **Event Schedule & Triggers (D12/D13)**:
    * **Gameplay-Driven Siege**: Blight Night is purely gameplay-driven (no Friday UTC real-world schedule and zero offline Heart-Stone destruction). Purifying a Blight Artery triggers **Dusk Threat** and starts a **generous 3–5 minute prep countdown once the Weaver returns near Hollow Haven**, giving time to build/repair fortifications before the waves arrive (also triggerable via debug hotkey `F1`).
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
* **Decoupled Axes**: The Weaver can run north while aiming south. Movement velocity and aim facing are decoupled.

### **Sprite Architecture: Single Body Sprite + Bow Overlay (Decision D4)**
Rather than an error-prone legs/torso split, the Weaver uses:
1. **Full-Body Sprite (`weaver_idle` / `weaver_walk`)**:
   * Faces the **aim direction** using crisp 8-direction snap rendering (no runtime `setAngle()`).
   * Plays a walk-cycle animation whose playback speed scales with movement velocity (`clamp(speed / 16, 4, 12)`).
   * When moving opposite to the aim vector, plays the walk cycle in reverse (`playReverse`) for a smooth backpedal animation.
2. **Bow & Hands Overlay (`bow_overlay`)**:
   * Positioned at the Weaver's hand offset (front/behind based on facing direction).
   * Rendered from 3 hand-drawn angles (East, North-East, North) with horizontal/vertical flips for the remaining 5 angles.
   * Advances through 3 draw frames (`rest` → `half` → `full`) based on the bow draw charge progress.
3. **The Living Scarf**:
   * Rendered procedurally via a `Phaser.GameObjects.Graphics` ribbon with sine-wave flutter trailing opposite to velocity.
   * Color transitions from deep scarlet to desaturated ash grey as health depletes.

### **Why Snap Frames Instead of `setAngle()` Rotation**
* Runtime `setAngle()` rotation causes **sub-pixel aliasing** on 64×64 pixel art, producing blurry/crunchy edges.
* 8-direction snap maintains consistent, hand-crafted pixel art fidelity across PC and high-DPI mobile screens.
* Projectiles (arrows) are allowed to use `setRotation()` due to their small 16×16 size and high velocity.

### **Aim Input by Platform**
* **Keyboard + Mouse (PC)**: Aim vector = `atan2(mouseWorldY - playerY, mouseWorldX - playerX)`. Updated every frame from active mouse pointer. Left click or `F` holds bow draw.
* **Gamepad (Steam Deck / Controllers)**: Aim vector = right stick `(rightStick.x, rightStick.y)`. Falls back to movement direction when right stick is in deadzone (< 0.15). Right trigger or A button draws the bow.
* **Mobile (Touch)**: Left virtual joystick controls movement; right virtual joystick controls aim. Holding the right joystick draws the bow; releasing it looses the arrow.