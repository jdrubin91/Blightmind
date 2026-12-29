import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { hasValidV3Texture, V3_ASSET_KEYS } from '../config/V3Assets';
import { snapDirectionName } from '../core/DirectionSnap';
import { PlayerDirection } from '../core/PlayerSpriteConfig';
import { ArrowType, PlayerStateMachine, PlayerStepInput, PlayerStepOutput } from '../combat/PlayerStateMachine';
import { BowOverlay } from './BowOverlay';
import { AudioSystem } from '../systems/AudioSystem';
import { ScarfCloth } from '../utils/ScarfCloth';
import {
    applyDirectionalKnockback,
    clearEntityKnockback,
    spawnBurstParticles,
    stepEntityKnockback,
    triggerWhiteHitFlash
} from '../utils/GameFeel';

const ARROW_AURA_COLORS: Record<ArrowType, number> = {
    white_root: 0x9ef0e6,
    shock_bolt: 0xffd166,
    vine_barb: 0x5fe39b
};

export interface SparkyOverrideTarget {
    x: number;
    y: number;
    kind: 'stun' | 'loot';
}

/**
 * PlayerV3 — High-Craft Weaver Entity with 14-Node Wind-Cloth Scarf & Autonomous Sparky
 *
 * Features:
 * - 6-frame breathing idle (`v3_weaver_idle`), 8-frame fluid run (`v3_weaver_run`),
 *   6-frame full-body bow draw & release (`v3_weaver_bow`), 6-frame smear dash (`v3_weaver_dash`)
 * - 14-node Verlet wind-cloth crimson scarf (`ScarfCloth`) with forked swallowtail & 4-pass shading
 * - Crisp squash-and-stretch on dash launch/land, bow release, and hurt
 * - Autonomous Sparky companion with directional lean, loot swoop, threat-dart stun, & spin-hop
 */
export class PlayerV3 extends Phaser.Physics.Arcade.Sprite {
    public readonly fsm = new PlayerStateMachine();
    public readonly scarf: ScarfCloth;

    private readonly shadow: Phaser.GameObjects.Image;
    private readonly bowOverlay: BowOverlay;
    private readonly scarfGraphics: Phaser.GameObjects.Graphics;
    private readonly auraGraphics: Phaser.GameObjects.Graphics;

    private breathTime = 0;
    private footstepAccumMs = 0;
    private lastRunFootstepFrame = -1;
    private wasDashing = false;
    private rollSkidEmitted = false;
    private rollTrail1Emitted = false;
    private rollTrail2Emitted = false;
    private wasFullDraw = false;

    // Autonomous Sparky companion
    public readonly sparkySprite: Phaser.GameObjects.Sprite;
    private sparkyAwakened = true;
    private sparkyOrbitAngle = -Math.PI * 0.75;
    private sparkyOverride: SparkyOverrideTarget | null = null;
    private sparkyBobTime = 0;
    private sparkyCelebrating = false;

    private currentAnimKey = '';
    private currentDirection: PlayerDirection = 'south';
    private chargeTintActive = false;

    constructor(scene: Phaser.Scene, x: number, y: number) {
        const startTex = hasValidV3Texture(scene, V3_ASSET_KEYS.WEAVER_IDLE)
            ? V3_ASSET_KEYS.WEAVER_IDLE
            : scene.textures?.exists?.('weaver_idle')
                ? 'weaver_idle'
                : 'child';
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
        this.scarf = new ScarfCloth(x, y - 14);

        this.auraGraphics = scene.add.graphics();

        const sparkyKey = scene.textures?.exists?.('sparky') ? 'sparky' : 'spider_bot';
        this.sparkySprite = scene.add.sprite(x - 24, y - 14, sparkyKey, 0);
        this.sparkySprite.setOrigin(0.5, 0.5);
        if (scene.anims?.exists?.('sparky_idle_south')) {
            this.sparkySprite.play('sparky_idle_south');
        }

        this.syncVisualDepths(false);
    }

    public setSparkyAwakened(awakened: boolean, snapX?: number, snapY?: number): void {
        this.sparkyAwakened = awakened;
        this.sparkySprite.setVisible(awakened);
        if (awakened && typeof snapX === 'number' && typeof snapY === 'number') {
            this.sparkySprite.setPosition(snapX, snapY);
        }
    }

    public isSparkyAwakened(): boolean {
        return this.sparkyAwakened;
    }

    public setSparkyOverrideTarget(target: SparkyOverrideTarget | null): void {
        this.sparkyOverride = target;
    }

