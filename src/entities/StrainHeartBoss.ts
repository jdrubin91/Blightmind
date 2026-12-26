import Phaser from 'phaser';
import { StrainHeart, BlightVessel } from '../dungeons/StrainHeart';
import { Player } from './Player';
import { CombatTarget } from '../systems/CombatSystem';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { AudioSystem } from '../systems/AudioSystem';
import {
    triggerHitStop,
    triggerWhiteHitFlash,
    applyDirectionalKnockback
} from '../utils/GameFeel';

export interface BossVesselEntity {
    id: string;
    sprite: Phaser.GameObjects.Sprite;
    hpBar: Phaser.GameObjects.Graphics;
    x: number;
    y: number;
}

export interface GroundTelegraph {
    sprite: Phaser.GameObjects.Sprite;
    x: number;
    y: number;
    detonateTime: number;
    damage: number;
    radius: number;
}

export interface BossSpore {
    sprite: Phaser.GameObjects.Sprite;
    vx: number;
    vy: number;
    lifespanMs: number;
}

/**
 * StrainHeartBoss — The Core Encounter of Blight Arteries
 *
 * Implements Phase 6.5 & 6.6 of VERTICAL_SLICE_PLAN.md:
 * - Central heart (192x192, pulsing, invulnerable)
 * - 3 glowing vessels (64x64), one active target at a time
 * - Spore volley (8-way radial slow projectiles telegraphed 0.8s)
 * - Tendril slam (red ground telegraph decal at Weaver position with 1.2s delay)
 * - Summons 2 Soot-Walkers every 20s
 * - Mutation per broken vessel: +20% speed, Blight-Fog on 2nd, collapse sequence on 3rd
 */
export class StrainHeartBoss {
    private scene: Phaser.Scene;
    private strainHeartLogic: StrainHeart;
    private player: Player;

    private heartSprite: Phaser.GameObjects.Sprite;
    private vesselEntities: BossVesselEntity[] = [];
    private activeVesselIndex: number = 0;

    private groundTelegraphs: GroundTelegraph[] = [];
    private activeSpores: BossSpore[] = [];

    private lastSporeVolleyTime: number = 0;
    private lastTendrilSlamTime: number = 0;
    private lastSummonTime: number = 0;

    private isTelegraphingSpore: boolean = false;
    private sporeTelegraphStartTime: number = 0;

    private isDefeated: boolean = false;

    public static readonly BASE_SPORE_INTERVAL_MS = 5000;
    public static readonly BASE_SLAM_INTERVAL_MS = 7000;
    public static readonly SUMMON_INTERVAL_MS = 20000;
    public static readonly SPORE_SPEED = 90;
    public static readonly SPORE_DAMAGE = 15;
    public static readonly SLAM_DAMAGE = 25;
    public static readonly SLAM_RADIUS = 36;
    public static readonly SLAM_DELAY_MS = 1200;
    public static readonly SPORE_TELEGRAPH_MS = 800;

    constructor(
        scene: Phaser.Scene,
        centerX: number,
        centerY: number,
        vesselPositions: { id: string; x: number; y: number }[],
        strainHeartLogic: StrainHeart,
        player: Player
    ) {
        this.scene = scene;
        this.strainHeartLogic = strainHeartLogic;
        this.player = player;

        // 1. Central Heart (192x192)
        this.heartSprite = scene.add.sprite(centerX, centerY, 'strain_heart', 0);
        this.heartSprite.setDepth(10);
        if (scene.anims?.exists('strain_heart_idle')) {
            this.heartSprite.play('strain_heart_idle');
        }

        // 2. Vessels (64x64) with static Arcade physics bodies & CombatTarget interface
        const initialVessels = this.strainHeartLogic.getVessels();
        const firstUnbrokenIndex = initialVessels.findIndex(v => !v.isBroken);
        this.activeVesselIndex = firstUnbrokenIndex !== -1 ? firstUnbrokenIndex : 0;

        for (const pos of vesselPositions) {
            const vSprite = scene.add.sprite(pos.x, pos.y, 'vessel', 0);
            vSprite.setDepth(11);

            if (scene.physics?.add && typeof scene.physics.add.existing === 'function') {
                scene.physics.add.existing(vSprite, true);
                const body = (vSprite as any).body as Phaser.Physics.Arcade.StaticBody | undefined;
                if (body) {
                    if (typeof body.setSize === 'function') {
                        body.setSize(48, 48);
                    }
                    if (typeof (vSprite as any).refreshBody === 'function') {
                        (vSprite as any).refreshBody();
                    } else if (typeof body.updateFromGameObject === 'function') {
                        body.updateFromGameObject();
                    }
                }
            }

            const vesselTarget = vSprite as unknown as CombatTarget;
            vesselTarget.id = pos.id;
            vesselTarget.isTagged = false;
            vesselTarget.tag = () => {
                vesselTarget.isTagged = true;
                this.scene.events?.emit(Events.ENEMY_TAGGED, {
                    enemyId: pos.id,
                    x: pos.x,
                    y: pos.y
                });
            };
            vesselTarget.takeDamage = (amount: number, _type?: string) => {
                this.damageSpecificVessel(pos.id, amount);
            };

            const hpBar = scene.add.graphics().setDepth(12);

            this.vesselEntities.push({
                id: pos.id,
                sprite: vSprite,
                hpBar,
                x: pos.x,
                y: pos.y
            });
        }

        this.syncVesselStates();
    }

