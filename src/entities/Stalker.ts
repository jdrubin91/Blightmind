import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { AudioSystem } from '../systems/AudioSystem';
import {
    triggerWhiteHitFlash,
    stepEntityKnockback,
    clearEntityKnockback
} from '../utils/GameFeel';

export type StalkerMutator = 'hardenedBark' | 'shadowStep';
export type EnemyAwarenessState = 'roam' | 'suspicious' | 'hunt' | 'return';

/**
 * Stalker (Blight Enemy)
 * 
 * Adaptive flanking AI. Tracks the player's position and attempts
 * to move to a flank position before attacking.
 * 
 * Data Science Background: Uses a steering vector logic where 
 * the target position is the player's position plus a lateral offset.
 */
export class Stalker extends Phaser.Physics.Arcade.Sprite {
    protected target: Phaser.GameObjects.Sprite;
    private resistances: { [key: string]: number } = {};
    protected health: number = GameConfig.enemies.stalkerBaseHealth; // 2-3 hits to kill
    private lastAttackTime: number = 0;
    protected speed: number = GameConfig.enemies.stalkerBaseSpeed;

    private isStunned: boolean = false;
    public isRooted: boolean = false;
    public isTactical: boolean = true;
    public isAlpha: boolean = false;
    public isAlphaLed: boolean = false;
    public engagementSlot: number | null = null;
    protected mutatorAbilities: Set<StalkerMutator> = new Set();
    protected hitBuffer: number = 0;
    private speedMultiplier: number = 1;
    private luredTo: { x: number; y: number; until: number } | null = null;
    private burstActiveUntil: number = 0;
    private nextBurstAvailableAt: number = 0;
    private alphaBrokenCooldownPending: boolean = false;
    private lastResistedHit: { type: string; resistance: number; timestamp: number } | null = null;

    public id: string;
    public isTagged: boolean = false;
    private tagMarker: Phaser.GameObjects.Arc | null = null;
    private tagPingRing: Phaser.GameObjects.Arc | null = null;
    private shadow?: Phaser.GameObjects.Image;

    // Awareness & Stealth State (Phase 4.1)
    public awarenessState: EnemyAwarenessState = 'roam';
    public homePosition: { x: number; y: number } = { x: 0, y: 0 };
    public investigatePoint: { x: number; y: number } | null = null;
    public lostTargetAt: number = 0;
    public suspiciousEnteredAt: number = 0;
    private roamAngle: number = 0;
    private nextRoamChangeTime: number = 0;
    private lastLodTickTime: number = 0;
    public packRecordId?: string;
    private nextTagReportTime: number = 0;
    private alertText: Phaser.GameObjects.Text | null = null;
    private alertSprite: Phaser.GameObjects.Sprite | null = null;

    constructor(scene: Phaser.Scene, x: number, y: number, target: Phaser.GameObjects.Sprite, resistanceProfile: any) {
        const textureKey = scene.textures?.exists && scene.textures.exists('sootwalker') ? 'sootwalker' : 'stalker';
        super(scene, x, y, textureKey);
        this.target = target;
        this.resistances = resistanceProfile;
        this.id = 'enemy_' + Math.random().toString(36).substring(2, 9);
        this.homePosition = { x, y };

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(32, 32);

        if (textureKey === 'sootwalker') {
            if (typeof this.clearTint === 'function') this.clearTint();
        } else {
            this.setTint(0x660066); // Blight purple fallback
        }

        if (scene.textures?.exists && scene.textures.exists('shadow') && typeof scene.add?.image === 'function') {
            this.shadow = scene.add.image(x, y + 14, 'shadow');
            this.shadow.setOrigin(0.5, 0.5);
            this.shadow.setDepth(this.depth - 1);
        }
    }

