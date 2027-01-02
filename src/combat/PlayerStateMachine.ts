import { GameConfig } from '../config/GameConfig';
import { BufferedAction, InputBuffer } from '../core/InputBuffer';

export type ArrowType = 'white_root' | 'shock_bolt' | 'vine_barb';

export const ARROW_TYPES: readonly ArrowType[] = Object.freeze([
    'white_root',
    'shock_bolt',
    'vine_barb'
]);

export type PlayerV3State =
    | 'idle'
    | 'move'
    | 'bow_charge'
    | 'bow_release'
    | 'dash'
    | 'heal_spool'
    | 'hurt'
    | 'dead';

export interface PlayerStepInput {
    moveX: number;
    moveY: number;
    aimX: number;
    aimY: number;
    /** Explicit independent 360° roll vector (cursor vector on Desktop, flick vector on Mobile). */
    rollDirX?: number;
    rollDirY?: number;
    bowHeld: boolean;
    bowReleased: boolean;
    bowCancelled?: boolean;
    bowPull01?: number;
    cycleArrowDelta?: -1 | 0 | 1;
    selectArrowIndex?: 0 | 1 | 2 | null;
    dashPressed: boolean;
    healPressed: boolean;
    sparkyPressed: boolean;
    deltaMs: number;
    nowMs: number;
}

export interface EmittedBowShot {
    arrowType: ArrowType;
    requestedType: ArrowType;
    fellBackToWhiteRoot: boolean;
    charged: boolean;
    charge01: number;
    damage: number;
    speed: number;
    knockback: number;
    postureDamage: number;
    pierceCount: number;
    dirX: number;
    dirY: number;
}

export interface PlayerStepOutput {
    state: PlayerV3State;
    velocityX: number;
    velocityY: number;
    speedRatio01: number;
    facingX: number;
    facingY: number;
    activeArrowType: ArrowType;
    switchedArrow: boolean;
    bowCharge01: number;
    bowReleaseProgress01: number;
    dashProgress01: number;
    healProgress01: number;
    emittedArrow: EmittedBowShot | null;
    startedDash: boolean;
    startedBowDraw: boolean;
    completedHeal: boolean;
    triggeredSparkyPulse: boolean;
}

/**
 * Pure smooth inertia integrator:
 * - Accelerates cleanly at `accelPxPerSec2` (1550 px/s^2)
 * - Decelerates crisply at `decelPxPerSec2` (1950 px/s^2) when stopping
 * - Applies `turnBoostMul` (1.4x) when reversing direction so movement feels razor-sharp, never icy
 */
export function stepSmoothVelocity(
    curVx: number,
    curVy: number,
    targetVx: number,
    targetVy: number,
    deltaMs: number,
    accel: number = GameConfig.v3.player.accelPxPerSec2,
    decel: number = GameConfig.v3.player.decelPxPerSec2,
    turnBoost: number = GameConfig.v3.player.turnBoostMul
): { vx: number; vy: number } {
    const dt = Math.max(0, deltaMs) / 1000;
    if (dt <= 0) return { vx: curVx, vy: curVy };

    const targetMag = Math.hypot(targetVx, targetVy);
    const curMag = Math.hypot(curVx, curVy);

    let rate: number;
    if (targetMag < 0.5) {
        rate = decel;
    } else if (curMag > 1) {
        const dot = (curVx * targetVx + curVy * targetVy) / (curMag * targetMag);
        rate = dot < 0 ? accel * turnBoost : accel;
    } else {
        rate = accel;
    }

    const diffX = targetVx - curVx;
    const diffY = targetVy - curVy;
    const diffLen = Math.hypot(diffX, diffY);
    const maxStep = rate * dt;

    if (diffLen <= maxStep) {
        return { vx: targetVx, vy: targetVy };
    }
    const ratio = maxStep / diffLen;
    return {
        vx: curVx + diffX * ratio,
        vy: curVy + diffY * ratio
    };
}

/**
 * Smooth 6-frame grounded combat roll momentum curve:
 * - f0 (0/6..1/6): 0.82x launch coil
 * - f1..f3 (1/6..4/6): 1.18x peak shoulder-roll momentum
 * - f4 (4/6..5/6): 0.72x braking skid
 * - f5 (5/6..6/6): 0.55x seamless exit blend into active WASD/stick vector
 */
