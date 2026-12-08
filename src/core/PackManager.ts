import { Alpha } from '../entities/Alpha';
import { Stalker } from '../entities/Stalker';
import { GameConfig } from '../config/GameConfig';

export interface Pack {
    alpha: Alpha | null;
    members: Stalker[];
    state: 'hunting' | 'roaming' | 'rebuilding';
}

interface PackManagerConfig {
    feralEvolutionMinMs?: number;
    recruitFactory?: (count: number) => Stalker[];
    alphaFactory?: (survivor: Stalker) => Alpha;
}

export class PackManager {
    private packs: Pack[] = [];
    private feralEvolutionMinMs: number;
    private recruitFactory?: (count: number) => Stalker[];
    private alphaFactory?: (survivor: Stalker) => Alpha;
    private loneSurvivorSince = new Map<Stalker, number>();

    constructor(config: PackManagerConfig = {}) {
        this.feralEvolutionMinMs = config.feralEvolutionMinMs ?? GameConfig.packs.feralEvolutionMs;
        this.recruitFactory = config.recruitFactory;
        this.alphaFactory = config.alphaFactory;
    }

    public addPack(pack: Pack) {
        this.packs.push(pack);
        if (pack.alpha) {
            pack.alpha.setPack(pack.members);
        }
    }

    public removePack(pack: Pack) {
        const idx = this.packs.indexOf(pack);
        if (idx !== -1) {
            this.packs.splice(idx, 1);
        }
    }

    public clearPacks() {
        this.packs = [];
        this.loneSurvivorSince.clear();
    }

    public getPacks(): Pack[] {
        return this.packs;
    }

    public update(deltaMs: number = 0) {
        this.tickLoneSurvivors(deltaMs);
    }

    public getTotalEnemyCount(): number {
        return this.packs.reduce((count, pack) => {
            const alphaCount = pack.alpha?.active ? 1 : 0;
            const memberCount = pack.members.filter(member => member.active).length;
            return count + alphaCount + memberCount;
        }, 0);
    }

    private tickLoneSurvivors(deltaMs: number) {
        this.packs.forEach(pack => {
            const livingMembers = pack.members.filter(member => member.active);
            const hasLivingAlpha = Boolean(pack.alpha?.active);

            if (!hasLivingAlpha && livingMembers.length === 1) {
                const survivor = livingMembers[0];
                const elapsed = (this.loneSurvivorSince.get(survivor) ?? 0) + deltaMs;
                this.loneSurvivorSince.set(survivor, elapsed);

                if (elapsed >= this.feralEvolutionMinMs) {
                    this.evolveFeralAlpha(pack, survivor);
                }
                return;
            }

            livingMembers.forEach(member => this.loneSurvivorSince.delete(member));
        });
    }

    private evolveFeralAlpha(pack: Pack, survivor: Stalker) {
        const alpha = this.alphaFactory?.(survivor);
        if (!alpha) return;

        const recruitCount = 1 + Math.floor(Math.random() * 3);
        const recruits = this.recruitFactory?.(recruitCount) ?? [];

        pack.alpha = alpha;
        pack.members = [survivor, ...recruits];
        pack.state = 'rebuilding';
        alpha.setPack(pack.members);
        alpha.assignEngagementSlots();
        this.loneSurvivorSince.delete(survivor);
    }
}
