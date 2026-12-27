import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { hasValidV3Texture, V3_ASSET_KEYS } from '../config/V3Assets';
import { snapDirectionName } from '../core/DirectionSnap';
import { PlayerDirection } from '../core/PlayerSpriteConfig';
import { ArrowType, PlayerStateMachine, PlayerStepInput, PlayerStepOutput } from '../combat/PlayerStateMachine';
import { BowOverlay } from './BowOverlay';
import { AudioSystem } from '../systems/AudioSystem';
import {
    applyDirectionalKnockback,
    clearEntityKnockback,
    spawnBurstParticles,
    stepEntityKnockback,
    triggerWhiteHitFlash
} from '../utils/GameFeel';

interface ScarfNode {
    x: number;
    y: number;
}

const ARROW_AURA_COLORS: Record<ArrowType, number> = {
    white_root: 0x9ef0e6,
    shock_bolt: 0xffd166,
    vine_barb: 0x5fe39b
};

/**
 * PlayerV3 — High-Craft Bow-First Weaver Entity
 *
 * Features:
 * - 8-frame fluid run (`v3_weaver_run`) with synchronized footstep dust & subtle surface ticks
 * - 6-frame full-body bow draw & snap release (`v3_weaver_bow`, auto-hiding floating BowOverlay)
 * - 6-frame smear dash (`v3_weaver_dash`) with 4-ghost afterimage trail + launch/skid dust
 * - Living twilight-breeze Verlet crimson scarf & gentle idle breathing
 * - Graceful automatic fallback to existing Weaver sheets whenever any V3 sheet is absent
 */
export class PlayerV3 extends Phaser.Physics.Arcade.Sprite {
    public readonly fsm = new PlayerStateMachine();
    private readonly shadow: Phaser.GameObjects.Image;
    private readonly bowOverlay: BowOverlay;
    private readonly scarfGraphics: Phaser.GameObjects.Graphics;
    private readonly auraGraphics: Phaser.GameObjects.Graphics;
    private readonly scarfNodes: ScarfNode[] = [];

    private scarfTime = 0;
    private breathTime = 0;
    private footstepAccumMs = 0;
    private lastRunFootstepFrame = -1;
    private wasDashing = false;
    private dashGhostAccumMs = 0;
    private dashGhostIndex = 0;
    private wasFullDraw = false;

    // Sparky companion visuals
    public readonly sparkySprite: Phaser.GameObjects.Sprite;
    private sparkyOrbitAngle = -Math.PI * 0.75;

    private currentAnimKey = '';
    private currentDirection: PlayerDirection = 'south';
    private chargeTintActive = false;

    constructor(scene: Phaser.Scene, x: number, y: number) {
        const startTex = scene.textures?.exists?.('weaver_idle') ? 'weaver_idle' : 'child';
        super(scene, x, y, startTex, 0);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setOrigin(0.5, 0.72);
        this.setCollideWorldBounds(true);

        const body = this.body as Phaser.Physics.Arcade.Body | undefined;
        if (body) {
            body.setSize(GameConfig.v3.player.bodyWidth, GameConfig.v3.player.bodyHeight);
            body.setOffset(GameConfig.v3.player.bodyOffsetX, GameConfig.v3.player.bodyOffsetY);
        }

        const shadowKey = scene.textures?.exists?.('shadow') ? 'shadow' : 'particle_dust';
        this.shadow = scene.add.image(x, y + 6, shadowKey);
        this.shadow.setAlpha(0.48);
        this.shadow.setScale(0.9, 0.65);

        this.bowOverlay = new BowOverlay(scene, x, y);

        this.scarfGraphics = scene.add.graphics();
        for (let i = 0; i < GameConfig.juice.scarfNodes; i++) {
            this.scarfNodes.push({ x, y: y - 8 + i * 3 });
        }

        this.auraGraphics = scene.add.graphics();

        const sparkyKey = scene.textures?.exists?.('sparky') ? 'sparky' : 'spider_bot';
        this.sparkySprite = scene.add.sprite(x - 24, y - 14, sparkyKey, 0);
        this.sparkySprite.setOrigin(0.5, 0.5);
        if (scene.anims?.exists?.('sparky_idle_south')) {
            this.sparkySprite.play('sparky_idle_south');
        }

        this.syncVisualDepths();
    }

