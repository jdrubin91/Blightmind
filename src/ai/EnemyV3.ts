import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { hasValidV3Texture, V3_ASSET_KEYS } from '../config/V3Assets';
import { snapDirectionName } from '../core/DirectionSnap';
import { V3EnemyArchetype } from '../world/ZoneTypes';
import { EncounterDirector } from './EncounterDirector';
import { computeSteeredDirection, hasLineOfSight, NeighborPos } from './Steering';
import { AudioSystem } from '../systems/AudioSystem';
import {
    applyDirectionalKnockback,
    clearEntityKnockback,
    spawnBurstParticles,
    stepEntityKnockback,
    triggerCameraShake,
    triggerWhiteHitFlash
} from '../utils/GameFeel';

export type EnemyV3State =
    | 'patrol'
    | 'alert'
    | 'approach'
    | 'reposition'
    | 'windup_telegraph'
    | 'attack_active'
    | 'recovery'
    | 'staggered'
    | 'dead';

export interface EnemyUpdateContext {
    playerX: number;
    playerY: number;
    playerDead: boolean;
    collisionGrid: readonly (readonly boolean[])[];
    neighbors: readonly NeighborPos[];
    flankingIds: readonly string[];
    director: EncounterDirector;
    nowMs: number;
    deltaMs: number;
    pursuitSpeedMul?: number;
    zoneBoundsPx?: { width: number; height: number };
    onMeleeHitPlayer: (enemy: EnemyV3, damage: number) => void;
    onLobSporeMortar: (enemy: EnemyV3, targetX: number, targetY: number, damage: number) => void;
    onBruteSlam: (enemy: EnemyV3, centerX: number, centerY: number, radiusPx: number, damage: number) => void;
    onConductorShockwave?: (
        enemy: EnemyV3,
        centerX: number,
        centerY: number,
        radiusPx: number,
        damage: number,
        isPhase2: boolean
    ) => void;
}

export function isRalliedBySignalAlpha(
    candidate: { enemyId: string; archetype: V3EnemyArchetype; x: number; y: number; isAlive: () => boolean },
    allEnemies: ReadonlyArray<{
        enemyId: string;
        archetype: V3EnemyArchetype;
        aiState: EnemyV3State;
        x: number;
        y: number;
        isAlive: () => boolean;
    }>
): boolean {
    if (!candidate.isAlive() || candidate.archetype === 'signal_alpha' || candidate.archetype === 'sunken_conductor') {
        return false;
    }
    const r = GameConfig.v3.enemies.signalAlpha.auraRadiusPx;
    for (const other of allEnemies) {
        if (other.enemyId === candidate.enemyId) continue;
        if (other.archetype !== 'signal_alpha' || !other.isAlive() || other.aiState === 'staggered') continue;
        if (Math.hypot(other.x - candidate.x, other.y - candidate.y) <= r) {
            return true;
        }
    }
    return false;
}

export class EnemyV3 extends Phaser.Physics.Arcade.Sprite {
    public readonly enemyId: string;
    public readonly encounterId: string;
    public readonly archetype: V3EnemyArchetype;

    public aiState: EnemyV3State = 'patrol';
    public hp: number;
    public readonly maxHp: number;
    public posture: number;
    public readonly maxPosture: number;
    public readonly threadsDrop: number;

    private readonly spawnX: number;
    private readonly spawnY: number;
    private readonly waypoints: Array<{ x: number; y: number }>;
    private waypointIndex = 0;

    private stateTimerMs = 0;
    private staggerDurationMs = 0;
    private rootedRemainingMs = 0;
    private markedRemainingMs = 0;
    private strideTimerMs = 0;
    private lastStompPhase = 0;
    private lockedDirX = 0;
    private lockedDirY = 1;
    private lockedTargetX = 0;
    private lockedTargetY = 0;
    private attackDelivered = false;
    private currentAnimKey = '';
    private baseScale = 1;
    private bossAttackKind: 'cleave' | 'shockwave' = 'cleave';
    private bossAttackCount = 0;
    private bossApproachTimerMs = 0;
    private bossPhase2Triggered = false;
    private bossStaggerSparkTimerMs = 0;
    private bossPostureBreakStagger = false;
    private isRallied = false;

    private readonly shadow: Phaser.GameObjects.Image;
    private readonly telegraphGraphics: Phaser.GameObjects.Graphics;
    private readonly statusGraphics: Phaser.GameObjects.Graphics;
    private readonly hpBarGraphics: Phaser.GameObjects.Graphics;
    private readonly alertText: Phaser.GameObjects.Text;
    private targetRingSprite: Phaser.GameObjects.Sprite | null = null;

