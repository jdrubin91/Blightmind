import { describe, expect, it } from 'vitest';
import { BlightArtery } from '../../dungeons/BlightArtery';
import { StrainHeart } from '../../dungeons/StrainHeart';
import { WorldState } from '../WorldState';

describe('StrainHeart', () => {
    it('records a permanent checkpoint when a vessel breaks', () => {
        const artery = new BlightArtery(new WorldState(), 55, 55);
        const heart = new StrainHeart(artery);

        heart.damageVessel('vessel-1', 100, 1234);

        expect(artery.getBrokenVessel('vessel-1')).toEqual({ vesselId: 'vessel-1', brokenAt: 1234 });
        expect(heart.getBrokenCount()).toBe(1);
    });

    it('regenerates active vessels at 5 percent max HP per hour', () => {
        const heart = new StrainHeart(new BlightArtery(new WorldState(), 55, 55));
        heart.damageVessel('vessel-2', 40, 1000); // 60 remaining
        heart.startRegen(0);
        heart.applyRegen(2 * 60 * 60 * 1000);

        const vessel = heart.getVessels().find(item => item.id === 'vessel-2');
        expect(vessel?.hp).toBe(70);
    });

    it('unlocks escalation stages as vessels are broken', () => {
        const heart = new StrainHeart(new BlightArtery(new WorldState(), 55, 55));

        heart.damageVessel('vessel-1', 100);
        expect(heart.getEscalationState()).toEqual({
            speedMultiplier: 1.2,
            blightFogUnlocked: false,
            bossDefeated: false
        });

        heart.damageVessel('vessel-2', 100);
        expect(heart.getEscalationState().blightFogUnlocked).toBe(true);

        heart.damageVessel('vessel-3', 100);
        expect(heart.getEscalationState().bossDefeated).toBe(true);
    });

    it('toggles Sparky boss-lock on encounter enter and exit', () => {
        const heart = new StrainHeart(new BlightArtery(new WorldState(), 55, 55));
        const spiderBot = { isBossEncounterActive: false } as any;
        heart.bindSpiderBot(spiderBot);

        heart.onEncounterEnter();
        expect(spiderBot.isBossEncounterActive).toBe(true);

        heart.onEncounterExit();
        expect(spiderBot.isBossEncounterActive).toBe(false);
    });
});