    public celebrateSparky(): void {
        if (this.sparkyCelebrating || !this.scene.tweens) return;
        this.sparkyCelebrating = true;
        const baseY = this.sparkySprite.y;
        AudioSystem.playFromScene(this.scene, 'sfx_sparky_chirp', { volume: 0.7 });
        spawnBurstParticles(this.scene, this.sparkySprite.x, this.sparkySprite.y, 'particle_thread', 6, {
            tint: 0x9ef0e6,
            minSpeed: 24,
            maxSpeed: 64
        });
        this.scene.tweens.add({
            targets: this.sparkySprite,
            angle: 360,
            y: baseY - 14,
            duration: 340,
            yoyo: true,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.sparkySprite.setAngle(0);
                this.sparkyCelebrating = false;
            }
        });
    }

    public playSparkyArcPulseVfx(atX: number = this.sparkySprite.x, atY: number = this.sparkySprite.y): void {
        if (this.scene.anims?.exists?.('sparky_zap')) {
            this.sparkySprite.play('sparky_zap', true);
            this.sparkySprite.once('animationcomplete', () => {
                if (this.scene.anims?.exists?.('sparky_idle_south')) {
                    this.sparkySprite.play('sparky_idle_south', true);
                }
            });
        }

        this.sparkySprite.setTint(0xffd166);
        this.scene.time?.delayedCall?.(140, () => this.sparkySprite.clearTint());

        const ring = this.scene.add.circle(atX, atY, 14, 0x9ef0e6, 0.3)
            .setStrokeStyle(2.5, 0xffd166, 0.95)
            .setDepth(this.depth + 8);
        this.scene.tweens?.add?.({
            targets: ring,
            radius: GameConfig.v3.sparky.arcPulseRadiusPx,
            alpha: 0,
            duration: 320,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy()
        });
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

        // Grounded 6-frame combat roll: keep pixel-art crisp (no launch squash distortion!) + subtle dust & 2 smoky-teal trails
        if (out.startedDash) {
            this.rollSkidEmitted = false;
            this.rollTrail1Emitted = false;
            this.rollTrail2Emitted = false;
            this.scene.tweens?.killTweensOf?.(this);
            this.setScale(1, 1);
            spawnBurstParticles(this.scene, this.x, this.y + 3, 'particle_dust', 5, {
                minSpeed: 24,
                maxSpeed: 68,
                lifespanMs: 210,
                startScale: 0.85,
                tint: 0xd9cdb8,
                depth: Math.round(this.y + 2)
            });
        }

        if (out.state === 'dash') {
            if (!this.rollTrail1Emitted && out.dashProgress01 >= 0.2) {
                this.rollTrail1Emitted = true;
                this.spawnRollTrailSilhouette();
            }
            if (!this.rollTrail2Emitted && out.dashProgress01 >= 0.5) {
                this.rollTrail2Emitted = true;
                this.spawnRollTrailSilhouette();
            }
            // Braking skid dust burst & soft skid audio on roll frame 4 (progress >= 0.68)
            if (!this.rollSkidEmitted && out.dashProgress01 >= 0.68) {
                this.rollSkidEmitted = true;
                spawnBurstParticles(this.scene, this.x, this.y + 4, 'particle_dust', 4, {
                    minSpeed: 18,
                    maxSpeed: 54,
                    lifespanMs: 200,
                    startScale: 0.8,
                    tint: 0xc9bfb0,
                    depth: Math.round(this.y + 2)
                });
                AudioSystem.playFromScene(this.scene, 'sfx_plate', {
                    volume: 0.22,
                    rate: 0.72,
                    cooldownMs: 120
                });
            }
        } else if (this.wasDashing) {
            // Tiny crisp landing settle (0.96, 1.04 over 85ms) so pixel art stays razor sharp
            this.scene.tweens?.killTweensOf?.(this);
            this.setScale(0.96, 1.04);
            this.scene.tweens?.add?.({
                targets: this,
                scaleX: 1,
                scaleY: 1,
                duration: 85,
                ease: 'Quad.easeOut'
            });
        }
        this.wasDashing = out.state === 'dash';

        // Bow release crisp snap recoil squash-and-stretch (0.94, 1.08)
        if (out.emittedArrow) {
            this.wasFullDraw = false;
            this.scene.tweens?.killTweensOf?.(this);
            this.setScale(0.94, 1.08);
            this.scene.tweens?.add?.({
                targets: this,
                scaleX: 1,
                scaleY: 1,
                duration: 95,
                ease: 'Quad.easeOut'
            });
        }

        // Full-draw ready flash & chime!
        if (out.state === 'bow_charge' && out.bowCharge01 >= 1 && !this.wasFullDraw) {
            this.wasFullDraw = true;
            AudioSystem.playFromScene(this.scene, 'sfx_tag', { rate: 1.45, volume: 0.42 });
            spawnBurstParticles(
                this.scene,
                this.x + out.facingX * 14,
                this.y - 10 + out.facingY * 10,
                'particle_thread',
                5,
                { tint: ARROW_AURA_COLORS[out.activeArrowType], minSpeed: 22, maxSpeed: 64, lifespanMs: 180 }
            );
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

        this.shadow.setPosition(this.x, this.y + 6);
        this.shadow.setScale(out.state === 'dash' ? 1.12 : 0.9, out.state === 'dash' ? 0.55 : 0.65);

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

        const facingNorth = out.facingY < -0.35 && Math.abs(out.facingY) > Math.abs(out.facingX) * 0.75;
        this.syncVisualDepths(facingNorth);
        this.updateScarfCloth(out, input.nowMs, input.deltaMs, facingNorth);
        this.updateAuras(out, input.nowMs);
        this.updateSparky(input.deltaMs, out.triggeredSparkyPulse);

        return out;
    }

    public applyIncomingDamage(
        amount: number,
        sourceX: number,
        sourceY: number,
        nowMs: number
    ): { applied: boolean; died: boolean; damage: number; perfectDash: boolean; autoMended: boolean } {
        const res = this.fsm.takeDamage(amount, nowMs);
        if (res.perfectDash) {
            this.spawnPerfectDashFlash();
            return res;
        }
        if (!res.applied) return res;

        // Hurt squash-and-stretch recoil
        this.scene.tweens?.killTweensOf?.(this);
        this.setScale(0.86, 1.14);
        this.scene.tweens?.add?.({
            targets: this,
            scaleX: 1,
            scaleY: 1,
            duration: 130,
            ease: 'Quad.easeOut'
        });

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
        this.scarf.reset(x, y - 14);
        this.sparkyOverride = null;
        this.sparkySprite.setPosition(x - 24, y - 14);
        this.syncVisualDepths(false);
    }

    private updateAnimation(out: PlayerStepOutput, deltaMs: number): boolean {
        const dir = this.currentDirection;
        const hasV3Idle = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_IDLE) && this.scene.anims?.exists?.('v3_weaver_idle_south');
        const hasV3Run = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_RUN) && this.scene.anims?.exists?.('v3_weaver_run_south');
        const hasV3Bow = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_BOW);
        const hasV3Roll = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_ROLL);
        const hasV3Dash = hasValidV3Texture(this.scene, V3_ASSET_KEYS.WEAVER_DASH);
        let usingFullBodyBow = false;

        if (out.state === 'dead' || out.state === 'hurt') {
            this.setFlipX(false);
            const key = out.state === 'dead' ? `player_death_${dir}` : `player_hurt_${dir}`;
            if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                this.currentAnimKey = key;
                this.play(key, true);
            }
        } else if (out.state === 'dash') {
            if (hasV3Roll) {
                // Dedicated 6-frame grounded combat roll (Row 0 E/W 0..5, Row 1 S 6..11, Row 2 N 12..17)
                this.anims?.stop();
                this.currentAnimKey = 'v3_weaver_roll';
                const absX = Math.abs(out.facingX);
                const absY = Math.abs(out.facingY);
                let row = 1; // South
                let flipX = false;
                if (absX >= absY * 0.85) {
                    row = 0; // East / mirrored West
                    flipX = out.facingX < 0;
                } else if (out.facingY < 0) {
                    row = 2; // North
                }
                const col = Math.min(5, Math.floor(out.dashProgress01 * 6));
                this.setTexture(V3_ASSET_KEYS.WEAVER_ROLL, row * 6 + col);
                this.setFlipX(flipX);
            } else if (hasV3Dash) {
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
        } else if (out.state === 'bow_charge' || out.state === 'bow_release') {
            if (hasV3Bow) {
                usingFullBodyBow = true;
                this.anims?.stop();
                this.currentAnimKey = 'v3_weaver_bow';

                const absX = Math.abs(out.facingX);
                const absY = Math.abs(out.facingY);
                let row = 1;
                let flipX = false;
                if (absX >= absY * 0.85) {
                    row = 0;
                    flipX = out.facingX < 0;
                } else if (out.facingY < 0) {
                    row = 2;
                }

                const col = out.state === 'bow_charge'
                    ? Math.min(3, Math.floor(out.bowCharge01 * 3.99))
                    : out.bowReleaseProgress01 < 0.48 ? 4 : 5;

                this.setTexture(V3_ASSET_KEYS.WEAVER_BOW, row * 6 + col);
                this.setFlipX(flipX);

                if (out.speedRatio01 > 0.15) {
                    this.breathTime += deltaMs / 1000;
                    const bob = Math.sin(this.breathTime * 11) * 0.024;
                    this.setScale(1 - bob * 0.5, 1 + bob);
                    this.tickFootstepCadence(deltaMs, out.speedRatio01 * 0.65);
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
        } else if (out.state === 'move') {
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

                const curIdx = this.anims?.currentFrame?.index ?? 0;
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
        } else {
            this.footstepAccumMs = 0;
            this.lastRunFootstepFrame = -1;
            if (this.anims) this.anims.timeScale = 1.0;

            if (hasV3Idle) {
                const absX = Math.abs(out.facingX);
                const absY = Math.abs(out.facingY);
                let desiredKey = 'v3_weaver_idle_south';
                let flipX = false;
                if (absX >= absY * 0.85) {
                    desiredKey = 'v3_weaver_idle_east';
                    flipX = out.facingX < 0;
                } else if (out.facingY < 0) {
                    desiredKey = 'v3_weaver_idle_north';
                }
                this.setFlipX(flipX);
                if (desiredKey !== this.currentAnimKey) {
                    this.currentAnimKey = desiredKey;
                    this.play(desiredKey, true);
                }
            } else {
                this.setFlipX(false);
                const key = `player_idle_${dir}`;
                if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
                    this.currentAnimKey = key;
                    this.play(key, true);
                }
            }

            // Gentle organic breathing micro-bob while idle
            this.breathTime += deltaMs / 1000;
            const breath = Math.sin(this.breathTime * 2.5) * 0.018;
            this.setScale(1 - breath * 0.4, 1 + breath);
        }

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
        spawnBurstParticles(this.scene, this.x, this.y + 3, 'particle_dust', 2, {
            minSpeed: 10,
            maxSpeed: 28,
            lifespanMs: 185,
            startScale: 0.62,
            tint: 0xc9bfb0,
            depth: Math.round(this.y + 1)
        });
        const pitch = 0.85 + Math.random() * 0.28;
        AudioSystem.playFromScene(this.scene, 'sfx_plate', {
            volume: 0.14 * Math.min(1, intensity01),
            rate: pitch,
            cooldownMs: 170
        });
    }

    private spawnRollTrailSilhouette(): void {
        if (!this.scene.add?.sprite) return;
        const ghost = this.scene.add.sprite(this.x, this.y, this.texture.key, this.frame?.name ?? 0);
        ghost.setOrigin(this.originX, this.originY);
        ghost.setFlipX(this.flipX);
        ghost.setTint(0x68c4be);
        ghost.setAlpha(0.24);
        ghost.setDepth(this.depth - 1);
        this.scene.tweens?.add?.({
            targets: ghost,
            alpha: 0,
            duration: 135,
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

    private updateScarfCloth(out: PlayerStepOutput, timeMs: number, deltaMs: number, facingNorth: boolean): void {
        // Exact Weaver collar anchor per facing + subtle stride bob
        const absX = Math.abs(out.facingX);
        const absY = Math.abs(out.facingY);
        let collarOffX = 0;
        let collarOffY = -14;
        if (absX >= absY * 0.85) {
            collarOffX = out.facingX >= 0 ? -2.5 : 2.5;
            collarOffY = -14;
        } else if (facingNorth) {
            collarOffX = 0;
            collarOffY = -15;
        } else {
            collarOffX = 0;
            collarOffY = -13.5;
        }

        const strideBob = out.state === 'move' ? Math.sin(timeMs * 0.018) * 1.4 : 0;
        const rollTumbleDipY = out.state === 'dash' ? Math.sin(out.dashProgress01 * Math.PI) * 7.5 : 0;

        this.scarf.step({
            anchorX: this.x + collarOffX,
            anchorY: this.y + collarOffY + strideBob + rollTumbleDipY,
            playerVx: out.velocityX,
            playerVy: out.velocityY,
            facingX: out.facingX,
            facingY: out.facingY,
            bowCharge01: out.bowCharge01,
            isDashing: out.state === 'dash',
            rollProgress01: out.state === 'dash' ? out.dashProgress01 : 0,
            timeMs,
            deltaMs
        });

        const healthRatio = Math.max(0, Math.min(1, this.fsm.hp / Math.max(1, this.fsm.maxHp)));
        this.scarf.render(this.scarfGraphics, this.depth, facingNorth, healthRatio, out.state === 'dead');
    }

    private updateAuras(out: PlayerStepOutput, timeMs: number): void {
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

        // 2. Converging energy motes & bowstring tension ring during draw!
        if (out.state === 'bow_charge' && out.bowCharge01 > 0.05) {
            const color = ARROW_AURA_COLORS[out.activeArrowType];
            const tipX = this.x + out.facingX * 14;
            const tipY = this.y - 10 + out.facingY * 10;
            const full = out.bowCharge01 >= 1;

            const ringR = full ? 7 + Math.sin(timeMs * 0.025) * 1.5 : 4 + out.bowCharge01 * 5;
            this.auraGraphics.lineStyle(full ? 2.2 : 1.3, color, full ? 0.96 : 0.68);
            this.auraGraphics.strokeCircle(tipX, tipY, ringR);
            if (full) {
                this.auraGraphics.fillStyle(color, 0.42);
                this.auraGraphics.fillCircle(tipX, tipY, 4);
            }

            // 3 converging charge motes flying inward into the arrow tip
            const moteSpread = (1 - out.bowCharge01) * 18 + 4;
            for (let m = 0; m < 3; m++) {
                const a = timeMs * 0.008 + (m * Math.PI * 2) / 3;
                const mx = tipX + Math.cos(a) * moteSpread;
                const my = tipY + Math.sin(a) * moteSpread;
                this.auraGraphics.fillStyle(color, 0.78);
                this.auraGraphics.fillCircle(mx, my, full ? 1.8 : 1.3);
            }
        }
    }

    private updateSparky(deltaMs: number, triggeredPulse: boolean): void {
        if (!this.sparkyAwakened) {
            this.sparkySprite.setVisible(false);
            return;
        }
        this.sparkySprite.setVisible(true);
        this.sparkyBobTime += deltaMs / 1000;
        const dt = Math.min(0.05, deltaMs / 1000);
        const hoverBob = Math.sin(this.sparkyBobTime * 4.4) * 3.2;

        if (!this.sparkyCelebrating) {
            if (this.sparkyOverride) {
                // Autonomous swoop toward loot or incoming enemy wind-up!
                const dx = this.sparkyOverride.x - this.sparkySprite.x;
                const dy = (this.sparkyOverride.y - 6) - this.sparkySprite.y;
                const dist = Math.hypot(dx, dy);
                const maxStep = GameConfig.v3.sparky.swoopSpeed * dt;
                if (dist > 2) {
                    const step = Math.min(dist, maxStep);
                    const vx = (dx / dist) * step;
                    const vy = (dy / dist) * step;
                    this.sparkySprite.x += vx;
                    this.sparkySprite.y += vy;
                    this.sparkySprite.setAngle(Phaser.Math.Clamp(vx * 2.8, -18, 18));
                    this.sparkySprite.setFlipX(dx < -2);
                }
            } else {
                this.sparkyOrbitAngle += dt * 1.45;
                const r = GameConfig.v3.sparky.orbitRadiusPx;
                const targetX = this.x + Math.cos(this.sparkyOrbitAngle) * r;
                const targetY = this.y - 10 + Math.sin(this.sparkyOrbitAngle) * (r * 0.62) + hoverBob;

                const lerp = 1 - Math.pow(1 - GameConfig.v3.sparky.followLerp, Math.max(0.25, deltaMs / 16.67));
                const moveDx = (targetX - this.sparkySprite.x) * lerp;
                this.sparkySprite.x += moveDx;
                this.sparkySprite.y += (targetY - this.sparkySprite.y) * lerp;
                this.sparkySprite.setAngle(Phaser.Math.Clamp(moveDx * 2.4, -12, 12));
                if (Math.abs(moveDx) > 0.3) {
                    this.sparkySprite.setFlipX(moveDx < 0);
                }
            }
        }

        this.sparkySprite.setDepth(this.sparkySprite.y + 8);

        if (triggeredPulse) {
            this.playSparkyArcPulseVfx();
        }
    }

    private syncVisualDepths(facingNorth: boolean): void {
        const d = Math.round(this.y + 10);
        this.setDepth(d);
        this.shadow.setDepth(4);
        this.scarfGraphics.setDepth(facingNorth ? d + 0.5 : d - 0.5);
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