    constructor(
        scene: Phaser.Scene,
        id: string,
        encounterId: string,
        archetype: V3EnemyArchetype,
        x: number,
        y: number,
        waypoints: Array<{ x: number; y: number }> = []
    ) {
        const texKey = EnemyV3.textureForArchetype(scene, archetype);
        super(scene, x, y, texKey, 0);

        this.enemyId = id;
        this.encounterId = encounterId;
        this.archetype = archetype;
        this.spawnX = x;
        this.spawnY = y;
        this.waypoints = waypoints.length > 0 ? waypoints : [{ x, y }];

        if (archetype === 'soot_lunger') {
            this.maxHp = GameConfig.v3.enemies.sootLunger.maxHp;
            this.maxPosture = GameConfig.v3.enemies.sootLunger.maxPosture;
            this.threadsDrop = GameConfig.v3.enemies.sootLunger.threadsDrop;
            this.baseScale = 1.0;
        } else if (archetype === 'spore_lobber') {
            this.maxHp = GameConfig.v3.enemies.sporeLobber.maxHp;
            this.maxPosture = GameConfig.v3.enemies.sporeLobber.maxPosture;
            this.threadsDrop = GameConfig.v3.enemies.sporeLobber.threadsDrop;
            this.baseScale = 1.0;
        } else if (archetype === 'sunken_conductor') {
            this.maxHp = GameConfig.v3.bosses.sunkenConductor.maxHp;
            this.maxPosture = GameConfig.v3.bosses.sunkenConductor.maxPosture;
            this.threadsDrop = GameConfig.v3.bosses.sunkenConductor.threadsDrop;
            this.baseScale = 1.0;
        } else if (archetype === 'stitch_stalker') {
            this.maxHp = GameConfig.v3.enemies.stitchStalker.maxHp;
            this.maxPosture = GameConfig.v3.enemies.stitchStalker.maxPosture;
            this.threadsDrop = GameConfig.v3.enemies.stitchStalker.threadsDrop;
            this.baseScale = 1.0;
        } else if (archetype === 'signal_alpha') {
            this.maxHp = GameConfig.v3.enemies.signalAlpha.maxHp;
            this.maxPosture = GameConfig.v3.enemies.signalAlpha.maxPosture;
            this.threadsDrop = GameConfig.v3.enemies.signalAlpha.threadsDrop;
            this.baseScale = 1.0;
        } else {
            this.maxHp = GameConfig.v3.enemies.ashBrute.maxHp;
            this.maxPosture = GameConfig.v3.enemies.ashBrute.maxPosture;
            this.threadsDrop = GameConfig.v3.enemies.ashBrute.threadsDrop;
            this.baseScale = GameConfig.v3.enemies.ashBrute.scale;
        }

        this.hp = this.maxHp;
        this.posture = this.maxPosture;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setOrigin(0.5, 0.72);
        this.setScale(this.baseScale);
        this.setCollideWorldBounds(true);

        const body = this.body as Phaser.Physics.Arcade.Body | undefined;
        if (body) {
            if (archetype === 'sunken_conductor') {
                body.setSize(32, 24);
                body.setOffset(16, 36);
            } else if (archetype === 'ash_brute' || archetype === 'signal_alpha') {
                body.setSize(24, 18);
                body.setOffset(20, 40);
            } else {
                body.setSize(18, 14);
                body.setOffset(23, 42);
            }
        }

        const shadowKey = scene.textures?.exists?.('shadow') ? 'shadow' : 'particle_dust';
        this.shadow = scene.add.image(x, y + 6, shadowKey);
        this.shadow.setAlpha(0.45);
        if (archetype === 'sunken_conductor') {
            this.shadow.setScale(1.65, 0.85);
        } else {
            this.shadow.setScale(archetype === 'ash_brute' || archetype === 'signal_alpha' ? 1.25 : 0.9, 0.65);
        }
        this.shadow.setDepth(4);

        this.telegraphGraphics = scene.add.graphics();
        this.telegraphGraphics.setDepth(8);

        this.statusGraphics = scene.add.graphics();
        this.statusGraphics.setDepth(10);

        this.hpBarGraphics = scene.add.graphics();
        this.hpBarGraphics.setDepth(1400);

        this.alertText = scene.add.text(x, y - 46, '!', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#ffd166',
            stroke: '#120d17',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(1410).setVisible(false);

        this.playDirectionAnim(0, 1, false);
        this.syncDepth();
    }

    private static textureForArchetype(scene: Phaser.Scene, archetype: V3EnemyArchetype): string {
        if (archetype === 'sunken_conductor') {
            return hasValidV3Texture(scene, V3_ASSET_KEYS.SUNKEN_CONDUCTOR)
                ? V3_ASSET_KEYS.SUNKEN_CONDUCTOR
                : scene.textures?.exists?.('alpha')
                    ? 'alpha'
                    : 'stalker';
        }
        if (archetype === 'spore_lobber') {
            return scene.textures?.exists?.(V3_ASSET_KEYS.SPORE_LOBBER)
                ? V3_ASSET_KEYS.SPORE_LOBBER
                : 'sootwalker';
        }
        if (archetype === 'stitch_stalker') {
            return hasValidV3Texture(scene, V3_ASSET_KEYS.STITCH_STALKER)
                ? V3_ASSET_KEYS.STITCH_STALKER
                : scene.textures?.exists?.('sootwalker')
                    ? 'sootwalker'
                    : 'stalker';
        }
        if (archetype === 'signal_alpha') {
            return hasValidV3Texture(scene, V3_ASSET_KEYS.SIGNAL_ALPHA_V3)
                ? V3_ASSET_KEYS.SIGNAL_ALPHA_V3
                : scene.textures?.exists?.('alpha')
                    ? 'alpha'
                    : 'stalker';
        }
        if (archetype === 'ash_brute') {
            return scene.textures?.exists?.('alpha') ? 'alpha' : 'stalker';
        }
        return scene.textures?.exists?.('sootwalker') ? 'sootwalker' : 'stalker';
    }

    public isPhase2(): boolean {
        return (
            this.archetype === 'sunken_conductor' &&
            this.hp <= this.maxHp * GameConfig.v3.bosses.sunkenConductor.phase2HpRatio
        );
    }

    public isAlive(): boolean {
        return this.aiState !== 'dead' && this.active;
    }

    public isWounded(): boolean {
        return this.hp < this.maxHp;
    }

    public isRepositioning(): boolean {
        return this.aiState === 'reposition';
    }

    /**
     * Returns normalized [0..1] progress through active windup_telegraph, or 0 otherwise.
     * Used by Automatic Sparky Tactical Stun to interrupt incoming enemy attacks.
     */
    public getTelegraphProgress01(): number {
        if (this.aiState !== 'windup_telegraph' || !this.isAlive()) return 0;
        const total = this.archetype === 'sunken_conductor'
            ? (this.bossAttackKind === 'shockwave'
                ? GameConfig.v3.bosses.sunkenConductor.shockwaveWindupMs
                : GameConfig.v3.bosses.sunkenConductor.windupMs)
            : this.archetype === 'signal_alpha'
                ? GameConfig.v3.enemies.signalAlpha.windupMs
                : this.archetype === 'stitch_stalker'
                    ? GameConfig.v3.enemies.stitchStalker.windupMs
                    : this.archetype === 'ash_brute'
                        ? GameConfig.v3.enemies.ashBrute.windupMs
                        : this.archetype === 'spore_lobber'
                            ? GameConfig.v3.enemies.sporeLobber.windupMs
                            : GameConfig.v3.enemies.sootLunger.windupMs;
        return Math.max(0, Math.min(1, this.stateTimerMs / Math.max(1, total)));
    }

    public takeHit(params: {
        damage: number;
        postureDamage: number;
        knockbackSpeed: number;
        fromX: number;
        fromY: number;
        director: EncounterDirector;
    }): { died: boolean; staggered: boolean; appliedDamage: number } {
        if (!this.isAlive()) return { died: false, staggered: false, appliedDamage: 0 };

        const staggerMult = this.aiState === 'staggered'
            ? (this.archetype === 'sunken_conductor'
                ? GameConfig.v3.bosses.sunkenConductor.staggerDmgMultiplier
                : GameConfig.v3.enemies.staggerDamageMultiplier)
            : 1;
        const markMult = this.markedRemainingMs > 0 ? GameConfig.v3.bow.vineBarb.markDamageMultiplier : 1;
        const appliedDamage = Math.max(1, Math.round(params.damage * staggerMult * markMult));
        this.hp = Math.max(0, this.hp - appliedDamage);
        this.posture = Math.max(0, this.posture - params.postureDamage);

        // Immediately aggro if hit from afar while patrolling
        if (this.aiState === 'patrol') {
            this.aiState = 'approach';
            this.stateTimerMs = 0;
        }

        triggerWhiteHitFlash(this, this.scene, () => {
            this.restoreStateTint();
        });

        // Apply knockback (Boss, Ash-Brute & Signal-Alpha resist knockback unless staggered)
        const kbMul = this.archetype === 'sunken_conductor'
            ? (this.aiState === 'staggered' ? 0.35 : 0.14)
            : (this.archetype === 'ash_brute' || this.archetype === 'signal_alpha') && this.aiState !== 'staggered'
                ? 0.45
                : 1;
        applyDirectionalKnockback(
            this,
            this.x - params.fromX,
            this.y - params.fromY,
            params.knockbackSpeed * kbMul,
            110,
            this.scene
        );

        if (this.hp <= 0) {
            this.die(params.director);
            return { died: true, staggered: false, appliedDamage };
        }

        if (this.isPhase2() && !this.bossPhase2Triggered) {
            this.triggerConductorPhase2();
        }

        // Posture break -> staggered state!
        let staggered = false;
        if (this.posture <= 0) {
            const staggerMs = this.archetype === 'sunken_conductor'
                ? GameConfig.v3.bosses.sunkenConductor.staggerDurationMs
                : this.archetype === 'signal_alpha'
                    ? GameConfig.v3.enemies.signalAlpha.staggerMs
                    : this.archetype === 'stitch_stalker'
                        ? GameConfig.v3.enemies.stitchStalker.staggerMs
                        : this.archetype === 'ash_brute'
                            ? GameConfig.v3.enemies.ashBrute.staggerMs
                            : this.archetype === 'spore_lobber'
                                ? GameConfig.v3.enemies.sporeLobber.staggerMs
                                : GameConfig.v3.enemies.sootLunger.staggerMs;
            this.applyStunOrStagger(staggerMs, params.director, true);
            this.posture = this.maxPosture;
            staggered = true;
        }

        this.drawHpBar();
        return { died: false, staggered, appliedDamage };
    }

    public applyStunOrStagger(durationMs: number, director: EncounterDirector, isPostureBreak: boolean = false): void {
        if (!this.isAlive()) return;
        director.releaseMeleeToken(this.enemyId);
        this.clearTelegraphVisuals();

        if (this.archetype === 'sunken_conductor') {
            if (!isPostureBreak && this.bossPostureBreakStagger && this.aiState === 'staggered') {
                return;
            }
            const appliedDur = isPostureBreak ? durationMs : Math.min(durationMs, 550);
            this.bossPostureBreakStagger = isPostureBreak;
            this.aiState = 'staggered';
            this.stateTimerMs = 0;
            this.bossStaggerSparkTimerMs = 0;
            this.staggerDurationMs = appliedDur;
            this.setVelocity(0, 0);
            this.setScale(this.baseScale);
            this.setTint(0x9ef0e6);
            this.playConductorAnim('conductor_stagger');
            this.alertText.setText(isPostureBreak ? 'CORE EXPOSED!' : 'JOLT!').setColor('#9ef0e6').setVisible(true);
            if (isPostureBreak) {
                AudioSystem.playFromScene(this.scene, 'sfx_conductor_stagger', { x: this.x, y: this.y });
            }
            return;
        }

        this.aiState = 'staggered';
        this.stateTimerMs = 0;
        this.staggerDurationMs = Math.max(durationMs, this.staggerDurationMs);
        this.setVelocity(0, 0);
        this.setScale(this.baseScale);
        this.setTint(0x9ef0e6);
        if (this.archetype === 'stitch_stalker') {
            this.playSpriteAnim('stalker_recover', 5);
        } else if (this.archetype === 'signal_alpha') {
            this.playSpriteAnim('sigalpha_stagger', 5);
        }
        this.alertText.setText('STUN').setColor('#9ef0e6').setVisible(true);
    }

    public applyVineRootAndMark(rootMs: number, markDurationMs: number): void {
        if (!this.isAlive()) return;
        this.rootedRemainingMs = Math.max(this.rootedRemainingMs, rootMs);
        this.markedRemainingMs = Math.max(this.markedRemainingMs, markDurationMs);
        this.setVelocity(0, 0);
    }

    public isRooted(): boolean {
        return this.rootedRemainingMs > 0;
    }

    public isMarked(): boolean {
        return this.markedRemainingMs > 0;
    }

    public die(director: EncounterDirector): void {
        director.releaseMeleeToken(this.enemyId);
        this.clearTelegraphVisuals();
        this.aiState = 'dead';
        this.rootedRemainingMs = 0;
        this.markedRemainingMs = 0;
        this.setVelocity(0, 0);
        this.setActive(false);
        this.setVisible(false);
        if (this.body) {
            (this.body as Phaser.Physics.Arcade.Body).enable = false;
        }
        this.shadow.setVisible(false);
        this.statusGraphics.clear();
        this.hpBarGraphics.clear();
        this.alertText.setVisible(false);

        // Spawn expressive ash & ember dissolve one-shot animation when loaded!
        if (
            this.archetype === 'sunken_conductor' &&
            hasValidV3Texture(this.scene, V3_ASSET_KEYS.SUNKEN_CONDUCTOR) &&
            this.scene.anims?.exists?.('conductor_dissolve')
        ) {
            const dissolve = this.scene.add.sprite(this.x, this.y, V3_ASSET_KEYS.SUNKEN_CONDUCTOR, 16);
            dissolve.setOrigin(this.originX, this.originY);
            dissolve.setScale(this.baseScale);
            dissolve.setFlipX(this.flipX);
            dissolve.setDepth(Math.round(this.y + 12));
            dissolve.play('conductor_dissolve');
            dissolve.once('animationcomplete', () => dissolve.destroy());
        } else if (hasValidV3Texture(this.scene, V3_ASSET_KEYS.ENEMY_DISSOLVE) && this.scene.anims?.exists?.('v3_enemy_dissolve_play')) {
            const dissolve = this.scene.add.sprite(this.x, this.y, V3_ASSET_KEYS.ENEMY_DISSOLVE, 0);
            dissolve.setOrigin(this.originX, this.originY);
            dissolve.setScale(this.baseScale);
            dissolve.setFlipX(this.flipX);
            dissolve.setDepth(Math.round(this.y + 12));
            dissolve.play('v3_enemy_dissolve_play');
            dissolve.once('animationcomplete', () => dissolve.destroy());
        }
    }

    public updateAI(ctx: EnemyUpdateContext): void {
        if (!this.isAlive()) return;

        this.stateTimerMs += ctx.deltaMs;
        this.strideTimerMs += ctx.deltaMs;
        this.isRallied = (ctx.pursuitSpeedMul ?? 1) > 1.01;
        if (this.rootedRemainingMs > 0) {
            this.rootedRemainingMs = Math.max(0, this.rootedRemainingMs - ctx.deltaMs);
        }
        if (this.markedRemainingMs > 0) {
            this.markedRemainingMs = Math.max(0, this.markedRemainingMs - ctx.deltaMs);
        }

        // If knockback is currently decaying, let it control velocity
        const kbActive = stepEntityKnockback(this, ctx.nowMs);

        const dx = ctx.playerX - this.x;
        const dy = ctx.playerY - this.y;
        const distToPlayer = Math.hypot(dx, dy);
        const dirToPlayerX = distToPlayer > 0.001 ? dx / distToPlayer : 0;
        const dirToPlayerY = distToPlayer > 0.001 ? dy / distToPlayer : 1;
        const distFromSpawn = Math.hypot(this.x - this.spawnX, this.y - this.spawnY);

        const aggroRange = this.getAggroRange();
        const leashRange = this.getLeashRange();

        // ─── Staggered / Stunned ──────────────────────────────────────────
        if (this.aiState === 'staggered') {
            if (!kbActive) this.setVelocity(0, 0);
            if (this.archetype === 'sunken_conductor') {
                this.playConductorAnim('conductor_stagger');
                this.bossStaggerSparkTimerMs += ctx.deltaMs;
                if (this.bossStaggerSparkTimerMs >= 220) {
                    this.bossStaggerSparkTimerMs = 0;
                    spawnBurstParticles(this.scene, this.x, this.y - 12, 'particle_thread', 2, {
                        minSpeed: 18,
                        maxSpeed: 54,
                        lifespanMs: 240,
                        startScale: 0.7,
                        tint: 0x9ef0e6,
                        depth: Math.round(this.y + 12)
                    });
                }
            }
            if (this.stateTimerMs >= this.staggerDurationMs) {
                this.staggerDurationMs = 0;
                this.bossPostureBreakStagger = false;
                this.alertText.setVisible(false);
                this.clearTint();
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
            this.updateCombatSpriteVisuals(dirToPlayerX, distToPlayer);
            this.syncAuxPositions();
            return;
        }

        // ─── Dead player -> leash back to patrol ──────────────────────────
        if (ctx.playerDead && this.aiState !== 'patrol') {
            ctx.director.releaseMeleeToken(this.enemyId);
            this.clearTelegraphVisuals();
            this.aiState = 'patrol';
            this.stateTimerMs = 0;
        }

        // ─── Patrol ───────────────────────────────────────────────────────
        if (this.aiState === 'patrol') {
            if (!ctx.playerDead && distToPlayer <= aggroRange && hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY)) {
                this.aiState = 'alert';
                this.stateTimerMs = 0;
                this.setVelocity(0, 0);
                this.alertText.setText('!').setColor('#ffd166').setVisible(true);
                AudioSystem.playFromScene(this.scene, 'sfx_enemy_alert', { x: this.x, y: this.y });
                this.syncAuxPositions();
                return;
            }

            if (!kbActive) {
                const wp = this.waypoints[this.waypointIndex];
                const wdx = wp.x - this.x;
                const wdy = wp.y - this.y;
                const wDist = Math.hypot(wdx, wdy);
                if (wDist < 10) {
                    this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
                    this.setVelocity(0, 0);
                } else {
                    const steered = computeSteeredDirection({
                        selfId: this.enemyId,
                        x: this.x,
                        y: this.y,
                        desiredDirX: wdx / wDist,
                        desiredDirY: wdy / wDist,
                        grid: ctx.collisionGrid,
                        neighbors: ctx.neighbors
                    });
                    const patrolSpd = this.getMoveSpeed() * 0.45;
                    this.setVelocity(steered.x * patrolSpd, steered.y * patrolSpd);
                    this.playDirectionAnim(steered.x, steered.y, false);
                }
            }
            this.updateCombatSpriteVisuals(dirToPlayerX, distToPlayer);
            this.syncAuxPositions();
            return;
        }

        // ─── Alert (! pop-up) ─────────────────────────────────────────────
        if (this.aiState === 'alert') {
            if (!kbActive) this.setVelocity(0, 0);
            this.playDirectionAnim(dirToPlayerX, dirToPlayerY, false);
            const alertDur = this.getAlertDuration();
            if (this.stateTimerMs >= alertDur) {
                this.alertText.setVisible(false);
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
            this.syncAuxPositions();
            return;
        }

        // Leash back if dragged very far from spawn
        if (distFromSpawn > leashRange && this.aiState !== 'windup_telegraph' && this.aiState !== 'attack_active') {
            ctx.director.releaseMeleeToken(this.enemyId);
            this.clearTelegraphVisuals();
            this.aiState = 'patrol';
            this.stateTimerMs = 0;
            this.syncAuxPositions();
            return;
        }

        // ─── Archetype-specific Combat Loop ───────────────────────────────
        if (this.archetype === 'sunken_conductor') {
            this.updateSunkenConductor(ctx, distToPlayer, dirToPlayerX, dirToPlayerY, kbActive);
        } else if (this.archetype === 'stitch_stalker') {
            this.updateStitchStalker(ctx, distToPlayer, dirToPlayerX, dirToPlayerY, kbActive);
        } else if (this.archetype === 'signal_alpha') {
            this.updateSignalAlpha(ctx, distToPlayer, dirToPlayerX, dirToPlayerY, kbActive);
        } else if (this.archetype === 'spore_lobber') {
            this.updateSporeLobber(ctx, distToPlayer, dirToPlayerX, dirToPlayerY, kbActive);
        } else if (this.archetype === 'ash_brute') {
            this.updateAshBrute(ctx, distToPlayer, dirToPlayerX, dirToPlayerY, kbActive);
        } else {
            this.updateSootLunger(ctx, distToPlayer, dirToPlayerX, dirToPlayerY, kbActive);
        }

        // Vine-Barb Root strictly holds movement speed at 0 while rooted
        if (this.rootedRemainingMs > 0 && !kbActive) {
            this.setVelocity(0, 0);
        }

        this.updateCombatSpriteVisuals(dirToPlayerX, distToPlayer);
        this.syncAuxPositions();
    }

    private updateSootLunger(
        ctx: EnemyUpdateContext,
        distToPlayer: number,
        dirToPlayerX: number,
        dirToPlayerY: number,
        kbActive: boolean
    ): void {
        const cfg = GameConfig.v3.enemies.sootLunger;

        if (this.aiState === 'approach' || this.aiState === 'reposition') {
            const hasToken = ctx.director.requestMeleeToken(this.enemyId, ctx.nowMs);
            if (!hasToken) {
                this.aiState = 'reposition';
                if (!kbActive) {
                    const orbit = ctx.director.computeFlankTarget(
                        this.enemyId,
                        ctx.flankingIds,
                        ctx.playerX,
                        ctx.playerY,
                        ctx.nowMs
                    );
                    const odx = orbit.x - this.x;
                    const ody = orbit.y - this.y;
                    const oLen = Math.hypot(odx, ody);
                    const steered = computeSteeredDirection({
                        selfId: this.enemyId,
                        x: this.x,
                        y: this.y,
                        desiredDirX: oLen > 1 ? odx / oLen : -dirToPlayerY,
                        desiredDirY: oLen > 1 ? ody / oLen : dirToPlayerX,
                        grid: ctx.collisionGrid,
                        neighbors: ctx.neighbors
                    });
                    const spd = cfg.moveSpeed * 0.88 * (ctx.pursuitSpeedMul ?? 1);
                    this.setVelocity(steered.x * spd, steered.y * spd);
                    this.playDirectionAnim(dirToPlayerX, dirToPlayerY, false);
                }
                return;
            }

            this.aiState = 'approach';
            const canSee = hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY);
            if (distToPlayer <= cfg.attackRangePx && canSee) {
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.lockedDirX = dirToPlayerX;
                this.lockedDirY = dirToPlayerY;
                this.attackDelivered = false;
                this.setVelocity(0, 0);
                this.setTint(0xffb74d);
                this.setScale(this.baseScale * 1.08, this.baseScale * 0.88);
                AudioSystem.playFromScene(this.scene, 'sfx_enemy_alert', { x: this.x, y: this.y, rate: 1.25 });
                return;
            }

            if (!kbActive) {
                const steered = computeSteeredDirection({
                    selfId: this.enemyId,
                    x: this.x,
                    y: this.y,
                    desiredDirX: dirToPlayerX,
                    desiredDirY: dirToPlayerY,
                    grid: ctx.collisionGrid,
                    neighbors: ctx.neighbors
                });
                const spd = cfg.moveSpeed * (ctx.pursuitSpeedMul ?? 1);
                this.setVelocity(steered.x * spd, steered.y * spd);
                this.playDirectionAnim(steered.x, steered.y, false);
            }
            return;
        }

        if (this.aiState === 'windup_telegraph') {
            if (!kbActive) this.setVelocity(0, 0);
            const t = Math.min(1, this.stateTimerMs / cfg.windupMs);
            // Draw glowing directional danger lane telegraph
            this.telegraphGraphics.clear();
            const laneLen = 78;
            const perpX = -this.lockedDirY * 10;
            const perpY = this.lockedDirX * 10;
            const ex = this.x + this.lockedDirX * laneLen;
            const ey = this.y + this.lockedDirY * laneLen;
            this.telegraphGraphics.fillStyle(t > 0.72 ? 0xff5a4a : 0xf2b84b, 0.22 + t * 0.24);
            this.telegraphGraphics.beginPath();
            this.telegraphGraphics.moveTo(this.x + perpX, this.y + perpY);
            this.telegraphGraphics.lineTo(ex + perpX * 0.85, ey + perpY * 0.85);
            this.telegraphGraphics.lineTo(ex - perpX * 0.85, ey - perpY * 0.85);
            this.telegraphGraphics.lineTo(this.x - perpX, this.y - perpY);
            this.telegraphGraphics.closePath();
            this.telegraphGraphics.fillPath();
            this.telegraphGraphics.lineStyle(1.5, 0xffd166, 0.85);
            this.telegraphGraphics.lineBetween(this.x, this.y, ex, ey);

            if (this.stateTimerMs >= cfg.windupMs) {
                this.clearTelegraphVisuals();
                this.clearTint();
                this.setScale(this.baseScale * 1.12, this.baseScale * 0.92);
                this.aiState = 'attack_active';
                this.stateTimerMs = 0;
                spawnBurstParticles(this.scene, this.x, this.y + 4, 'particle_dust', 5, {
                    minSpeed: 24,
                    maxSpeed: 74,
                    lifespanMs: 220,
                    startScale: 0.85,
                    tint: 0xd9cdb8,
                    depth: Math.round(this.y + 2)
                });
                AudioSystem.playFromScene(this.scene, 'sfx_dodge', { x: this.x, y: this.y, rate: 1.35 });
            }
            return;
        }

        if (this.aiState === 'attack_active') {
            this.setVelocity(this.lockedDirX * cfg.lungeSpeed, this.lockedDirY * cfg.lungeSpeed);
            if (!this.attackDelivered && distToPlayer <= 28) {
                this.attackDelivered = true;
                ctx.onMeleeHitPlayer(this, cfg.damage);
            }
            if (this.stateTimerMs >= cfg.lungeDurationMs) {
                this.setScale(this.baseScale);
                this.setVelocity(0, 0);
                this.aiState = 'recovery';
                this.stateTimerMs = 0;
                ctx.director.releaseMeleeToken(this.enemyId);
            }
            return;
        }

        if (this.aiState === 'recovery') {
            if (!kbActive) this.setVelocity(0, 0);
            if (this.stateTimerMs >= cfg.recoveryMs) {
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
        }
    }

    private updateSporeLobber(
        ctx: EnemyUpdateContext,
        distToPlayer: number,
        dirToPlayerX: number,
        dirToPlayerY: number,
        kbActive: boolean
    ): void {
        const cfg = GameConfig.v3.enemies.sporeLobber;

        if (this.aiState === 'approach' || this.aiState === 'reposition') {
            const canSee = hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY);
            if (canSee && distToPlayer >= cfg.preferredMinRangePx - 25 && distToPlayer <= cfg.preferredMaxRangePx + 15) {
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.lockedTargetX = ctx.playerX;
                this.lockedTargetY = ctx.playerY;
                this.setVelocity(0, 0);
                this.setTint(0xffc966);
                this.playDirectionAnim(dirToPlayerX, dirToPlayerY, true);
                this.spawnTargetRing(this.lockedTargetX, this.lockedTargetY);
                AudioSystem.playFromScene(this.scene, 'sfx_draw', { x: this.x, y: this.y, rate: 0.85 });
                return;
            }

            if (!kbActive) {
                // Keep sweet-spot range 150-230px: back off if too close, advance if too far or blocked
                let desiredX = dirToPlayerX;
                let desiredY = dirToPlayerY;
                if (distToPlayer < cfg.preferredMinRangePx - 25 && canSee) {
                    desiredX = -dirToPlayerX;
                    desiredY = -dirToPlayerY;
                }
                const steered = computeSteeredDirection({
                    selfId: this.enemyId,
                    x: this.x,
                    y: this.y,
                    desiredDirX: desiredX,
                    desiredDirY: desiredY,
                    grid: ctx.collisionGrid,
                    neighbors: ctx.neighbors
                });
                const spd = cfg.moveSpeed * (ctx.pursuitSpeedMul ?? 1);
                this.setVelocity(steered.x * spd, steered.y * spd);
                this.playDirectionAnim(dirToPlayerX, dirToPlayerY, false);
            }
            return;
        }

        if (this.aiState === 'windup_telegraph') {
            if (!kbActive) this.setVelocity(0, 0);
            const t = Math.min(1, this.stateTimerMs / cfg.windupMs);
            this.setScale(this.baseScale * (1 + t * 0.14), this.baseScale * (1 - t * 0.08));

            // Expanding ground danger ring at target coordinates
            this.telegraphGraphics.clear();
            const r = Math.max(8, cfg.splashRadiusPx * (0.35 + 0.65 * t));
            this.telegraphGraphics.lineStyle(2, t > 0.7 ? 0xff6b4a : 0xf2b84b, 0.9);
            this.telegraphGraphics.strokeCircle(this.lockedTargetX, this.lockedTargetY, cfg.splashRadiusPx);
            this.telegraphGraphics.fillStyle(0xff6b4a, 0.18 + t * 0.18);
            this.telegraphGraphics.fillCircle(this.lockedTargetX, this.lockedTargetY, r);

            if (this.stateTimerMs >= cfg.windupMs) {
                this.clearTelegraphVisuals();
                this.clearTint();
                this.setScale(this.baseScale);
                ctx.onLobSporeMortar(this, this.lockedTargetX, this.lockedTargetY, cfg.damage);
                this.aiState = 'recovery';
                this.stateTimerMs = 0;
                this.playDirectionAnim(dirToPlayerX, dirToPlayerY, false);
            }
            return;
        }

        if (this.aiState === 'recovery') {
            if (!kbActive) this.setVelocity(0, 0);
            if (this.stateTimerMs >= cfg.recoveryMs) {
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
        }
    }

    private updateAshBrute(
        ctx: EnemyUpdateContext,
        distToPlayer: number,
        dirToPlayerX: number,
        dirToPlayerY: number,
        kbActive: boolean
    ): void {
        const cfg = GameConfig.v3.enemies.ashBrute;

        if (this.aiState === 'approach' || this.aiState === 'reposition') {
            const hasToken = ctx.director.requestMeleeToken(this.enemyId, ctx.nowMs);
            if (!hasToken) {
                this.aiState = 'reposition';
                if (!kbActive) {
                    const orbit = ctx.director.computeFlankTarget(
                        this.enemyId,
                        ctx.flankingIds,
                        ctx.playerX,
                        ctx.playerY,
                        ctx.nowMs,
                        GameConfig.v3.director.repositionOrbitRadiusPx * 1.15
                    );
                    const odx = orbit.x - this.x;
                    const ody = orbit.y - this.y;
                    const oLen = Math.hypot(odx, ody);
                    const steered = computeSteeredDirection({
                        selfId: this.enemyId,
                        x: this.x,
                        y: this.y,
                        desiredDirX: oLen > 1 ? odx / oLen : dirToPlayerX,
                        desiredDirY: oLen > 1 ? ody / oLen : dirToPlayerY,
                        grid: ctx.collisionGrid,
                        neighbors: ctx.neighbors
                    });
                    this.setVelocity(steered.x * cfg.moveSpeed * 0.8 * (ctx.pursuitSpeedMul ?? 1), steered.y * cfg.moveSpeed * 0.8 * (ctx.pursuitSpeedMul ?? 1));
                    this.playDirectionAnim(dirToPlayerX, dirToPlayerY, false);
                }
                return;
            }

            this.aiState = 'approach';
            const canSee = hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY);
            if (distToPlayer <= cfg.attackRangePx && canSee) {
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.attackDelivered = false;
                this.setVelocity(0, 0);
                this.setTint(0xff7b54);
                AudioSystem.playFromScene(this.scene, 'sfx_boss_roar', { x: this.x, y: this.y, rate: 1.15 });
                return;
            }

            if (!kbActive) {
                const steered = computeSteeredDirection({
                    selfId: this.enemyId,
                    x: this.x,
                    y: this.y,
                    desiredDirX: dirToPlayerX,
                    desiredDirY: dirToPlayerY,
                    grid: ctx.collisionGrid,
                    neighbors: ctx.neighbors
                });
                const spd = cfg.moveSpeed * (ctx.pursuitSpeedMul ?? 1);
                this.setVelocity(steered.x * spd, steered.y * spd);
                this.playDirectionAnim(steered.x, steered.y, false);
            }
            return;
        }

        if (this.aiState === 'windup_telegraph') {
            if (!kbActive) this.setVelocity(0, 0);
            const t = Math.min(1, this.stateTimerMs / cfg.windupMs);
            // Heavy overhead charge squash/rise
            this.setScale(this.baseScale * (1 - t * 0.1), this.baseScale * (1 + t * 0.16));

            // Expanding ground shockwave danger ring (76px)
            this.telegraphGraphics.clear();
            this.telegraphGraphics.lineStyle(2.5, t > 0.72 ? 0xff4d4d : 0xf2b84b, 0.95);
            this.telegraphGraphics.strokeCircle(this.x, this.y + 4, cfg.slamRadiusPx);
            this.telegraphGraphics.fillStyle(0xff4d4d, 0.14 + t * 0.24);
            this.telegraphGraphics.fillCircle(this.x, this.y + 4, Math.max(10, cfg.slamRadiusPx * t));

            if (this.stateTimerMs >= cfg.windupMs) {
                this.clearTelegraphVisuals();
                this.clearTint();
                this.setScale(this.baseScale * 1.16, this.baseScale * 0.84);
                ctx.onBruteSlam(this, this.x, this.y + 4, cfg.slamRadiusPx, cfg.damage);
                this.aiState = 'attack_active';
                this.stateTimerMs = 0;
            }
            return;
        }

        if (this.aiState === 'attack_active') {
            this.setVelocity(0, 0);
            if (this.stateTimerMs >= 130) {
                this.setScale(this.baseScale);
                this.aiState = 'recovery';
                this.stateTimerMs = 0;
                ctx.director.releaseMeleeToken(this.enemyId);
            }
            return;
        }

        if (this.aiState === 'recovery') {
            if (!kbActive) this.setVelocity(0, 0);
            if (this.stateTimerMs >= cfg.recoveryMs) {
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
        }
    }

    private triggerConductorPhase2(): void {
        if (this.bossPhase2Triggered) return;
        this.bossPhase2Triggered = true;
        AudioSystem.playFromScene(this.scene, 'sfx_boss_roar', { x: this.x, y: this.y, rate: 0.88 });
        triggerCameraShake(this.scene, 190, 0.0075);
        spawnBurstParticles(this.scene, this.x, this.y - 10, 'particle_blight', 14, {
            minSpeed: 40,
            maxSpeed: 145,
            tint: 0xc084fc
        });
        this.alertText.setText('PHASE II').setColor('#c084fc').setVisible(true);
        this.scene.time?.delayedCall?.(1100, () => {
            if (this.aiState !== 'staggered' && this.aiState !== 'alert') {
                this.alertText.setVisible(false);
            }
        });
    }

    private playSpriteAnim(key: string, fallbackFrame?: number): void {
        if (key !== this.currentAnimKey) {
            if (this.scene.anims?.exists?.(key)) {
                this.currentAnimKey = key;
                this.play(key, true);
            } else if (fallbackFrame !== undefined) {
                this.currentAnimKey = key;
                this.setFrame?.(fallbackFrame);
            }
        }
    }

    private playConductorAnim(key: string): void {
        if (key !== this.currentAnimKey && this.scene.anims?.exists?.(key)) {
            this.currentAnimKey = key;
            this.play(key, true);
        }
    }

    private updateStitchStalker(
        ctx: EnemyUpdateContext,
        distToPlayer: number,
        dirToPlayerX: number,
        dirToPlayerY: number,
        kbActive: boolean
    ): void {
        const cfg = GameConfig.v3.enemies.stitchStalker;
        const speedMul = ctx.pursuitSpeedMul ?? 1;

        if (this.aiState === 'approach' || this.aiState === 'reposition') {
            const hasToken = ctx.director.requestMeleeToken(this.enemyId, ctx.nowMs);
            if (!hasToken) {
                this.aiState = 'reposition';
                if (!kbActive) {
                    const orbit = ctx.director.computeFlankTarget(
                        this.enemyId,
                        ctx.flankingIds,
                        ctx.playerX,
                        ctx.playerY,
                        ctx.nowMs
                    );
                    const odx = orbit.x - this.x;
                    const ody = orbit.y - this.y;
                    const oLen = Math.hypot(odx, ody);
                    const steered = computeSteeredDirection({
                        selfId: this.enemyId,
                        x: this.x,
                        y: this.y,
                        desiredDirX: oLen > 1 ? odx / oLen : -dirToPlayerY,
                        desiredDirY: oLen > 1 ? ody / oLen : dirToPlayerX,
                        grid: ctx.collisionGrid,
                        neighbors: ctx.neighbors
                    });
                    const spd = cfg.prowlSpeed * 0.94 * speedMul;
                    this.setVelocity(steered.x * spd, steered.y * spd);
                    this.setFlipX(dirToPlayerX > 0.05);
                    this.playSpriteAnim('stalker_prowl', 0);
                }
                return;
            }

            this.aiState = 'approach';
            const canSee = hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY);
            if (distToPlayer <= cfg.attackRangePx && canSee) {
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.lockedDirX = dirToPlayerX;
                this.lockedDirY = dirToPlayerY;
                this.attackDelivered = false;
                this.setVelocity(0, 0);
                this.setFlipX(this.lockedDirX > 0.05);
                this.setTint(0xffb74d);
                this.playSpriteAnim('stalker_telegraph', 2);
                AudioSystem.playFromScene(this.scene, 'sfx_enemy_alert', { x: this.x, y: this.y, rate: 1.4 });
                return;
            }

            if (!kbActive) {
                // Lateral prowl weave so Stitch-Stalkers sidestep downrange bow fire
                const weave = distToPlayer > 72 ? Math.sin(this.strideTimerMs * 0.0055) * 0.42 : 0;
                const wx = dirToPlayerX - dirToPlayerY * weave;
                const wy = dirToPlayerY + dirToPlayerX * weave;
                const wLen = Math.max(0.001, Math.hypot(wx, wy));
                const steered = computeSteeredDirection({
                    selfId: this.enemyId,
                    x: this.x,
                    y: this.y,
                    desiredDirX: wx / wLen,
                    desiredDirY: wy / wLen,
                    grid: ctx.collisionGrid,
                    neighbors: ctx.neighbors
                });
                const spd = cfg.prowlSpeed * speedMul;
                this.setVelocity(steered.x * spd, steered.y * spd);
                this.setFlipX(steered.x > 0.05);
                this.playSpriteAnim('stalker_prowl', 0);
            }
            return;
        }

        if (this.aiState === 'windup_telegraph') {
            if (!kbActive) this.setVelocity(0, 0);
            this.setFlipX(this.lockedDirX > 0.05);
            const t = Math.min(1, this.stateTimerMs / cfg.windupMs);

            // Fast coiled razor danger-lane telegraph
            this.telegraphGraphics.clear();
            const laneLen = 104;
            const perpX = -this.lockedDirY * 9;
            const perpY = this.lockedDirX * 9;
            const ex = this.x + this.lockedDirX * laneLen;
            const ey = this.y + this.lockedDirY * laneLen;
            this.telegraphGraphics.fillStyle(t > 0.65 ? 0xff4d6d : 0xffb74d, 0.22 + t * 0.26);
            this.telegraphGraphics.beginPath();
            this.telegraphGraphics.moveTo(this.x + perpX, this.y + perpY);
            this.telegraphGraphics.lineTo(ex + perpX * 0.75, ey + perpY * 0.75);
            this.telegraphGraphics.lineTo(ex - perpX * 0.75, ey - perpY * 0.75);
            this.telegraphGraphics.lineTo(this.x - perpX, this.y - perpY);
            this.telegraphGraphics.closePath();
            this.telegraphGraphics.fillPath();
            this.telegraphGraphics.lineStyle(1.6, 0x9ef0e6, 0.85);
            this.telegraphGraphics.lineBetween(this.x, this.y, ex, ey);

            if (this.stateTimerMs >= cfg.windupMs) {
                this.clearTelegraphVisuals();
                this.clearTint();
                this.aiState = 'attack_active';
                this.stateTimerMs = 0;
                this.playSpriteAnim('stalker_lunge', 3);
                spawnBurstParticles(this.scene, this.x, this.y + 4, 'particle_dust', 5, {
                    minSpeed: 28,
                    maxSpeed: 82,
                    lifespanMs: 200,
                    tint: 0x9ef0e6,
                    depth: Math.round(this.y + 2)
                });
                AudioSystem.playFromScene(this.scene, 'sfx_dodge', { x: this.x, y: this.y, rate: 1.5 });
            }
            return;
        }

        if (this.aiState === 'attack_active') {
            this.setVelocity(this.lockedDirX * cfg.dashSpeed, this.lockedDirY * cfg.dashSpeed);
            this.setFlipX(this.lockedDirX > 0.05);
            if (!this.attackDelivered && distToPlayer <= 30) {
                this.attackDelivered = true;
                ctx.onMeleeHitPlayer(this, cfg.damage);
            }
            if (this.stateTimerMs >= cfg.lungeDurationMs) {
                this.setVelocity(0, 0);
                this.aiState = 'recovery';
                this.stateTimerMs = 0;
                this.playSpriteAnim('stalker_recover', 5);
                ctx.director.releaseMeleeToken(this.enemyId);
            }
            return;
        }

        if (this.aiState === 'recovery') {
            if (!kbActive) this.setVelocity(0, 0);
            if (this.stateTimerMs >= cfg.recoveryMs) {
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
        }
    }

    private updateSignalAlpha(
        ctx: EnemyUpdateContext,
        distToPlayer: number,
        dirToPlayerX: number,
        dirToPlayerY: number,
        kbActive: boolean
    ): void {
        const cfg = GameConfig.v3.enemies.signalAlpha;

        if (this.aiState === 'approach' || this.aiState === 'reposition') {
            this.aiState = 'approach';
            const canSee = hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY);
            if (distToPlayer <= cfg.attackRangePx && canSee) {
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.attackDelivered = false;
                this.setVelocity(0, 0);
                this.setFlipX(dirToPlayerX < -0.05);
                this.setTint(0xc084fc);
                this.playSpriteAnim('sigalpha_windup', 2);
                AudioSystem.playFromScene(this.scene, 'sfx_boss_roar', { x: this.x, y: this.y, rate: 1.25 });
                return;
            }

            if (!kbActive) {
                const steered = computeSteeredDirection({
                    selfId: this.enemyId,
                    x: this.x,
                    y: this.y,
                    desiredDirX: dirToPlayerX,
                    desiredDirY: dirToPlayerY,
                    grid: ctx.collisionGrid,
                    neighbors: ctx.neighbors
                });
                this.setVelocity(steered.x * cfg.strideSpeed, steered.y * cfg.strideSpeed);
                this.setFlipX(dirToPlayerX < -0.05);
                this.playSpriteAnim('sigalpha_stride', 0);
            }
            return;
        }

        if (this.aiState === 'windup_telegraph') {
            if (!kbActive) this.setVelocity(0, 0);
            const t = Math.min(1, this.stateTimerMs / cfg.windupMs);
            this.setFlipX(dirToPlayerX < -0.05);

            // Expanding violet Signal Pulse Slam ring (112px)
            this.telegraphGraphics.clear();
            this.telegraphGraphics.lineStyle(2.5, t > 0.7 ? 0x9ef0e6 : 0xc084fc, 0.95);
            this.telegraphGraphics.strokeCircle(this.x, this.y + 4, cfg.slamRadius);
            this.telegraphGraphics.fillStyle(0x9d4edd, 0.14 + t * 0.24);
            this.telegraphGraphics.fillCircle(this.x, this.y + 4, Math.max(12, cfg.slamRadius * t));

            if (this.stateTimerMs >= cfg.windupMs) {
                this.clearTelegraphVisuals();
                this.clearTint();
                this.playSpriteAnim('sigalpha_pulse', 4);
                ctx.onBruteSlam(this, this.x, this.y + 4, cfg.slamRadius, cfg.pulseDamage);

                // Fire 2 lateral arcing violet Echo-Orbs flanking the player's lane!
                const perpX = -dirToPlayerY;
                const perpY = dirToPlayerX;
                const maxW = ctx.zoneBoundsPx?.width ?? 1792;
                const maxH = ctx.zoneBoundsPx?.height ?? 1152;
                for (const sign of [-1, 1]) {
                    const tx = Math.max(48, Math.min(maxW - 48, ctx.playerX + perpX * 58 * sign));
                    const ty = Math.max(48, Math.min(maxH - 48, ctx.playerY + perpY * 58 * sign));
                    ctx.onLobSporeMortar(this, tx, ty, cfg.mortarDamage);
                }

                this.aiState = 'attack_active';
                this.stateTimerMs = 0;
            }
            return;
        }

        if (this.aiState === 'attack_active') {
            this.setVelocity(0, 0);
            if (this.stateTimerMs >= 180) {
                this.aiState = 'recovery';
                this.stateTimerMs = 0;
                this.playSpriteAnim('sigalpha_stride', 0);
            }
            return;
        }

        if (this.aiState === 'recovery') {
            if (!kbActive) this.setVelocity(0, 0);
            if (this.stateTimerMs >= cfg.recoveryMs) {
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
        }
    }

    private updateSunkenConductor(
        ctx: EnemyUpdateContext,
        distToPlayer: number,
        dirToPlayerX: number,
        dirToPlayerY: number,
        kbActive: boolean
    ): void {
        const cfg = GameConfig.v3.bosses.sunkenConductor;
        const phase2 = this.isPhase2();
        if (phase2 && !this.bossPhase2Triggered) {
            this.triggerConductorPhase2();
        }

        if (this.aiState === 'approach' || this.aiState === 'reposition') {
            this.aiState = 'approach';
            this.bossApproachTimerMs += ctx.deltaMs;

            let desiredAttack: 'cleave' | 'shockwave' = this.bossAttackCount % 2 === 0 ? 'cleave' : 'shockwave';
            if (desiredAttack === 'shockwave' && this.bossApproachTimerMs > 2000 && distToPlayer > cfg.shockwaveTriggerRangePx) {
                desiredAttack = 'cleave';
            }

            const canSee = hasLineOfSight(ctx.collisionGrid, this.x, this.y, ctx.playerX, ctx.playerY);
            if (desiredAttack === 'cleave' && distToPlayer <= cfg.cleaveTriggerRangePx && canSee) {
                this.bossAttackKind = 'cleave';
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.bossApproachTimerMs = 0;
                this.lockedDirX = dirToPlayerX;
                this.lockedDirY = dirToPlayerY;
                this.attackDelivered = false;
                this.setVelocity(0, 0);
                this.setFlipX(this.lockedDirX > 0.05);
                this.setTint(0xffb74d);
                this.playConductorAnim('conductor_telegraph');
                AudioSystem.playFromScene(this.scene, 'sfx_boss_roar', { x: this.x, y: this.y, rate: 1.15 });
                return;
            }

            if (desiredAttack === 'shockwave' && distToPlayer <= cfg.shockwaveTriggerRangePx) {
                this.bossAttackKind = 'shockwave';
                this.aiState = 'windup_telegraph';
                this.stateTimerMs = 0;
                this.bossApproachTimerMs = 0;
                this.attackDelivered = false;
                this.setVelocity(0, 0);
                this.setFlipX(dirToPlayerX > 0.05);
                this.setTint(0xc084fc);
                this.anims?.stop();
                this.currentAnimKey = 'conductor_shockwave_windup';
                this.setFrame?.(12);
                AudioSystem.playFromScene(this.scene, 'sfx_draw', { x: this.x, y: this.y, rate: 0.7 });
                return;
            }

            if (!kbActive) {
                const steered = computeSteeredDirection({
                    selfId: this.enemyId,
                    x: this.x,
                    y: this.y,
                    desiredDirX: dirToPlayerX,
                    desiredDirY: dirToPlayerY,
                    grid: ctx.collisionGrid,
                    neighbors: ctx.neighbors
                });
                const spd = cfg.prowlSpeed * (phase2 ? 1.16 : 1.0);
                this.setVelocity(steered.x * spd, steered.y * spd);
                this.setFlipX(dirToPlayerX > 0.05);
                this.playConductorAnim('conductor_idle');
            }
            return;
        }

        if (this.aiState === 'windup_telegraph') {
            if (!kbActive) this.setVelocity(0, 0);

            if (this.bossAttackKind === 'cleave') {
                const windupDur = phase2 ? Math.round(cfg.windupMs * 0.86) : cfg.windupMs;
                const t = Math.min(1, this.stateTimerMs / Math.max(1, windupDur));
                this.setFlipX(this.lockedDirX > 0.05);

                this.telegraphGraphics.clear();
                const laneLen = 195;
                const perpX = -this.lockedDirY * 18;
                const perpY = this.lockedDirX * 18;
                const ex = this.x + this.lockedDirX * laneLen;
                const ey = this.y + this.lockedDirY * laneLen;
                const color = t > 0.72 ? 0xff5a4a : 0xffb74d;
                this.telegraphGraphics.fillStyle(color, 0.2 + t * 0.25);
                this.telegraphGraphics.beginPath();
                this.telegraphGraphics.moveTo(this.x + perpX, this.y + perpY);
                this.telegraphGraphics.lineTo(ex + perpX, ey + perpY);
                this.telegraphGraphics.lineTo(ex - perpX, ey - perpY);
                this.telegraphGraphics.lineTo(this.x - perpX, this.y - perpY);
                this.telegraphGraphics.closePath();
                this.telegraphGraphics.fillPath();
                this.telegraphGraphics.lineStyle(2, 0xffd166, 0.9);
                this.telegraphGraphics.lineBetween(this.x, this.y, ex, ey);
                this.telegraphGraphics.strokeCircle(ex, ey, 6 + t * 8);

                if (this.stateTimerMs >= windupDur) {
                    this.clearTelegraphVisuals();
                    this.clearTint();
                    this.aiState = 'attack_active';
                    this.stateTimerMs = 0;
                    this.playConductorAnim('conductor_cleave');
                    spawnBurstParticles(this.scene, this.x, this.y + 4, 'particle_dust', 8, {
                        minSpeed: 30,
                        maxSpeed: 95,
                        lifespanMs: 260,
                        tint: 0xffd166,
                        depth: Math.round(this.y + 2)
                    });
                    AudioSystem.playFromScene(this.scene, 'sfx_conductor_cleave', { x: this.x, y: this.y });
                }
                return;
            }

            const shockWindup = phase2 ? Math.round(cfg.shockwaveWindupMs * 0.88) : cfg.shockwaveWindupMs;
            const t = Math.min(1, this.stateTimerMs / Math.max(1, shockWindup));
            this.telegraphGraphics.clear();
            this.telegraphGraphics.lineStyle(2.5, t > 0.7 ? 0x9ef0e6 : 0xc084fc, 0.95);
            this.telegraphGraphics.strokeCircle(this.x, this.y + 4, cfg.shockwaveRadius);
            this.telegraphGraphics.fillStyle(0x9d4edd, 0.14 + t * 0.24);
            this.telegraphGraphics.fillCircle(this.x, this.y + 4, Math.max(12, cfg.shockwaveRadius * t));

            if (this.stateTimerMs >= shockWindup) {
                this.clearTelegraphVisuals();
                this.clearTint();
                this.playConductorAnim('conductor_shockwave');
                this.setFrame?.(13);

                if (ctx.onConductorShockwave) {
                    ctx.onConductorShockwave(this, this.x, this.y + 4, cfg.shockwaveRadius, cfg.shockwaveDamage, phase2);
                } else {
                    ctx.onBruteSlam(this, this.x, this.y + 4, cfg.shockwaveRadius, cfg.shockwaveDamage);
                }

                if (phase2) {
                    const perpX = -dirToPlayerY;
                    const perpY = dirToPlayerX;
                    const spreadOffsets = [
                        { dx: 0, dy: 0 },
                        { dx: perpX * 68, dy: perpY * 68 },
                        { dx: -perpX * 68, dy: -perpY * 68 }
                    ];
                    for (const off of spreadOffsets) {
                        const tx = Math.max(96, Math.min(896, ctx.playerX + off.dx));
                        const ty = Math.max(144, Math.min(608, ctx.playerY + off.dy));
                        ctx.onLobSporeMortar(this, tx, ty, cfg.mortarDamage);
                    }
                }

                this.aiState = 'attack_active';
                this.stateTimerMs = 0;
            }
            return;
        }

        if (this.aiState === 'attack_active') {
            if (this.bossAttackKind === 'cleave') {
                this.setVelocity(this.lockedDirX * cfg.cleaveSpeed, this.lockedDirY * cfg.cleaveSpeed);
                this.setFlipX(this.lockedDirX > 0.05);
                if (!this.attackDelivered && distToPlayer <= cfg.cleaveHitRadiusPx) {
                    this.attackDelivered = true;
                    ctx.onMeleeHitPlayer(this, cfg.cleaveDamage);
                }
                if (this.stateTimerMs >= cfg.cleaveDurationMs) {
                    this.setVelocity(0, 0);
                    this.aiState = 'recovery';
                    this.stateTimerMs = 0;
                }
            } else {
                this.setVelocity(0, 0);
                if (this.stateTimerMs >= 220) {
                    this.aiState = 'recovery';
                    this.stateTimerMs = 0;
                }
            }
            return;
        }

        if (this.aiState === 'recovery') {
            if (!kbActive) this.setVelocity(0, 0);
            this.playConductorAnim('conductor_idle');
            const recDur = Math.round(cfg.recoveryMs * (phase2 ? cfg.phase2RecoveryMul : 1));
            if (this.stateTimerMs >= recDur) {
                this.bossAttackCount++;
                this.aiState = 'approach';
                this.stateTimerMs = 0;
            }
        }
    }

    private spawnTargetRing(tx: number, ty: number): void {
        this.destroyTargetRing();
        if (!this.scene.textures?.exists?.(V3_ASSET_KEYS.TELEGRAPH_RING)) return;
        const ring = this.scene.add.sprite(tx, ty, V3_ASSET_KEYS.TELEGRAPH_RING, 0);
        ring.setDepth(9);
        ring.setScale(2.1);
        if (this.scene.anims?.exists?.('v3_telegraph_ring_pulse')) {
            ring.play('v3_telegraph_ring_pulse');
        }
        this.targetRingSprite = ring;
    }

    private destroyTargetRing(): void {
        if (this.targetRingSprite) {
            this.targetRingSprite.destroy();
            this.targetRingSprite = null;
        }
    }

    private clearTelegraphVisuals(): void {
        this.telegraphGraphics.clear();
        this.destroyTargetRing();
    }

    private restoreStateTint(): void {
        if (this.aiState === 'staggered') {
            this.setTint(0x9ef0e6);
        } else if (this.aiState === 'windup_telegraph') {
            if (this.archetype === 'sunken_conductor') {
                this.setTint(this.bossAttackKind === 'shockwave' ? 0xc084fc : 0xffb74d);
            } else {
                this.setTint(this.archetype === 'ash_brute' ? 0xff7b54 : 0xffb74d);
            }
        } else {
            this.clearTint();
        }
    }

    private playDirectionAnim(dx: number, dy: number, isSpitting: boolean): void {
        if (this.archetype === 'sunken_conductor') {
            this.setFlipX(dx > 0.05);
            this.playConductorAnim('conductor_idle');
            return;
        }
        if (this.archetype === 'stitch_stalker') {
            this.setFlipX(dx > 0.05);
            this.playSpriteAnim('stalker_prowl', 0);
            return;
        }
        if (this.archetype === 'signal_alpha') {
            this.setFlipX(dx < -0.05);
            this.playSpriteAnim('sigalpha_stride', 0);
            return;
        }
        if (this.archetype === 'spore_lobber') {
            const desired = isSpitting ? 'v3_spore_lobber_spit' : 'v3_spore_lobber_idle';
            if (desired !== this.currentAnimKey && this.scene.anims?.exists?.(desired)) {
                this.currentAnimKey = desired;
                this.play(desired, true);
            }
            return;
        }

        const dir = snapDirectionName(Math.atan2(dy, dx));
        const prefix = this.archetype === 'ash_brute' ? 'alpha_float' : 'sootwalker_float';
        const desired = `${prefix}_${dir}`;
        if (desired !== this.currentAnimKey && this.scene.anims?.exists?.(desired)) {
            this.currentAnimKey = desired;
            this.play(desired, true);
        }
    }

    private drawHpBar(): void {
        this.hpBarGraphics.clear();
        if (this.archetype === 'sunken_conductor') return;
        if (!this.isAlive() || !this.isWounded()) return;

        const w = this.archetype === 'ash_brute' || this.archetype === 'signal_alpha' ? 38 : 28;
        const h = 4;
        const bx = Math.round(this.x - w * 0.5);
        const by = Math.round(this.y - (this.archetype === 'ash_brute' || this.archetype === 'signal_alpha' ? 38 : 30));
        const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));

        this.hpBarGraphics.fillStyle(0x0b0a10, 0.85);
        this.hpBarGraphics.fillRect(bx - 1, by - 1, w + 2, h + 2);
        this.hpBarGraphics.fillStyle(0xc83748, 1);
        this.hpBarGraphics.fillRect(bx, by, Math.round(w * ratio), h);

        // Subtle posture micro-bar beneath HP for Ash-Brute & Signal-Alpha so posture breaks feel readable!
        if (this.archetype === 'ash_brute' || this.archetype === 'signal_alpha') {
            const pRatio = Math.max(0, Math.min(1, this.posture / this.maxPosture));
            this.hpBarGraphics.fillStyle(0x1b1822, 0.85);
            this.hpBarGraphics.fillRect(bx, by + h + 2, w, 2);
            this.hpBarGraphics.fillStyle(0xf2d9a2, 0.95);
            this.hpBarGraphics.fillRect(bx, by + h + 2, Math.round(w * pRatio), 2);
        }
    }