    public update(time: number, delta: number): void {
        if (this.isDefeated) return;

        const escalation = this.strainHeartLogic.getEscalationState();
        if (escalation.bossDefeated && !this.isDefeated) {
            this.handleBossDefeated();
            return;
        }

        const speedMult = escalation.speedMultiplier;

        // 1. Spore Volley Telegraph & Fire
        if (this.isTelegraphingSpore) {
            if (time - this.sporeTelegraphStartTime >= StrainHeartBoss.SPORE_TELEGRAPH_MS) {
                this.fireSporeVolley();
                this.isTelegraphingSpore = false;
                this.lastSporeVolleyTime = time;
                if (this.scene.anims?.exists('strain_heart_idle')) {
                    this.heartSprite.play('strain_heart_idle');
                }
            }
        } else if (time - this.lastSporeVolleyTime >= StrainHeartBoss.BASE_SPORE_INTERVAL_MS / speedMult) {
            this.startSporeTelegraph(time);
        }

        // 2. Tendril Slam
        if (time - this.lastTendrilSlamTime >= StrainHeartBoss.BASE_SLAM_INTERVAL_MS / speedMult) {
            this.lastTendrilSlamTime = time;
            this.spawnTendrilSlamTelegraph(time);
        }

        // 3. Ground Slam Telegraph Updates
        this.updateGroundTelegraphs(time);

        // 4. Spore Projectile Updates
        this.updateActiveSpores(delta);

        // 5. Minion Summons
        if (time - this.lastSummonTime >= StrainHeartBoss.SUMMON_INTERVAL_MS) {
            this.lastSummonTime = time;
            this.scene.events.emit(Events.BOSS_SUMMON, {
                count: 2,
                x1: this.heartSprite.x - 80,
                y1: this.heartSprite.y + 40,
                x2: this.heartSprite.x + 80,
                y2: this.heartSprite.y + 40
            });
        }

        // 6. Refresh Vessel HP visuals
        this.renderVesselHpBars();
    }

    private startSporeTelegraph(time: number): void {
        this.isTelegraphingSpore = true;
        this.sporeTelegraphStartTime = time;
        AudioSystem.playFromScene(this.scene, 'sfx_boss_roar', {
            x: this.heartSprite?.x,
            y: this.heartSprite?.y
        });
        if (this.scene.anims?.exists('strain_heart_telegraph')) {
            this.heartSprite.play('strain_heart_telegraph');
        }
    }

    private fireSporeVolley(): void {
        const cx = this.heartSprite.x;
        const cy = this.heartSprite.y;
        const directions = 8;

        for (let i = 0; i < directions; i++) {
            const angle = (i / directions) * Math.PI * 2;
            const vx = Math.cos(angle) * StrainHeartBoss.SPORE_SPEED;
            const vy = Math.sin(angle) * StrainHeartBoss.SPORE_SPEED;

            const sporeSprite = this.scene.add.sprite(cx, cy, 'boss_spore', 0);
            sporeSprite.setDepth(15);

            this.activeSpores.push({
                sprite: sporeSprite,
                vx,
                vy,
                lifespanMs: 3500
            });
        }
    }

    private spawnTendrilSlamTelegraph(time: number): void {
        if (!this.player || !this.player.active) return;

        const tx = this.player.x;
        const ty = this.player.y;

        const decal = this.scene.add.sprite(tx, ty, 'slam_telegraph');
        decal.setDepth(5);
        decal.setScale(1.2);

        this.groundTelegraphs.push({
            sprite: decal,
            x: tx,
            y: ty,
            detonateTime: time + StrainHeartBoss.SLAM_DELAY_MS,
            damage: StrainHeartBoss.SLAM_DAMAGE,
            radius: StrainHeartBoss.SLAM_RADIUS
        });
    }

