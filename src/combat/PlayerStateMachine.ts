import { GameConfig } from '../config/GameConfig';
import { BufferedAction, InputBuffer } from '../core/InputBuffer';

export type PlayerV3State =
    | 'idle'
    | 'move'
    | 'melee_1'
    | 'melee_2'
    | 'melee_3'
    | 'bow_charge'
    | 'bow_release'
    | 'dash'
    | 'heal_spool'
    | 'hurt'
    | 'dead';

export type MeleePhase = 'none' | 'windup' | 'active' | 'recovery';

export interface PlayerStepInput {
    moveX: number;
    moveY: number;
    aimX: number;
    aimY: number;
    meleePressed: boolean;
    bowHeld: boolean;
    bowReleased: boolean;
    dashPressed: boolean;
    healPressed: boolean;
    sparkyPressed: boolean;
    deltaMs: number;
    nowMs: number;
}

export interface EmittedMeleeSwing {
    comboStep: 1 | 2 | 3;
    damage: number;
    energyGain: number;
    rangePx: number;
    arcDeg: number;
    knockback: number;
    postureDamage: number;
    hitStopMs: number;
    dirX: number;
    dirY: number;
}

export interface EmittedBowShot {
    charged: boolean;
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
    meleePhase: MeleePhase;
    velocityX: number;
    velocityY: number;
    facingX: number;
    facingY: number;
    bowCharge01: number;
    healProgress01: number;
    emittedSlash: EmittedMeleeSwing | null;
    emittedArrow: EmittedBowShot | null;
    startedDash: boolean;
    startedMeleeStep: 1 | 2 | 3 | null;
    completedHeal: boolean;
    triggeredSparkyPulse: boolean;
}

export class PlayerStateMachine {
    public state: PlayerV3State = 'idle';
    public meleePhase: MeleePhase = 'none';

    public hp: number = GameConfig.v3.player.maxHealth;
    public maxHp: number = GameConfig.v3.player.maxHealth;
    public threadEnergy: number = 25; // Start with enough energy to test a charged White-Root shot!
    public maxThreadEnergy: number = GameConfig.v3.player.maxThreadEnergy;

    public spoolCharges: number = GameConfig.v3.healSpool.maxCharges;
    public maxSpoolCharges: number = GameConfig.v3.healSpool.maxCharges;

    public dashCharges: number = GameConfig.v3.player.maxDashCharges;
    public maxDashCharges: number = GameConfig.v3.player.maxDashCharges;
    private dashRechargeTimerMs = 0;
    private dashCooldownUntilMs = 0;

    private stateElapsedMs = 0;
    private meleeSlashEmitted = false;
    private lastComboStep: 0 | 1 | 2 | 3 = 0;
    private comboWindowUntilMs = 0;

    private facingX = 0;
    private facingY = 1;
    private actionDirX = 0;
    private actionDirY = 1;

    private bowChargeMs = 0;
    private invulnerableUntilMs = 0;
    private sparkyCooldownRemainingMs = 0;

    private readonly buffer = new InputBuffer<BufferedAction>(GameConfig.v3.player.inputBufferMs);

    public getSparkyCooldownRemainingMs(): number {
        return Math.max(0, this.sparkyCooldownRemainingMs);
    }

    public getSparkyCooldown01(): number {
        const total = GameConfig.v3.sparky.arcPulseCooldownMs;
        if (total <= 0) return 0;
        return Math.max(0, Math.min(1, this.sparkyCooldownRemainingMs / total));
    }

    public isInvulnerable(nowMs: number): boolean {
        return nowMs < this.invulnerableUntilMs;
    }