    private updateCombatSpriteVisuals(dirToPlayerX: number, distToPlayer: number): void {
        if (this.archetype === 'sunken_conductor') {
            if (this.aiState === 'attack_active' || (this.aiState === 'windup_telegraph' && this.bossAttackKind === 'cleave')) {
                this.setFlipX(this.lockedDirX > 0.05);
            } else if (Math.abs(dirToPlayerX) > 0.05) {
                this.setFlipX(dirToPlayerX > 0.05);
            }
            return;
        }
        if (this.archetype === 'stitch_stalker' || this.archetype === 'signal_alpha') {
            return;
        }

        const sheetKey = this.archetype === 'soot_lunger'
            ? V3_ASSET_KEYS.SOOT_LUNGER_COMBAT
            : this.archetype === 'ash_brute'
                ? V3_ASSET_KEYS.ASH_BRUTE_COMBAT
                : null;

        if (!sheetKey || !hasValidV3Texture(this.scene, sheetKey)) {
            return;
        }

        this.anims?.stop();
        this.currentAnimKey = sheetKey;

        // Face player horizontally cleanly via flipX
        const body = this.body as Phaser.Physics.Arcade.Body | undefined;
        const moveVx = body?.velocity?.x ?? 0;
        if (this.aiState === 'attack_active') {
            this.setFlipX(this.lockedDirX < -0.05);
        } else if (Math.abs(dirToPlayerX) > 0.08 && this.aiState !== 'patrol') {
            this.setFlipX(dirToPlayerX < 0);
        } else if (Math.abs(moveVx) > 8) {
            this.setFlipX(moveVx < 0);
        }

        let frame = 0;
        let jitterX = 0;

        if (this.aiState === 'windup_telegraph') {
            const total = this.archetype === 'ash_brute'
                ? GameConfig.v3.enemies.ashBrute.windupMs
                : GameConfig.v3.enemies.sootLunger.windupMs;
            const t = Math.min(1, this.stateTimerMs / Math.max(1, total));
            // Pulse faster between frame 2 and 3 as telegraph nears 100%, with subtle ±1.5px vibration!
            const pulseHz = 6 + t * 14;
            frame = Math.sin((this.stateTimerMs / 1000) * pulseHz * Math.PI) >= 0 ? 3 : 2;
            jitterX = Math.sin(this.stateTimerMs * 0.09) * 1.5;
        } else if (this.aiState === 'attack_active') {
            frame = 4;
        } else if (this.aiState === 'recovery' || this.aiState === 'staggered') {
            frame = 5;
        } else {
            // Patrol / Approach / Reposition stride (frames 0..1)
            const speed = Math.hypot(body?.velocity?.x ?? 0, body?.velocity?.y ?? 0);
            const stridePeriod = this.archetype === 'ash_brute' ? 360 : 210;
            const phase = speed > 10 ? Math.floor(this.strideTimerMs / stridePeriod) % 2 : 0;
            frame = phase;

            // Heavy Ash-Brute stomp proximity micro-thud + foot dust kick!
            if (this.archetype === 'ash_brute' && speed > 15 && phase !== this.lastStompPhase) {
                this.lastStompPhase = phase;
                if (phase === 1) {
                    spawnBurstParticles(this.scene, this.x, this.y + 5, 'particle_dust', 4, {
                        minSpeed: 18,
                        maxSpeed: 54,
                        lifespanMs: 220,
                        startScale: 0.9,
                        tint: 0xb8ad9c,
                        depth: Math.round(this.y + 2)
                    });
                    if (distToPlayer <= 220) {
                        triggerCameraShake(this.scene, 45, 0.0015);
                    }
                }
            }
        }

        this.setTexture(sheetKey, frame);
        this.setOrigin(0.5 + jitterX / 64, 0.72);
    }