    public stepPlayer(input: PlayerStepInput): PlayerStepOutput {
        const out = this.fsm.step(input);

        const kbActive = stepEntityKnockback(this, input.nowMs);
        if (!kbActive) {
            if (this.fsm.state === 'dead') {
                this.setVelocity(0, 0);
            } else {
                this.setVelocity(out.velocityX, out.velocityY);
            }
        }

        // Dash start & exit dust + 4-ghost afterimage trail
        if (out.startedDash) {
            this.dashGhostAccumMs = 0;
            this.dashGhostIndex = 0;
            this.scene.tweens?.killTweensOf?.(this);
            this.setScale(GameConfig.juice.dodgeSquashX, GameConfig.juice.dodgeSquashY);
            this.scene.tweens?.add?.({
                targets: this,
                scaleX: 1,
                scaleY: 1,
                duration: GameConfig.juice.dodgeSquashMs,
                ease: 'Quad.easeOut'
            });
            this.spawnDashAfterimage();
            spawnBurstParticles(this.scene, this.x, this.y + 3, 'particle_dust', 5, {
                minSpeed: 28,
                maxSpeed: 76,
                lifespanMs: 220,
                startScale: 0.9,
                tint: 0xd9cdb8,
                depth: Math.round(this.y + 2)
            });
        }

        if (out.state === 'dash') {
            this.dashGhostAccumMs += input.deltaMs;
            if (this.dashGhostAccumMs >= GameConfig.v3.player.dashGhostIntervalMs && this.dashGhostIndex < 4) {
                this.dashGhostAccumMs -= GameConfig.v3.player.dashGhostIntervalMs;
                this.spawnDashAfterimage();
            }
        } else if (this.wasDashing) {
            // Crisp 3-particle skid puff on dash stop
            spawnBurstParticles(this.scene, this.x, this.y + 4, 'particle_dust', 3, {
                minSpeed: 18,
                maxSpeed: 52,
                lifespanMs: 200,
                startScale: 0.78,
                tint: 0xc9bfb0,
                depth: Math.round(this.y + 2)
            });
        }
        this.wasDashing = out.state === 'dash';

        // Crisp bow release squash/recoil
        if (out.emittedArrow) {
            this.wasFullDraw = false;
            this.scene.tweens?.killTweensOf?.(this);
            this.setScale(GameConfig.juice.bowReleaseSquashX, GameConfig.juice.bowReleaseSquashY);
            this.scene.tweens?.add?.({
                targets: this,
                scaleX: 1,
                scaleY: 1,
                duration: GameConfig.juice.bowReleaseSquashMs,
                ease: 'Quad.easeOut'
            });
        }

        // Full-draw ready subtle sparkle cue
        if (out.state === 'bow_charge' && out.bowCharge01 >= 1 && !this.wasFullDraw) {
            this.wasFullDraw = true;
            AudioSystem.playFromScene(this.scene, 'sfx_ui_move', { rate: 1.55, volume: 0.45 });
        } else if (out.state !== 'bow_charge') {
            this.wasFullDraw = false;
        }

        // Directional animation & footstep synchronization
        const dirAngle = Math.atan2(out.facingY, out.facingX);
        this.currentDirection = snapDirectionName(dirAngle);
        const usingFullBodyBow = this.updateAnimation(out, input.deltaMs);

        // Charge glow tint when bow hits 100% draw
        const isFullChargeGlow = out.state === 'bow_charge' && out.bowCharge01 >= 1;
        if (isFullChargeGlow && !this.chargeTintActive) {
            this.chargeTintActive = true;
            this.setTint(ARROW_AURA_COLORS[out.activeArrowType]);
        } else if (!isFullChargeGlow && this.chargeTintActive && !(this as any)._isHitFlashing) {
            this.chargeTintActive = false;
            this.clearTint();
        }

        // Ground shadow (stretches softly during dash)
        this.shadow.setPosition(this.x, this.y + 6);
        this.shadow.setScale(out.state === 'dash' ? 1.12 : 0.9, out.state === 'dash' ? 0.55 : 0.65);

        // Hide floating BowOverlay when full-body v3_weaver_bow is active (zero double-bow!)
        const showFallbackBowOverlay =
            !usingFullBodyBow && (out.state === 'bow_charge' || out.state === 'bow_release');
        this.bowOverlay.updateOverlay(
            this.x,
            this.y - 4,
            this.currentDirection,
            out.bowCharge01,
            this.depth,
            out.state === 'dead',
            showFallbackBowOverlay
        );

        this.updateScarf(input.deltaMs, out.velocityX, out.velocityY, out.state === 'dash');
        this.updateAuras(out);
        this.updateSparky(input.deltaMs, out.triggeredSparkyPulse);
        this.syncVisualDepths();

        return out;
    }