    public update(time: number) {
        if (this.shadow) {
            if (!this.active || !this.visible) {
                this.shadow.setVisible(false);
            } else {
                this.shadow.setVisible(true);
                this.shadow.setPosition(this.x, this.y + 14);
                this.shadow.setDepth(this.depth - 1);
            }
        }
        if (typeof this.setDepth === 'function') {
            this.setDepth(this.y);
        }

        if (this.tagMarker) {
            if (!this.active) {
                this.tagMarker.destroy();
                this.tagMarker = null;
            } else {
                this.tagMarker.setPosition(this.x, this.y - 20);
                if (typeof (this.tagMarker as any).setScale === 'function') {
                    const pulseScale = 0.85 + 0.35 * ((Math.sin(time / 220) + 1) / 2);
                    (this.tagMarker as any).setScale(pulseScale);
                }
            }
        }
        if (this.tagPingRing) {
            if (!this.active) {
                this.tagPingRing.destroy();
                this.tagPingRing = null;
            } else {
                this.tagPingRing.setPosition(this.x, this.y);
                const pingPhase = (time % 1200) / 1200;
                if (typeof (this.tagPingRing as any).setScale === 'function') {
                    (this.tagPingRing as any).setScale(0.6 + pingPhase * 1.1);
                }
                if (typeof (this.tagPingRing as any).setAlpha === 'function') {
                    (this.tagPingRing as any).setAlpha(0.75 * (1 - pingPhase));
                }
            }
        }

        if (this.isTagged && this.active && time >= this.nextTagReportTime) {
            this.nextTagReportTime = time + GameConfig.world.tagReportIntervalMs;
            this.scene.events?.emit(Events.TAGGED_ENEMY_MOVED, {
                enemyId: this.id,
                x: this.x,
                y: this.y
            });
        }

        if (this.alertSprite) {
            if (!this.active || !this.visible) {
                this.alertSprite.setVisible(false);
            } else {
                this.alertSprite.setPosition(this.x, this.y - 28);
                this.alertSprite.setDepth(this.depth + 2);
            }
        }
        if (this.alertText) {
            if (!this.active || !this.visible) {
                this.alertText.setVisible(false);
            } else {
                this.alertText.setPosition(this.x, this.y - 28);
                this.alertText.setDepth(this.depth + 2);
            }
        }

        if (!this.active || this.isStunned || this.isRooted) return;
        if (stepEntityKnockback(this)) {
            this.updateDirectionAnimation();
            return;
        }

        // Distance LOD (Phase 4.1): > 900px from player ticks cheaply every 500ms
        const distToPlayer = Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y);
        if (distToPlayer > GameConfig.awareness.lodDistance) {
            if (time - this.lastLodTickTime > GameConfig.awareness.lodTickIntervalMs) {
                this.lastLodTickTime = time;
                this.roamUpdate(time);
            }
            return;
        }

        if (!this.target.active) {
            this.setVelocity(0, 0);
            return;
        }

        // Awareness State Machine
        if (this.awarenessState === 'hunt') {
            const activeTarget = this.getMovementTarget(time);
            const distance = Phaser.Math.Distance.Between(this.x, this.y, activeTarget.x, activeTarget.y);
            if (distance < 450) {
                if (this.isTactical) {
                    this.predictivePathing(time);
                } else {
                    this.simpleChase(time);
                }
            } else {
                this.setVelocity(0, 0);
            }
        } else if (this.awarenessState === 'suspicious') {
            this.suspiciousUpdate(time);
        } else if (this.awarenessState === 'return') {
            this.returnUpdate(time);
        } else {
            this.roamUpdate(time);
        }