    private drawStatusRings(): void {
        this.statusGraphics.clear();
        if (!this.isAlive()) return;
        const r = this.archetype === 'sunken_conductor'
            ? 24
            : this.archetype === 'ash_brute' || this.archetype === 'signal_alpha'
                ? 20
                : 14;

        // Signal-Alpha projects a crisp subtle violet Relay Aura ring (210px) while alive & non-staggered
        if (this.archetype === 'signal_alpha' && this.aiState !== 'staggered') {
            const auraR = GameConfig.v3.enemies.signalAlpha.auraRadiusPx;
            this.statusGraphics.lineStyle(1.4, 0xc084fc, 0.34);
            this.statusGraphics.strokeCircle(this.x, this.y + 4, auraR);
            this.statusGraphics.fillStyle(0x9d4edd, 0.04);
            this.statusGraphics.fillCircle(this.x, this.y + 4, auraR);
        } else if (this.isRallied) {
            this.statusGraphics.lineStyle(1.3, 0xc084fc, 0.55);
            this.statusGraphics.strokeCircle(this.x, this.y + 4, r + 4);
        }

        if (this.rootedRemainingMs > 0) {
            this.statusGraphics.lineStyle(2.2, 0x5fe39b, 0.95);
            this.statusGraphics.strokeCircle(this.x, this.y + 4, r);
            this.statusGraphics.fillStyle(0x5fe39b, 0.18);
            this.statusGraphics.fillCircle(this.x, this.y + 4, r * 0.85);
        } else if (this.markedRemainingMs > 0) {
            this.statusGraphics.lineStyle(1.4, 0x5fe39b, 0.65);
            this.statusGraphics.strokeCircle(this.x, this.y + 4, r + 3);
        }
    }

