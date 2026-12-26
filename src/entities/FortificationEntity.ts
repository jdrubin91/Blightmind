import Phaser from 'phaser';
import { FortificationRecord } from './Fortification';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { GameConfig } from '../config/GameConfig';
import { DamageType } from '../types';
import { AudioSystem } from '../systems/AudioSystem';

/**
 * FortificationEntity — Physical Overworld Structure
 *
 * Implements Phase 5.2:
 *  - Real game objects:
 *    - Wall: static physics body blocking horde & enemies
 *    - SentryTurret: rotating head (8 snapped frames), fires ProjectileSystem fire bolts (6 dmg, 1/s, range 3 cells = 120px)
 *    - SpikePit: damages (6 dmg) & slows (0.4x speed) on step
 *    - Pit: roots enemy for 2s on step
 *  - Visual damage states at 66% and 33%
 */
export class FortificationEntity {
    public readonly record: FortificationRecord;
    public readonly x: number;
    public readonly y: number;
    private scene: Phaser.Scene;

    public baseSprite?: Phaser.GameObjects.Sprite | Phaser.GameObjects.Rectangle;
    public turretHead?: Phaser.GameObjects.Sprite;
    public wallBody?: Phaser.Physics.Arcade.Sprite;
    public hazardBody?: Phaser.Physics.Arcade.Sprite;

    private lastFireTime: number = 0;
    private enemyOverlapCooldowns = new Map<string, number>();

    public static readonly SENTRY_RANGE = GameConfig.structures.sentryRangeCells * GameConfig.world.cellSize; // 3 cells * 40px = 120px
    public static readonly SENTRY_FIRE_INTERVAL_MS = GameConfig.structures.sentryFireIntervalMs;
    public static readonly SENTRY_DAMAGE = GameConfig.structures.sentryDamage;
    public static readonly SPIKE_PIT_DAMAGE = GameConfig.structures.spikePitDamage;
    public static readonly SPIKE_PIT_SLOW_MULTIPLIER = GameConfig.structures.spikePitSlowMultiplier;
    public static readonly SPIKE_PIT_COOLDOWN_MS = GameConfig.structures.spikePitCooldownMs;
    public static readonly PIT_ROOT_MS = GameConfig.structures.pitRootMs;
    public static readonly PIT_COOLDOWN_MS = GameConfig.structures.pitCooldownMs;
    public static readonly HAZARD_TRIGGER_RADIUS = GameConfig.fortifications.hazardTriggerRadiusPx;

    constructor(
        scene: Phaser.Scene,
        record: FortificationRecord,
        cellSize: number = GameConfig.world.cellSize,
        margin: number = GameConfig.world.margin
    ) {
        this.scene = scene;
        this.record = record;
        this.x = margin + record.c * cellSize + cellSize / 2;
        this.y = margin + record.r * cellSize + cellSize / 2;

        this.createVisuals();
        this.createPhysics();
        this.updateDamageState();
    }

    private createVisuals(): void {
        const hasFortTex = this.scene.textures?.exists('fortifications');
        const hasTurretHeadTex = this.scene.textures?.exists('turret_head');

        if (hasFortTex && typeof this.scene.add?.sprite === 'function') {
            let initialFrame = 0;
            switch (this.record.type) {
                case 'wall':
                    initialFrame = 8; // wall frame 0 in packed sheet
                    break;
                case 'sentryTurret':
                    initialFrame = 2; // sentry_base frame 0
                    break;
                case 'spikePit':
                    initialFrame = 5; // spike_pit frame 0
                    break;
                case 'pit':
                    initialFrame = 0; // pit frame 0
                    break;
            }
            this.baseSprite = this.scene.add.sprite(this.x, this.y, 'fortifications', initialFrame).setDepth(2);
        }

        // Turret rotating head
        if (this.record.type === 'sentryTurret') {
            if (hasTurretHeadTex && typeof this.scene.add?.sprite === 'function') {
                this.turretHead = this.scene.add.sprite(this.x, this.y, 'turret_head', 0).setDepth(3);
            }
        }
    }

