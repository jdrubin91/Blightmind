import Phaser from 'phaser';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { DebugFlags } from '../config/DebugFlags';
import { InputState, PlayerProfile } from '../types';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { BowOverlay } from './BowOverlay';
import {
    PLAYER_DIRECTIONS,
    PLAYER_IDLE_FRAME_COUNT,
    PLAYER_WALK_FRAME_COUNT,
    PLAYER_DODGE_FRAME_COUNT,
    PLAYER_HURT_FRAME_COUNT,
    PLAYER_STUMBLE_FRAME_COUNT,
    PLAYER_DEATH_FRAME_COUNT,
    PlayerDirection,
    playerFrameKey
} from '../core/PlayerSpriteConfig';

/**
 * TrackingArrow
 *
 * A lightweight projectile fired from the Weaver's Bow on `drawRelease`.
 * Travels in a straight line. On overlapping a Stalker, emits `enemy_tagged`
 * so the scene can update WorldState and the Map Table Heat Zones.
 * Self-destructs after 800ms or on first tag.
 *
 * Intentionally simple — all tag-state persistence is handled upstream
 * by the scene / WorldState (Task 1.4).
 */
export class TrackingArrow extends Phaser.Physics.Arcade.Image {
    private hasTagged: boolean = false;

    constructor(scene: Phaser.Scene, x: number, y: number, velX: number, velY: number) {
        super(scene, x, y, 'tracking_arrow');
        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setDepth(5);
        (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
        this.setVelocity(velX, velY);

        // Auto-expire after 800ms
        scene.time.delayedCall(800, () => this.expire());
    }

    /** Called by CombatScene's physics overlap when the arrow hits a Stalker. */
    public onHitEnemy(enemy: any) {
        if (this.hasTagged) return;
        this.hasTagged = true;

        this.scene.events.emit(Events.ENEMY_TAGGED, { enemyId: enemy.name ?? enemy.id, x: enemy.x, y: enemy.y });
        console.log('[TrackingArrow] The Weaver\'s thread finds its mark. Sparky stirs.');
        this.expire();
    }

    private expire() {
        this.setActive(false);
        this.setVisible(false);
        this.destroy();
    }
}

// ─── Neural Skill names ───────────────────────────────────────────────────────
export type NeuralSkill = 'momentum' | 'silentThread';

/**
 * Player (The Weaver Child)
 *
 * V1.2 Changes:
 *  - `neuralSkills` (Momentum, Silent Thread) are permanent Artery unlocks (D14).
 *  - Added Dodge Roll — feel-based cooldown, stumble animation on overuse
 *    (> 3 dodges within 2 s locks movement for 400 ms).
 *  - Replaced melee `performAttack()` with Bow system:
 *      • `drawHeld` tints the Weaver to show charging.
 *      • `drawRelease` fires a TrackingArrow in the facing direction.
 *  - Removed `input.attack` and `input.stun` references (both gone from InputState).
 *  - `onDeath()` preserves Neural Skills across death (D14).
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
    private combatEngine: CombatEngine;
    private inputManager: InputManager;
    private health: number = 100;
    private maxHealth: number = 100;
    private currentMaxHealth: number = 100;
    private healthScarf: Phaser.GameObjects.Graphics;
    private shadow?: Phaser.GameObjects.Image;
    private bowOverlay?: BowOverlay;
    private isDead: boolean = false;

    // ── Neural Skills ─────────────────────────────────────────────────────────
    public neuralSkills: Set<NeuralSkill> = new Set();

    // ── Dodge Roll ────────────────────────────────────────────────────────────
    public isRolling: boolean = false;
    private isStumbling: boolean = false;
    /** Timestamps (ms) of the last few dodge presses, for overuse detection. */
    private recentDodgeTimes: number[] = [];
    private static readonly DODGE_OVERUSE_WINDOW_MS = 2000;
    private static readonly DODGE_OVERUSE_THRESHOLD  = 3;
    private static readonly STUMBLE_DURATION_MS      = 400;
    private static readonly DODGE_IMPULSE            = 320; // 2× base speed