    private updateGroundTelegraphs(time: number): void {
        for (let i = this.groundTelegraphs.length - 1; i >= 0; i--) {
            const slam = this.groundTelegraphs[i];
            const remaining = slam.detonateTime - time;

            if (remaining <= 0) {
                // Detonate
                AudioSystem.playFromScene(this.scene, 'sfx_boss_slam', { x: slam.x, y: slam.y });
                if (this.player && this.player.active) {
                    const dist = Phaser.Math.Distance.Between(slam.x, slam.y, this.player.x, this.player.y);
                    if (dist <= slam.radius) {
                        this.player.takeDamage(slam.damage);
                        if (this.player.active && this.player.getHealth?.() > 0 && !this.player.isRolling) {
                            applyDirectionalKnockback(
                                this.player,
                                this.player.x - slam.x,
                                this.player.y - slam.y,
                                GameConfig.juice.playerHurtKnockbackSpeed,
                                GameConfig.juice.playerHurtKnockbackMs,
                                this.scene
                            );
                        }
                    }
                }
                slam.sprite.destroy();
                this.groundTelegraphs.splice(i, 1);
            } else {
                // Flash intensity
                const alpha = (Math.sin(time / 80) + 1) / 4 + 0.5;
                slam.sprite.setAlpha(alpha);
            }
        }
    }

    private updateActiveSpores(delta: number): void {
        const dtSec = delta / 1000;

        for (let i = this.activeSpores.length - 1; i >= 0; i--) {
            const spore = this.activeSpores[i];
            spore.lifespanMs -= delta;

            spore.sprite.x += spore.vx * dtSec;
            spore.sprite.y += spore.vy * dtSec;

            // Check collision with player
            if (this.player && this.player.active) {
                const dist = Phaser.Math.Distance.Between(spore.sprite.x, spore.sprite.y, this.player.x, this.player.y);
                if (dist <= 16) {
                    this.player.takeDamage(StrainHeartBoss.SPORE_DAMAGE);
                    if (this.player.active && this.player.getHealth?.() > 0 && !this.player.isRolling) {
                        applyDirectionalKnockback(
                            this.player,
                            spore.vx,
                            spore.vy,
                            GameConfig.juice.playerHurtKnockbackSpeed,
                            GameConfig.juice.playerHurtKnockbackMs,
                            this.scene
                        );
                    }
                    spore.sprite.destroy();
                    this.activeSpores.splice(i, 1);
                    continue;
                }
            }

            if (spore.lifespanMs <= 0) {
                spore.sprite.destroy();
                this.activeSpores.splice(i, 1);
            }
        }
    }

    /**
     * Routes damage to a specific vessel only if it is the currently active unbroken vessel
     */
    public damageSpecificVessel(vesselId: string, amount: number, now: number = Date.now()): boolean {
        if (this.isDefeated) return false;
        const activeVessel = this.getActiveVessel();
        if (!activeVessel || activeVessel.id !== vesselId || activeVessel.isBroken) {
            return false;
        }
        return this.takeDamage(amount, now);
    }

    /**
     * Routes damage to the currently active vessel
     */
    public takeDamage(amount: number, now: number = Date.now()): boolean {
        if (this.isDefeated) return false;

        const vessels = this.strainHeartLogic.getVessels();
        const activeVessel = vessels[this.activeVesselIndex];

        if (!activeVessel || activeVessel.isBroken) {
            return false;
        }

        const damaged = this.strainHeartLogic.damageVessel(activeVessel.id, amount, now);

        const vesselEntity = this.vesselEntities[this.activeVesselIndex];
        if (vesselEntity?.sprite) {
            triggerWhiteHitFlash(vesselEntity.sprite, this.scene, undefined, GameConfig.juice.hitFlashMs);
        }
        if (this.heartSprite) {
            triggerWhiteHitFlash(this.heartSprite, this.scene, undefined, GameConfig.juice.hitFlashMs);
        }

        if (this.scene.anims?.exists('strain_heart_hurt')) {
            this.heartSprite.play('strain_heart_hurt');
            this.scene.time.delayedCall(300, () => {
                if (!this.isDefeated && this.scene.anims?.exists('strain_heart_idle')) {
                    this.heartSprite.play('strain_heart_idle');
                }
            });
        }

        if (damaged?.isBroken) {
            this.onVesselBroken();
        }

        this.syncVesselStates();
        return true;
    }

