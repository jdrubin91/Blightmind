import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';

/** Sparky's permanent upgrades. Inherited across deaths, bought via Weaver's Watch. */
export interface SpiderBotUpgrades {
    /** Increases scuttling/gathering speed. Each level adds +20 to speed. */
    legServos: number;
    /** Reduces active Panic Stun cooldown from 12 min down toward 5 min. Max 3 levels. */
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
    public isPerched: boolean = false;
    public isLooting: boolean = false;
    public lootingTarget: { x: number; y: number } | null = null;
    public lootProgressMs: number = 0;
    public heldLootThreads: number = 0;
    public behaviorMode: 'follow' | 'guard' | 'patrol' = 'follow';
    private guardAnchor: { x: number; y: number } | null = null;
    private patrolAngle: number = 0;
    private lastTaggedPulseCheckTime: number = 0;
    private isTagPulsing: boolean = false;
    private pulseColorPhase: boolean = false;
    private shadow?: Phaser.GameObjects.Image;

    public upgrades: SpiderBotUpgrades = {
        legServos:       0,
        capacitorTweak:  0,
        deepScan:        false
    };

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: Phaser.GameObjects.Sprite
    ) {
        const hasSparky = scene.textures?.exists('sparky');
        super(scene, x, y, hasSparky ? 'sparky' : 'player_atlas', hasSparky ? undefined : 32);
        this.target = target;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(20, 16);
        if (typeof (this as any).setOffset === 'function') {
            (this as any).setOffset(2, 4);
        }

        if (scene.textures?.exists('shadow') && typeof scene.add?.image === 'function') {
            this.shadow = scene.add.image(x, y + 6, 'shadow');
            this.shadow.setOrigin(0.5, 0.5);
            this.shadow.setDepth(this.depth - 1);
        }
    }

    // ─── Per-frame update ────────────────────────────────────────────────────

    public update(_time: number, delta: number) {
        if (!this.active || !this.target.active) {
            this.syncShadow(false);
            return;
        }

        if (this.isLooting && this.lootingTarget) {
            this.handleLootingUpdate(delta);
        } else if (this.isDetached) {
            this.handleReturningUpdate();
        } else if (this.behaviorMode === 'guard') {
            this.guardUpdate();
        } else if (this.behaviorMode === 'patrol') {
            this.patrolUpdate(delta);
        } else {
            this.followTarget();
        }

        // Request the scene to find us a nearby attack target
        this.scene.events?.emit?.(Events.SPIDER_BOT_REQUEST_TARGET, this);
    }

    public setBehaviorMode(mode: 'follow' | 'guard' | 'patrol', anchorX?: number, anchorY?: number): void {
        this.behaviorMode = mode;
        if (mode === 'guard') {
            this.guardAnchor = {
                x: anchorX ?? this.x,
                y: anchorY ?? this.y
            };
            this.isPerched = false;
            if (this.scene?.textures?.exists?.('sparky') && typeof this.setTexture === 'function') {
                this.setTexture('sparky');
            }
            this.setVelocity(0, 0);
        } else {
            this.guardAnchor = null;
        }
    }

    public getBehaviorMode(): 'follow' | 'guard' | 'patrol' {
        return this.behaviorMode;
    }

    public getGuardAnchor(): { x: number; y: number } | null {
        return this.guardAnchor ? { ...this.guardAnchor } : null;
    }

    private guardUpdate(): void {
        this.isPerched = false;
        const anchor = this.guardAnchor ?? { x: this.target.x, y: this.target.y };
        const dx = anchor.x - this.x;
        const dy = anchor.y - this.y;
        const dist = Math.hypot(dx, dy);
        const speed = GameConfig.sparky.baseSpeed + this.upgrades.legServos * GameConfig.sparky.legServoSpeedBonus;
        if (dist > 6) {
            const angle = Math.atan2(dy, dx);
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
            this.updateScuttleAnimation(dx, dy);
        } else {
            this.setVelocity(0, 0);
            const animKey = 'sparky_idle_south';
            if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists(animKey)) {
                this.anims.play(animKey, true);
            }
        }
        if (typeof this.setDepth === 'function') {
            this.setDepth(this.y);
        }
        this.syncShadow(this.active && this.visible);
    }

    private patrolUpdate(delta: number): void {
        this.isPerched = false;
        this.patrolAngle = (this.patrolAngle + (delta / 1000) * 1.4) % (Math.PI * 2);
        const orbitRadius = this.followDistance * 1.35;
        const goalX = this.target.x + Math.cos(this.patrolAngle) * orbitRadius;
        const goalY = this.target.y + Math.sin(this.patrolAngle) * orbitRadius;
        const dx = goalX - this.x;
        const dy = goalY - this.y;
        const dist = Math.hypot(dx, dy);
        const speed = GameConfig.sparky.baseSpeed + this.upgrades.legServos * GameConfig.sparky.legServoSpeedBonus;
        if (dist > 10) {
            const angle = Math.atan2(dy, dx);
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        } else {
            this.setVelocity(0, 0);
        }
        if (typeof this.setDepth === 'function') {
            this.setDepth(this.y);
        }
        this.syncShadow(this.active && this.visible);
    }

    private syncShadow(visible: boolean) {
        if (!this.shadow) return;
        this.shadow.setVisible(visible);
        if (visible) {
            this.shadow.setPosition(this.x, this.y + 6);
            this.shadow.setDepth(this.depth - 1);
        }
    }

    private followTarget() {
        const speed = GameConfig.sparky.baseSpeed + this.upgrades.legServos * GameConfig.sparky.legServoSpeedBonus;
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const distance = Math.hypot(dx, dy);

        // Perched state: within 24px, snap to Weaver's back
        if (distance <= 24) {
            this.isPerched = true;
            this.setVelocity(0, 0);

            const targetAny = this.target as any;
            const aimDir = typeof targetAny.getAimDirection === 'function' ? targetAny.getAimDirection() : 'south';

            let ox = 0;
            let oy = -18;
            let behind = true;

            if (aimDir === 'north') {
                oy = -12;
                behind = false;
            } else if (aimDir === 'east' || aimDir === 'north-east' || aimDir === 'south-east') {
                ox = -7;
                oy = -16;
                behind = true;
            } else if (aimDir === 'west' || aimDir === 'north-west' || aimDir === 'south-west') {
                ox = 7;
                oy = -16;
                behind = true;
            }

            if (typeof this.setPosition === 'function') {
                this.setPosition(this.target.x + ox, this.target.y + oy);
            } else {
                this.x = this.target.x + ox;
                this.y = this.target.y + oy;
            }
            const targetDepth = typeof targetAny.depth === 'number' ? targetAny.depth : this.target.y;
            if (typeof this.setDepth === 'function') {
                this.setDepth(behind ? targetDepth - 1 : targetDepth + 1);
            }

            if (this.scene.textures?.exists('sparky_perched') && typeof this.setTexture === 'function') {
                this.setTexture('sparky_perched');
                if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists('sparky_perched_blink')) {
                    this.anims.play('sparky_perched_blink', true);
                }
            }
            this.syncShadow(false);
            return;
        }

        if (this.isPerched && distance > 28) {
            this.isPerched = false;
            if (this.scene.textures?.exists('sparky') && typeof this.setTexture === 'function') {
                this.setTexture('sparky');
            }
        }

        if (!this.isPerched) {
            if (distance > this.followDistance) {
                const angle = Math.atan2(dy, dx);
                this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

                let dir = 'south';
                const deg = (angle * 180) / Math.PI;
                if (deg >= -45 && deg < 45) dir = 'east';
                else if (deg >= 45 && deg < 135) dir = 'south';
                else if (deg >= -135 && deg < -45) dir = 'north';
                else dir = 'west';

                const animKey = `sparky_scuttle_${dir}`;
                if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists(animKey)) {
                    this.anims.play(animKey, true);
                }
            } else {
                this.setVelocity(0, 0);
                const animKey = 'sparky_idle_south';
                if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists(animKey)) {
                    this.anims.play(animKey, true);
                }
            }
            if (typeof this.setDepth === 'function') {
                this.setDepth(this.y);
            }
            this.syncShadow(this.active && this.visible);
        }
    }

    // ─── Auto-attack ─────────────────────────────────────────────────────────

    public performAttack(enemy: any, time: number) {
        if (time - this.lastAttackTime > 1000) {
            this.scene.events.emit(Events.SPIDER_BOT_ATTACK, enemy);
            this.lastAttackTime = time;
            if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists('sparky_zap')) {
                this.anims.play('sparky_zap', true);
            } else {
                this.setTint(0x00ffff);
                this.scene.time.delayedCall(100, () => this.clearTint());
            }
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
            if (dist > GameConfig.sparky.panicStunProximityRadius) return false;
        }

        // ── Fire the stun ──
        this.lastStunTriggeredAt = Date.now();

        this.scene.events.emit(Events.PANIC_STUN, {
            x:      this.x,
            y:      this.y,
            radius: GameConfig.sparky.panicStunRadius
        });

        this.scene.events.emit(Events.PANIC_STUN_SPEED_BUFF, {
            multiplier: GameConfig.sparky.panicStunSpeedBuffMultiplier
        });

        // Visual burst: use panic_ring sprite if available, fallback to circle
        if (this.scene.textures?.exists('panic_ring') && typeof this.scene.add?.sprite === 'function') {
            const ring = this.scene.add.sprite(this.x, this.y, 'panic_ring');
            if (typeof (ring as any).setBlendMode === 'function') {
                (ring as any).setBlendMode(Phaser.BlendModes.ADD);
            }
            ring.setScale(0.2);
            if (this.scene.tweens?.add) {
                this.scene.tweens.add({
                    targets: ring,
                    scale: 3.125,
                    alpha: 0,
                    duration: 600,
                    onComplete: () => ring.destroy()
                });
            }
        } else if (this.scene.add && typeof this.scene.add.circle === 'function') {
            const circle = this.scene.add.circle(
                this.x, this.y, GameConfig.sparky.panicStunRadius, 0x00ffff, 0.3
            );
            if (this.scene.tweens?.add) {
                this.scene.tweens.add({
                    targets: circle,
                    alpha:    0,
                    scale:    1.5,
                    duration: 500,
                    onComplete: () => circle.destroy()
                });
            }
        }

        console.log('[SpiderBot] The Unravelling paused — Ancient Light released.');
        return true;
    }

    public getIsPerched(): boolean {
        return this.isPerched;
    }

    public destroy(fromScene?: boolean) {
        if (this.shadow) {
            this.shadow.destroy();
            this.shadow = undefined;
        }
        super.destroy(fromScene);
    }

    // ─── Cooldown helpers ────────────────────────────────────────────────────

    /** True when the Panic Stun is off cooldown. */
    public isStunReady(): boolean {
        return Date.now() - this.lastStunTriggeredAt >= this.getCooldownDurationMs();
    }

    /** Effective cooldown in ms (12 min base -> 5 min max upgraded via Capacitor Tweak). */
    public getCooldownDurationMs(): number {
        const reduction = Math.min(this.upgrades.capacitorTweak, 3) *
            GameConfig.sparky.panicStunCooldownPerUpgradeMs;
        return Math.max(
            GameConfig.sparky.panicStunMinCooldownMs,
            GameConfig.sparky.panicStunCooldownMs - reduction
        );
    }

    /** Milliseconds until the Panic Stun is ready again. 0 = ready now. */
    public getCooldownRemainingMs(): number {
        const elapsed = Date.now() - this.lastStunTriggeredAt;
        return Math.max(0, this.getCooldownDurationMs() - elapsed);
    }

    // ─── Weaver's Watch: Looting & Tag Proximity ──────────────────────────────
    public startLooting(targetX: number, targetY: number) {
        this.isDetached = true;
        this.isLooting = true;
        this.isPerched = false;
        this.lootingTarget = { x: targetX, y: targetY };
        this.lootProgressMs = 0;
        if (this.scene?.textures?.exists?.('sparky') && typeof this.setTexture === 'function') {
            this.setTexture('sparky');
        }
        console.log(`[SpiderBot] Detaching to gather resources at [${targetX}:${targetY}].`);
    }

    public returnToPlayer() {
        this.isDetached = false;
        this.isLooting = false;
        this.lootingTarget = null;
        this.lootProgressMs = 0;
        if (this.behaviorMode === 'guard') {
            this.setBehaviorMode('follow');
        }
        console.log('[SpiderBot] Returning to the Weaver. The Deep-Pulse fades.');
    }

    private handleLootingUpdate(delta: number) {
        if (!this.lootingTarget) return;

        this.isPerched = false;
        const speed = GameConfig.sparky.baseSpeed + this.upgrades.legServos * GameConfig.sparky.legServoSpeedBonus;
        const dx = this.lootingTarget.x - this.x;
        const dy = this.lootingTarget.y - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 14) {
            const angle = Math.atan2(dy, dx);
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
            this.updateScuttleAnimation(dx, dy);
        } else {
            this.setVelocity(0, 0);
            if (this.anims?.exists?.('sparky_zap')) {
                this.anims.play('sparky_zap', true);
            }
            this.lootProgressMs += delta;
            if (this.lootProgressMs >= 3000) {
                this.heldLootThreads += 8;
                this.isLooting = false;
                this.lootingTarget = null;
                this.lootProgressMs = 0;
                this.scene.events?.emit?.(Events.SPARKY_NODE_LOOTED);
            }
        }

        if (typeof this.setDepth === 'function') {
            this.setDepth(this.y);
        }
        this.syncShadow(this.active && this.visible);
    }

    private handleReturningUpdate() {
        this.isPerched = false;
        const speed = GameConfig.sparky.baseSpeed + this.upgrades.legServos * GameConfig.sparky.legServoSpeedBonus;
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 24) {
            const angle = Math.atan2(dy, dx);
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
            this.updateScuttleAnimation(dx, dy);
        } else {
            if (this.heldLootThreads > 0) {
                this.scene.events?.emit?.(Events.SPARKY_LOOT_DELIVERED, { threads: this.heldLootThreads });
                this.heldLootThreads = 0;
            }
            this.returnToPlayer();
        }

        if (typeof this.setDepth === 'function') {
            this.setDepth(this.y);
        }
        this.syncShadow(this.active && this.visible);
    }

    private updateScuttleAnimation(dx: number, dy: number) {
        const angle = Math.atan2(dy, dx);
        let dir = 'south';
        const deg = (angle * 180) / Math.PI;
        if (deg >= -45 && deg < 45) dir = 'east';
        else if (deg >= 45 && deg < 135) dir = 'south';
        else if (deg >= -135 && deg < -45) dir = 'north';
        else dir = 'west';

        const animKey = `sparky_scuttle_${dir}`;
        if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists(animKey)) {
            this.anims.play(animKey, true);
        }
    }

    public getIsTagPulsing(): boolean {
        return this.isTagPulsing;
    }

    public checkTaggedProximity(taggedPositions: { x: number; y: number }[], time: number): void {
        if (time - this.lastTaggedPulseCheckTime < GameConfig.sparky.tagPulseCheckIntervalMs) return;
        this.lastTaggedPulseCheckTime = time;

        const radius = GameConfig.sparky.tagPulseRadius;
        let nearestDist = Infinity;
        let nearbyCount = 0;
        for (const p of taggedPositions) {
            const dist = Math.hypot(p.x - this.x, p.y - this.y);
            if (dist <= radius) {
                nearbyCount++;
                if (dist < nearestDist) nearestDist = dist;
            }
        }

        const hasNearby = nearbyCount > 0;
        const wasPulsing = this.isTagPulsing;
        this.isTagPulsing = hasNearby;

        if (hasNearby) {
            this.pulseColorPhase = !this.pulseColorPhase;
            // Alternate teal (Old Engineer sensor) and crimson (tagged threat)
            const pulseTint = this.pulseColorPhase ? 0x3fb6b0 : 0xff3355;
            if (typeof this.setTint === 'function') {
                this.setTint(pulseTint);
            }

            if (this.scene?.add && typeof this.scene.add.circle === 'function') {
                const ring = this.scene.add.circle(this.x, this.y, 16, pulseTint, 0.35);
                if (typeof (ring as any).setDepth === 'function') {
                    (ring as any).setDepth(this.depth + 2);
                }
                if (this.scene.tweens?.add) {
                    this.scene.tweens.add({
                        targets: ring,
                        scale: 2.2,
                        alpha: 0,
                        duration: GameConfig.sparky.tagPulseDurationMs,
                        onComplete: () => ring.destroy()
                    });
                } else {
                    ring.destroy?.();
                }
            }

            if (this.scene?.time?.delayedCall) {
                this.scene.time.delayedCall(GameConfig.sparky.tagPulseDurationMs, () => {
                    if (this.active && typeof this.clearTint === 'function') this.clearTint();
                });
            }

            const pulsePayload = { active: true, count: nearbyCount, nearestDist };
            this.scene?.game?.events?.emit?.(Events.TAGGED_ENEMY_PULSE, pulsePayload);
            this.scene?.events?.emit?.(Events.TAGGED_ENEMY_PULSE, pulsePayload);
        } else if (wasPulsing) {
            if (typeof this.clearTint === 'function') this.clearTint();
            const pulsePayload = { active: false, count: 0, nearestDist: null };
            this.scene?.game?.events?.emit?.(Events.TAGGED_ENEMY_PULSE, pulsePayload);
            this.scene?.events?.emit?.(Events.TAGGED_ENEMY_PULSE, pulsePayload);
        }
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