    // ── Bow ───────────────────────────────────────────────────────────────────
    private isDrawing: boolean = false;
    private drawStartTime: number = 0;
    private isSpeedBuffed: boolean = false;
    private projectileSystem: ProjectileSystem;
    private trackingArrows: number = GameConfig.bow.trackingCharges;
    private currentArrowType: 'damage' | 'tracking' = 'damage';
    /** World direction the Weaver last moved (for walk animation). */
    private facingX: number = 1;
    private facingY: number = 0;
    private facingDirection: PlayerDirection = 'south';
    /** Aim direction (from mouse/right stick). Used for arrow firing & torso snap. */
    private aimX: number = 0;
    private aimY: number = 1;
    private aimDirection: PlayerDirection = 'south';

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        combatEngine: CombatEngine,
        inputManager: InputManager,
        projectileSystem?: ProjectileSystem
    ) {
        super(scene, x, y, playerFrameKey('idle', 'south', 0));
        this.combatEngine = combatEngine;
        this.inputManager = inputManager;
        this.projectileSystem = projectileSystem ?? new ProjectileSystem(scene);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setOrigin(0.5, 0.85);
        this.setBodySize(20, 14);
        this.setOffset(22, 50);

        this.createAnimations();

        if (scene.textures?.exists('shadow') && typeof scene.add?.image === 'function') {
            this.shadow = scene.add.image(x, y, 'shadow');
            this.shadow.setOrigin(0.5, 0.5);
            this.shadow.setDepth(this.depth - 1);
        }

        if (scene.textures?.exists('bow_overlay')) {
            this.bowOverlay = new BowOverlay(scene, x, y);
        }

        this.healthScarf = scene.add.graphics();
        this.healthScarf.setDepth(this.depth - 1);

        if (scene.events && typeof scene.events.on === 'function') {
            scene.events.on(Events.PANIC_STUN_SPEED_BUFF, () => {
                this.applySpeedBuff();
            });
        }
    }

    // ─── Animation setup ─────────────────────────────────────────────────────

    private createAnimations() {
        if (this.scene.anims.exists('player_idle_south')) return;

        const hasDodge = this.scene.textures?.exists ? this.scene.textures.exists('weaver_dodge') : false;
        const hasHurt = this.scene.textures?.exists ? this.scene.textures.exists('weaver_hurt') : false;
        const hasStumble = this.scene.textures?.exists ? this.scene.textures.exists('weaver_stumble') : false;
        const hasDeath = this.scene.textures?.exists ? this.scene.textures.exists('weaver_death') : false;

        for (let dirIdx = 0; dirIdx < PLAYER_DIRECTIONS.length; dirIdx++) {
            const direction = PLAYER_DIRECTIONS[dirIdx];

            this.scene.anims.create({
                key: `player_idle_${direction}`,
                frames: this.buildAnimationFrames('idle', direction, PLAYER_IDLE_FRAME_COUNT),
                frameRate: 4,
                repeat: -1
            });

            this.scene.anims.create({
                key: `player_walk_${direction}`,
                frames: this.buildAnimationFrames('walk', direction, PLAYER_WALK_FRAME_COUNT),
                frameRate: 10,
                repeat: -1
            });

            if (hasDodge && typeof this.scene.anims.generateFrameNumbers === 'function') {
                this.scene.anims.create({
                    key: `player_dodge_${direction}`,
                    frames: this.scene.anims.generateFrameNumbers('weaver_dodge', {
                        start: dirIdx * PLAYER_DODGE_FRAME_COUNT,
                        end: dirIdx * PLAYER_DODGE_FRAME_COUNT + (PLAYER_DODGE_FRAME_COUNT - 1)
                    }),
                    frameRate: 18,
                    repeat: 0
                });
            }

            if (hasHurt && typeof this.scene.anims.generateFrameNumbers === 'function') {
                this.scene.anims.create({
                    key: `player_hurt_${direction}`,
                    frames: this.scene.anims.generateFrameNumbers('weaver_hurt', {
                        start: dirIdx * PLAYER_HURT_FRAME_COUNT,
                        end: dirIdx * PLAYER_HURT_FRAME_COUNT + (PLAYER_HURT_FRAME_COUNT - 1)
                    }),
                    frameRate: 10,
                    repeat: 0
                });
            }

            if (hasStumble && typeof this.scene.anims.generateFrameNumbers === 'function') {
                this.scene.anims.create({
                    key: `player_stumble_${direction}`,
                    frames: this.scene.anims.generateFrameNumbers('weaver_stumble', {
                        start: dirIdx * PLAYER_STUMBLE_FRAME_COUNT,
                        end: dirIdx * PLAYER_STUMBLE_FRAME_COUNT + (PLAYER_STUMBLE_FRAME_COUNT - 1)
                    }),
                    frameRate: 8,
                    repeat: -1
                });
            }

            if (hasDeath && typeof this.scene.anims.generateFrameNumbers === 'function') {
                this.scene.anims.create({
                    key: `player_death_${direction}`,
                    frames: this.scene.anims.generateFrameNumbers('weaver_death', {
                        start: dirIdx * PLAYER_DEATH_FRAME_COUNT,
                        end: dirIdx * PLAYER_DEATH_FRAME_COUNT + (PLAYER_DEATH_FRAME_COUNT - 1)
                    }),
                    frameRate: 8,
                    repeat: 0
                });
            }
        }
    }

    private buildAnimationFrames(
        animation: 'idle' | 'walk',
        direction: PlayerDirection,
        count: number
    ): Phaser.Types.Animations.AnimationFrame[] {
        return Array.from({ length: count }, (_, frame) => ({
            key: playerFrameKey(animation, direction, frame)
        }));
    }

    // ─── Per-frame update ─────────────────────────────────────────────────────

    public update(inputState?: InputState) {
        if (!this.active) return;

        const input = inputState ?? this.inputManager.poll();

        if (input.switchArrow) {
            this.switchArrowType();
        }

        // 0. Track aim direction (twin-stick: independent of movement)
        if (input.aimX !== 0 || input.aimY !== 0) {
            this.aimX = input.aimX;
            this.aimY = input.aimY;
            this.aimDirection = this.getDirectionFromVector(this.aimX, this.aimY);
        }

        // 1. Bow — draw charge state update
        const now = Date.now();
        let charge01 = 0;
        if (input.drawHeld) {
            if (!this.isDrawing) {
                this.isDrawing = true;
                this.drawStartTime = now;
            }
            charge01 = Math.min(1.0, (now - this.drawStartTime) / GameConfig.bow.fullDrawMs);
            if (charge01 >= 1.0) {
                this.setTint(0xffffff); // Full draw White-Root gleam
            } else {
                this.setTint(0xffdd88); // Warm glow while drawing
            }
        }

        // 2. Movement (blocked during stumble, roll, or full drawing lock)
        let currentSpeed = 0;
        if (!this.isStumbling && !this.isRolling) {
            let speed = this.neuralSkills.has('momentum') ? GameConfig.player.momentumSpeed : GameConfig.player.baseSpeed;
            if (this.isSpeedBuffed) speed *= GameConfig.sparky.panicStunSpeedBuffMultiplier;
            if (this.isDrawing) speed *= GameConfig.bow.drawSpeedMultiplier;
            currentSpeed = speed;

            this.combatEngine.applyVelocity(this as any, input.moveX, input.moveY, speed);
            this.updateFacing(input.moveX, input.moveY);
            // Twin-stick: sprite visually faces aim direction, walk cycle uses velocity
            this.playPlayerAnim(input.moveX, input.moveY, currentSpeed);
        } else if (!this.isRolling) {
            this.setVelocity(0, 0);
            if (this.anims && typeof this.anims.play === 'function') {
                if (this.isStumbling) {
                    const stumbleAnim = `player_stumble_${this.aimDirection}`;
                    if (this.scene?.anims?.exists(stumbleAnim)) {
                        this.anims.play(stumbleAnim, true);
                    } else {
                        this.anims.play(`player_idle_${this.aimDirection}`, true);
                    }
                } else {
                    this.anims.play(`player_idle_${this.aimDirection}`, true);
                }
            }
        }

        // 3. Dodge Roll
        if (input.dodge && !this.isStumbling && !this.isRolling) {
            this.performDodge();
        }

        // 4. Bow — fire on release (uses AIM direction, not movement direction)
        if (input.drawRelease && this.isDrawing) {
            const duration = now - this.drawStartTime;
            this.clearTint();
            this.isDrawing = false;

            if (duration < GameConfig.bow.minDrawMs) {
                console.log('[Player] Draw loosed too swiftly — the thread fizzles.');
            } else {
                const releaseCharge01 = Math.min(1.0, duration / GameConfig.bow.fullDrawMs);
                this.fireArrow(releaseCharge01);
            }
        }

        // 5. Scarf health visual
        this.drawScarf();

        // 6. Bow overlay visual
        if (this.bowOverlay) {
            this.bowOverlay.updateOverlay(
                this.x,
                this.y,
                this.aimDirection,
                charge01,
                this.depth,
                this.isDead,
                this.visible
            );
        }

        // 7. Shadow visual & depth sorting
        if (typeof this.setDepth === 'function') {
            this.setDepth(this.y);
        }
        if (this.shadow) {
            if (this.isDead || !this.visible) {
                this.shadow.setVisible(false);
            } else {
                this.shadow.setVisible(true);
                this.shadow.setPosition(this.x, this.y);
                this.shadow.setDepth(this.depth - 1);
            }
        }
    }

    // ─── Dodge Roll ───────────────────────────────────────────────────────────

    private performDodge() {
        const now = Date.now();

        // Trim timestamps outside the overuse window
        this.recentDodgeTimes = this.recentDodgeTimes.filter(
            t => now - t < Player.DODGE_OVERUSE_WINDOW_MS
        );
        this.recentDodgeTimes.push(now);

        if (this.recentDodgeTimes.length > Player.DODGE_OVERUSE_THRESHOLD) {
            // Overuse — trigger stumble
            this.recentDodgeTimes = [];
            this.triggerStumble();
            return;
        }

        // Normal dodge: burst in facing direction
        this.isRolling = true;
        const speed = Player.DODGE_IMPULSE;
        this.setVelocity(this.facingX * speed, this.facingY * speed);
        console.log('[Player] The Weaver rolls through the Steady Breath...');
        this.scene.events?.emit(Events.PLAYER_DODGE, { x: this.x, y: this.y });

        const dodgeDir = this.getDirectionFromVector(this.facingX, this.facingY);
        if (this.anims && typeof this.anims.play === 'function') {
            const dodgeAnim = `player_dodge_${dodgeDir}`;
            if (this.scene?.anims?.exists(dodgeAnim)) {
                this.anims.play(dodgeAnim, true);
            }
        }

        // Brief ghost tint
        this.setTint(0xaaddff);
        if (this.scene?.time && typeof this.scene.time.delayedCall === 'function') {
            this.scene.time.delayedCall(120, () => { if (this.active && !this.isDrawing) this.clearTint(); });
            this.scene.time.delayedCall(330, () => { if (this.active) this.isRolling = false; });
        } else {
            this.isRolling = false;
        }
    }

    private triggerStumble() {
        this.isStumbling = true;
        this.isRolling = false;
        this.setVelocity(0, 0);
        this.setTint(0xff6666);
        console.log('[Player] Stumble — the Weaver overreaches, left vulnerable!');

        if (this.anims && typeof this.anims.play === 'function') {
            const stumbleAnim = `player_stumble_${this.aimDirection}`;
            if (this.scene?.anims?.exists(stumbleAnim)) {
                this.anims.play(stumbleAnim, true);
            }
        }

        if (this.scene?.time && typeof this.scene.time.delayedCall === 'function') {
            this.scene.time.delayedCall(Player.STUMBLE_DURATION_MS, () => {
                if (this.active) {
                    this.isStumbling = false;
                    this.clearTint();
                }
            });
        } else {
            this.isStumbling = false;
        }
    }

    // ─── Bow ─────────────────────────────────────────────────────────────────

    public fireArrow(charge01: number = 0) {
        this.clearTint();
        this.isDrawing = false;

        if (this.currentArrowType === 'tracking') {
            if (this.trackingArrows <= 0) {
                console.log('[Player] No tracking threads remaining!');
                return;
            }
            this.trackingArrows--;
        }

        this.projectileSystem.fire(
            this.currentArrowType,
            this.x,
            this.y,
            this.aimX,
            this.aimY,
            charge01
        );
        console.log(`[Player] A ${this.currentArrowType} thread is loosed (charge: ${(charge01 * 100).toFixed(0)}%).`);
        if (charge01 >= 1.0) {
            this.scene.events?.emit(Events.ARROW_FIRED_FULL_DRAW, { x: this.x, y: this.y });
        }
    }

    public applySpeedBuff(durationMs: number = GameConfig.sparky.panicStunSpeedBuffDurationMs): void {
        this.isSpeedBuffed = true;
        if (this.scene.time && typeof this.scene.time.delayedCall === 'function') {
            this.scene.time.delayedCall(durationMs, () => {
                if (this.active) this.isSpeedBuffed = false;
            });
        }
    }

    public switchArrowType(): void {
        this.currentArrowType = this.currentArrowType === 'damage' ? 'tracking' : 'damage';
        console.log(`[Player] Arrow selected: ${this.currentArrowType}`);
    }

    public getArrowType(): 'damage' | 'tracking' {
        return this.currentArrowType;
    }

    public getTrackingArrows(): number {
        return this.trackingArrows;
    }

    public setTrackingArrows(count: number): void {
        this.trackingArrows = Math.max(0, count);
    }

    public restockTrackingArrows(count: number = GameConfig.bow.trackingCharges): void {
        this.trackingArrows = Math.min(GameConfig.bow.trackingCharges, this.trackingArrows + count);
    }

    // ─── Movement helpers ─────────────────────────────────────────────────────

    private updateFacing(mx: number, my: number) {
        if (mx !== 0 || my !== 0) {
            this.facingX = mx;
            this.facingY = my;
            this.facingDirection = this.getDirectionFromVector(mx, my);
        }
    }

    private getDirectionFromVector(mx: number, my: number): PlayerDirection {
        const angle = (Math.atan2(my, mx) * 180) / Math.PI;

        if (angle >= -22.5 && angle < 22.5) return 'east';
        if (angle >= 22.5 && angle < 67.5) return 'south-east';
        if (angle >= 67.5 && angle < 112.5) return 'south';
        if (angle >= 112.5 && angle < 157.5) return 'south-west';
        if (angle >= -67.5 && angle < -22.5) return 'north-east';
        if (angle >= -112.5 && angle < -67.5) return 'north';
        if (angle >= -157.5 && angle < -112.5) return 'north-west';
        return 'west';
    }

    private playPlayerAnim(mx: number, my: number, speed: number) {
        if (this.isDead || this.isRolling) return;
        if (this.isStumbling) {
            const stumbleAnim = `player_stumble_${this.aimDirection}`;
            if (this.scene?.anims?.exists(stumbleAnim) && this.anims && typeof this.anims.play === 'function') {
                this.anims.play(stumbleAnim, true);
                return;
            }
        }

        const isMoving = mx !== 0 || my !== 0;
        const animDir = this.aimDirection;

        if (this.anims && typeof this.anims.play === 'function') {
            if (isMoving) {
                const animKey = `player_walk_${animDir}`;
                const dot = mx * this.aimX + my * this.aimY;
                const isBackpedaling = dot < -0.2;

                if (isBackpedaling && typeof (this.anims as any).playReverse === 'function') {
                    this.anims.playReverse(animKey, true);
                } else {
                    this.anims.play(animKey, true);
                }

                const frameRate = Math.min(12, Math.max(4, Math.round(speed / 16)));
                if (this.anims.currentAnim) {
                    this.anims.currentAnim.frameRate = frameRate;
                }
            } else {
                this.anims.play(`player_idle_${animDir}`, true);
            }
        }
        if (typeof (this as any).setFlipX === 'function') {
            this.setFlipX(false);
        }
    }

    // ─── Scarf visual ─────────────────────────────────────────────────────────

    private drawScarf() {
        if (!this.healthScarf) return;
        this.healthScarf.clear();
        if (this.isDead || !this.visible) return;

        const ratio = Math.max(0, Math.min(1.0, this.health / this.currentMaxHealth));
        const scarfLength = 36 * ratio;
        if (scarfLength <= 2) return;

        const segments = 6;
        const v = this.body?.velocity || { x: 0, y: 0 };
        const baseAngle = v.x !== 0 || v.y !== 0 ? Math.atan2(v.y, v.x) + Math.PI : Math.PI * 0.75;
        const perpAngle = baseAngle + Math.PI / 2;

        const isLowHealth = ratio < 0.35;
        const rootColor = isLowHealth ? 0x463f4f : 0x7a1f24;
        const midColor = isLowHealth ? 0x6b6372 : 0xc4343a;
        const tipColor = isLowHealth ? 0x9a93a0 : 0xff5a4f;

        const time = Date.now() / 140;
        let prevX = this.x;
        let prevY = this.y - 12; // Scarf attaches at neck / shoulders

        for (let i = 1; i <= segments; i++) {
            const segRatio = i / segments;
            const waveOffset = Math.sin(time + i * 0.9) * (2.5 * segRatio);

            const segDist = (scarfLength / segments) * i;
            const sx = this.x + Math.cos(baseAngle) * segDist + Math.cos(perpAngle) * waveOffset;
            const sy = (this.y - 12) + Math.sin(baseAngle) * segDist + Math.sin(perpAngle) * waveOffset;

            const segColor = segRatio < 0.4 ? rootColor : (segRatio < 0.75 ? midColor : tipColor);
            this.healthScarf.lineStyle(2, segColor, 1.0);
            this.healthScarf.beginPath();
            this.healthScarf.moveTo(prevX, prevY);
            this.healthScarf.lineTo(sx, sy);
            this.healthScarf.strokePath();

            prevX = sx;
            prevY = sy;
        }
    }

    // ─── Damage & Death ───────────────────────────────────────────────────────

    public takeDamage(amount: number) {
        if (this.isDead || this.isRolling || (DebugFlags.enabled && DebugFlags.isGodMode)) return;

        this.health -= amount;
        if (typeof (this as any).setTintFill === 'function') {
            (this as any).setTintFill(0xffffff);
            if (this.scene?.time && typeof this.scene.time.delayedCall === 'function') {
                this.scene.time.delayedCall(60, () => {
                    if (this.active && !this.isDrawing) (this as any).clearTint();
                });
            }
        }
        if (!this.isDead && this.health > 0) {
            const hurtAnim = `player_hurt_${this.aimDirection}`;
            if (this.scene?.anims?.exists(hurtAnim) && this.anims && typeof this.anims.play === 'function') {
                this.anims.play(hurtAnim, true);
            }
        }
        if (this.scene?.cameras?.main?.shake) {
            this.scene.cameras.main.shake(100, 0.01);
        }
        if (this.health <= 0) {
            this.onDeath();
        }
    }

    private onDeath() {
        if (this.isDead) return;
        this.isDead = true;
        this.isRolling = false;
        this.isStumbling = false;

        // D14: Neural Skills earned from Arteries are permanent unlocks across deaths

        console.log('[Player] The Weaver has fallen. Blight Surge incoming!');
        this.currentMaxHealth = Math.max(
            GameConfig.player.minMaxHealth,
            this.currentMaxHealth - GameConfig.player.deathMaxHealthPenalty
        );
        this.health = 0;
        this.setVelocity(0, 0);
        this.bowOverlay?.setVisible(false);

        if (this.anims && typeof this.anims.play === 'function') {
            const deathAnim = `player_death_${this.aimDirection}`;
            if (this.scene?.anims?.exists(deathAnim)) {
                this.anims.play(deathAnim, true);
            } else if (this.scene?.anims?.exists('player_death_south')) {
                this.anims.play('player_death_south', true);
            }
        }

        this.scene.events.emit(Events.PLAYER_DEATH, { x: this.x, y: this.y });

        if (this.scene?.time && typeof this.scene.time.delayedCall === 'function') {
            this.scene.time.delayedCall(750, () => {
                this.setActive(false);
                this.setVisible(false);
                this.shadow?.setVisible(false);
            });
        } else {
            this.setActive(false);
            this.setVisible(false);
            this.shadow?.setVisible(false);
        }
    }

    public respawn(x: number, y: number) {
        this.isDead = false;
        this.health = this.currentMaxHealth;
        this.isStumbling = false;
        this.isRolling = false;
        this.recentDodgeTimes = [];
        this.setPosition(x, y);
        this.setActive(true);
        this.setVisible(true);
        this.shadow?.setVisible(true);
        this.shadow?.setPosition(x, y);
        this.bowOverlay?.setVisible(true);
        this.clearTint();
        if (this.anims && typeof this.anims.play === 'function') {
            this.anims.play(`player_idle_south`, true);
        }
        if (this.body) {
            const vel = (this.body as Phaser.Physics.Arcade.Body).velocity as any;
            if (vel && typeof vel.set === 'function') {
                vel.set(0, 0);
            } else if (vel) {
                vel.x = 0;
                vel.y = 0;
            }
        }
        console.log(`[Player] Weaver Child revived at the Heart-Stone. Scarf health: ${this.health}/${this.currentMaxHealth}`);
    }

    public recoverFragment() {
        this.isDead = false;
        this.currentMaxHealth = this.maxHealth;
        this.health = this.maxHealth;
        this.isStumbling = false;
        this.recentDodgeTimes = [];
        this.setActive(true);
        this.setVisible(true);
        this.shadow?.setVisible(true);
        this.bowOverlay?.setVisible(true);
        console.log('[Player] Scarf Fragment retrieved. Purity restored.');
    }

    public destroy(fromScene?: boolean) {
        if (this.shadow) {
            this.shadow.destroy();
            this.shadow = undefined;
        }
        if (this.bowOverlay) {
            this.bowOverlay.destroy();
            this.bowOverlay = undefined;
        }
        super.destroy(fromScene);
    }

    public expandScarf(amount: number) {
        this.maxHealth += amount;
        this.currentMaxHealth = this.maxHealth;
        this.health = this.maxHealth;
        console.log(`[Player] Scarf expanded by ${amount}. Total Max Health: ${this.maxHealth}`);
    }

    /**
     * D14: Mends lost max Scarf (e.g., after a double-death consumes a Scarf-Fragment)
     * at the Heart-Stone in Hollow Haven without exceeding permanent maxHealth.
     */
    public mendMaxScarf(amount: number = GameConfig.player.scarfMendAmount): number {
        const before = this.currentMaxHealth;
        this.currentMaxHealth = Math.min(this.maxHealth, this.currentMaxHealth + amount);
        const mended = this.currentMaxHealth - before;
        if (mended > 0) {
            this.health = Math.min(this.currentMaxHealth, this.health + mended);
            console.log(`[Player] Lost Scarf mended (+${mended}). Scarf: ${this.health}/${this.currentMaxHealth}`);
        }
        return mended;
    }

    // ─── Neural Skill helpers (called by scene/upgrade system) ────────────────

    public learnSkill(skill: NeuralSkill) {
        this.neuralSkills.add(skill);
        console.log(`[Player] Neural Skill learned: ${skill}.`);
    }

    public hasSkill(skill: NeuralSkill): boolean {
        return this.neuralSkills.has(skill);
    }

    public hydrateFromProfile(profile: PlayerProfile): void {
        const baseMax = Math.max(
            GameConfig.player.minMaxHealth,
            profile.maxScarf ?? GameConfig.player.baseMaxHealth
        );
        const currentMax = Math.max(
            GameConfig.player.minMaxHealth,
            Math.min(baseMax, profile.currentMaxScarf ?? baseMax)
        );
        this.maxHealth = baseMax;
        this.currentMaxHealth = currentMax;

        const savedScarf = profile.scarf ?? currentMax;
        this.health = savedScarf > 0 ? Math.min(currentMax, savedScarf) : currentMax;
        this.trackingArrows = Math.max(0, profile.trackingArrows ?? GameConfig.bow.trackingCharges);

        this.neuralSkills.clear();
        if (Array.isArray(profile.neuralSkills)) {
            for (const skill of profile.neuralSkills) {
                if (skill === 'momentum' || skill === 'silentThread') {
                    this.neuralSkills.add(skill);
                }
            }
        }
    }

    // ─── Accessors ────────────────────────────────────────────────────────────

    public getHealth()    { return this.health; }
    public setHealth(hp: number) { this.health = Math.max(0, Math.min(this.currentMaxHealth, hp)); }
    public getMaxHealth() { return this.currentMaxHealth; }
    public getBaseMaxHealth() { return this.maxHealth; }
    public getFacingX()   { return this.facingX; }
    public getFacingY()   { return this.facingY; }
    public getAimX()      { return this.aimX; }
    public getAimY()      { return this.aimY; }
    public getFacingDirection() { return this.facingDirection; }
    public getAimDirection() { return this.aimDirection; }
    public getIsStumbling() { return this.isStumbling; }
}