export function getRollSpeedMultiplier(progress01: number): number {
    const p = Math.max(0, Math.min(1, progress01));
    if (p < 1 / 6) return 0.82;
    if (p < 4 / 6) return 1.18;
    if (p < 5 / 6) return 0.72;
    return 0.55;
}

export function getArrowEnergyCost(arrowType: ArrowType): number {
    if (arrowType === 'shock_bolt') return GameConfig.v3.bow.shockBolt.energyCost;
    if (arrowType === 'vine_barb') return GameConfig.v3.bow.vineBarb.energyCost;
    return GameConfig.v3.bow.whiteRoot.energyCost;
}

export class PlayerStateMachine {
    public state: PlayerV3State = 'idle';
    public activeArrowType: ArrowType = 'white_root';

    public hp: number = GameConfig.v3.player.maxHealth;
    public maxHp: number = GameConfig.v3.player.maxHealth;
    public threadEnergy: number = 40; // Ready to try Shock-Bolt or Vine-Barb right out of Hollow Haven!
    public maxThreadEnergy: number = GameConfig.v3.player.maxThreadEnergy;

    public spoolCharges: number = GameConfig.v3.healSpool.maxCharges;
    public maxSpoolCharges: number = GameConfig.v3.healSpool.maxCharges;

    public dashCharges: number = GameConfig.v3.player.maxDashCharges;
    public maxDashCharges: number = GameConfig.v3.player.maxDashCharges;
    private dashRechargeTimerMs = 0;
    private dashCooldownUntilMs = 0;

    private velX = 0;
    private velY = 0;
    private stateElapsedMs = 0;

    private facingX = 0;
    private facingY = 1;
    private actionDirX = 0;
    private actionDirY = 1;

    private bowChargeMs = 0;
    private invulnerableUntilMs = 0;
    private dashIframesUntilMs = 0;
    private perfectDashAwardedForCurrentDash = false;
    private sparkyCooldownRemainingMs = 0;
    public bowDamageMultiplier = 1;
    public postureDamageMultiplier = 1;
    public hasConductorResonator = false;
    public rollSpeedMul = 1;
    public rollSpeedBuffDurationMs = 0;
    private rollSpeedBuffRemainingMs = 0;
    public perfectRollBonusEnergy = 0;
    public sparkyCooldownMs: number = GameConfig.v3.sparky.arcPulseCooldownMs;

    private readonly buffer = new InputBuffer<BufferedAction>(GameConfig.v3.player.inputBufferMs);

    public applyMetaStats(stats: {
        maxHp: number;
        maxSpoolCharges: number;
        maxDashCharges: number;
        bowDamageMultiplier: number;
        postureDamageMul?: number;
        hasConductorResonator?: boolean;
        rollMoveSpeedMul?: number;
        rollMoveSpeedDurationMs?: number;
        perfectRollBonusEnergy?: number;
        sparkyCooldownMs: number;
    }): void {
        const hpGain = Math.max(0, stats.maxHp - this.maxHp);
        const spoolGain = Math.max(0, stats.maxSpoolCharges - this.maxSpoolCharges);
        const dashGain = Math.max(0, stats.maxDashCharges - this.maxDashCharges);

        this.maxHp = stats.maxHp;
        this.hp = Math.min(this.maxHp, this.hp + hpGain);
        this.maxSpoolCharges = stats.maxSpoolCharges;
        this.spoolCharges = Math.min(this.maxSpoolCharges, this.spoolCharges + spoolGain);
        this.maxDashCharges = stats.maxDashCharges;
        this.dashCharges = Math.min(this.maxDashCharges, this.dashCharges + dashGain);
        this.bowDamageMultiplier = stats.bowDamageMultiplier;
        this.postureDamageMultiplier = stats.postureDamageMul ?? 1;
        this.hasConductorResonator = Boolean(stats.hasConductorResonator);
        this.rollSpeedMul = stats.rollMoveSpeedMul ?? 1;
        this.rollSpeedBuffDurationMs = stats.rollMoveSpeedDurationMs ?? 0;
        this.perfectRollBonusEnergy = stats.perfectRollBonusEnergy ?? 0;
        if (this.rollSpeedBuffDurationMs <= 0) {
            this.rollSpeedBuffRemainingMs = 0;
        }
        this.sparkyCooldownMs = stats.sparkyCooldownMs;
        this.sparkyCooldownRemainingMs = Math.min(this.sparkyCooldownRemainingMs, this.sparkyCooldownMs);
    }

