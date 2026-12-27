import { describe, it, expect } from 'vitest';
import { PlayerStateMachine, PlayerStepInput } from '../../combat/PlayerStateMachine';
import { GameConfig } from '../../config/GameConfig';

function neutralInput(overrides: Partial<PlayerStepInput> = {}): PlayerStepInput {
    return {
        moveX: 0,
        moveY: 0,
        aimX: 1,
        aimY: 0,
        meleePressed: false,
        bowHeld: false,
        bowReleased: false,
        dashPressed: false,
        healPressed: false,
        sparkyPressed: false,
        deltaMs: 16,
        nowMs: 1000,
        ...overrides
    };
}

describe('PlayerStateMachine (V3-M1 Combat FSM)', () => {
    it('executes a full 3-hit melee combo with buffered chaining and correct damages/energy gains', () => {
        const fsm = new PlayerStateMachine();
        let now = 1000;

        // Hit 1
        let out = fsm.step(neutralInput({ meleePressed: true, nowMs: now, deltaMs: 16 }));
        expect(out.state).toBe('melee_1');
        expect(out.startedMeleeStep).toBe(1);

        // Advance through windup (55ms) into active
        now += 60;
        out = fsm.step(neutralInput({ nowMs: now, deltaMs: 60 }));
        expect(out.emittedSlash).not.toBeNull();
        expect(out.emittedSlash?.comboStep).toBe(1);
        expect(out.emittedSlash?.damage).toBe(GameConfig.v3.melee.hit1.damage);
        expect(out.emittedSlash?.energyGain).toBe(GameConfig.v3.melee.hit1.energyGain);

        // Buffer melee during recovery -> chains directly into melee_2!
        now += 150;
        out = fsm.step(neutralInput({ meleePressed: true, nowMs: now, deltaMs: 150 }));
        expect(out.state).toBe('melee_2');
        expect(out.startedMeleeStep).toBe(2);

        // Advance through hit 2 windup into active
        now += 60;
        out = fsm.step(neutralInput({ nowMs: now, deltaMs: 60 }));
        expect(out.emittedSlash?.comboStep).toBe(2);
        expect(out.emittedSlash?.damage).toBe(GameConfig.v3.melee.hit2.damage);

        // Chain into melee_3 finisher
        now += 160;
        out = fsm.step(neutralInput({ meleePressed: true, nowMs: now, deltaMs: 160 }));
        expect(out.state).toBe('melee_3');
        expect(out.startedMeleeStep).toBe(3);

        now += 90;
        out = fsm.step(neutralInput({ nowMs: now, deltaMs: 90 }));
        expect(out.emittedSlash?.comboStep).toBe(3);
        expect(out.emittedSlash?.damage).toBe(GameConfig.v3.melee.hit3.damage);
        expect(out.emittedSlash?.energyGain).toBe(GameConfig.v3.melee.hit3.energyGain);
        expect(out.emittedSlash?.postureDamage).toBe(GameConfig.v3.melee.hit3.postureDamage);
    });

    it('supports dash with 150ms i-frames, 2 recharging pips, dash-cancel out of melee recovery, and ZERO stumble freeze', () => {
        const fsm = new PlayerStateMachine();
        let now = 2000;

        // Start melee_1 -> advance into recovery -> dash-cancel immediately
        fsm.step(neutralInput({ meleePressed: true, nowMs: now, deltaMs: 16 }));
        now += 150;
        const dashOut = fsm.step(neutralInput({ dashPressed: true, moveX: 0, moveY: -1, nowMs: now, deltaMs: 150 }));
        expect(dashOut.startedDash).toBe(true);
        expect(dashOut.state).toBe('dash');
        expect(fsm.dashCharges).toBe(1);
        expect(fsm.isInvulnerable(now + 100)).toBe(true);
        expect(fsm.isInvulnerable(now + 160)).toBe(false);

        // Damage during i-frames is ignored
        expect(fsm.takeDamage(30, now + 50).applied).toBe(false);
        expect(fsm.hp).toBe(GameConfig.v3.player.maxHealth);

        // Finish dash after 180ms -> transitions cleanly back to idle/move (zero stumble!)
        now += 190;
        const postDash = fsm.step(neutralInput({ moveX: 1, nowMs: now, deltaMs: 190 }));
        expect(postDash.state).toBe('move');

        // Second dash after 320ms cooldown works cleanly (no stumble even after back-to-back dashes!)
        now += 200;
        const dash2 = fsm.step(neutralInput({ dashPressed: true, nowMs: now, deltaMs: 200 }));
        expect(dash2.startedDash).toBe(true);
        expect(fsm.dashCharges).toBe(0);

        // Wait for pip recharge (1100ms)
        now += 1150;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 1150 }));
        expect(fsm.dashCharges).toBeGreaterThanOrEqual(1);
    });

    it('fires quick bow shot (14 dmg, 0 energy) without fizzling and charged White-Root shot (38 dmg, 25 energy, pierce 2)', () => {
        const fsm = new PlayerStateMachine();
        fsm.threadEnergy = 0;
        let now = 3000;

        // Quick tap with 0 energy -> never fizzles!
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        now += 40;
        const quickOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 40 }));
        expect(quickOut.emittedArrow).not.toBeNull();
        expect(quickOut.emittedArrow?.charged).toBe(false);
        expect(quickOut.emittedArrow?.damage).toBe(GameConfig.v3.bow.quickDamage);
        expect(quickOut.emittedArrow?.pierceCount).toBe(0);

        // Advance out of release recovery, give 25 energy, charge full 500ms -> Charged White-Root shot!
        now += 150;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 150 }));
        fsm.threadEnergy = 25;

        now += 16;
        fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 16 }));
        now += 500;
        const chargeStep = fsm.step(neutralInput({ bowHeld: true, nowMs: now, deltaMs: 500 }));
        expect(chargeStep.bowCharge01).toBe(1);

        now += 16;
        const chargedOut = fsm.step(neutralInput({ bowHeld: false, bowReleased: true, nowMs: now, deltaMs: 16 }));
        expect(chargedOut.emittedArrow?.charged).toBe(true);
        expect(chargedOut.emittedArrow?.damage).toBe(GameConfig.v3.bow.chargedDamage);
        expect(chargedOut.emittedArrow?.pierceCount).toBe(GameConfig.v3.bow.chargedPierceCount);
        expect(fsm.threadEnergy).toBe(0);
    });

    it('channels Mending Spool (+45 HP, 450ms), allows dash-cancel without losing charge, and gates Sparky 5s cooldown', () => {
        const fsm = new PlayerStateMachine();
        let now = 4000;
        fsm.hp = 40;

        // Start heal -> dash-cancel mid-weave -> charge preserved
        fsm.step(neutralInput({ healPressed: true, nowMs: now, deltaMs: 16 }));
        expect(fsm.state).toBe('heal_spool');
        now += 150;
        const canceled = fsm.step(neutralInput({ dashPressed: true, nowMs: now, deltaMs: 150 }));
        expect(canceled.state).toBe('dash');
        expect(fsm.spoolCharges).toBe(3);
        expect(fsm.hp).toBe(40);

        // Wait out dash, then complete full 450ms heal weave
        now += 200;
        fsm.step(neutralInput({ nowMs: now, deltaMs: 200 }));
        now += 16;
        fsm.step(neutralInput({ healPressed: true, nowMs: now, deltaMs: 16 }));
        now += 460;
        const healedOut = fsm.step(neutralInput({ nowMs: now, deltaMs: 460 }));
        expect(healedOut.completedHeal).toBe(true);
        expect(fsm.hp).toBe(85);
        expect(fsm.spoolCharges).toBe(2);

        // Sparky Arc-Pulse triggers cleanly and respects 5000ms cooldown
        now += 16;
        const sp1 = fsm.step(neutralInput({ sparkyPressed: true, nowMs: now, deltaMs: 16 }));
        expect(sp1.triggeredSparkyPulse).toBe(true);
        expect(fsm.getSparkyCooldownRemainingMs()).toBe(GameConfig.v3.sparky.arcPulseCooldownMs);

        now += 2000;
        const spEarly = fsm.step(neutralInput({ sparkyPressed: true, nowMs: now, deltaMs: 2000 }));
        expect(spEarly.triggeredSparkyPulse).toBe(false);

        now += 3100;
        const spReady = fsm.step(neutralInput({ sparkyPressed: true, nowMs: now, deltaMs: 3100 }));
        expect(spReady.triggeredSparkyPulse).toBe(true);
    });
});