    public isMeleeState(s: PlayerV3State = this.state): boolean {
        return s === 'melee_1' || s === 'melee_2' || s === 'melee_3';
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

    public restAtShrine(): void {
        this.hp = this.maxHp;
        this.spoolCharges = this.maxSpoolCharges;
        this.dashCharges = this.maxDashCharges;
        this.dashRechargeTimerMs = 0;
        this.threadEnergy = Math.max(this.threadEnergy, Math.floor(this.maxThreadEnergy * 0.5));
        this.sparkyCooldownRemainingMs = 0;
        if (this.state === 'dead' || this.state === 'hurt') {
            this.state = 'idle';
            this.meleePhase = 'none';
            this.stateElapsedMs = 0;
        }
        this.buffer.clear();
    }

    public respawn(): void {
        this.hp = this.maxHp;
        this.spoolCharges = this.maxSpoolCharges;
        this.dashCharges = this.maxDashCharges;
        this.dashRechargeTimerMs = 0;
        this.threadEnergy = Math.max(25, this.threadEnergy);
        this.sparkyCooldownRemainingMs = 0;
        this.state = 'idle';
        this.meleePhase = 'none';
        this.stateElapsedMs = 0;
        this.bowChargeMs = 0;
        this.invulnerableUntilMs = 0;
        this.buffer.clear();
    }

    public takeDamage(amount: number, nowMs: number): { applied: boolean; died: boolean; damage: number } {
        if (amount <= 0 || this.state === 'dead' || this.isInvulnerable(nowMs)) {
            return { applied: false, died: false, damage: 0 };
        }

        const dmg = Math.max(1, Math.round(amount));
        this.hp = Math.max(0, this.hp - dmg);
        this.bowChargeMs = 0;
        this.meleePhase = 'none';
        this.stateElapsedMs = 0;

        if (this.hp <= 0) {
            this.state = 'dead';
            this.buffer.clear();
            return { applied: true, died: true, damage: dmg };
        }

        this.state = 'hurt';
        this.invulnerableUntilMs = nowMs + GameConfig.v3.player.hurtIframesMs;
        return { applied: true, died: false, damage: dmg };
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

    private getMeleeSpec(step: 1 | 2 | 3) {
        if (step === 1) return GameConfig.v3.melee.hit1;
        if (step === 2) return GameConfig.v3.melee.hit2;
        return GameConfig.v3.melee.hit3;
    }

    private canDash(nowMs: number): boolean {
        return this.dashCharges > 0 && nowMs >= this.dashCooldownUntilMs;
    }

    private canStartHeal(): boolean {
        return this.spoolCharges > 0 && this.hp < this.maxHp;
    }

    private startDash(moveX: number, moveY: number, aimX: number, aimY: number, nowMs: number): void {
        const moveLen = Math.hypot(moveX, moveY);
        const dir = moveLen > 0.1
            ? this.normalizeDir(moveX, moveY, this.facingX, this.facingY)
            : this.normalizeDir(aimX, aimY, this.facingX, this.facingY);

        this.state = 'dash';
        this.meleePhase = 'none';
        this.stateElapsedMs = 0;
        this.bowChargeMs = 0;
        this.actionDirX = dir.x;
        this.actionDirY = dir.y;
        this.facingX = dir.x;
        this.facingY = dir.y;
        this.dashCharges = Math.max(0, this.dashCharges - 1);
        this.dashCooldownUntilMs = nowMs + GameConfig.v3.player.dashCooldownMs;
        this.invulnerableUntilMs = Math.max(this.invulnerableUntilMs, nowMs + GameConfig.v3.player.dashIframesMs);
    }

    private startMelee(step: 1 | 2 | 3, aimX: number, aimY: number): void {
        const dir = this.normalizeDir(aimX, aimY, this.facingX, this.facingY);
        this.state = step === 1 ? 'melee_1' : step === 2 ? 'melee_2' : 'melee_3';
        this.meleePhase = 'windup';
        this.stateElapsedMs = 0;
        this.meleeSlashEmitted = false;
        this.lastComboStep = step;
        this.actionDirX = dir.x;
        this.actionDirY = dir.y;
        this.facingX = dir.x;
        this.facingY = dir.y;
        this.bowChargeMs = 0;
    }

    private nextComboStep(nowMs: number): 1 | 2 | 3 {
        if (nowMs <= this.comboWindowUntilMs) {
            if (this.lastComboStep === 1) return 2;
            if (this.lastComboStep === 2) return 3;
        }
        return 1;
    }

    public step(input: PlayerStepInput): PlayerStepOutput {
        const { deltaMs, nowMs } = input;
        const output: PlayerStepOutput = {
            state: this.state,
            meleePhase: this.meleePhase,
            velocityX: 0,
            velocityY: 0,
            facingX: this.facingX,
            facingY: this.facingY,
            bowCharge01: 0,
            healProgress01: 0,
            emittedSlash: null,
            emittedArrow: null,
            startedDash: false,
            startedMeleeStep: null,
            completedHeal: false,
            triggeredSparkyPulse: false
        };

        // Recharge stamina pips & Sparky cooldown even while moving/fighting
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

        if (this.state === 'dead') {
            return output;
        }

        // Queue buffered inputs (120ms TTL)
        if (input.meleePressed) this.buffer.queue('melee', nowMs);
        if (input.dashPressed) this.buffer.queue('dash', nowMs);
        if (input.healPressed) this.buffer.queue('heal', nowMs);
        if (input.sparkyPressed) this.buffer.queue('sparkySkill', nowMs);
        this.buffer.prune(nowMs);

        // Sparky Arc-Pulse triggers independently of Weaver's body state (except dead)
        if (this.sparkyCooldownRemainingMs <= 0 && this.buffer.consume('sparkySkill', nowMs)) {
            this.sparkyCooldownRemainingMs = GameConfig.v3.sparky.arcPulseCooldownMs;
            output.triggeredSparkyPulse = true;
        }

        const moveLen = Math.hypot(input.moveX, input.moveY);
        const normMoveX = moveLen > 0.01 ? input.moveX / Math.max(1, moveLen) : 0;
        const normMoveY = moveLen > 0.01 ? input.moveY / Math.max(1, moveLen) : 0;

        // ─── State Update ─────────────────────────────────────────────────
        this.stateElapsedMs += deltaMs;

        if (this.state === 'hurt') {
            if (this.stateElapsedMs >= GameConfig.v3.player.hurtDurationMs) {
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
            } else {
                output.state = this.state;
                return output;
            }
        }

        if (this.state === 'dash') {
            if (this.stateElapsedMs >= GameConfig.v3.player.dashDurationMs) {
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
                // Fall through to immediately consume buffered follow-up (e.g., dash-strike!)
            } else {
                output.state = 'dash';
                output.velocityX = this.actionDirX * GameConfig.v3.player.dashSpeed;
                output.velocityY = this.actionDirY * GameConfig.v3.player.dashSpeed;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }
        }

        if (this.isMeleeState(this.state)) {
            const step: 1 | 2 | 3 = this.state === 'melee_1' ? 1 : this.state === 'melee_2' ? 2 : 3;
            const spec = this.getMeleeSpec(step);
            const activeEnd = spec.windupMs + spec.activeMs;
            const totalMs = activeEnd + spec.recoveryMs;

            if (this.stateElapsedMs < spec.windupMs) {
                this.meleePhase = 'windup';
                output.velocityX = this.actionDirX * spec.lungeSpeed * 0.35;
                output.velocityY = this.actionDirY * spec.lungeSpeed * 0.35;
            } else if (this.stateElapsedMs < activeEnd) {
                this.meleePhase = 'active';
                output.velocityX = this.actionDirX * spec.lungeSpeed;
                output.velocityY = this.actionDirY * spec.lungeSpeed;
                if (!this.meleeSlashEmitted) {
                    this.meleeSlashEmitted = true;
                    output.emittedSlash = {
                        comboStep: step,
                        damage: spec.damage,
                        energyGain: spec.energyGain,
                        rangePx: spec.rangePx,
                        arcDeg: spec.arcDeg,
                        knockback: spec.knockback,
                        postureDamage: spec.postureDamage,
                        hitStopMs: spec.hitStopMs,
                        dirX: this.actionDirX,
                        dirY: this.actionDirY
                    };
                }
            } else {
                this.meleePhase = 'recovery';
                // Dash-cancel out of melee recovery immediately!
                if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                    this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs);
                    output.startedDash = true;
                    output.state = 'dash';
                    output.meleePhase = 'none';
                    output.velocityX = this.actionDirX * GameConfig.v3.player.dashSpeed;
                    output.velocityY = this.actionDirY * GameConfig.v3.player.dashSpeed;
                    output.facingX = this.facingX;
                    output.facingY = this.facingY;
                    return output;
                }

                // Chain next combo hit seamlessly during late recovery (after 35% of recovery)
                const recoveryProgress = (this.stateElapsedMs - activeEnd) / Math.max(1, spec.recoveryMs);
                if (step < 3 && recoveryProgress >= 0.35 && this.buffer.consume('melee', nowMs)) {
                    const nextStep = (step + 1) as 2 | 3;
                    this.startMelee(nextStep, input.aimX, input.aimY);
                    output.startedMeleeStep = nextStep;
                    output.state = this.state;
                    output.meleePhase = this.meleePhase;
                    output.facingX = this.facingX;
                    output.facingY = this.facingY;
                    return output;
                }

                if (this.stateElapsedMs >= totalMs) {
                    this.comboWindowUntilMs = step < 3 ? nowMs + GameConfig.v3.melee.comboWindowMs : 0;
                    this.state = moveLen > 0.05 ? 'move' : 'idle';
                    this.meleePhase = 'none';
                    this.stateElapsedMs = 0;
                } else {
                    output.state = this.state;
                    output.meleePhase = this.meleePhase;
                    output.facingX = this.facingX;
                    output.facingY = this.facingY;
                    return output;
                }
            }

            if (this.isMeleeState(this.state)) {
                output.state = this.state;
                output.meleePhase = this.meleePhase;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }
        }

        if (this.state === 'bow_charge') {
            // Dash-cancel out of bow charge cleanly
            if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs);
                output.startedDash = true;
                output.state = 'dash';
                output.velocityX = this.actionDirX * GameConfig.v3.player.dashSpeed;
                output.velocityY = this.actionDirY * GameConfig.v3.player.dashSpeed;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }

