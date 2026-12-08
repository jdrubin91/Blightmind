import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { Stalker } from '../entities/Stalker';
import { Alpha } from '../entities/Alpha';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';

/**
 * AwarenessSystem — Manages Stealth, Vision Cone/Radius, Noise Propagation & Pack Alerts
 *
 * Implements Phase 4.1:
 *  - Enemy states: roam -> suspicious -> hunt -> return
 *  - Detection: sight radius 220px (x0.6 if Weaver still, x0.5 if Silent Thread)
 *  - Noise events: full-draw arrow (radius 260), dodge (120), trap trigger (200), Noisemaker (lure radius)
 *  - Alpha coordination: Alpha shares hunt state with all living pack members
 */
export class AwarenessSystem {
    private scene: Phaser.Scene;
    private player: Player;
    private enemies: Stalker[] = [];

    constructor(scene: Phaser.Scene, player: Player, enemies?: Stalker[]) {
        this.scene = scene;
        this.player = player;
        if (enemies) this.enemies = enemies;
        this.setupEventListeners();
    }

    public registerEnemy(enemy: Stalker): void {
        if (!this.enemies.includes(enemy)) {
            this.enemies.push(enemy);
        }
    }

    public unregisterEnemy(enemy: Stalker): void {
        const idx = this.enemies.indexOf(enemy);
        if (idx !== -1) {
            this.enemies.splice(idx, 1);
        }
    }

    public setEnemies(enemies: Stalker[]): void {
        this.enemies = enemies;
    }

    private setupEventListeners(): void {
        if (!this.scene?.events) return;

        this.scene.events.on(Events.PLAYER_DODGE, (pos: { x: number; y: number }) => {
            this.emitNoise(pos.x, pos.y, GameConfig.awareness.noiseDodgeRadius);
        });

        this.scene.events.on(Events.ARROW_FIRED_FULL_DRAW, (pos: { x: number; y: number }) => {
            this.emitNoise(pos.x, pos.y, GameConfig.awareness.noiseFullDrawRadius);
        });

        this.scene.events.on(Events.TRAP_TRIGGERED, (pos: { x: number; y: number }) => {
            this.emitNoise(pos.x, pos.y, GameConfig.awareness.noiseTrapTriggerRadius);
        });

        this.scene.events.on(Events.NOISEMAKER_PING, (pos: { x: number; y: number; radius?: number }) => {
            this.emitNoise(pos.x, pos.y, pos.radius ?? GameConfig.traps.noisemakerRadius);
        });
    }

    public emitNoise(x: number, y: number, radius: number): void {
        const now = Date.now();
        for (const enemy of this.enemies) {
            if (!enemy.active || (enemy as any).isStunned) continue;
            const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
            if (dist <= radius) {
                if (enemy.awarenessState === 'roam' || enemy.awarenessState === 'return') {
                    enemy.setAwarenessState('suspicious', { x, y }, now);
                    if (enemy.isAlpha && (enemy as Alpha).pack) {
                        for (const member of (enemy as Alpha).pack) {
                            if (member.active && member.awarenessState !== 'hunt') {
                                member.setAwarenessState('suspicious', { x, y }, now);
                            }
                        }
                    }
                }
            }
        }
    }

    public update(time: number): void {
        if (!this.player || !this.player.active || this.player.getHealth() <= 0) return;

        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        const isStill = !pBody || (pBody.velocity.x === 0 && pBody.velocity.y === 0);
        const hasSilentThread = this.player.hasSkill('silentThread');

        let sightRadius = GameConfig.awareness.baseSightRadius;
        if (isStill) sightRadius *= GameConfig.awareness.stillnessMultiplier;
        if (hasSilentThread) sightRadius *= GameConfig.awareness.silentThreadMultiplier;

        const px = this.player.x;
        const py = this.player.y;

        for (const enemy of this.enemies) {
            if (!enemy.active) continue;

            const dist = Phaser.Math.Distance.Between(px, py, enemy.x, enemy.y);

            // 1. Sight detection check
            if (dist <= sightRadius) {
                if (enemy.awarenessState !== 'hunt') {
                    enemy.setAwarenessState('hunt', undefined, time);
                    // Alpha shares hunt with living pack members
                    if (enemy.isAlpha && (enemy as Alpha).pack) {
                        for (const member of (enemy as Alpha).pack) {
                            if (member.active && member.awarenessState !== 'hunt') {
                                member.setAwarenessState('hunt', undefined, time);
                            }
                        }
                    }
                }
                enemy.lostTargetAt = 0;
            } else if (enemy.awarenessState === 'hunt') {
                // Out of sight - start or evaluate lost target timer
                if (dist > 400) {
                    if (enemy.lostTargetAt === 0) {
                        enemy.lostTargetAt = time;
                    } else if (time - enemy.lostTargetAt > GameConfig.awareness.lostTargetDurationMs) {
                        enemy.setAwarenessState('return', undefined, time);
                    }
                } else {
                    enemy.lostTargetAt = 0;
                }
            }
        }
    }

    public destroy(): void {
        if (this.scene?.events) {
            this.scene.events.off(Events.PLAYER_DODGE);
            this.scene.events.off(Events.ARROW_FIRED_FULL_DRAW);
            this.scene.events.off(Events.TRAP_TRIGGERED);
            this.scene.events.off(Events.NOISEMAKER_PING);
        }
        this.enemies = [];
    }
}
