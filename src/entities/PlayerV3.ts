import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { V3_ASSET_KEYS } from '../config/V3Assets';
import { snapDirectionName } from '../core/DirectionSnap';
import { PlayerDirection } from '../core/PlayerSpriteConfig';
import { EmittedMeleeSwing, PlayerStateMachine, PlayerStepInput, PlayerStepOutput } from '../combat/PlayerStateMachine';
import { BowOverlay } from './BowOverlay';
import {
    applyDirectionalKnockback,
    clearEntityKnockback,
    stepEntityKnockback,
    triggerWhiteHitFlash
} from '../utils/GameFeel';

interface ScarfNode {
    x: number;
    y: number;
}

/**
 * PlayerV3 — Responsive V3 Action-Adventure Weaver Entity
 *
 * Uses native 64x64 Weaver directional spritesheets via DirectionSnap (never rotates sprite),
 * BowOverlay, 8-node Verlet crimson scarf, directional slash arcs, and Sparky companion orbit.
 */
export class PlayerV3 extends Phaser.Physics.Arcade.Sprite {
    public readonly fsm = new PlayerStateMachine();
    private readonly shadow: Phaser.GameObjects.Image;
    private readonly bowOverlay: BowOverlay;
    private readonly scarfGraphics: Phaser.GameObjects.Graphics;
    private readonly weaveRing: Phaser.GameObjects.Graphics;
    private readonly scarfNodes: ScarfNode[] = [];
    private scarfTime = 0;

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

        // Ground shadow
        const shadowKey = scene.textures?.exists?.('shadow') ? 'shadow' : 'particle_dust';
        this.shadow = scene.add.image(x, y + 6, shadowKey);
        this.shadow.setAlpha(0.48);
        this.shadow.setScale(0.9, 0.65);

        // Bow overlay
        this.bowOverlay = new BowOverlay(scene, x, y);

        // Verlet scarf
        this.scarfGraphics = scene.add.graphics();
        for (let i = 0; i < GameConfig.juice.scarfNodes; i++) {
            this.scarfNodes.push({ x, y: y - 8 + i * 3 });
        }

        // Mending Spool weave ring
        this.weaveRing = scene.add.graphics();

        // Sparky companion sprite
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

        // Apply physics velocity (respect active hurt knockback decay cleanly)
        const kbActive = stepEntityKnockback(this, input.nowMs);
        if (!kbActive) {
            if (this.fsm.state === 'dead') {
                this.setVelocity(0, 0);
            } else {
                this.setVelocity(out.velocityX, out.velocityY);
            }
        }

        // Subtle squash-stretch juice on dash start
        if (out.startedDash) {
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
        }

        // Directional slash arc VFX
        if (out.emittedSlash) {
            this.spawnSlashArcVfx(out.emittedSlash);
        }

        // Update directional animation frames (zero character setAngle!)
        const dirAngle = Math.atan2(out.facingY, out.facingX);
        this.currentDirection = snapDirectionName(dirAngle);
        this.updateAnimation(out);

        // Charge glow tint when bow is charged & energy is ready for White-Root shot
        const readyWhiteRoot =
            out.state === 'bow_charge' &&
            out.bowCharge01 >= 1 &&
            this.fsm.threadEnergy >= GameConfig.v3.bow.chargedEnergyCost;
        if (readyWhiteRoot && !this.chargeTintActive) {
            this.chargeTintActive = true;
            this.setTint(0x9ef0e6);
        } else if (!readyWhiteRoot && this.chargeTintActive && !(this as any)._isHitFlashing) {
            this.chargeTintActive = false;
            this.clearTint();
        }

        // Update BowOverlay, Scarf, Shadow, Weave ring, Sparky
        this.shadow.setPosition(this.x, this.y + 6);
        this.bowOverlay.updateOverlay(
            this.x,
            this.y - 4,
            this.currentDirection,
            out.bowCharge01,
            this.depth,
            out.state === 'dead',
            out.state === 'bow_charge' || out.state === 'bow_release'
        );

        this.updateScarf(input.deltaMs, out.state === 'dash');
        this.updateWeaveRing(out.state === 'heal_spool' ? out.healProgress01 : 0);
        this.updateSparky(input.deltaMs, out.triggeredSparkyPulse);
        this.syncVisualDepths();