            const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
            this.facingX = aimDir.x;
            this.facingY = aimDir.y;

            if (input.bowHeld) {
                this.bowChargeMs = Math.min(GameConfig.v3.bow.chargeFullMs, this.bowChargeMs + deltaMs);
                const spd = GameConfig.v3.player.moveSpeed * GameConfig.v3.player.bowChargeMoveMul;
                output.state = 'bow_charge';
                output.velocityX = normMoveX * spd;
                output.velocityY = normMoveY * spd;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                output.bowCharge01 = Math.min(1, this.bowChargeMs / GameConfig.v3.bow.chargeFullMs);
                return output;
            } else {
                // Fire arrow on release! Never fizzles: charged if full draw & >= 25 energy, else quick shot (0 energy)
                const isCharged =
                    this.bowChargeMs >= GameConfig.v3.bow.chargeFullMs &&
                    this.threadEnergy >= GameConfig.v3.bow.chargedEnergyCost;

                if (isCharged) {
                    this.threadEnergy = Math.max(0, this.threadEnergy - GameConfig.v3.bow.chargedEnergyCost);
                }

                output.emittedArrow = {
                    charged: isCharged,
                    damage: isCharged ? GameConfig.v3.bow.chargedDamage : GameConfig.v3.bow.quickDamage,
                    speed: isCharged ? GameConfig.v3.bow.chargedSpeed : GameConfig.v3.bow.quickSpeed,
                    knockback: isCharged ? GameConfig.v3.bow.chargedKnockback : GameConfig.v3.bow.quickKnockback,
                    postureDamage: isCharged ? GameConfig.v3.bow.chargedPostureDamage : GameConfig.v3.bow.quickPostureDamage,
                    pierceCount: isCharged ? GameConfig.v3.bow.chargedPierceCount : 0,
                    dirX: aimDir.x,
                    dirY: aimDir.y
                };

                this.bowChargeMs = 0;
                this.state = 'bow_release';
                this.stateElapsedMs = 0;
                output.state = 'bow_release';
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }
        }

        if (this.state === 'bow_release') {
            if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs);
                output.startedDash = true;
                output.state = 'dash';
                output.velocityX = this.actionDirX * GameConfig.v3.player.dashSpeed;
                output.velocityY = this.actionDirY * GameConfig.v3.player.dashSpeed;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }
            if (this.stateElapsedMs >= GameConfig.v3.bow.releaseRecoveryMs) {
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
            } else {
                const spd = GameConfig.v3.player.moveSpeed * 0.45;
                output.state = 'bow_release';
                output.velocityX = normMoveX * spd;
                output.velocityY = normMoveY * spd;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }
        }

        if (this.state === 'heal_spool') {
            // Dash-cancelable heal weave
            if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
                this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs);
                output.startedDash = true;
                output.state = 'dash';
                output.velocityX = this.actionDirX * GameConfig.v3.player.dashSpeed;
                output.velocityY = this.actionDirY * GameConfig.v3.player.dashSpeed;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                return output;
            }

            if (this.stateElapsedMs >= GameConfig.v3.healSpool.castDurationMs) {
                this.spoolCharges = Math.max(0, this.spoolCharges - 1);
                this.heal(GameConfig.v3.healSpool.healAmount);
                output.completedHeal = true;
                this.state = moveLen > 0.05 ? 'move' : 'idle';
                this.stateElapsedMs = 0;
            } else {
                const spd = GameConfig.v3.player.moveSpeed * GameConfig.v3.player.healMoveMul;
                output.state = 'heal_spool';
                output.velocityX = normMoveX * spd;
                output.velocityY = normMoveY * spd;
                output.facingX = this.facingX;
                output.facingY = this.facingY;
                output.healProgress01 = Math.min(1, this.stateElapsedMs / GameConfig.v3.healSpool.castDurationMs);
                return output;
            }
        }

        // ─── Neutral State (idle / move): evaluate action transitions ─────
        if (this.canDash(nowMs) && this.buffer.consume('dash', nowMs)) {
            this.startDash(input.moveX, input.moveY, input.aimX, input.aimY, nowMs);
            output.startedDash = true;
            output.state = 'dash';
            output.velocityX = this.actionDirX * GameConfig.v3.player.dashSpeed;
            output.velocityY = this.actionDirY * GameConfig.v3.player.dashSpeed;
            output.facingX = this.facingX;
            output.facingY = this.facingY;
            return output;
        }

        if (this.buffer.consume('melee', nowMs)) {
            const step = this.nextComboStep(nowMs);
            this.startMelee(step, input.aimX, input.aimY);
            output.startedMeleeStep = step;
            output.state = this.state;
            output.meleePhase = this.meleePhase;
            output.facingX = this.facingX;
            output.facingY = this.facingY;
            return output;
        }

        if (input.bowHeld) {
            const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
            this.facingX = aimDir.x;
            this.facingY = aimDir.y;
            this.state = 'bow_charge';
            this.stateElapsedMs = 0;
            this.bowChargeMs = Math.min(GameConfig.v3.bow.chargeFullMs, deltaMs);
            const spd = GameConfig.v3.player.moveSpeed * GameConfig.v3.player.bowChargeMoveMul;
            output.state = 'bow_charge';
            output.velocityX = normMoveX * spd;
            output.velocityY = normMoveY * spd;
            output.facingX = this.facingX;
            output.facingY = this.facingY;
            output.bowCharge01 = Math.min(1, this.bowChargeMs / GameConfig.v3.bow.chargeFullMs);
            return output;
        }

        if (input.bowReleased) {
            // Sub-frame tap-release quick shot never fizzles!
            const aimDir = this.normalizeDir(input.aimX, input.aimY, this.facingX, this.facingY);
            this.facingX = aimDir.x;
            this.facingY = aimDir.y;
            output.emittedArrow = {
                charged: false,
                damage: GameConfig.v3.bow.quickDamage,
                speed: GameConfig.v3.bow.quickSpeed,
                knockback: GameConfig.v3.bow.quickKnockback,
                postureDamage: GameConfig.v3.bow.quickPostureDamage,
                pierceCount: 0,
                dirX: aimDir.x,
                dirY: aimDir.y
            };
            this.state = 'bow_release';
            this.stateElapsedMs = 0;
            output.state = 'bow_release';
            output.facingX = this.facingX;
            output.facingY = this.facingY;
            return output;
        }

        if (this.canStartHeal() && this.buffer.consume('heal', nowMs)) {
            this.state = 'heal_spool';
            this.stateElapsedMs = 0;
            output.state = 'heal_spool';
            output.healProgress01 = 0;
            output.facingX = this.facingX;
            output.facingY = this.facingY;
            return output;
        }

        // Standard movement / idle
        if (moveLen > 0.05) {
            this.state = 'move';
            this.facingX = normMoveX;
            this.facingY = normMoveY;
            output.state = 'move';
            output.velocityX = normMoveX * GameConfig.v3.player.moveSpeed;
            output.velocityY = normMoveY * GameConfig.v3.player.moveSpeed;
        } else {
            this.state = 'idle';
            output.state = 'idle';
        }

        output.facingX = this.facingX;
        output.facingY = this.facingY;
        return output;
    }
}