    public applyIncomingDamage(
        amount: number,
        sourceX: number,
        sourceY: number,
        nowMs: number
    ): { applied: boolean; died: boolean; damage: number; perfectDash: boolean } {
        const res = this.fsm.takeDamage(amount, nowMs);
        if (res.perfectDash) {
            this.spawnPerfectDashFlash();
            return res;
        }
        if (!res.applied) return res;

        triggerWhiteHitFlash(this, this.scene, () => {
            this.chargeTintActive = false;
        });

        applyDirectionalKnockback(
            this,
            this.x - sourceX,
            this.y - sourceY,
            GameConfig.juice.playerHurtKnockbackSpeed,
            GameConfig.juice.playerHurtKnockbackMs,
            this.scene
        );

        return res;
    }

    public respawnAt(x: number, y: number): void {
        clearEntityKnockback(this);
        this.setPosition(x, y);
        this.setVelocity(0, 0);
        this.clearTint();
        this.chargeTintActive = false;
        this.setAlpha(1);
        this.setScale(1, 1);
        this.setFlipX(false);
        this.fsm.respawn();
        for (const node of this.scarfNodes) {
            node.x = x;
            node.y = y - 8;
        }
        this.sparkySprite.setPosition(x - 24, y - 14);
        this.syncVisualDepths();
    }

