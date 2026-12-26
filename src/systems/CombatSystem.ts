import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { SpiderBot } from '../entities/SpiderBot';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { ProjectileSystem, ProjectileSprite } from './ProjectileSystem';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { DamageType } from '../types';
import { AudioSystem } from './AudioSystem';
import {
    triggerHitStop,
    triggerCameraShake,
    applyDirectionalKnockback,
    spawnBurstParticles
} from '../utils/GameFeel';

export { triggerHitStop };

export interface CombatTarget extends Phaser.GameObjects.GameObject {
    x: number;
    y: number;
    active: boolean;
    takeDamage: (amount: number, type: string) => void;
    id?: string;
    isTagged?: boolean;
    tag?: () => void;
    stun?: (duration: number) => void;
    isHordeUnit?: boolean;
    lureTo?: (x: number, y: number, durationMs: number, now?: number) => void;
}

/**
 * CombatSystem
 *
 * Central combat controller shared across gameplay scenes (MainScene, DungeonScene).
 * Coordinates:
 *  - Projectile <-> enemy overlaps
 *  - Damage calculation, tag bonuses (+25%), and telemetry logging
 *  - Enemy melee attacks with pre-lethal intercept (SpiderBot)
 *  - Sparky auto-zap targeting (4 BLUNT damage / 1.2s within 140px)
 *  - Panic Stun AoE
 */
export class CombatSystem {
    private scene: Phaser.Scene;
    private player: Player;
    private spiderBot: SpiderBot;
    private projectiles: ProjectileSystem;
    private telemetryBuffer: TelemetryBuffer;
    private enemyGroups: (Phaser.Physics.Arcade.Group | Phaser.GameObjects.GameObject[])[] = [];
    private bossTargets: CombatTarget[] = [];
    private lastSparkyZapTime: number = 0;

    constructor(
        scene: Phaser.Scene,
        player: Player,
        spiderBot: SpiderBot,
        projectiles: ProjectileSystem,
        telemetryBuffer: TelemetryBuffer
    ) {
        this.scene = scene;
        this.player = player;
        this.spiderBot = spiderBot;
        this.projectiles = projectiles;
        this.telemetryBuffer = telemetryBuffer;

        this.setupEventListeners();
    }

    public registerEnemyGroup(group: Phaser.Physics.Arcade.Group | Phaser.GameObjects.GameObject[]): void {
        this.enemyGroups.push(group);
        if (this.scene.physics && typeof this.scene.physics.add?.overlap === 'function' && 'getChildren' in group) {
            this.scene.physics.add.overlap(
                this.projectiles.damageArrows,
                group as any,
                (objA, objB) => this.resolveProjectileOverlap(objA, objB)
            );
            this.scene.physics.add.overlap(
                this.projectiles.trackingArrows,
                group as any,
                (objA, objB) => this.resolveProjectileOverlap(objA, objB)
            );
            if (this.projectiles.turretBolts) {
                this.scene.physics.add.overlap(
                    this.projectiles.turretBolts,
                    group as any,
                    (objA, objB) => this.resolveProjectileOverlap(objA, objB)
                );
            }
        }
    }

    public registerBossTarget(target: CombatTarget): void {
        this.bossTargets.push(target);
        if (this.scene.physics && typeof this.scene.physics.add?.overlap === 'function') {
            // Pass (target, group) to match Phaser 3 Arcade World.collideSpriteVsGroup(sprite, group)
            // callback order (target, projectile), and normalize in resolveProjectileOverlap.
            this.scene.physics.add.overlap(
                target as any,
                this.projectiles.damageArrows,
                (objA, objB) => this.resolveProjectileOverlap(objA, objB)
            );
            this.scene.physics.add.overlap(
                target as any,
                this.projectiles.trackingArrows,
                (objA, objB) => this.resolveProjectileOverlap(objA, objB)
            );
            if (this.projectiles.turretBolts) {
                this.scene.physics.add.overlap(
                    target as any,
                    this.projectiles.turretBolts,
                    (objA, objB) => this.resolveProjectileOverlap(objA, objB)
                );
            }
        }
    }

