import Phaser from 'phaser';

/** Sparky's permanent upgrades. Inherited across deaths, bought via Weaver's Watch. */
export interface SpiderBotUpgrades {
    /** Increases scuttling/gathering speed. Each level adds +20 to speed. */
    legServos: number;
    /** Each level reduces the 4-hour cooldown by 30 minutes. Max 3 levels. */
    capacitorTweak: number;
    /** Unlocks detection of Blight Arteries and hidden vents on the Map Table. */
    deepScan: boolean;
}

/**
 * SpiderBot (The Weaver-Bot / Sparky)
 *
 * Follows the Weaver and provides two core services:
 *  1. Auto-attack on nearby enemies.
 *  2. Passive Guardian — automatically fires an AOE stun the instant the
 *     Weaver would take lethal damage (instead of dying). This is NOT
 *     player-triggered; the CombatScene calls `checkPreLethalIntercept()`
 *     before applying damage.
 *
 * V1.2 Changes:
 *  - Removed `triggerPanicStun()` (was player-invoked via Spacebar).
 *  - Panic Stun is now fully passive via `checkPreLethalIntercept()`.
 *  - Cooldown changed from 3 min to 4 hours, stored as a UTC wall-clock
 *    timestamp so it persists correctly across device sleep/wake cycles.
 *  - Added `isBossEncounterActive` flag — stun is disabled in boss fights.
 *  - Added `isDetached` flag — proximity check applies when Sparky is looting.
 *  - Added looting stubs for Weaver's Watch integration.
 *  - Added `upgrades` object for permanent progression.
 */
export class SpiderBot extends Phaser.Physics.Arcade.Sprite {
    private target: Phaser.GameObjects.Sprite;
    private followDistance: number = 50;
    private lastAttackTime: number = 0;

    /**
     * UTC wall-clock timestamp (ms) of when the Panic Stun last fired.
     * Initialized far in the past so the stun is ready at game start.
     * Stored as UTC so device sleep/wake does not corrupt the countdown.
     */
    private lastStunTriggeredAt: number = 0;

    /** Set to true by DungeonScene/StrainHeart boss — disables Panic Stun. */
    public isBossEncounterActive: boolean = false;

    /**
     * Set to true when Sparky physically detaches to loot a resource node.
     * When detached, the Panic Stun fires only if Sparky is within
     * PANIC_STUN_PROXIMITY_RADIUS of the Weaver.
     */
    public isDetached: boolean = false;

    public upgrades: SpiderBotUpgrades = {
        legServos:       0,
        capacitorTweak:  0,
        deepScan:        false
    };

