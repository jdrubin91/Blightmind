import { describe, it, expect } from 'vitest';
import {
    getRollSpeedMultiplier,
    PlayerStateMachine,
    PlayerStepInput,
    stepSmoothVelocity
} from '../../combat/PlayerStateMachine';
import { classifyRightDragGesture, getV3RightArcButtons } from '../V3InputController';
import { GameConfig } from '../../config/GameConfig';

function neutralInput(overrides: Partial<PlayerStepInput> = {}): PlayerStepInput {
    return {
        moveX: 0,
        moveY: 0,
        aimX: 1,
        aimY: 0,
        bowHeld: false,
        bowReleased: false,
        cycleArrowDelta: 0,
        selectArrowIndex: null,
        dashPressed: false,
        healPressed: false,
        sparkyPressed: false,
        deltaMs: 16,
        nowMs: 1000,
        ...overrides
    };
}

describe('PlayerStateMachine (V3-M1B Bow-First Combat & Smooth Movement)', () => {
    it('fires snap White-Root shot (16 dmg, 0 energy) and full-draw piercing White-Root shot (40 dmg, 450ms, pierce 2)', () => {
        const fsm = new PlayerStateMachine();
        fsm.threadEnergy = 0;
        let now = 1000;

        // Quick tap release (< 180ms) -> crisp snap shot, never fizzles!
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        expect(fsm.state).toBe('bow_charge');

        now += 60;
        const snapOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 60 }));
        expect(snapOut.emittedArrow).not.toBeNull();
        expect(snapOut.emittedArrow?.arrowType).toBe('white_root');
        expect(snapOut.emittedArrow?.charged).toBe(false);
        expect(snapOut.emittedArrow?.damage).toBe(GameConfig.v3.bow.whiteRoot.snapDamage);
        expect(snapOut.emittedArrow?.pierceCount).toBe(0);

        // Wait out 180ms release follow-through, then hold full 450ms draw!
        now += 200;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 200 }));

        now += 16;
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        now += 450;
        const chargedStep = fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 450 }));
        expect(chargedStep.bowCharge01).toBe(1);

        now += 16;
        const fullOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 16 }));
        expect(fullOut.emittedArrow?.arrowType).toBe('white_root');
        expect(fullOut.emittedArrow?.charged).toBe(true);
        expect(fullOut.emittedArrow?.damage).toBe(GameConfig.v3.bow.whiteRoot.fullDamage);
        expect(fullOut.emittedArrow?.pierceCount).toBe(GameConfig.v3.bow.whiteRoot.fullPierceCount);
        expect(fullOut.emittedArrow?.postureDamage).toBe(GameConfig.v3.bow.whiteRoot.fullPosture);
    });

    it('switches cleanly between White-Root, Shock-Bolt (20E), and Vine-Barb (15E), falling back to White-Root when low on energy', () => {
        const fsm = new PlayerStateMachine();
        fsm.threadEnergy = 35;
        let now = 2000;

        // Cycle forward -> shock_bolt
        let out = fsm.step(neutralInput({ cycleArrowDelta: 1, nowMs: now, deltaMs: 16 }));
        expect(out.switchedArrow).toBe(true);
        expect(fsm.activeArrowType).toBe('shock_bolt');

        // Fire Shock-Bolt -> spends 20 Energy (35 -> ~15.1)
        now += 16;
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        now += 60;
        const shockOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 60 }));
        expect(shockOut.emittedArrow?.arrowType).toBe('shock_bolt');
        expect(shockOut.emittedArrow?.fellBackToWhiteRoot).toBe(false);
        expect(fsm.threadEnergy).toBeLessThan(18);

        // Wait out release, select Vine-Barb directly (index 2, costs 15E)
        now += 200;
        out = fsm.step(neutralInput({ selectArrowIndex: 2, nowMs: now, deltaMs: 200 }));
        expect(fsm.activeArrowType).toBe('vine_barb');

        now += 16;
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        now += 60;
        const vineOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 60 }));
        expect(vineOut.emittedArrow?.arrowType).toBe('vine_barb');
        expect(vineOut.emittedArrow?.fellBackToWhiteRoot).toBe(false);

        // Now with ~2 Energy remaining, firing Vine-Barb falls back seamlessly to White-Root (never dead!)
        now += 200;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 200 }));
        fsm.threadEnergy = 2;
        now += 16;
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        now += 40;
        const fallbackOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 40 }));
        expect(fallbackOut.emittedArrow?.arrowType).toBe('white_root');
        expect(fallbackOut.emittedArrow?.requestedType).toBe('vine_barb');
        expect(fallbackOut.emittedArrow?.fellBackToWhiteRoot).toBe(true);
    });

    it('supports dash-cancel out of bow draw/release, Perfect i-Frame Dash (+20E), and passive Thread Energy regen (+8/s)', () => {
        const fsm = new PlayerStateMachine();
        fsm.threadEnergy = 10;
        let now = 3000;

        // Start bow_charge -> immediately dash-cancel!
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        expect(fsm.state).toBe('bow_charge');

        now += 50;
        const dashOut = fsm.step(neutralInput({ dashPressed: true, moveX: 0, moveY: -1, nowMs: now, deltaMs: 50 }));
        expect(dashOut.startedDash).toBe(true);
        expect(dashOut.state).toBe('dash');
        expect(fsm.dashCharges).toBe(1);

        // Taking a hit during dash i-frames triggers Perfect Dash (+20E, 0 dmg), awarded once per dash!
        const energyBefore = fsm.threadEnergy;
        const perfectRes = fsm.takeDamage(25, now + 60);
        expect(perfectRes.applied).toBe(false);
        expect(perfectRes.perfectDash).toBe(true);
        expect(fsm.hp).toBe(GameConfig.v3.player.maxHealth);
        expect(fsm.threadEnergy).toBeCloseTo(energyBefore + GameConfig.v3.player.perfectDashEnergyBonus, 3);

        // Second overlap in the same dash does not double-award Perfect Dash bonus
        const secondOverlap = fsm.takeDamage(25, now + 90);
        expect(secondOverlap.perfectDash).toBe(false);

        // Passive Thread Energy regen (+8/s) over 1000ms
        const beforeRegen = fsm.threadEnergy;
        now += 1000;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 1000 }));
        expect(fsm.threadEnergy).toBeCloseTo(beforeRegen + GameConfig.v3.player.threadEnergyRegenPerSec, 2);
    });

    it('channels Mending Spool (+45 HP, 450ms, dash-cancelable) and gates Sparky 5s cooldown', () => {
        const fsm = new PlayerStateMachine();
        let now = 4000;
        fsm.hp = 40;

        // Dash-cancel mid-heal preserves charge
        fsm.step(neutralInput({ healPressed: true, nowMs: now, deltaMs: 16 }));
        expect(fsm.state).toBe('heal_spool');
        now += 150;
        const canceled = fsm.step(neutralInput({ dashPressed: true, nowMs: now, deltaMs: 150 }));
        expect(canceled.state).toBe('dash');
        expect(fsm.spoolCharges).toBe(3);
        expect(fsm.hp).toBe(40);

        // Complete full 450ms weave (wait out 290ms grounded combat roll first)
        now += 310;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 310 }));
        now += 16;
        fsm.step(neutralInput({ healPressed: true, nowMs: now, deltaMs: 16 }));
        now += 460;
        const healedOut = fsm.step(neutralInput({ nowMs: now, deltaMs: 460 }));
        expect(healedOut.completedHeal).toBe(true);
        expect(fsm.hp).toBe(85);
        expect(fsm.spoolCharges).toBe(2);

        // Sparky Arc-Pulse 5s cooldown
        now += 16;
        expect(fsm.step(neutralInput({ sparkyPressed: true, nowMs: now, deltaMs: 16 })).triggeredSparkyPulse).toBe(true);
        now += 2000;
        expect(fsm.step(neutralInput({ sparkyPressed: true, nowMs: now, deltaMs: 2000 })).triggeredSparkyPulse).toBe(false);
        now += 3100;
        expect(fsm.step(neutralInput({ sparkyPressed: true, nowMs: now, deltaMs: 3100 })).triggeredSparkyPulse).toBe(true);
    });

    it('stepSmoothVelocity accelerates smoothly, decelerates crisply, and applies 1.4x turn boost when reversing', () => {
        // Accelerate from standstill over 50ms -> partial ramp, not instant snap
        const v1 = stepSmoothVelocity(0, 0, 165, 0, 50);
        expect(v1.vx).toBeGreaterThan(60);
        expect(v1.vx).toBeLessThan(165);

        // Reversing direction applies 1.4x turn boost compared to forward accel from rest
        const forwardDelta = stepSmoothVelocity(0, 0, 165, 0, 40).vx;
        const reverseDelta = Math.abs(stepSmoothVelocity(165, 0, -165, 0, 40).vx - 165);
        expect(reverseDelta).toBeCloseTo(forwardDelta * GameConfig.v3.player.turnBoostMul, 3);

        // Deceleration brings velocity cleanly to 0
        const stopped = stepSmoothVelocity(40, 0, 0, 0, 100);
        expect(stopped.vx).toBe(0);
    });

    it('V3-M1C: supports Slingshot pull-distance charge, deadzone cancel, Auto-Mend on lethal hit, and Auto-Sparky cooldown', () => {
        const fsm = new PlayerStateMachine();
        let now = 5000;

        // 1. Slingshot pull back (bowPull01 = 1) reaches full draw immediately; sliding back inside deadzone cancels without firing!
        const drawStep = fsm.step(neutralInput({ bowHeld: true, bowPull01: 1, nowMs: now, deltaMs: 16 }));
        expect(drawStep.state).toBe('bow_charge');
        expect(drawStep.bowCharge01).toBe(1);

        now += 16;
        const cancelStep = fsm.step(neutralInput({ bowHeld: false, bowCancelled: true, nowMs: now, deltaMs: 16 }));
        expect(cancelStep.emittedArrow).toBeNull();
        expect(cancelStep.state).toBe('idle');

        // 2. Lethal damage while Mending Spool charges remain triggers Auto-Mend (saves Weaver at 45 HP!)
        fsm.hp = 15;
        fsm.spoolCharges = 2;
        const autoMendRes = fsm.takeDamage(50, now + 50);
        expect(autoMendRes.applied).toBe(true);
        expect(autoMendRes.died).toBe(false);
        expect(autoMendRes.autoMended).toBe(true);
        expect(fsm.hp).toBe(GameConfig.v3.healSpool.healAmount);
        expect(fsm.spoolCharges).toBe(1);

        // Lethal damage with 0 spools remaining kills Weaver cleanly
        fsm.spoolCharges = 0;
        const lethalRes = fsm.takeDamage(999, now + 2000);
        expect(lethalRes.died).toBe(true);
        expect(lethalRes.autoMended).toBe(false);
        expect(fsm.state).toBe('dead');

        // 3. Autonomous Sparky Arc-Pulse consumes & enforces 5000ms cooldown
        fsm.respawn();
        expect(fsm.isSparkyReady()).toBe(true);
        expect(fsm.consumeSparkyAutoPulse()).toBe(true);
        expect(fsm.isSparkyReady()).toBe(false);
        expect(fsm.getSparkyCooldownRemainingMs()).toBe(GameConfig.v3.sparky.arcPulseCooldownMs);
    });

    it('V3-M1D: rolls in an independent South-East direction while running West, follows acrobatic momentum curve, and seamlessly resumes West movement', () => {
        const fsm = new PlayerStateMachine();
        let now = 6000;

        // Establish Westward run velocity (moveX = -1, moveY = 0)
        for (let i = 0; i < 10; i++) {
            now += 16;
            fsm.step(neutralInput({ moveX: -1, moveY: 0, nowMs: now, deltaMs: 16 }));
        }
        expect(fsm.state).toBe('move');

        // Trigger independent Dodge-Roll toward South-East cursor (+0.707, +0.707) while STILL holding West!
        now += 16;
        const startOut = fsm.step(
            neutralInput({
                moveX: -1,
                moveY: 0,
                dashPressed: true,
                rollDirX: Math.SQRT1_2,
                rollDirY: Math.SQRT1_2,
                nowMs: now,
                deltaMs: 16
            })
        );
        expect(startOut.startedDash).toBe(true);
        expect(startOut.state).toBe('dash');
        expect(startOut.facingX).toBeCloseTo(Math.SQRT1_2, 3);
        expect(startOut.facingY).toBeCloseTo(Math.SQRT1_2, 3);

        // Peak grounded 6-frame roll curve (f0=0.82x, f1..f3=1.18x, f4=0.72x, f5=0.55x)
        expect(getRollSpeedMultiplier(0.05)).toBe(0.82);
        expect(getRollSpeedMultiplier(0.35)).toBe(1.18);
        expect(getRollSpeedMultiplier(0.75)).toBe(0.72);
        expect(getRollSpeedMultiplier(0.92)).toBe(0.55);

        now += 90;
        const peakOut = fsm.step(neutralInput({ moveX: -1, moveY: 0, nowMs: now, deltaMs: 90 }));
        expect(peakOut.state).toBe('dash');
        expect(peakOut.velocityX).toBeGreaterThan(250);
        expect(peakOut.velocityY).toBeGreaterThan(250);

        // Complete the 290ms roll while still holding West -> seamlessly resumes West run!
        now += 210;
        const exitOut = fsm.step(neutralInput({ moveX: -1, moveY: 0, nowMs: now, deltaMs: 210 }));
        expect(exitOut.state).toBe('move');
        expect(exitOut.velocityX).toBeLessThan(-100);
        expect(Math.abs(exitOut.velocityY)).toBeLessThan(10);
    });

    it('V3-M1D: roll-cancels cleanly out of an active Slingshot Bow draw without firing an arrow', () => {
        const fsm = new PlayerStateMachine();
        let now = 7000;

        // Pull bow to full draw aiming East
        fsm.step(neutralInput({ bowHeld: true, bowPull01: 0.9, aimX: 1, aimY: 0, nowMs: now, deltaMs: 16 }));
        expect(fsm.state).toBe('bow_charge');

        // Tap RMB / Space to roll North-West mid-draw -> cancels bow, fires ZERO arrows, rolls North-West!
        now += 32;
        const cancelRoll = fsm.step(
            neutralInput({
                bowHeld: false,
                bowCancelled: true,
                dashPressed: true,
                rollDirX: -Math.SQRT1_2,
                rollDirY: -Math.SQRT1_2,
                nowMs: now,
                deltaMs: 32
            })
        );
        expect(cancelRoll.emittedArrow).toBeNull();
        expect(cancelRoll.startedDash).toBe(true);
        expect(cancelRoll.state).toBe('dash');
        expect(cancelRoll.velocityX).toBeLessThan(0);
        expect(cancelRoll.velocityY).toBeLessThan(0);
    });

    it('V3-M1E: removes the mobile ROLL button and classifies pure flick-to-roll, touch wobble taps, bow draws, and cancels', () => {
        // ZERO ROLL button on mobile touch layouts!
        expect(getV3RightArcButtons(1280, 720, false)).toEqual([]);
        expect(getV3RightArcButtons(390, 844, true)).toEqual([]);

        // Generous flick window (<= 280ms and >= 26px) -> roll_flick in exact flick direction!
        const flick = classifyRightDragGesture(260, 50, 40, -30, true, true);
        expect(flick.kind).toBe('roll_flick');
        if (flick.kind === 'roll_flick') {
            expect(flick.dirX).toBeCloseTo(0.8, 3);
            expect(flick.dirY).toBeCloseTo(-0.6, 3);
        }

        // High-speed release flick up to 340ms (>= 0.20 px/ms) -> roll_flick!
        const fastLateFlick = classifyRightDragGesture(320, 80, 80, 0, true, true);
        expect(fastLateFlick.kind).toBe('roll_flick');

        // Normal finger wobble on phone (< 28px max travel) -> cleanly registers as tap!
        const touchWobbleTap = classifyRightDragGesture(140, 22, 18, 12, false, true);
        expect(touchWobbleTap.kind).toBe('tap');

        // Deliberate held drag (> 340ms) outside deadzone -> bow_release!
        const bow = classifyRightDragGesture(380, 64, -50, 40, true, true);
        expect(bow.kind).toBe('bow_release');

        // Dragged out (>= 28px) then returned inside deadzone -> clean cancel!
        const cancel = classifyRightDragGesture(420, 48, 5, 3, false, true);
        expect(cancel.kind).toBe('cancel');
    });
});