        this.updateDirectionAnimation();
    }

    private updateDirectionAnimation() {
        const body = this.body as Phaser.Physics.Arcade.Body;
        const vx = body?.velocity ? body.velocity.x : 0;
        const vy = body?.velocity ? body.velocity.y : 0;

        let angle = 0;
        if (vx !== 0 || vy !== 0) {
            angle = (Math.atan2(vy, vx) * 180) / Math.PI;
        } else if (this.target) {
            angle = (Math.atan2(this.target.y - this.y, this.target.x - this.x) * 180) / Math.PI;
        }

        const dir = this.getDirectionFromAngle(angle);
        const animPrefix = this.isAlpha ? 'alpha_float' : 'sootwalker_float';
        const animKey = `${animPrefix}_${dir}`;
        if (this.anims && typeof this.anims.play === 'function' && this.scene?.anims?.exists(animKey)) {
            this.anims.play(animKey, true);
        }
    }

    private getDirectionFromAngle(angle: number): string {
        if (angle >= -22.5 && angle < 22.5) return 'east';
        if (angle >= 22.5 && angle < 67.5) return 'south-east';
        if (angle >= 67.5 && angle < 112.5) return 'south';
        if (angle >= 112.5 && angle < 157.5) return 'south-west';
        if (angle >= -67.5 && angle < -22.5) return 'north-east';
        if (angle >= -112.5 && angle < -67.5) return 'north';
        if (angle >= -157.5 && angle < -112.5) return 'north-west';
        return 'west';
    }

    protected applyBaseTint() {
        if (this.isTagged) {
            this.setTint(0x88ffff);
        } else if (this.scene?.textures?.exists && this.scene.textures.exists(this.isAlpha ? 'alpha' : 'sootwalker')) {
            if (typeof this.clearTint === 'function') this.clearTint();
        } else {
            this.setTint(this.isAlpha ? 0xaa2244 : 0x660066);
        }
    }

    private predictivePathing(time: number) {
        if (this.isLured(time)) {
            this.moveTowardPoint(this.luredTo!.x, this.luredTo!.y, time);
            return;
        }

        // Calculate intercept: Target player's future position based on velocity
        const tPlayer = this.target as any;
        const pBody = tPlayer.body as Phaser.Physics.Arcade.Body;
        const pVel = pBody?.velocity || { x: 0, y: 0 };

        let targetX = this.target.x + (pVel.x * 1.0);
        let targetY = this.target.y + (pVel.y * 1.0);

        if (this.engagementSlot !== null) {
            const slotAngle = (this.engagementSlot * Math.PI) / 4;
            const slotRadius = 72;
            targetX = this.target.x + Math.cos(slotAngle) * slotRadius;
            targetY = this.target.y + Math.sin(slotAngle) * slotRadius;
        }

        const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
        const flankShift = Math.sin(time / 500) * 0.4; // Subtle lateral shift

        const vx = Math.cos(angle + flankShift) * this.getEffectiveSpeed(time);
        const vy = Math.sin(angle + flankShift) * this.getEffectiveSpeed(time);

        this.setVelocity(vx, vy);

        // Attack if close enough to REAL player position
        if (Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 45) {
            if (time - this.lastAttackTime > GameConfig.enemies.stalkerAttackCooldownMs) {
                this.performAttack();
                this.lastAttackTime = time;
            }
        }
    }

    private simpleChase(time: number) {
        const activeTarget = this.getMovementTarget(time);
        const angle = Phaser.Math.Angle.Between(this.x, this.y, activeTarget.x, activeTarget.y);
        const speed = this.getEffectiveSpeed(time);
        this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

        if (!this.isLured(time) && Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 45) {
            if (time - this.lastAttackTime > GameConfig.enemies.stalkerAttackCooldownMs) {
                this.performAttack();
                this.lastAttackTime = time;
            }
        }
    }

    private moveTowardPoint(x: number, y: number, time: number) {
        const angle = Phaser.Math.Angle.Between(this.x, this.y, x, y);
        const speed = this.getEffectiveSpeed(time);
        this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

        if (this.isLured(time) && Phaser.Math.Distance.Between(this.x, this.y, x, y) < 12) {
            this.setVelocity(0, 0);
        }
    }

    public getIsStunned(): boolean {
        return this.isStunned;
    }

    public stun(duration: number) {
        this.isStunned = true;
        clearEntityKnockback(this);
        this.setVelocity(0, 0);
        this.setTint(0x3fb6b0); // Stunned teal from palette
        this.scene.time?.delayedCall(duration, () => {
            if (this.active) {
                this.isStunned = false;
                this.applyBaseTint();
            }
        });
    }

    private performAttack() {
        if (!this.scene) return;
        this.scene.events.emit(Events.STALKER_ATTACK, this);
    }

    public tag() {
        if (this.isTagged) return;
        this.isTagged = true;
        if (this.scene.textures?.exists('tag_marker') && typeof this.scene.add?.image === 'function') {
            this.tagMarker = (this.scene.add.image(this.x, this.y - 20, 'tag_marker') as any).setDepth(900);
        } else if (this.scene.add && typeof this.scene.add.circle === 'function') {
            this.tagMarker = this.scene.add.circle(this.x, this.y - 20, 4, 0x88ffff).setDepth(900);
        }
        if (this.scene.add && typeof this.scene.add.circle === 'function') {
            this.tagPingRing = this.scene.add.circle(this.x, this.y, 14, 0x3fb6b0, 0.5).setDepth(899);
            if (typeof (this.tagPingRing as any).setStrokeStyle === 'function') {
                (this.tagPingRing as any).setStrokeStyle(2, 0xff3355, 0.85);
            }
        }
        this.scene.events?.emit(Events.ENEMY_TAGGED, { enemyId: this.id, x: this.x, y: this.y });
    }

    public takeDamage(amount: number, type: string) {
        if (this.mutatorAbilities.has('hardenedBark') && this.hitBuffer > 0) {
            this.hitBuffer -= 1;
            this.setTint(0xccaa66);
            this.scene.time?.delayedCall(100, () => {
                if (this.active) this.applyBaseTint();
            });
            return;
        }

        // CombatSystem is the single source of truth for taggedDamageMultiplier (1.25x);
        // do not re-apply it here or Stalker/Alpha would take 1.5625x damage.
        const res = this.resistances[type] || 0;
        const finalDmg = amount * (1 - res);
        const isResistedHit = res >= GameConfig.telemetry.resistanceSheenThreshold;

        if (isResistedHit) {
            this.lastResistedHit = { type, resistance: res, timestamp: Date.now() };
        }

        this.health -= finalDmg;
        triggerWhiteHitFlash(
            this,
            this.scene,
            () => {
                if (!this.active) return;
                if (isResistedHit && typeof this.setTint === 'function') {
                    // D15: Subtle violet/magenta resistance sheen when struck by adapted damage type
                    this.setTint(0xc95ad6);
                    this.scene.time?.delayedCall(180, () => {
                        if (this.active) this.applyBaseTint();
                    });
                } else {
                    this.applyBaseTint();
                }
            },
            GameConfig.juice.hitFlashMs
        );

        if (this.mutatorAbilities.has('shadowStep')) {
            this.performShadowStep();
        }

        if (this.health <= 0) {
            this.onDeath();
        }
    }

    protected onDeath() {
        if (this.tagMarker) {
            this.tagMarker.destroy();
            this.tagMarker = null;
        }
        if (this.tagPingRing) {
            this.tagPingRing.destroy();
            this.tagPingRing = null;
        }
        if (this.shadow) {
            this.shadow.destroy();
            this.shadow = undefined;
        }
        if (this.alertSprite) {
            this.alertSprite.destroy();
            this.alertSprite = null;
        }
        if (this.alertText) {
            this.alertText.destroy();
            this.alertText = null;
        }
        this.scene.events?.emit(Events.STALKER_DEFEATED, this);
        this.setActive(false);
        this.setVisible(false);
        if (this.body) (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
    }

    public setAwarenessState(state: EnemyAwarenessState, point?: { x: number; y: number }, now: number = Date.now()) {
        if (this.awarenessState === state && state !== 'suspicious') return;
        const prevState = this.awarenessState;
        this.awarenessState = state;
        if (state === 'suspicious') {
            this.investigatePoint = point ?? { x: this.target.x, y: this.target.y };
            this.suspiciousEnteredAt = now;
            this.showStateIndicator('?');
        } else if (state === 'hunt') {
            this.investigatePoint = null;
            this.lostTargetAt = 0;
            this.showStateIndicator('!');
            if (prevState !== 'hunt') {
                AudioSystem.playFromScene(this.scene, 'sfx_enemy_alert', { x: this.x, y: this.y });
            }
        } else if (state === 'return') {
            this.showStateIndicator('zZ');
        } else {
            this.hideStateIndicator();
        }
    }

    private showStateIndicator(symbol: '!' | '?' | 'zZ') {
        if (!this.scene) return;
        const frameIdx = symbol === '!' ? 0 : symbol === '?' ? 1 : 2;
        const hasAlertSheet =
            Boolean(this.scene.textures?.exists?.('alert_icons')) &&
            typeof this.scene.add?.sprite === 'function';

        if (hasAlertSheet) {
            if (!this.alertSprite) {
                this.alertSprite = this.scene.add.sprite(this.x, this.y - 28, 'alert_icons', frameIdx);
            } else if (typeof this.alertSprite.setFrame === 'function') {
                this.alertSprite.setFrame(frameIdx);
            }
            this.alertSprite.setPosition?.(this.x, this.y - 28);
            this.alertSprite.setDepth?.(this.depth + 2);
            this.alertSprite.setVisible?.(true);
            this.alertText?.setVisible(false);
            return;
        }

        const color = symbol === '!' ? '#ff9a3c' : symbol === '?' ? '#ffd36b' : '#8aa0b8';
        if (!this.alertText && typeof this.scene.add?.text === 'function') {
            this.alertText = this.scene.add.text(this.x, this.y - 28, symbol, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                fontStyle: 'bold',
                color
            }).setOrigin(0.5);
            this.alertText.setDepth(this.depth + 2);
        } else if (this.alertText) {
            this.alertText.setText(symbol);
            this.alertText.setColor(color);
            this.alertText.setVisible(true);
        }
    }

    private hideStateIndicator() {
        if (this.alertSprite) {
            this.alertSprite.setVisible(false);
        }
        if (this.alertText) {
            this.alertText.setVisible(false);
        }
    }

    private roamUpdate(time: number) {
        if (this.isLured(time)) {
            this.moveTowardPoint(this.luredTo!.x, this.luredTo!.y, time);
            return;
        }

        if (time > this.nextRoamChangeTime) {
            this.roamAngle = Math.random() * Math.PI * 2;
            this.nextRoamChangeTime = time + 2000 + Math.random() * 2000;
        }

        const distFromHome = Phaser.Math.Distance.Between(this.x, this.y, this.homePosition.x, this.homePosition.y);
        if (distFromHome > 80) {
            this.roamAngle = Phaser.Math.Angle.Between(this.x, this.y, this.homePosition.x, this.homePosition.y);
        }

        const roamSpeed = this.getRoamSpeed();
        this.setVelocity(Math.cos(this.roamAngle) * roamSpeed, Math.sin(this.roamAngle) * roamSpeed);
    }

    private suspiciousUpdate(time: number) {
        if (this.isLured(time)) {
            this.moveTowardPoint(this.luredTo!.x, this.luredTo!.y, time);
            return;
        }

        if (!this.investigatePoint) {
            this.setAwarenessState('return', undefined, time);
            return;
        }

        const dist = Phaser.Math.Distance.Between(this.x, this.y, this.investigatePoint.x, this.investigatePoint.y);
        if (dist > 16) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, this.investigatePoint.x, this.investigatePoint.y);
            const speed = this.getRoamSpeed();
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        } else {
            this.setVelocity(0, 0);
            if (time - this.suspiciousEnteredAt > GameConfig.awareness.suspiciousDurationMs) {
                this.setAwarenessState('return', undefined, time);
            }
        }
    }

    private returnUpdate(time: number) {
        if (this.isLured(time)) {
            this.moveTowardPoint(this.luredTo!.x, this.luredTo!.y, time);
            return;
        }

        const dist = Phaser.Math.Distance.Between(this.x, this.y, this.homePosition.x, this.homePosition.y);
        if (dist > 20) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, this.homePosition.x, this.homePosition.y);
            const speed = this.getRoamSpeed() * 0.8;
            this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        } else {
            this.setVelocity(0, 0);
            this.setAwarenessState('roam', undefined, time);
        }
    }

    private performShadowStep() {
        const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
        const sidestepAngle = angle + Math.PI / 2;
        const dashSpeed = this.speed * GameConfig.enemies.shadowStepMultiplier;
        this.setVelocity(Math.cos(sidestepAngle) * dashSpeed, Math.sin(sidestepAngle) * dashSpeed);
    }

    public setTactical(isTactical: boolean) {
        this.isTactical = isTactical;
        if (!isTactical) {
            this.engagementSlot = null;
            if (this.isAlphaLed) {
                this.alphaBrokenCooldownPending = true;
            }
            this.isAlphaLed = false;
            this.burstActiveUntil = 0;
        }
    }

    public addMutator(mutator: StalkerMutator) {
        this.mutatorAbilities.add(mutator);
        if (mutator === 'hardenedBark') {
            this.hitBuffer = Math.max(this.hitBuffer, GameConfig.enemies.hardenedBarkHits);
        }
    }

    public hasMutator(mutator: StalkerMutator): boolean {
        return this.mutatorAbilities.has(mutator);
    }

    public getHitBuffer(): number {
        return this.hitBuffer;
    }

    public getSpeed(): number {
        return this.speed;
    }

    public setSpeed(speed: number) {
        this.speed = speed;
    }

    public applyPermanentSpeedPenalty(multiplier: number) {
        this.speedMultiplier *= Math.max(0, multiplier);
        if (this.speedMultiplier < 1) {
            this.burstActiveUntil = 0;
        }
    }

    public isCrippled(): boolean {
        return this.speedMultiplier < 1;
    }

    public getRoamSpeed(): number {
        return this.speed * this.speedMultiplier;
    }

    public isBursting(now: number = Date.now()): boolean {
        if (this.isCrippled() || this.awarenessState !== 'hunt') return false;
        return this.isAlphaLed || now < this.burstActiveUntil;
    }

    public getSpeedMultiplier(): number {
        return this.speedMultiplier;
    }

    public setSpeedMultiplier(val: number) {
        this.speedMultiplier = val;
        if (this.speedMultiplier < 1) {
            this.burstActiveUntil = 0;
        }
    }

    public lureTo(x: number, y: number, durationMs: number, now: number = Date.now()) {
        this.luredTo = { x, y, until: now + durationMs };
        this.showStateIndicator('?');
    }

    public clearLure() {
        this.luredTo = null;
        if (this.awarenessState === 'roam') {
            this.hideStateIndicator();
        }
    }

    public isLured(now: number = Date.now()): boolean {
        if (!this.luredTo) return false;
        if (now >= this.luredTo.until) {
            this.luredTo = null;
            if (this.awarenessState === 'roam') {
                this.hideStateIndicator();
            }
            return false;
        }
        return true;
    }

    public getEffectiveSpeed(now?: number): number {
        if (this.isCrippled()) {
            return this.speed * this.speedMultiplier;
        }

        if (this.awarenessState === 'hunt') {
            if (this.isAlphaLed) {
                this.alphaBrokenCooldownPending = false;
                return GameConfig.enemies.stalkerBurstSpeed * this.speedMultiplier;
            }
            if (now !== undefined) {
                if (this.alphaBrokenCooldownPending) {
                    this.alphaBrokenCooldownPending = false;
                    this.burstActiveUntil = 0;
                    this.nextBurstAvailableAt = now + GameConfig.enemies.burstCooldownMs;
                    return this.speed * this.speedMultiplier;
                }
                if (now < this.burstActiveUntil) {
                    return GameConfig.enemies.stalkerBurstSpeed * this.speedMultiplier;
                }
                if (now >= this.nextBurstAvailableAt) {
                    this.burstActiveUntil = now + GameConfig.enemies.burstDurationMs;
                    this.nextBurstAvailableAt = this.burstActiveUntil + GameConfig.enemies.burstCooldownMs;
                    return GameConfig.enemies.stalkerBurstSpeed * this.speedMultiplier;
                }
            } else if (this.burstActiveUntil > 0 && Date.now() < this.burstActiveUntil) {
                return GameConfig.enemies.stalkerBurstSpeed * this.speedMultiplier;
            }
        }

        return this.speed * this.speedMultiplier;
    }

    private getMovementTarget(now: number = Date.now()) {
        if (this.isLured(now) && this.luredTo) {
            return { x: this.luredTo.x, y: this.luredTo.y };
        }
        return { x: this.target.x, y: this.target.y };
    }

    public rejuvenate() {
        this.health = GameConfig.enemies.stalkerBaseHealth;
        this.speed = GameConfig.enemies.stalkerBaseSpeed;
        this.setActive(true);
        this.setVisible(true);
        if (this.body) (this.body as Phaser.Physics.Arcade.Body).setEnable(true);
        this.isStunned = false;
        this.isRooted = false;
        clearEntityKnockback(this);
        this.isTactical = true;
        this.isAlphaLed = false;
        this.engagementSlot = null;
        this.mutatorAbilities.clear();
        this.hitBuffer = 0;
        this.speedMultiplier = 1;
        this.luredTo = null;
        this.burstActiveUntil = 0;
        this.nextBurstAvailableAt = 0;
        this.alphaBrokenCooldownPending = false;
        this.lastResistedHit = null;
        this.isTagged = false;
        this.nextTagReportTime = 0;
        if (this.tagMarker) {
            this.tagMarker.destroy();
            this.tagMarker = null;
        }
        if (this.tagPingRing) {
            this.tagPingRing.destroy();
            this.tagPingRing = null;
        }
        this.awarenessState = 'roam';
        this.investigatePoint = null;
        this.lostTargetAt = 0;
        this.hideStateIndicator();
        this.applyBaseTint();

        if (!this.shadow && this.scene?.textures?.exists('shadow') && typeof this.scene.add?.image === 'function') {
            this.shadow = this.scene.add.image(this.x, this.y + 14, 'shadow');
            this.shadow.setOrigin(0.5, 0.5);
            this.shadow.setDepth(this.depth - 1);
        } else if (this.shadow) {
            this.shadow.setVisible(true);
            this.shadow.setPosition(this.x, this.y + 14);
        }
    }

    public destroy(fromScene?: boolean) {
        if (this.shadow) {
            this.shadow.destroy();
            this.shadow = undefined;
        }
        if (this.tagMarker) {
            this.tagMarker.destroy();
            this.tagMarker = null;
        }
        if (this.tagPingRing) {
            this.tagPingRing.destroy();
            this.tagPingRing = null;
        }
        if (this.alertSprite) {
            this.alertSprite.destroy();
            this.alertSprite = null;
        }
        if (this.alertText) {
            this.alertText.destroy();
            this.alertText = null;
        }
        super.destroy(fromScene);
    }

    public getHealth() { return this.health; }
    public getResistances() { return this.resistances; }
    public setResistances(resistances: { [key: string]: number }) { this.resistances = resistances; }
    public getLastResistedHit() { return this.lastResistedHit; }
}
