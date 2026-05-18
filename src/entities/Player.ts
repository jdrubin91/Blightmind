import Phaser from 'phaser';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';
import {
    PLAYER_DIRECTIONS,
    PLAYER_IDLE_FRAME_COUNT,
    PLAYER_WALK_FRAME_COUNT,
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

        this.scene.events.emit('enemy_tagged', { enemyId: enemy.name ?? enemy.id });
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
 *  - Added `neuralSkills` — temporary buffs (Momentum, Silent Thread).
 *    Cleared on every death.
 *  - Added Dodge Roll — feel-based cooldown, stumble animation on overuse
 *    (> 3 dodges within 2 s locks movement for 400 ms).
 *  - Replaced melee `performAttack()` with Bow system:
 *      • `drawHeld` tints the Weaver to show charging.
 *      • `drawRelease` fires a TrackingArrow in the facing direction.
 *  - Removed `input.attack` and `input.stun` references (both gone from InputState).
 *  - `onDeath()` now clears Neural Skills before emitting `player_death`.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
    private combatEngine: CombatEngine;
    private inputManager: InputManager;
    private health: number = 100;
    private maxHealth: number = 100;
    private currentMaxHealth: number = 100;
    private healthScarf: Phaser.GameObjects.Graphics;
    private isDead: boolean = false;

    // ── Neural Skills ─────────────────────────────────────────────────────────
    public neuralSkills: Set<NeuralSkill> = new Set();

    // ── Dodge Roll ────────────────────────────────────────────────────────────
    private isStumbling: boolean = false;
    /** Timestamps (ms) of the last few dodge presses, for overuse detection. */
    private recentDodgeTimes: number[] = [];
    private static readonly DODGE_OVERUSE_WINDOW_MS = 2000;
    private static readonly DODGE_OVERUSE_THRESHOLD  = 3;
    private static readonly STUMBLE_DURATION_MS      = 400;
    private static readonly DODGE_IMPULSE            = 320; // 2× base speed

    // ── Bow ───────────────────────────────────────────────────────────────────
    private isDrawing: boolean = false;
    /** World direction the Weaver last moved. Used to aim arrows. */
    private facingX: number = 1;
    private facingY: number = 0;
    private facingDirection: PlayerDirection = 'south';
    private static readonly ARROW_SPEED = 600;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        combatEngine: CombatEngine,
        inputManager: InputManager
    ) {
        super(scene, x, y, playerFrameKey('idle', 'south', 0));
        this.combatEngine = combatEngine;
        this.inputManager = inputManager;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setOrigin(0.5, 0.75);
        this.setBodySize(30, 34);
        this.setOffset(17, 24);
        this.setDisplaySize(48, 48);

        this.createAnimations();

        this.healthScarf = scene.add.graphics();
        this.healthScarf.setDepth(this.depth - 1);
    }

    // ─── Animation setup ─────────────────────────────────────────────────────

    private createAnimations() {
        if (this.scene.anims.exists('player_idle_south')) return;

        for (const direction of PLAYER_DIRECTIONS) {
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

    public update() {
        if (!this.active) return;

        const input = this.inputManager.poll();

        // 1. Movement (blocked during stumble or full drawing lock)
        if (!this.isStumbling) {
            const speed = this.neuralSkills.has('momentum') ? 192 : 160;
            this.combatEngine.applyVelocity(this as any, input.moveX, input.moveY, speed);
            this.updateFacing(input.moveX, input.moveY);
            this.playPlayerAnim(input.moveX, input.moveY);
        } else {
            this.setVelocity(0, 0);
            this.anims.play(`player_idle_${this.facingDirection}`, true);
        }

        // 2. Dodge Roll
        if (input.dodge && !this.isStumbling) {
            this.performDodge();
        }

        // 3. Bow — draw charge tint
        if (input.drawHeld && !this.isDrawing) {
            this.isDrawing = true;
            this.setTint(0xffdd88); // warm glow while drawing
        } else if (!input.drawHeld && this.isDrawing) {
            // Key was released between frames — handled by drawRelease below
            this.clearTint();
            this.isDrawing = false;
        }

        // 4. Bow — fire on release
        if (input.drawRelease) {
            this.fireArrow();
        }

        // 5. Scarf health visual
        this.drawScarf();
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
        const speed = Player.DODGE_IMPULSE;
        this.setVelocity(this.facingX * speed, this.facingY * speed);
        console.log('[Player] The Weaver rolls through the Steady Breath...');

        // Brief ghost tint
        this.setTint(0xaaddff);
        this.scene.time.delayedCall(120, () => { if (this.active) this.clearTint(); });
    }

    private triggerStumble() {
        this.isStumbling = true;
        this.setTint(0xff6666);
        console.log('[Player] Stumble — the Weaver overreaches, left vulnerable!');

        this.scene.time.delayedCall(Player.STUMBLE_DURATION_MS, () => {
            if (this.active) {
                this.isStumbling = false;
                this.clearTint();
            }
        });
    }

    // ─── Bow ─────────────────────────────────────────────────────────────────

    private fireArrow() {
        this.clearTint();
        this.isDrawing = false;

        const speed = Player.ARROW_SPEED;

        // Normalise to avoid zero-velocity arrows when standing still
        const len = Math.sqrt(this.facingX ** 2 + this.facingY ** 2) || 1;
        const vx = (this.facingX / len) * speed;
        const vy = (this.facingY / len) * speed;

        new TrackingArrow(this.scene, this.x, this.y, vx, vy);
        console.log('[Player] A thread of light is loosed. Sparky pulses with curiosity.');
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
        const angle = Phaser.Math.RadToDeg(Math.atan2(my, mx));

        if (angle >= -22.5 && angle < 22.5) return 'east';
        if (angle >= 22.5 && angle < 67.5) return 'south-east';
        if (angle >= 67.5 && angle < 112.5) return 'south';
        if (angle >= 112.5 && angle < 157.5) return 'south-west';
        if (angle >= -67.5 && angle < -22.5) return 'north-east';
        if (angle >= -112.5 && angle < -67.5) return 'north';
        if (angle >= -157.5 && angle < -112.5) return 'north-west';
        return 'west';
    }

    private playPlayerAnim(mx: number, my: number) {
        const state = mx !== 0 || my !== 0 ? 'walk' : 'idle';
        this.anims.play(`player_${state}_${this.facingDirection}`, true);
        this.setFlipX(false);
    }

    // ─── Scarf visual ─────────────────────────────────────────────────────────

    private drawScarf() {
        this.healthScarf.clear();

        const ratio = this.health / this.currentMaxHealth;
        const scarfLength = 40 * ratio;
        const segments = 5;

        const v = this.body?.velocity || { x: 0, y: 0 };
        const angle = v.x !== 0 || v.y !== 0 ? Math.atan2(v.y, v.x) + Math.PI : Math.PI;

        // Scarf colour fades from red to dark grey at low health
        const colour = ratio > 0.5 ? 0xff3333 : 0x884444;
        this.healthScarf.lineStyle(6, colour, 1.0);
        this.healthScarf.beginPath();
        this.healthScarf.moveTo(this.x, this.y);

        for (let i = 1; i <= segments; i++) {
            const sx = this.x + Math.cos(angle) * (i * (scarfLength / segments));
            const sy = this.y + Math.sin(angle) * (i * (scarfLength / segments));
            this.healthScarf.lineTo(sx, sy);
        }
        this.healthScarf.strokePath();
    }

    // ─── Damage & Death ───────────────────────────────────────────────────────

    public takeDamage(amount: number) {
        if (this.isDead) return;

        this.health -= amount;
        this.scene.cameras.main.shake(100, 0.01);
        if (this.health <= 0) {
            this.onDeath();
        }
    }

    private onDeath() {
        if (this.isDead) return;
        this.isDead = true;

        // CRITICAL: Neural Skills are lost on every death (V1.2 spec)
        this.neuralSkills.clear();

        console.log('[Player] Hero has fallen. Blight Surge incoming!');
        this.currentMaxHealth = Math.max(30, this.currentMaxHealth - 20);
        this.health = 0;

        this.scene.events.emit('player_death', { x: this.x, y: this.y });
        this.setActive(false);
        this.setVisible(false);
    }

    public recoverFragment() {
        this.isDead = false;
        this.currentMaxHealth = this.maxHealth;
        this.health = this.maxHealth;
        this.isStumbling = false;
        this.recentDodgeTimes = [];
        this.setActive(true);
        this.setVisible(true);
        console.log('[Player] Scarf Fragment retrieved. Purity restored.');
    }

    public expandScarf(amount: number) {
        this.maxHealth += amount;
        this.currentMaxHealth = this.maxHealth;
        this.health = this.maxHealth;
        console.log(`[Player] Scarf expanded by ${amount}. Total Max Health: ${this.maxHealth}`);
    }

    // ─── Neural Skill helpers (called by scene/upgrade system) ────────────────

    public learnSkill(skill: NeuralSkill) {
        this.neuralSkills.add(skill);
        console.log(`[Player] Neural Skill learned: ${skill}.`);
    }

    public hasSkill(skill: NeuralSkill): boolean {
        return this.neuralSkills.has(skill);
    }

    // ─── Accessors ────────────────────────────────────────────────────────────

    public getHealth()    { return this.health; }
    public getMaxHealth() { return this.currentMaxHealth; }
    public getFacingX()   { return this.facingX; }
    public getFacingY()   { return this.facingY; }
    public getIsStumbling() { return this.isStumbling; }
}