    private onVesselBroken(): void {
        triggerHitStop(this.scene, GameConfig.juice.hitStopVesselBreakMs);
        AudioSystem.playFromScene(this.scene, 'sfx_vessel_break');
        const escalation = this.strainHeartLogic.getEscalationState();

        if (escalation.blightFogUnlocked) {
            this.scene.events.emit(Events.BLIGHT_FOG_ACTIVE);
        }

        if (this.scene.anims?.exists('strain_heart_mutate')) {
            this.heartSprite.play('strain_heart_mutate');
            this.scene.time.delayedCall(600, () => {
                if (!this.isDefeated && this.scene.anims?.exists('strain_heart_idle')) {
                    this.heartSprite.play('strain_heart_idle');
                }
            });
        }

        // Advance to next unbroken vessel
        const vessels = this.strainHeartLogic.getVessels();
        const nextIndex = vessels.findIndex(v => !v.isBroken);
        if (nextIndex !== -1) {
            this.activeVesselIndex = nextIndex;
        } else {
            this.handleBossDefeated();
        }
    }

    private syncVesselStates(): void {
        const vessels = this.strainHeartLogic.getVessels();

        for (let i = 0; i < this.vesselEntities.length; i++) {
            const ent = this.vesselEntities[i];
            const vData = vessels.find(v => v.id === ent.id);

            if (!vData) continue;

            const isActiveTarget = !this.isDefeated && !vData.isBroken && i === this.activeVesselIndex;

            if (vData.isBroken) {
                ent.sprite.setFrame(3); // broken
                if (typeof ent.sprite.clearTint === 'function') {
                    ent.sprite.clearTint();
                }
            } else if (isActiveTarget) {
                ent.sprite.setFrame(vData.hp < vData.maxHp * 0.5 ? 2 : 1); // cracked or active
            } else {
                ent.sprite.setFrame(0); // dormant
            }

            if (typeof ent.sprite.setActive === 'function') {
                ent.sprite.setActive(isActiveTarget);
            } else {
                (ent.sprite as any).active = isActiveTarget;
            }

            const body = (ent.sprite as any).body as Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody | undefined;
            if (body) {
                body.enable = isActiveTarget;
            }
        }
    }

    private renderVesselHpBars(): void {
        const vessels = this.strainHeartLogic.getVessels();

        for (let i = 0; i < this.vesselEntities.length; i++) {
            const ent = this.vesselEntities[i];
            const vData = vessels.find(v => v.id === ent.id);
            ent.hpBar.clear();

            if (!vData || vData.isBroken || i !== this.activeVesselIndex) {
                continue;
            }

            const bx = ent.x - 20;
            const by = ent.y - 36;
            const bw = 40;
            const bh = 5;

            // Background
            ent.hpBar.fillStyle(0x120c18, 0.8);
            ent.hpBar.fillRect(bx - 1, by - 1, bw + 2, bh + 2);

            // Fill
            const pct = Math.max(0, vData.hp / vData.maxHp);
            ent.hpBar.fillStyle(0xff6ef2, 1);
            ent.hpBar.fillRect(bx, by, bw * pct, bh);
        }
    }

    private handleBossDefeated(): void {
        this.isDefeated = true;

        // Clear active projectiles & decals
        for (const slam of this.groundTelegraphs) slam.sprite.destroy();
        for (const spore of this.activeSpores) spore.sprite.destroy();
        this.groundTelegraphs = [];
        this.activeSpores = [];

        // Clear vessel HP bars & disable combat bodies
        for (const ent of this.vesselEntities) {
            ent.hpBar.clear();
            ent.sprite.setFrame(3); // broken
            if (typeof ent.sprite.clearTint === 'function') {
                ent.sprite.clearTint();
            }
            if (typeof ent.sprite.setActive === 'function') {
                ent.sprite.setActive(false);
            } else {
                (ent.sprite as any).active = false;
            }
            const body = (ent.sprite as any).body as Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody | undefined;
            if (body) {
                body.enable = false;
            }
        }

        if (this.scene.anims?.exists('strain_heart_death')) {
            this.heartSprite.play('strain_heart_death');
        }

        this.scene.time.delayedCall(1200, () => {
            this.scene.events.emit(Events.BOSS_DEFEATED);
        });
    }

    public getHeartSprite(): Phaser.GameObjects.Sprite {
        return this.heartSprite;
    }

    public getVesselEntities(): BossVesselEntity[] {
        return this.vesselEntities;
    }

    public getVesselCombatTargets(): CombatTarget[] {
        return this.vesselEntities.map(v => v.sprite as unknown as CombatTarget);
    }

    public getActiveVessel(): BlightVessel | null {
        const vessels = this.strainHeartLogic.getVessels();
        return vessels[this.activeVesselIndex] ?? null;
    }

    public getIsDefeated(): boolean {
        return this.isDefeated;
    }
}