    private syncAuxPositions(): void {
        this.shadow.setPosition(this.x, this.y + 6);
        const alertOffset = this.archetype === 'sunken_conductor'
            ? 62
            : this.archetype === 'ash_brute' || this.archetype === 'signal_alpha'
                ? 54
                : 46;
        this.alertText.setPosition(this.x, this.y - alertOffset);
        this.drawStatusRings();
        this.drawHpBar();
        this.syncDepth();
    }

    private syncDepth(): void {
        this.setDepth(Math.round(this.y + 10));
    }

    private getMoveSpeed(): number {
        if (this.archetype === 'sunken_conductor') return GameConfig.v3.bosses.sunkenConductor.prowlSpeed;
        if (this.archetype === 'stitch_stalker') return GameConfig.v3.enemies.stitchStalker.prowlSpeed;
        if (this.archetype === 'signal_alpha') return GameConfig.v3.enemies.signalAlpha.strideSpeed;
        if (this.archetype === 'spore_lobber') return GameConfig.v3.enemies.sporeLobber.moveSpeed;
        if (this.archetype === 'ash_brute') return GameConfig.v3.enemies.ashBrute.moveSpeed;
        return GameConfig.v3.enemies.sootLunger.moveSpeed;
    }

    private getAggroRange(): number {
        if (this.archetype === 'sunken_conductor') return GameConfig.v3.bosses.sunkenConductor.aggroRangePx;
        if (this.archetype === 'stitch_stalker') return GameConfig.v3.enemies.stitchStalker.aggroRangePx;
        if (this.archetype === 'signal_alpha') return GameConfig.v3.enemies.signalAlpha.aggroRangePx;
        if (this.archetype === 'spore_lobber') return GameConfig.v3.enemies.sporeLobber.aggroRangePx;
        if (this.archetype === 'ash_brute') return GameConfig.v3.enemies.ashBrute.aggroRangePx;
        return GameConfig.v3.enemies.sootLunger.aggroRangePx;
    }