    private createPhysics(): void {
        if (!this.scene.physics?.add || typeof this.scene.physics.add.staticSprite !== 'function') return;

        // Walls get a static physics body that stops enemies
        if (this.record.type === 'wall') {
            const wall = this.scene.physics.add.staticSprite(this.x, this.y, 'fortifications', 8);
            wall.setVisible(false);
            if (typeof wall.setSize === 'function') {
                wall.setSize(GameConfig.fortifications.wallBodySizePx, GameConfig.fortifications.wallBodySizePx);
            }
            if (typeof wall.refreshBody === 'function') wall.refreshBody();
            this.wallBody = wall;
        } else if (this.record.type === 'spikePit' || this.record.type === 'pit') {
            const frame = this.record.type === 'spikePit' ? 5 : 0;
            const hazard = this.scene.physics.add.staticSprite(this.x, this.y, 'fortifications', frame);
            hazard.setVisible(false);
            if (typeof hazard.setSize === 'function') {
                hazard.setSize(GameConfig.fortifications.hazardBodySizePx, GameConfig.fortifications.hazardBodySizePx);
            }
            if (typeof hazard.refreshBody === 'function') hazard.refreshBody();
            this.hazardBody = hazard;
        }
    }

    public update(
        time: number,
        _delta: number,
        enemies: any[],
        projectileSystem: ProjectileSystem
    ): void {
        if (this.record.hp <= 0) return;

        // Hazard proximity trigger (complements Arcade Physics overlap for spikePit / pit)
        if (this.record.type === 'spikePit' || this.record.type === 'pit') {
            for (const enemy of enemies) {
                if (!enemy?.active) continue;
                const dist = Math.hypot(enemy.x - this.x, enemy.y - this.y);
                if (dist <= FortificationEntity.HAZARD_TRIGGER_RADIUS) {
                    this.onEnemyStep(enemy, time);
                    if (this.record.hp <= 0) return;
                }
            }
            return;
        }

        // Sentry turret targeting & firing
        if (this.record.type === 'sentryTurret') {
            let nearestDist = FortificationEntity.SENTRY_RANGE;
            let nearestEnemy: any = null;

            for (const enemy of enemies) {
                if (!enemy.active) continue;
                const d = Math.hypot(enemy.x - this.x, enemy.y - this.y);
                if (d <= nearestDist) {
                    nearestDist = d;
                    nearestEnemy = enemy;
                }
            }

            if (nearestEnemy) {
                const dx = nearestEnemy.x - this.x;
                const dy = nearestEnemy.y - this.y;

                // Snap aim to 8 directions (0: east, 1: north-east, 2: north, 3: north-west, 4: west, 5: south-west, 6: south, 7: south-east)
                const angle = Math.atan2(dy, dx); // radians (-pi .. pi)
                let deg = (angle * 180) / Math.PI; // -180 .. 180
                if (deg < 0) deg += 360; // 0 .. 360

                // 8 directions centered at 0, 45, 90, 135, 180, 225, 270, 315
                // Note: screen Y is downward, so 90 deg is south, 270 is north
                // dirs in sheet: 0: E, 1: NE, 2: N, 3: NW, 4: W, 5: SW, 6: S, 7: SE
                let frameIndex = 0;
                if (deg >= 337.5 || deg < 22.5) frameIndex = 0;       // E
                else if (deg >= 22.5 && deg < 67.5) frameIndex = 7;   // SE
                else if (deg >= 67.5 && deg < 112.5) frameIndex = 6;  // S
                else if (deg >= 112.5 && deg < 157.5) frameIndex = 5; // SW
                else if (deg >= 157.5 && deg < 202.5) frameIndex = 4; // W
                else if (deg >= 202.5 && deg < 247.5) frameIndex = 3; // NW
                else if (deg >= 247.5 && deg < 292.5) frameIndex = 2; // N
                else frameIndex = 1;                                  // NE

                if (this.turretHead && typeof this.turretHead.setFrame === 'function') {
                    this.turretHead.setFrame(frameIndex);
                }

                // Fire turret bolt
                if (time - this.lastFireTime >= FortificationEntity.SENTRY_FIRE_INTERVAL_MS) {
                    this.lastFireTime = time;
                    projectileSystem.fireTurretBolt(this.x, this.y, dx, dy, FortificationEntity.SENTRY_DAMAGE);
                    AudioSystem.playFromScene(this.scene, 'sfx_turret', { x: this.x, y: this.y });
                }
            }
        }
    }