    public getEffectiveMoveSpeed(): number {
        return GameConfig.v3.player.moveSpeed * (this.rollSpeedBuffRemainingMs > 0 ? this.rollSpeedMul : 1);
    }

    public getRollSpeedBuffRemainingMs(): number {
        return Math.max(0, this.rollSpeedBuffRemainingMs);
    }

    public getSparkyCooldownRemainingMs(): number {
        return Math.max(0, this.sparkyCooldownRemainingMs);
    }

    public getSparkyCooldown01(): number {
        const total = this.sparkyCooldownMs;
        if (total <= 0) return 0;
        return Math.max(0, Math.min(1, this.sparkyCooldownRemainingMs / total));
    }

    public isInvulnerable(nowMs: number): boolean {
        return nowMs < this.invulnerableUntilMs;
    }

    public isInDashIframes(nowMs: number): boolean {
        return nowMs < this.dashIframesUntilMs;
    }

    public gainThreadEnergy(amount: number): void {
        if (amount <= 0) return;
        this.threadEnergy = Math.min(this.maxThreadEnergy, this.threadEnergy + amount);
    }

    public heal(amount: number): number {
        if (amount <= 0 || this.state === 'dead') return 0;
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + amount);
        return this.hp - before;
    }

    public cycleArrow(delta: -1 | 1): ArrowType {
        const idx = ARROW_TYPES.indexOf(this.activeArrowType);
        const nextIdx = (idx + delta + ARROW_TYPES.length) % ARROW_TYPES.length;
        this.activeArrowType = ARROW_TYPES[nextIdx];
        return this.activeArrowType;
    }

    public selectArrow(index: 0 | 1 | 2): ArrowType {
        this.activeArrowType = ARROW_TYPES[index] ?? 'white_root';
        return this.activeArrowType;
    }

    public restAtShrine(): void {
        this.hp = this.maxHp;
        this.spoolCharges = this.maxSpoolCharges;
        this.dashCharges = this.maxDashCharges;
        this.dashRechargeTimerMs = 0;
        this.threadEnergy = Math.max(this.threadEnergy, Math.floor(this.maxThreadEnergy * 0.5));
        this.sparkyCooldownRemainingMs = 0;
        this.rollSpeedBuffRemainingMs = 0;
        this.velX = 0;
        this.velY = 0;
        if (this.state === 'dead' || this.state === 'hurt') {
            this.state = 'idle';
            this.stateElapsedMs = 0;
        }
        this.buffer.clear();
    }

    public respawn(): void {
        this.hp = this.maxHp;
        this.spoolCharges = this.maxSpoolCharges;
        this.dashCharges = this.maxDashCharges;
        this.dashRechargeTimerMs = 0;
        this.threadEnergy = Math.max(40, this.threadEnergy);
        this.sparkyCooldownRemainingMs = 0;
        this.rollSpeedBuffRemainingMs = 0;
        this.state = 'idle';
        this.stateElapsedMs = 0;
        this.bowChargeMs = 0;
        this.velX = 0;
        this.velY = 0;
        this.invulnerableUntilMs = 0;
        this.dashIframesUntilMs = 0;
        this.perfectDashAwardedForCurrentDash = false;
        this.buffer.clear();
    }

    public isSparkyReady(): boolean {
        return this.sparkyCooldownRemainingMs <= 0 && this.state !== 'dead';
    }

    public consumeSparkyAutoPulse(): boolean {
        if (!this.isSparkyReady()) return false;
        this.sparkyCooldownRemainingMs = this.sparkyCooldownMs;
        return true;
    }

    public takeDamage(amount: number, nowMs: number): {
        applied: boolean;
        died: boolean;
        damage: number;
        perfectDash: boolean;
        autoMended: boolean;
    } {
        if (amount <= 0 || this.state === 'dead') {
            return { applied: false, died: false, damage: 0, perfectDash: false, autoMended: false };
        }

        if (this.isInvulnerable(nowMs)) {
            let perfectDash = false;
            if (this.isInDashIframes(nowMs) && !this.perfectDashAwardedForCurrentDash) {
                this.perfectDashAwardedForCurrentDash = true;
                this.gainThreadEnergy(GameConfig.v3.player.perfectDashEnergyBonus + this.perfectRollBonusEnergy);
                perfectDash = true;
            }
            return { applied: false, died: false, damage: 0, perfectDash, autoMended: false };
        }

        const dmg = Math.max(1, Math.round(amount));
        this.hp = Math.max(0, this.hp - dmg);
        this.bowChargeMs = 0;
        this.stateElapsedMs = 0;
        this.velX = 0;
        this.velY = 0;

        // Auto-Mend safety stitch: if lethal hit hits while Mending Spool charges remain, weave automatically!
        if (this.hp <= 0 && this.spoolCharges > 0) {
            this.spoolCharges--;
            this.hp = Math.min(this.maxHp, GameConfig.v3.healSpool.healAmount);
            this.state = 'hurt';
            this.invulnerableUntilMs = nowMs + 900;
            return { applied: true, died: false, damage: dmg, perfectDash: false, autoMended: true };
        }

        if (this.hp <= 0) {
            this.state = 'dead';
            this.buffer.clear();
            return { applied: true, died: true, damage: dmg, perfectDash: false, autoMended: false };
        }

        this.state = 'hurt';
        this.invulnerableUntilMs = nowMs + GameConfig.v3.player.hurtIframesMs;
        return { applied: true, died: false, damage: dmg, perfectDash: false, autoMended: false };
    }

    private normalizeDir(x: number, y: number, fallbackX: number, fallbackY: number): { x: number; y: number } {
        const len = Math.hypot(x, y);
        if (len > 0.001) {
            return { x: x / len, y: y / len };
        }
        const fLen = Math.hypot(fallbackX, fallbackY);
        if (fLen > 0.001) {
            return { x: fallbackX / fLen, y: fallbackY / fLen };
        }
        return { x: 0, y: 1 };
    }

    private canDash(nowMs: number): boolean {
        return this.dashCharges > 0 && nowMs >= this.dashCooldownUntilMs;
    }

    private canStartHeal(): boolean {
        return this.spoolCharges > 0 && this.hp < this.maxHp;
    }

    private startDash(
        moveX: number,
        moveY: number,
        aimX: number,
        aimY: number,
        nowMs: number,
        rollDirX?: number,
        rollDirY?: number
    ): void {
        const hasExplicitRoll =
            typeof rollDirX === 'number' &&
            typeof rollDirY === 'number' &&
            Math.hypot(rollDirX, rollDirY) > 0.1;

        const dir = hasExplicitRoll
            ? this.normalizeDir(rollDirX!, rollDirY!, this.facingX, this.facingY)
            : Math.hypot(moveX, moveY) > 0.1
                ? this.normalizeDir(moveX, moveY, this.facingX, this.facingY)
                : this.normalizeDir(aimX, aimY, this.facingX, this.facingY);

        this.state = 'dash';
        this.stateElapsedMs = 0;
        this.bowChargeMs = 0;
        this.actionDirX = dir.x;
        this.actionDirY = dir.y;
        this.facingX = dir.x;
        this.facingY = dir.y;
        const launchSpd = GameConfig.v3.player.dashSpeed * getRollSpeedMultiplier(0);
        this.velX = dir.x * launchSpd;
        this.velY = dir.y * launchSpd;
        this.dashCharges = Math.max(0, this.dashCharges - 1);
        this.dashCooldownUntilMs = nowMs + GameConfig.v3.player.dashCooldownMs;
        this.dashIframesUntilMs = nowMs + GameConfig.v3.player.dashIframesMs;
        this.invulnerableUntilMs = Math.max(this.invulnerableUntilMs, this.dashIframesUntilMs);
        this.perfectDashAwardedForCurrentDash = false;
    }

    private buildArrowShot(aimX: number, aimY: number, chargeMs: number): EmittedBowShot {
        const aimDir = this.normalizeDir(aimX, aimY, this.facingX, this.facingY);
        const charge01 = Math.max(0, Math.min(1, chargeMs / GameConfig.v3.bow.chargeFullMs));
        const isFullDraw = chargeMs >= GameConfig.v3.bow.chargeFullMs;

        const requestedType = this.activeArrowType;
        const cost = getArrowEnergyCost(requestedType);
        const canAfford = this.threadEnergy >= cost;
        const firedType: ArrowType = canAfford ? requestedType : 'white_root';
        const fellBackToWhiteRoot = !canAfford && requestedType !== 'white_root';

        if (canAfford && cost > 0) {
            this.threadEnergy = Math.max(0, this.threadEnergy - cost);
        }

        const postureMul = isFullDraw ? this.postureDamageMultiplier : 1;

        if (firedType === 'shock_bolt') {
            const cfg = GameConfig.v3.bow.shockBolt;
            return {
                arrowType: 'shock_bolt',
                requestedType,
                fellBackToWhiteRoot: false,
                charged: isFullDraw,
                charge01,
                damage: Math.round((isFullDraw ? cfg.fullDamage : cfg.snapDamage) * this.bowDamageMultiplier),
                speed: cfg.speed,
                knockback: cfg.knockback,
                postureDamage: Math.round(cfg.postureDamage * postureMul),
                pierceCount: 0,
                dirX: aimDir.x,
                dirY: aimDir.y
            };
        }

        if (firedType === 'vine_barb') {
            const cfg = GameConfig.v3.bow.vineBarb;
            return {
                arrowType: 'vine_barb',
                requestedType,
                fellBackToWhiteRoot: false,
                charged: isFullDraw,
                charge01,
                damage: Math.round((isFullDraw ? cfg.fullDamage : cfg.snapDamage) * this.bowDamageMultiplier),
                speed: cfg.speed,
                knockback: cfg.knockback,
                postureDamage: Math.round(cfg.postureDamage * postureMul),
                pierceCount: 0,
                dirX: aimDir.x,
                dirY: aimDir.y
            };
        }

        // White-Root (infinite primary bow arrow)
        const wr = GameConfig.v3.bow.whiteRoot;
        const snapT = chargeMs <= GameConfig.v3.bow.snapThresholdMs ? 0 : charge01;
        const baseDmg = isFullDraw
            ? wr.fullDamage
            : Math.round(wr.snapDamage + (wr.fullDamage - wr.snapDamage) * snapT * 0.55);
        const dmg = Math.round(baseDmg * this.bowDamageMultiplier);

        return {
            arrowType: 'white_root',
            requestedType,
            fellBackToWhiteRoot,
            charged: isFullDraw,
            charge01,
            damage: dmg,
            speed: isFullDraw ? wr.fullSpeed : wr.snapSpeed,
            knockback: isFullDraw ? wr.fullKnockback : wr.snapKnockback,
            postureDamage: Math.round((isFullDraw ? wr.fullPosture : wr.snapPosture) * postureMul),
            pierceCount: isFullDraw ? wr.fullPierceCount : 0,
            dirX: aimDir.x,
            dirY: aimDir.y
        };
    }

    public step(input: PlayerStepInput): PlayerStepOutput {
        const { deltaMs, nowMs } = input;
        const output: PlayerStepOutput = {
            state: this.state,
            velocityX: this.velX,
            velocityY: this.velY,
            speedRatio01: 0,
            facingX: this.facingX,
            facingY: this.facingY,
            activeArrowType: this.activeArrowType,
            switchedArrow: false,
            bowCharge01: 0,
            bowReleaseProgress01: 0,
            dashProgress01: 0,
            healProgress01: 0,
            emittedArrow: null,
            startedDash: false,
            startedBowDraw: false,
            completedHeal: false,
            triggeredSparkyPulse: false
        };

        // Recharge stamina pips, Sparky cooldown, & smooth Thread Energy regen (+8/s)
        if (this.dashCharges < this.maxDashCharges) {
            this.dashRechargeTimerMs += deltaMs;
            while (this.dashRechargeTimerMs >= GameConfig.v3.player.dashRechargeMs && this.dashCharges < this.maxDashCharges) {
                this.dashRechargeTimerMs -= GameConfig.v3.player.dashRechargeMs;
                this.dashCharges++;
            }
        } else {
            this.dashRechargeTimerMs = 0;
        }

        if (this.sparkyCooldownRemainingMs > 0) {
            this.sparkyCooldownRemainingMs = Math.max(0, this.sparkyCooldownRemainingMs - deltaMs);
        }
        if (this.state !== 'dash' && this.rollSpeedBuffRemainingMs > 0) {
            this.rollSpeedBuffRemainingMs = Math.max(0, this.rollSpeedBuffRemainingMs - deltaMs);
        }

        if (this.state === 'dead') {
            this.velX = 0;
            this.velY = 0;
            output.velocityX = 0;
            output.velocityY = 0;
            return output;
        }

        // Smooth passive Thread Energy regeneration (+8/s)
        this.gainThreadEnergy((GameConfig.v3.player.threadEnergyRegenPerSec * deltaMs) / 1000);

        // Arrow Type switching works seamlessly at any time (even mid-draw!)
        const prevArrow = this.activeArrowType;
        if (input.selectArrowIndex !== undefined && input.selectArrowIndex !== null) {
            this.selectArrow(input.selectArrowIndex);
        } else if (input.cycleArrowDelta) {
            this.cycleArrow(input.cycleArrowDelta);
        }
        if (this.activeArrowType !== prevArrow) {
            output.switchedArrow = true;
            output.activeArrowType = this.activeArrowType;
        }

        // Queue buffered inputs (120ms TTL)
        if (input.dashPressed) this.buffer.queue('dash', nowMs);
        if (input.healPressed) this.buffer.queue('heal', nowMs);
        if (input.sparkyPressed) this.buffer.queue('sparkySkill', nowMs);
        this.buffer.prune(nowMs);

        // Sparky Arc-Pulse triggers independently of Weaver's body state
        if (this.sparkyCooldownRemainingMs <= 0 && this.buffer.consume('sparkySkill', nowMs)) {
            this.sparkyCooldownRemainingMs = this.sparkyCooldownMs;
            output.triggeredSparkyPulse = true;
        }

        const moveLen = Math.hypot(input.moveX, input.moveY);
        const normMoveX = moveLen > 0.01 ? input.moveX / Math.max(1, moveLen) : 0;
        const normMoveY = moveLen > 0.01 ? input.moveY / Math.max(1, moveLen) : 0;

        this.stateElapsedMs += deltaMs;

        // ─── Hurt ─────────────────────────────────────────────────────────
        if (this.state === 'hurt') {
            if (this.stateElapsedMs >= GameConfig.v3.player.hurtDurationMs) {
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
            } else {
                const dec = stepSmoothVelocity(this.velX, this.velY, 0, 0, deltaMs);
                this.velX = dec.vx;
                this.velY = dec.vy;
                return this.finalizeOutput(output);
            }
        }

        // ─── Acrobatic Roll (260ms, 8-frame curved momentum + seamless liquid exit blend into WASD/stick!) ───
        if (this.state === 'dash') {
            const dur = GameConfig.v3.player.dashDurationMs;
            if (this.stateElapsedMs >= dur) {
                this.rollSpeedBuffRemainingMs = this.rollSpeedBuffDurationMs;
                const postRollSpeed = this.getEffectiveMoveSpeed();
                // Liquid transition directly into current WASD/stick vector (no stop hitch!)
                if (moveLen > 0.05) {
                    this.facingX = normMoveX;
                    this.facingY = normMoveY;
                    this.velX = normMoveX * postRollSpeed;
                    this.velY = normMoveY * postRollSpeed;
                    this.state = 'move';
                } else {
                    this.velX = this.actionDirX * postRollSpeed * 0.35;
                    this.velY = this.actionDirY * postRollSpeed * 0.35;
                    this.state = 'idle';
                }
                this.stateElapsedMs = 0;
            } else {
                const progress = Math.min(1, this.stateElapsedMs / dur);
                const rollSpd = GameConfig.v3.player.dashSpeed * getRollSpeedMultiplier(progress);
                let vx = this.actionDirX * rollSpd;
                let vy = this.actionDirY * rollSpd;

                // Frame 5 (final 1/6): smoothly steer out of roll vector into active WASD/stick direction!
                const exitStart = 5 / 6;
                if (progress >= exitStart && moveLen > 0.05) {
                    const exitT = Math.min(1, (progress - exitStart) / (1 - exitStart));
                    const exitSpeed = GameConfig.v3.player.moveSpeed * (this.rollSpeedBuffDurationMs > 0 ? this.rollSpeedMul : 1);
                    const targetVx = normMoveX * exitSpeed;
                    const targetVy = normMoveY * exitSpeed;
                    vx = vx + (targetVx - vx) * exitT;
                    vy = vy + (targetVy - vy) * exitT;
                }

                this.velX = vx;
                this.velY = vy;
                output.dashProgress01 = progress;
                return this.finalizeOutput(output);
            }
        }

        // ─── Bow Charge (Primary Slingshot / Right-Hand Action) ───────────
        if (this.state === 'bow_charge') {
            if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs, input.rollDirX, input.rollDirY);
                output.startedDash = true;
                output.dashProgress01 = 0;
                return this.finalizeOutput(output);
            }

            // Sliding pointer back inside 16px deadzone cancels draw cleanly without firing!
            if (input.bowCancelled) {
                this.bowChargeMs = 0;
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
                return this.finalizeOutput(output);
            }

            const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
            this.facingX = aimDir.x;
            this.facingY = aimDir.y;

            if (input.bowHeld) {
                const pullMs = Math.max(0, Math.min(1, input.bowPull01 ?? 0)) * GameConfig.v3.bow.chargeFullMs;
                this.bowChargeMs = Math.min(GameConfig.v3.bow.chargeFullMs, Math.max(this.bowChargeMs + deltaMs, pullMs));
                const maxSpd = this.getEffectiveMoveSpeed() * GameConfig.v3.player.bowChargeMoveMul;
                const nextVel = stepSmoothVelocity(this.velX, this.velY, normMoveX * maxSpd, normMoveY * maxSpd, deltaMs);
                this.velX = nextVel.vx;
                this.velY = nextVel.vy;
                output.bowCharge01 = Math.min(1, this.bowChargeMs / GameConfig.v3.bow.chargeFullMs);
                return this.finalizeOutput(output);
            } else {
                const effectiveChargeMs = Math.max(
                    this.bowChargeMs,
                    Math.max(0, Math.min(1, input.bowPull01 ?? 0)) * GameConfig.v3.bow.chargeFullMs
                );
                output.emittedArrow = this.buildArrowShot(aimDir.x, aimDir.y, effectiveChargeMs);
                this.bowChargeMs = 0;
                this.state = 'bow_release';
                this.stateElapsedMs = 0;
                output.bowReleaseProgress01 = 0;
                return this.finalizeOutput(output);
            }
        }

        // ─── Bow Release Recoil (180ms crisp 2-stage follow-through, dash-cancelable) ───
        if (this.state === 'bow_release') {
            if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs, input.rollDirX, input.rollDirY);
                output.startedDash = true;
                output.dashProgress01 = 0;
                return this.finalizeOutput(output);
            }

            const recDur = GameConfig.v3.bow.releaseRecoveryMs;
            // Allow fluid re-draw after 65% of follow-through!
            if (input.bowHeld && this.stateElapsedMs >= recDur * 0.65) {
                const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
                this.facingX = aimDir.x;
                this.facingY = aimDir.y;
                this.state = 'bow_charge';
                this.stateElapsedMs = 0;
                this.bowChargeMs = deltaMs;
                output.startedBowDraw = true;
                output.bowCharge01 = Math.min(1, this.bowChargeMs / GameConfig.v3.bow.chargeFullMs);
                return this.finalizeOutput(output);
            }

            if (this.stateElapsedMs >= recDur) {
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
            } else {
                const maxSpd = this.getEffectiveMoveSpeed() * 0.58;
                const nextVel = stepSmoothVelocity(this.velX, this.velY, normMoveX * maxSpd, normMoveY * maxSpd, deltaMs);
                this.velX = nextVel.vx;
                this.velY = nextVel.vy;
                output.bowReleaseProgress01 = Math.min(1, this.stateElapsedMs / recDur);
                return this.finalizeOutput(output);
            }
        }

        // ─── Mending Spool Heal Weave (dash-cancelable) ───────────────────
        if (this.state === 'heal_spool') {
            if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs, input.rollDirX, input.rollDirY);
                output.startedDash = true;
                output.dashProgress01 = 0;
                return this.finalizeOutput(output);
            }

            if (this.stateElapsedMs >= GameConfig.v3.healSpool.castDurationMs) {
                this.spoolCharges = Math.max(0, this.spoolCharges - 1);
                this.heal(GameConfig.v3.healSpool.healAmount);
                if (this.hasConductorResonator) {
                    this.invulnerableUntilMs = Math.max(
                        this.invulnerableUntilMs,
                        nowMs + GameConfig.v3.relics.conductorResonatorWardMs
                    );
                }
                output.completedHeal = true;
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
            } else {
                const maxSpd = this.getEffectiveMoveSpeed() * GameConfig.v3.player.healMoveMul;
                const nextVel = stepSmoothVelocity(this.velX, this.velY, normMoveX * maxSpd, normMoveY * maxSpd, deltaMs);
                this.velX = nextVel.vx;
                this.velY = nextVel.vy;
                output.healProgress01 = Math.min(1, this.stateElapsedMs / GameConfig.v3.healSpool.castDurationMs);
                return this.finalizeOutput(output);
            }
        }

        // ─── Neutral State (idle / move) ──────────────────────────────────
        if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
            this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs, input.rollDirX, input.rollDirY);
            output.startedDash = true;
            output.dashProgress01 = 0;
            return this.finalizeOutput(output);
        }

        if (input.bowHeld && !input.bowCancelled) {
            const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
            this.facingX = aimDir.x;
            this.facingY = aimDir.y;
            this.state = 'bow_charge';
            this.stateElapsedMs = 0;
            const pullMs = Math.max(0, Math.min(1, input.bowPull01 ?? 0)) * GameConfig.v3.bow.chargeFullMs;
            this.bowChargeMs = Math.min(GameConfig.v3.bow.chargeFullMs, Math.max(deltaMs, pullMs));
            const maxSpd = GameConfig.v3.player.moveSpeed * GameConfig.v3.player.bowChargeMoveMul;
            const nextVel = stepSmoothVelocity(this.velX, this.velY, normMoveX * maxSpd, normMoveY * maxSpd, deltaMs);
            this.velX = nextVel.vx;
            this.velY = nextVel.vy;
            output.startedBowDraw = true;
            output.bowCharge01 = Math.min(1, this.bowChargeMs / GameConfig.v3.bow.chargeFullMs);
            return this.finalizeOutput(output);
        }

        if (input.bowReleased && !input.bowCancelled) {
            const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
            this.facingX = aimDir.x;
            this.facingY = aimDir.y;
            const pullMs = Math.max(0, Math.min(1, input.bowPull01 ?? 0)) * GameConfig.v3.bow.chargeFullMs;
            output.emittedArrow = this.buildArrowShot(aimDir.x, aimDir.y, pullMs);
            this.state = 'bow_release';
            this.stateElapsedMs = 0;
            output.bowReleaseProgress01 = 0;
            return this.finalizeOutput(output);
        }

        if (this.canStartHeal() && this.buffer.consume('heal', nowMs)) {
            this.state = 'heal_spool';
            this.stateElapsedMs = 0;
            output.healProgress01 = 0;
            return this.finalizeOutput(output);
        }

        // Buttery accel/decel walking!
        const effectiveMoveSpeed = this.getEffectiveMoveSpeed();
        const targetVx = normMoveX * effectiveMoveSpeed;
        const targetVy = normMoveY * effectiveMoveSpeed;
        const nextVel = stepSmoothVelocity(this.velX, this.velY, targetVx, targetVy, deltaMs);
        this.velX = nextVel.vx;
        this.velY = nextVel.vy;

        const curSpeed = Math.hypot(this.velX, this.velY);
        if (moveLen > 0.05) {
            this.facingX = normMoveX;
            this.facingY = normMoveY;
            this.state = 'move';
        } else if (curSpeed > 12) {
            // Brief silky coast-down frame before settling cleanly into idle
            this.state = 'move';
        } else {
            this.state = 'idle';
        }

        return this.finalizeOutput(output);
    }

    private finalizeOutput(output: PlayerStepOutput): PlayerStepOutput {
        output.state = this.state;
        output.velocityX = this.velX;
        output.velocityY = this.velY;
        output.speedRatio01 = Math.min(1, Math.hypot(this.velX, this.velY) / Math.max(1, GameConfig.v3.player.moveSpeed));
        output.facingX = this.facingX;
        output.facingY = this.facingY;
        output.activeArrowType = this.activeArrowType;
        return output;
    }
}