    // ─── Constants ────────────────────────────────────────────────────────────
    private static readonly BASE_SPEED             = 112;  // 0.7× player speed
    private static readonly BASE_COOLDOWN_MS       = 4 * 60 * 60 * 1000; // 4 hours
    private static readonly COOLDOWN_PER_UPGRADE_MS = 30 * 60 * 1000;    // 30 min per level
    private static readonly PANIC_STUN_RADIUS      = 200;
    /** Max distance (px) for detached-Sparky to still trigger the stun. */
    private static readonly PANIC_STUN_PROXIMITY_RADIUS = 150;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: Phaser.GameObjects.Sprite
    ) {
        super(scene, x, y, 'player_atlas', 32);
        this.target = target;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(64, 64);
        this.setDisplaySize(32, 32);
    }

    // ─── Per-frame update ────────────────────────────────────────────────────

    public update(_time: number, _delta: number) {
        if (!this.active || !this.target.active) return;

        if (!this.isDetached) {
            this.followTarget();
        }

        // Request the scene to find us a nearby attack target
        this.scene.events.emit('spider_bot_request_target', this);
    }

    private followTarget() {
        const speed = SpiderBot.BASE_SPEED + this.upgrades.legServos * 20;
        const distance = Phaser.Math.Distance.Between(
            this.x, this.y, this.target.x, this.target.y
        );

        if (distance > this.followDistance) {
            const angle = Math.atan2(
                this.target.y - this.y,
                this.target.x - this.x
            );
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        } else {
            this.setVelocity(0, 0);
        }
    }

    // ─── Auto-attack ─────────────────────────────────────────────────────────

    public performAttack(enemy: any, time: number) {
        if (time - this.lastAttackTime > 1000) {
            this.scene.events.emit('spider_bot_attack', enemy);
            this.lastAttackTime = time;
            this.setTint(0x00ffff);
            this.scene.time.delayedCall(100, () => this.clearTint());
        }
    }

    // ─── Passive Guardian (Panic Stun) ───────────────────────────────────────

    /**
     * Called by CombatScene BEFORE applying `incomingDamage` to the Weaver.
     *
     * If the hit would be lethal AND the stun is off cooldown AND conditions
     * are met, this method:
     *  1. Fires the AOE stun (emits `panic_stun` event for the scene to handle).
     *  2. Grants the Weaver 1.5× movement speed (emitted as `panic_stun_speed_buff`).
     *  3. Starts the 4-hour UTC cooldown.
     *  4. Returns `true` so CombatScene knows to block the killing blow.
     *
     * Returns `false` if the stun did not fire (damage is applied normally).
     */
    public checkPreLethalIntercept(
        playerHealth: number,
        incomingDamage: number
    ): boolean {
        // Only intercept if the hit would be lethal
        if (playerHealth - incomingDamage > 0) return false;

        // Disabled entirely during boss encounters
        if (this.isBossEncounterActive) return false;

        // Cooldown check (wall-clock UTC)
        if (!this.isStunReady()) return false;

        // Proximity check when Sparky is detached from the Weaver
        if (this.isDetached) {
            const dist = Phaser.Math.Distance.Between(
                this.x, this.y, this.target.x, this.target.y
            );
            if (dist > SpiderBot.PANIC_STUN_PROXIMITY_RADIUS) return false;
        }

        // ── Fire the stun ──
        this.lastStunTriggeredAt = Date.now();

        this.scene.events.emit('panic_stun', {
            x:      this.x,
            y:      this.y,
            radius: SpiderBot.PANIC_STUN_RADIUS
        });

        this.scene.events.emit('panic_stun_speed_buff', { multiplier: 1.5 });

        // Visual burst
        const circle = this.scene.add.circle(
            this.x, this.y, SpiderBot.PANIC_STUN_RADIUS, 0x00ffff, 0.3
        );
        this.scene.tweens.add({
            targets: circle,
            alpha:    0,
            scale:    1.5,
            duration: 500,
            onComplete: () => circle.destroy()
        });

        console.log('[SpiderBot] The Unravelling paused — Ancient Light released.');
        return true;
    }

    // ─── Cooldown helpers ────────────────────────────────────────────────────

    /** True when the Panic Stun is off cooldown. */
    public isStunReady(): boolean {
        return Date.now() - this.lastStunTriggeredAt >= this.getCooldownDurationMs();
    }

    /** Effective cooldown in ms, reduced by Capacitor Tweak upgrades. */
    public getCooldownDurationMs(): number {
        const reduction = Math.min(this.upgrades.capacitorTweak, 3) *
            SpiderBot.COOLDOWN_PER_UPGRADE_MS;
        return SpiderBot.BASE_COOLDOWN_MS - reduction;
    }

    /** Milliseconds until the Panic Stun is ready again. 0 = ready now. */
    public getCooldownRemainingMs(): number {
        const elapsed = Date.now() - this.lastStunTriggeredAt;
        return Math.max(0, this.getCooldownDurationMs() - elapsed);
    }

    // ─── Weaver's Watch: Looting stubs ───────────────────────────────────────

    /**
     * Detaches Sparky to gather resources at the given world position.
     * Called by WeaversWatch when the player issues a loot command.
     */
    public startLooting(targetX: number, targetY: number) {
        this.isDetached = true;
        console.log(`[SpiderBot] Detaching to gather resources at [${targetX}:${targetY}].`);
        // TODO (Phase 6): Navigate to targetX/targetY, gather, then call returnToPlayer()
    }

    /**
     * Returns Sparky to the Weaver and re-attaches.
     * Called automatically after looting completes, or by player via Watch.
     */
    public returnToPlayer() {
        this.isDetached = false;
        console.log('[SpiderBot] Returning to the Weaver. The Deep-Pulse fades.');
    }

    // ─── Save / Load (for CRDT serialisation) ────────────────────────────────

    public serialize() {
        return {
            lastStunTriggeredAt: this.lastStunTriggeredAt,
            upgrades:            { ...this.upgrades }
        };
    }

    public deserialize(data: ReturnType<SpiderBot['serialize']>) {
        this.lastStunTriggeredAt = data.lastStunTriggeredAt ?? 0;
        this.upgrades            = { ...this.upgrades, ...data.upgrades };
    }
}