        return out;
    }

    public applyIncomingDamage(
        amount: number,
        sourceX: number,
        sourceY: number,
        nowMs: number
    ): { applied: boolean; died: boolean; damage: number } {
        const res = this.fsm.takeDamage(amount, nowMs);
        if (!res.applied) return res;

        triggerWhiteHitFlash(this, this.scene, () => {
            this.chargeTintActive = false;
        });

        const kx = this.x - sourceX;
        const ky = this.y - sourceY;
        applyDirectionalKnockback(
            this,
            kx,
            ky,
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
        this.fsm.respawn();
        for (const node of this.scarfNodes) {
            node.x = x;
            node.y = y - 8;
        }
        this.sparkySprite.setPosition(x - 24, y - 14);
        this.syncVisualDepths();
    }

    private updateAnimation(out: PlayerStepOutput): void {
        const dir = this.currentDirection;
        let desiredKey = `player_idle_${dir}`;

        if (out.state === 'dead') {
            desiredKey = `player_death_${dir}`;
        } else if (out.state === 'hurt') {
            desiredKey = `player_hurt_${dir}`;
        } else if (out.state === 'dash') {
            desiredKey = `player_dodge_${dir}`;
        } else if (
            out.state === 'move' ||
            out.state === 'melee_1' ||
            out.state === 'melee_2' ||
            out.state === 'melee_3' ||
            (out.state === 'bow_charge' && Math.hypot(out.velocityX, out.velocityY) > 10)
        ) {
            desiredKey = `player_walk_${dir}`;
        }

        if (desiredKey !== this.currentAnimKey && this.scene.anims?.exists?.(desiredKey)) {
            this.currentAnimKey = desiredKey;
            this.play(desiredKey, true);
        }

        // Subtle i-frame flicker when recovering from damage (not during dash)
        if (this.fsm.state !== 'dash' && this.fsm.state !== 'dead' && this.fsm.isInvulnerable(this.scene.time?.now ?? 0)) {
            this.setAlpha((Math.floor((this.scene.time?.now ?? 0) / 70) % 2) === 0 ? 0.55 : 1);
        } else {
            this.setAlpha(1);
        }
    }

    private spawnSlashArcVfx(slash: EmittedMeleeSwing): void {
        const angle = Math.atan2(slash.dirY, slash.dirX);
        const offsetDist = slash.comboStep === 3 ? 22 : 18;
        const sx = this.x + slash.dirX * offsetDist;
        const sy = this.y - 6 + slash.dirY * offsetDist;

        if (this.scene.textures?.exists?.(V3_ASSET_KEYS.SLASH_ARC)) {
            const vfx = this.scene.add.sprite(sx, sy, V3_ASSET_KEYS.SLASH_ARC, 0);
            vfx.setRotation(angle);
            vfx.setFlipY(slash.comboStep === 2);
            const scale = slash.comboStep === 3 ? 1.32 : slash.comboStep === 2 ? 1.08 : 1.0;
            vfx.setScale(scale);
            if (slash.comboStep === 3) {
                vfx.setTint(0x9ef0e6);
            }
            vfx.setDepth(this.depth + 6);
            if (this.scene.anims?.exists?.('v3_slash_arc_play')) {
                vfx.play('v3_slash_arc_play');
                vfx.once('animationcomplete', () => vfx.destroy());
            } else {
                this.scene.time?.delayedCall?.(140, () => vfx.destroy());
            }
        }
    }

    private spawnDashAfterimage(): void {
        if (!this.scene.add?.sprite) return;
        const ghost = this.scene.add.sprite(this.x, this.y, this.texture.key, this.frame?.name ?? 0);
        ghost.setOrigin(this.originX, this.originY);
        ghost.setTint(0x9ef0e6);
        ghost.setAlpha(0.45);
        ghost.setDepth(this.depth - 1);
        this.scene.tweens?.add?.({
            targets: ghost,
            alpha: 0,
            duration: 180,
            onComplete: () => ghost.destroy()
        });
    }

    private updateWeaveRing(progress01: number): void {
        this.weaveRing.clear();
        if (progress01 <= 0) return;

        this.weaveRing.setDepth(this.depth + 4);
        this.weaveRing.lineStyle(2, 0xc83748, 0.85);
        this.weaveRing.beginPath();
        this.weaveRing.arc(
            this.x,
            this.y - 6,
            18,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * progress01
        );
        this.weaveRing.strokePath();

        this.weaveRing.lineStyle(1, 0xf2d9a2, 0.7);
        this.weaveRing.strokeCircle(this.x, this.y - 6, 18);
    }

    private updateScarf(deltaMs: number, isDashing: boolean): void {
        if (this.scarfNodes.length === 0) return;
        this.scarfTime += deltaMs / 1000;

        const healthRatio = Math.max(0, Math.min(1, this.fsm.hp / Math.max(1, this.fsm.maxHp)));
        const activeNodes = Math.max(3, Math.round(this.scarfNodes.length * (0.35 + 0.65 * healthRatio)));
        const anchorX = this.x;
        const anchorY = this.y - 12;

        this.scarfNodes[0].x = anchorX;
        this.scarfNodes[0].y = anchorY;

        const segLen = (GameConfig.juice.scarfMaxLength / this.scarfNodes.length) * (isDashing ? 1.25 : 0.9);
        const swayAmp = GameConfig.juice.scarfIdleSwayAmp * (isDashing ? GameConfig.juice.scarfDodgeWhipMul : 1);

        for (let i = 1; i < this.scarfNodes.length; i++) {
            const prev = this.scarfNodes[i - 1];
            const cur = this.scarfNodes[i];
            const sway = Math.sin(this.scarfTime * GameConfig.juice.scarfIdleSwayHz * Math.PI + i * 0.7) * swayAmp * 0.14;
            cur.x += sway;
            cur.y += 0.18;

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
            const thickness = Math.max(1.5, 4.2 - i * 0.42);
            this.scarfGraphics.lineStyle(thickness, color, 0.92);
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
            // Electric teal pulse ring VFX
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
        this.weaveRing.destroy();
        this.sparkySprite.destroy();
        this.destroy();
    }
}