    /**
     * Drives high-craft V3 animations with automatic fallback to existing Weaver sheets.
     * Returns true when full-body `v3_weaver_bow` is actively driving the sprite.
     */
    private updateAnimation(out: PlayerStepOutput, deltaMs: number): boolean {
        const dir = this.currentDirection;
        const hasV3Run = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_RUN) && this.scene.anims?.exists?.('v3_weaver_run_south');
        const hasV3Bow = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_BOW);
        const hasV3Dash = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_DASH);
        let usingFullBodyBow = false;

        // 1. Dead / Hurt
        if (out.state === 'dead' || out.state === 'hurt') {
            this.setFlipX(false);
            this.setScale(1, 1);
            const key = out.state === 'dead' ? `player_death_${dir}` : `player_hurt_${dir}`;
            if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                this.currentAnimKey = key;
                this.play(key, true);
            }
        }
        // 2. Silky 6-Frame Dash (v3_weaver_dash: 0 crouch, 1..3 smear, 4 skid, 5 settle)
        else if (out.state === 'dash') {
            if (hasV3Dash) {
                this.anims?.stop();
                this.currentAnimKey = 'v3_weaver_dash';
                const p = out.dashProgress01;
                const frameIdx = p < 0.16 ? 0 : p < 0.36 ? 1 : p < 0.56 ? 2 : p < 0.74 ? 3 : p < 0.88 ? 4 : 5;
                this.setTexture(V3_ASSET_KEYS.WEAVER_DASH, frameIdx);
                this.setFlipX(out.facingX < -0.05);
            } else {
                this.setFlipX(false);
                const key = `player_dodge_${dir}`;
                if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                    this.currentAnimKey = key;
                    this.play(key, true);
                }
            }
        }
        // 3. Full-Body 6-Frame Bow Draw & Release (v3_weaver_bow: Row 0 E, Row 1 S, Row 2 N)
        else if (out.state === 'bow_charge' || out.state === 'bow_release') {
            if (hasV3Bow) {
                usingFullBodyBow = true;
                this.anims?.stop();
                this.currentAnimKey = 'v3_weaver_bow';

                const absX = Math.abs(out.facingX);
                const absY = Math.abs(out.facingY);
                let row = 1; // South default
                let flipX = false;
                if (absX >= absY * 0.85) {
                    row = 0; // East / mirrored West
                    flipX = out.facingX < 0;
                } else if (out.facingY < 0) {
                    row = 2; // North
                }

                let col = 0;
                if (out.state === 'bow_charge') {
                    col = Math.min(3, Math.floor(out.bowCharge01 * 3.99));
                } else {
                    col = out.bowReleaseProgress01 < 0.48 ? 4 : 5;
                }

                this.setTexture(V3_ASSET_KEYS.WEAVER_BOW, row * 6 + col);
                this.setFlipX(flipX);

                // Subtle strafe stance bob while moving and aiming
                if (out.speedRatio01 > 0.15) {
                    this.breathTime += deltaMs / 1000;
                    const bob = Math.sin(this.breathTime * 11) * 0.025;
                    this.setScale(1 - bob * 0.5, 1 + bob);
                    this.tickFootstepCadence(deltaMs, out.speedRatio01 * 0.65);
                } else {
                    this.setScale(1, 1);
                }
            } else {
                this.setFlipX(false);
                const moving = out.speedRatio01 > 0.1;
                const key = moving ? `player_walk_${dir}` : `player_idle_${dir}`;
                if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                    this.currentAnimKey = key;
                    this.play(key, true);
                }
                if (moving) this.tickFootstepCadence(deltaMs, out.speedRatio01 * 0.65);
            }
        }
        // 4. Fluid 8-Frame Run (v3_weaver_run: Row 0 S, Row 1 E/flipW, Row 2 N)
        else if (out.state === 'move') {
            this.setScale(1, 1);
            if (hasV3Run) {
                const absX = Math.abs(out.facingX);
                const absY = Math.abs(out.facingY);
                let desiredKey = 'v3_weaver_run_south';
                let flipX = false;
                if (absX >= absY * 0.85) {
                    desiredKey = 'v3_weaver_run_east';
                    flipX = out.facingX < 0;
                } else if (out.facingY < 0) {
                    desiredKey = 'v3_weaver_run_north';
                }

                this.setFlipX(flipX);
                if (desiredKey !== this.currentAnimKey) {
                    this.currentAnimKey = desiredKey;
                    this.play(desiredKey, true);
                }
                if (this.anims) {
                    this.anims.timeScale = 0.72 + 0.35 * out.speedRatio01;
                }

                // Synchronized footstep dust & soft surface tick on frames 2 & 6 of the 8-frame run!
                const curIdx = this.anims?.currentFrame?.index ?? 0; // 1..8 in Phaser
                const localStep = (curIdx - 1) % 8;
                if ((localStep === 2 || localStep === 6) && localStep !== this.lastRunFootstepFrame) {
                    this.lastRunFootstepFrame = localStep;
                    this.emitFootstep(out.speedRatio01);
                } else if (localStep !== 2 && localStep !== 6) {
                    this.lastRunFootstepFrame = -1;
                }
            } else {
                this.setFlipX(false);
                const key = `player_walk_${dir}`;
                if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                    this.currentAnimKey = key;
                    this.play(key, true);
                }
                this.tickFootstepCadence(deltaMs, out.speedRatio01);
            }
        }
        // 5. Breathing Idle / Heal Weave
        else {
            this.setFlipX(false);
            this.footstepAccumMs = 0;
            this.lastRunFootstepFrame = -1;
            const key = `player_idle_${dir}`;
            if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                this.currentAnimKey = key;
                this.play(key, true);
            }
            if (this.anims) {
                this.anims.timeScale = 1.0;
            }
            // Subtle organic breathing motion while standing still
            this.breathTime += deltaMs / 1000;
            const breath = Math.sin(this.breathTime * 2.5) * 0.022;
            this.setScale(1 - breath * 0.45, 1 + breath);
        }

        // Subtle i-frame flicker when recovering from damage (not during dash)
        if (this.fsm.state !== 'dash' && this.fsm.state !== 'dead' && this.fsm.isInvulnerable(this.scene.time?.now ?? 0)) {
            this.setAlpha((Math.floor((this.scene.time?.now ?? 0) / 70) % 2) === 0 ? 0.55 : 1);
        } else {
            this.setAlpha(1);
        }

        return usingFullBodyBow;
    }

    private tickFootstepCadence(deltaMs: number, intensity01: number): void {
        this.footstepAccumMs += deltaMs;
        if (this.footstepAccumMs >= GameConfig.v3.player.footstepCadenceMs) {
            this.footstepAccumMs -= GameConfig.v3.player.footstepCadenceMs;
            this.emitFootstep(intensity01);
        }
    }

    private emitFootstep(intensity01: number): void {
        if (intensity01 < 0.2) return;
        // Tiny crisp pixel dust puff at the Weaver's feet
        spawnBurstParticles(this.scene, this.x, this.y + 3, 'particle_dust', 2, {
            minSpeed: 10,
            maxSpeed: 28,
            lifespanMs: 185,
            startScale: 0.62,
            tint: 0xc9bfb0,
            depth: Math.round(this.y + 1)
        });
        // Cozy, quiet, pitch-varied footstep tick
        const pitch = 0.85 + Math.random() * 0.28;
        AudioSystem.playFromScene(this.scene, 'sfx_plate', {
            volume: 0.14 * Math.min(1, intensity01),
            rate: pitch,
            cooldownMs: 170
        });
    }

    private spawnDashAfterimage(): void {
        if (!this.scene.add?.sprite) return;
        this.dashGhostIndex++;
        const ghost = this.scene.add.sprite(this.x, this.y, this.texture.key, this.frame?.name ?? 0);
        ghost.setOrigin(this.originX, this.originY);
        ghost.setFlipX(this.flipX);
        ghost.setTint(this.dashGhostIndex % 2 === 1 ? 0x9ef0e6 : 0xff5a4f);
        ghost.setAlpha(0.48);
        ghost.setDepth(this.depth - 1);
        this.scene.tweens?.add?.({
            targets: ghost,
            alpha: 0,
            duration: 195,
            ease: 'Quad.easeOut',
            onComplete: () => ghost.destroy()
        });
    }

    private spawnPerfectDashFlash(): void {
        const ring = this.scene.add.circle(this.x, this.y - 6, 12, 0x9ef0e6, 0.35)
            .setStrokeStyle(2.5, 0x9ef0e6, 0.95)
            .setDepth(this.depth + 8);
        this.scene.tweens?.add?.({
            targets: ring,
            radius: 44,
            alpha: 0,
            duration: 260,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy()
        });
    }

    private updateAuras(out: PlayerStepOutput): void {
        this.auraGraphics.clear();
        this.auraGraphics.setDepth(this.depth + 4);

        // 1. Mending Spool weave ring
        if (out.state === 'heal_spool' && out.healProgress01 > 0) {
            this.auraGraphics.lineStyle(2, 0xc83748, 0.85);
            this.auraGraphics.beginPath();
            this.auraGraphics.arc(
                this.x,
                this.y - 6,
                18,
                -Math.PI / 2,
                -Math.PI / 2 + Math.PI * 2 * out.healProgress01
            );
            this.auraGraphics.strokePath();
            this.auraGraphics.lineStyle(1, 0xf2d9a2, 0.7);
            this.auraGraphics.strokeCircle(this.x, this.y - 6, 18);
        }

        // 2. Bowstring tension aura at Weaver's bow hand colored by active arrow type
        if (out.state === 'bow_charge' && out.bowCharge01 > 0.08) {
            const color = ARROW_AURA_COLORS[out.activeArrowType];
            const handX = this.x + out.facingX * 12;
            const handY = this.y - 10 + out.facingY * 10;
            const radius = 5 + out.bowCharge01 * 7;
            const full = out.bowCharge01 >= 1;

            this.auraGraphics.lineStyle(full ? 2.2 : 1.3, color, full ? 0.95 : 0.65);
            this.auraGraphics.strokeCircle(handX, handY, radius);
            if (full) {
                this.auraGraphics.fillStyle(color, 0.35);
                this.auraGraphics.fillCircle(handX, handY, 5);
            }
        }
    }

    private updateScarf(deltaMs: number, vx: number, vy: number, isDashing: boolean): void {
        if (this.scarfNodes.length === 0) return;
        this.scarfTime += deltaMs / 1000;
        const dt = Math.min(0.05, deltaMs / 1000);

        const healthRatio = Math.max(0, Math.min(1, this.fsm.hp / Math.max(1, this.fsm.maxHp)));
        const activeNodes = Math.max(3, Math.round(this.scarfNodes.length * (0.38 + 0.62 * healthRatio)));

        // Anchor slightly behind facing neck
        this.scarfNodes[0].x = this.x - vx * 0.015;
        this.scarfNodes[0].y = this.y - 13;

        const segLen = (GameConfig.juice.scarfMaxLength / this.scarfNodes.length) * (isDashing ? 1.3 : 0.92);
        const speed = Math.hypot(vx, vy);
        // Gentle persistent twilight breeze blowing ESE even when idle + strong drag behind velocity!
        const breezeX = 18 + Math.sin(this.scarfTime * 1.9) * 8;
        const breezeY = 5 + Math.cos(this.scarfTime * 2.4) * 4;
        const dragMul = isDashing ? 0.36 : 0.24;

        for (let i = 1; i < this.scarfNodes.length; i++) {
            const prev = this.scarfNodes[i - 1];
            const cur = this.scarfNodes[i];
            const flutter = Math.sin(this.scarfTime * 7.2 + i * 0.85) * (speed > 20 ? 18 : 11);

            cur.x += (-vx * dragMul + breezeX + flutter * 0.35) * dt;
            cur.y += (-vy * dragMul + breezeY + flutter * 0.45) * dt;

            const dx = cur.x - prev.x;
            const dy = cur.y - prev.y;
            const dist = Math.hypot(dx, dy);
            if (dist > segLen) {
                cur.x = prev.x + (dx / dist) * segLen;
                cur.y = prev.y + (dy / dist) * segLen;
            }
        }

        this.scarfGraphics.clear();
        if (this.fsm.state === 'dead') return;

        const color = healthRatio <= GameConfig.ui.scarfLowThreshold
            ? GameConfig.ui.scarfLowColor
            : GameConfig.ui.scarfHealthyColor;

        for (let i = 0; i < activeNodes - 1; i++) {
            const a = this.scarfNodes[i];
            const b = this.scarfNodes[i + 1];
            const thickness = Math.max(1.6, 4.4 - i * 0.42);
            this.scarfGraphics.lineStyle(thickness, color, 0.94);
            this.scarfGraphics.beginPath();
            this.scarfGraphics.moveTo(a.x, a.y);
            this.scarfGraphics.lineTo(b.x, b.y);
            this.scarfGraphics.strokePath();
        }
    }

    private updateSparky(deltaMs: number, triggeredPulse: boolean): void {
        this.sparkyOrbitAngle += (deltaMs / 1000) * 1.45;
        const r = GameConfig.v3.sparky.orbitRadiusPx;
        const targetX = this.x + Math.cos(this.sparkyOrbitAngle) * r;
        const targetY = this.y - 10 + Math.sin(this.sparkyOrbitAngle) * (r * 0.62);

        const lerp = 1 - Math.pow(1 - GameConfig.v3.sparky.followLerp, Math.max(0.25, deltaMs / 16.67));
        this.sparkySprite.x += (targetX - this.sparkySprite.x) * lerp;
        this.sparkySprite.y += (targetY - this.sparkySprite.y) * lerp;
        this.sparkySprite.setDepth(this.sparkySprite.y + 8);

        if (triggeredPulse) {
            if (this.scene.anims?.exists?.('sparky_zap')) {
                this.sparkySprite.play('sparky_zap', true);
                this.sparkySprite.once('animationcomplete', () => {
                    if (this.scene.anims?.exists?.('sparky_idle_south')) {
                        this.sparkySprite.play('sparky_idle_south', true);
                    }
                });
            }
            const ring = this.scene.add.circle(
                this.sparkySprite.x,
                this.sparkySprite.y,
                14,
                0x9ef0e6,
                0.28
            );
            ring.setStrokeStyle(2, 0x9ef0e6, 0.95);
            ring.setDepth(this.depth + 8);
            this.scene.tweens?.add?.({
                targets: ring,
                radius: GameConfig.v3.sparky.arcPulseRadiusPx,
                alpha: 0,
                duration: 320,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
    }

    private syncVisualDepths(): void {
        const d = Math.round(this.y + 10);
        this.setDepth(d);
        this.shadow.setDepth(4);
        this.scarfGraphics.setDepth(d - 1);
    }

    public destroyPlayerVisuals(): void {
        this.shadow.destroy();
        this.bowOverlay.destroy();
        this.scarfGraphics.destroy();
        this.auraGraphics.destroy();
        this.sparkySprite.destroy();
        this.destroy();
    }
}