    public onEnemyStep(enemy: any, now: number = Date.now()): void {
        if (this.record.hp <= 0 || !enemy?.active) return;
        const enemyId = enemy.id || `${Math.round(enemy.x)}_${Math.round(enemy.y)}`;
        const lastStep = this.enemyOverlapCooldowns.get(enemyId);

        if (this.record.type === 'spikePit') {
            if (lastStep === undefined || now - lastStep >= FortificationEntity.SPIKE_PIT_COOLDOWN_MS) {
                this.enemyOverlapCooldowns.set(enemyId, now);
                if (typeof enemy.takeDamage === 'function') {
                    enemy.takeDamage(FortificationEntity.SPIKE_PIT_DAMAGE, DamageType.PIERCE);
                }
                if (typeof enemy.applySpeedModifier === 'function') {
                    enemy.applySpeedModifier(FortificationEntity.SPIKE_PIT_SLOW_MULTIPLIER);
                } else if (typeof enemy.applyPermanentSpeedPenalty === 'function') {
                    enemy.applyPermanentSpeedPenalty(FortificationEntity.SPIKE_PIT_SLOW_MULTIPLIER);
                } else if (typeof enemy.setSpeed === 'function' && typeof enemy.getSpeed === 'function') {
                    enemy.setSpeed(enemy.getSpeed() * FortificationEntity.SPIKE_PIT_SLOW_MULTIPLIER);
                }
                this.takeDamage(GameConfig.fortifications.spikePitSelfDamage);
            }
        } else if (this.record.type === 'pit') {
            if (lastStep === undefined || now - lastStep >= FortificationEntity.PIT_COOLDOWN_MS) {
                this.enemyOverlapCooldowns.set(enemyId, now);
                if (typeof enemy.root === 'function') {
                    enemy.root(FortificationEntity.PIT_ROOT_MS, now);
                } else if (typeof enemy.stun === 'function') {
                    enemy.stun(FortificationEntity.PIT_ROOT_MS);
                } else if (typeof enemy.applyStun === 'function') {
                    enemy.applyStun(FortificationEntity.PIT_ROOT_MS);
                } else if (enemy.body && typeof enemy.body.setVelocity === 'function') {
                    enemy.body.setVelocity(0, 0);
                    if (this.scene.time?.delayedCall) {
                        const originalSpeed = enemy.speed ?? 80;
                        if ('speed' in enemy) enemy.speed = 0;
                        this.scene.time.delayedCall(FortificationEntity.PIT_ROOT_MS, () => {
                            if ('speed' in enemy) enemy.speed = originalSpeed;
                        });
                    }
                }
                this.takeDamage(GameConfig.fortifications.pitSelfDamage);
            }
        }
    }

    public takeDamage(amount: number): number {
        this.record.hp = Math.max(0, this.record.hp - amount);
        this.updateDamageState();
        return this.record.hp;
    }

    public repair(amount: number): number {
        this.record.hp = Math.min(this.record.maxHp, this.record.hp + amount);
        this.updateDamageState();
        return this.record.hp;
    }

    public updateDamageState(): void {
        const ratio = this.record.hp / this.record.maxHp;
        let stateOffset = 0; // 0: intact, 1: damaged 66%, 2: crumbled 33%

        if (ratio <= GameConfig.fortifications.crumbledRatio) {
            stateOffset = 2;
        } else if (ratio <= GameConfig.fortifications.damagedRatio) {
            stateOffset = 1;
        }

        if (this.baseSprite && typeof (this.baseSprite as any).setFrame === 'function') {
            let baseFrame = 0;
            switch (this.record.type) {
                case 'wall':
                    baseFrame = 8 + stateOffset;
                    break;
                case 'sentryTurret':
                    baseFrame = 2 + stateOffset;
                    break;
                case 'spikePit':
                    baseFrame = 5 + stateOffset;
                    break;
                case 'pit':
                    baseFrame = Math.min(1, stateOffset);
                    break;
            }
            (this.baseSprite as any).setFrame(baseFrame);

            if (this.record.hp <= 0) {
                if (typeof (this.baseSprite as any).setAlpha === 'function') {
                    (this.baseSprite as any).setAlpha(0.3);
                }
            } else {
                if (typeof (this.baseSprite as any).setAlpha === 'function') {
                    (this.baseSprite as any).setAlpha(1.0);
                }
            }
        }

        if (this.wallBody && this.wallBody.body) {
            this.wallBody.body.enable = this.record.hp > 0;
        }

        if (this.hazardBody && this.hazardBody.body) {
            this.hazardBody.body.enable = this.record.hp > 0;
        }

        if (this.turretHead) {
            this.turretHead.setVisible(this.record.hp > 0);
        }
    }

    public isPlayerNearby(px: number, py: number, radius: number = GameConfig.fortifications.nearbyRadiusPx): boolean {
        return Math.hypot(this.x - px, this.y - py) <= radius;
    }

    public destroy(): void {
        if (this.baseSprite?.destroy) this.baseSprite.destroy();
        if (this.turretHead?.destroy) this.turretHead.destroy();
        if (this.wallBody?.destroy) this.wallBody.destroy();
        if (this.hazardBody?.destroy) this.hazardBody.destroy();
    }
}