    private resolveProjectileOverlap(objA: unknown, objB: unknown): void {
        const aIsTarget = Boolean(objA && typeof (objA as CombatTarget).takeDamage === 'function');
        const bIsTarget = Boolean(objB && typeof (objB as CombatTarget).takeDamage === 'function');

        if (bIsTarget && !aIsTarget) {
            this.handleArrowHitEnemy(objA as ProjectileSprite, objB as CombatTarget);
        } else if (aIsTarget && !bIsTarget) {
            this.handleArrowHitEnemy(objB as ProjectileSprite, objA as CombatTarget);
        }
    }

    public handleArrowHitEnemy(arrow: ProjectileSprite, enemy: CombatTarget): void {
        if (!arrow || !enemy || !arrow.active || !enemy.active) return;

        if (arrow.hitTargets) {
            if (arrow.hitTargets.has(enemy)) {
                return;
            }
            arrow.hitTargets.add(enemy);
        } else {
            arrow.hitTargets = new Set<unknown>([enemy]);
        }

        let finalDamage = arrow.damage;
        if (enemy.isTagged) {
            finalDamage = Math.round(finalDamage * GameConfig.bow.taggedDamageMultiplier);
        }

        // Apply damage to enemy
        const wasTagged = Boolean(enemy.isTagged);
        enemy.takeDamage(finalDamage, arrow.damageType);
        this.telemetryBuffer.logDamage(arrow.damageType, finalDamage);
        AudioSystem.playFromScene(this.scene, wasTagged ? 'sfx_hit_tagged' : 'sfx_hit', {
            x: enemy.x,
            y: enemy.y
        });

        const isFullDrawWhiteRoot =
            arrow.arrowType === 'damage' &&
            (Boolean(arrow.isFullDraw) || arrow.damageType === DamageType.HOLY);
        const isAlphaOrHeavy = Boolean((enemy as any).isAlpha || (enemy as any).isSignalAlpha);

        if (isAlphaOrHeavy) {
            triggerHitStop(this.scene, GameConfig.juice.hitStopHeavyMs);
        } else if (isFullDrawWhiteRoot) {
            triggerHitStop(this.scene, GameConfig.juice.hitStopWhiteRootMs);
        }

        if (isFullDrawWhiteRoot) {
            triggerCameraShake(
                this.scene,
                GameConfig.juice.fullDrawShakeMs,
                GameConfig.juice.fullDrawShakeIntensity
            );
            spawnBurstParticles(this.scene, enemy.x ?? 0, enemy.y ?? 0, 'particle_ash', 5, {
                tint: 0xe8fffb,
                depth: ((enemy as any).depth ?? 10) + 2
            });
        }

        if (arrow.arrowType !== 'turret_bolt' && enemy.active) {
            const vel = (arrow as any).body?.velocity;
            let kbDx = vel ? vel.x : 0;
            let kbDy = vel ? vel.y : 0;
            if ((kbDx === 0 && kbDy === 0) && typeof enemy.x === 'number' && typeof this.player?.x === 'number') {
                kbDx = enemy.x - this.player.x;
                kbDy = enemy.y - this.player.y;
            }
            const kbSpeed = isFullDrawWhiteRoot
                ? GameConfig.juice.whiteRootKnockbackSpeed
                : GameConfig.juice.arrowKnockbackSpeed;
            applyDirectionalKnockback(
                enemy,
                kbDx,
                kbDy,
                kbSpeed,
                GameConfig.juice.arrowKnockbackMs,
                this.scene
            );
        }

        // Tracking arrow tags enemy
        if (arrow.arrowType === 'tracking') {
            if (typeof enemy.tag === 'function') {
                enemy.tag();
            } else {
                enemy.isTagged = true;
                this.scene.events.emit(Events.ENEMY_TAGGED, { enemyId: enemy.id ?? 'unknown', x: enemy.x, y: enemy.y });
            }
        }

        // Blight Night kiting: striking a horde unit with Weaver arrows within 200px lures it toward Weaver
        if (
            enemy.active &&
            enemy.isHordeUnit &&
            arrow.arrowType !== 'turret_bolt' &&
            typeof enemy.lureTo === 'function' &&
            this.player?.active
        ) {
            const dist = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
            if (dist <= 200) {
                enemy.lureTo(this.player.x, this.player.y, 4000);
            }
        }

        // Handle piercing
        if (arrow.pierceCount > 0) {
            arrow.pierceCount--;
        } else {
            this.projectiles.recycle(arrow);
        }
    }

