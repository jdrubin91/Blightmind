import { BlightArtery } from './BlightArtery';
import { SpiderBot } from '../entities/SpiderBot';

export interface BlightVessel {
    id: string;
    hp: number;
    maxHp: number;
    isBroken: boolean;
}

export class StrainHeart {
    private vessels: BlightVessel[] = [
        { id: 'vessel-1', hp: 100, maxHp: 100, isBroken: false },
        { id: 'vessel-2', hp: 100, maxHp: 100, isBroken: false },
        { id: 'vessel-3', hp: 100, maxHp: 100, isBroken: false }
    ];

    private regenStartedAt: number | null = null;
    private readonly regenRatePerHour = 0.05;
    private spiderBot: SpiderBot | null = null;

    constructor(private readonly artery: BlightArtery) {
        const persisted = this.artery.getPersistedProgress();
        if (persisted) {
            this.regenStartedAt = persisted.regenStartedAt;
            this.vessels = this.vessels.map((v, i) => {
                const isBroken = persisted.brokenVessels.includes(v.id);
                const hp = isBroken ? 0 : (persisted.vesselHp[i] ?? v.maxHp);
                return { ...v, isBroken, hp };
            });
            if (this.regenStartedAt !== null) {
                this.applyRegen(Date.now());
            }
        }
    }

    private persistProgress(): void {
        const brokenVessels = this.vessels.filter(v => v.isBroken).map(v => v.id);
        const vesselHp = this.vessels.map(v => v.hp);
        this.artery.savePersistedProgress(brokenVessels, vesselHp, this.regenStartedAt);
    }

    public getVessels(): BlightVessel[] {
        return this.vessels.map(vessel => ({ ...vessel }));
    }

    public bindSpiderBot(spiderBot: SpiderBot) {
        this.spiderBot = spiderBot;
    }

    public onEncounterEnter() {
        if (this.spiderBot) {
            this.spiderBot.isBossEncounterActive = true;
        }
        this.stopRegen();
    }

    public onEncounterExit() {
        if (this.spiderBot) {
            this.spiderBot.isBossEncounterActive = false;
        }
    }

    public damageVessel(vesselId: string, amount: number, now: number = Date.now()) {
        const vessel = this.vessels.find(item => item.id === vesselId);
        if (!vessel || vessel.isBroken) return null;

        vessel.hp = Math.max(0, vessel.hp - amount);
        if (vessel.hp === 0) {
            vessel.isBroken = true;
            this.artery.recordBrokenVessel(vesselId, now);
        }

        this.persistProgress();
        return { ...vessel };
    }

    public getBrokenCount(): number {
        return this.vessels.filter(vessel => vessel.isBroken).length;
    }

    public startRegen(now: number = Date.now()) {
        this.regenStartedAt = now;
        this.persistProgress();
    }

    public stopRegen() {
        this.regenStartedAt = null;
        this.persistProgress();
    }

    public getRegenStartedAt() {
        return this.regenStartedAt;
    }

    public applyRegen(now: number = Date.now()) {
        if (this.regenStartedAt === null) return;

        const elapsedHours = Math.max(0, (now - this.regenStartedAt) / (60 * 60 * 1000));
        const multiplier = elapsedHours * this.regenRatePerHour;

        this.vessels = this.vessels.map(vessel => {
            if (vessel.isBroken) return vessel;

            const recoveredHp = Math.min(vessel.maxHp, vessel.hp + (vessel.maxHp * multiplier));
            return {
                ...vessel,
                hp: recoveredHp
            };
        });

        this.regenStartedAt = now;
        this.persistProgress();
    }

    public getEscalationState() {
        const broken = this.getBrokenCount();
        return {
            speedMultiplier: broken >= 1 ? 1.2 : 1,
            blightFogUnlocked: broken >= 2,
            bossDefeated: broken >= 3
        };
    }
}