    private getLeashRange(): number {
        if (this.archetype === 'sunken_conductor') return GameConfig.v3.bosses.sunkenConductor.leashRangePx;
        if (this.archetype === 'stitch_stalker') return GameConfig.v3.enemies.stitchStalker.leashRangePx;
        if (this.archetype === 'signal_alpha') return GameConfig.v3.enemies.signalAlpha.leashRangePx;
        if (this.archetype === 'spore_lobber') return GameConfig.v3.enemies.sporeLobber.leashRangePx;
        if (this.archetype === 'ash_brute') return GameConfig.v3.enemies.ashBrute.leashRangePx;
        return GameConfig.v3.enemies.sootLunger.leashRangePx;
    }

    private getAlertDuration(): number {
        if (this.archetype === 'sunken_conductor') return GameConfig.v3.bosses.sunkenConductor.alertDurationMs;
        if (this.archetype === 'stitch_stalker') return GameConfig.v3.enemies.stitchStalker.alertDurationMs;
        if (this.archetype === 'signal_alpha') return GameConfig.v3.enemies.signalAlpha.alertDurationMs;
        if (this.archetype === 'spore_lobber') return GameConfig.v3.enemies.sporeLobber.alertDurationMs;
        if (this.archetype === 'ash_brute') return GameConfig.v3.enemies.ashBrute.alertDurationMs;
        return GameConfig.v3.enemies.sootLunger.alertDurationMs;
    }

    public destroyEnemyVisuals(director?: EncounterDirector): void {
        director?.releaseMeleeToken(this.enemyId);
        clearEntityKnockback(this);
        this.clearTelegraphVisuals();
        this.shadow.destroy();
        this.telegraphGraphics.destroy();
        this.statusGraphics.destroy();
        this.hpBarGraphics.destroy();
        this.alertText.destroy();
        this.destroy();
    }
}