    public handleEnemyMeleeAttack(enemy: CombatTarget, damage: number = GameConfig.enemies.stalkerAttackDamage): void {
        if (!this.player.active) return;

        const intercepted = this.spiderBot.checkPreLethalIntercept(this.player.getHealth(), damage);
        if (!intercepted) {
            this.player.takeDamage(damage);
            if (
                enemy &&
                typeof enemy.x === 'number' &&
                typeof enemy.y === 'number' &&
                this.player.active &&
                this.player.getHealth() > 0 &&
                !(this.player as any).isRolling
            ) {
                applyDirectionalKnockback(
                    this.player,
                    this.player.x - enemy.x,
                    this.player.y - enemy.y,
                    GameConfig.juice.playerHurtKnockbackSpeed,
                    GameConfig.juice.playerHurtKnockbackMs,
                    this.scene
                );
            }
        }
    }

    public update(time: number, _delta: number): void {
        this.updateSparkyZap(time);
    }

    private updateSparkyZap(time: number): void {
        if (!this.spiderBot.active) return;
        if (time < this.lastSparkyZapTime + GameConfig.sparky.zapIntervalMs) return;

        let nearestEnemy: CombatTarget | null = null;
        let nearestDist: number = GameConfig.sparky.zapRange; // 140px

        for (const group of this.enemyGroups) {
            const children = 'getChildren' in group ? (group as Phaser.Physics.Arcade.Group).getChildren() : group;
            for (const child of children) {
                const target = child as CombatTarget;
                if (!target.active) continue;
                const dist = Math.hypot(this.spiderBot.x - target.x, this.spiderBot.y - target.y);
                if (dist < nearestDist) {
                    nearestDist = dist;
                    nearestEnemy = target;
                }
            }
        }

        for (const target of this.bossTargets) {
            if (!target.active) continue;
            const dist = Math.hypot(this.spiderBot.x - target.x, this.spiderBot.y - target.y);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearestEnemy = target;
            }
        }

        if (nearestEnemy) {
            this.lastSparkyZapTime = time;
            this.spiderBot.performAttack(nearestEnemy, time);
            const zapDamage = GameConfig.sparky.zapDamage;
            const finalDamage = nearestEnemy.isTagged ? Math.round(zapDamage * GameConfig.bow.taggedDamageMultiplier) : zapDamage;
            nearestEnemy.takeDamage(finalDamage, DamageType.BLUNT);
            this.telemetryBuffer.logDamage(DamageType.BLUNT, finalDamage);
        }
    }

    private setupEventListeners(): void {
        // Panic Stun AoE
        this.scene.events?.on(Events.PANIC_STUN, (data: { x: number; y: number; radius: number }) => {
            const radius = data?.radius || GameConfig.sparky.panicStunRadius;
            for (const group of this.enemyGroups) {
                const children = 'getChildren' in group ? (group as Phaser.Physics.Arcade.Group).getChildren() : group;
                for (const child of children) {
                    const target = child as CombatTarget;
                    if (!target.active) continue;
                    const dist = Math.hypot(data.x - target.x, data.y - target.y);
                    if (dist <= radius && typeof target.stun === 'function') {
                        target.stun(3000);
                    }
                }
            }
        });

        // Melee attack event
        this.scene.events?.on(Events.STALKER_ATTACK, (enemy: CombatTarget) => {
            const dist = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
            if (dist < 45) {
                this.handleEnemyMeleeAttack(enemy);
            }
        });
    }
}
