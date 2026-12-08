import { WorldState } from '../core/WorldState';

export interface StrainHeartCheckpoint {
    vesselId: string;
    brokenAt: number;
}

export class BlightArtery {
    private checkpoints = new Map<string, StrainHeartCheckpoint>();

    constructor(
        private readonly worldState: WorldState,
        public readonly row: number,
        public readonly col: number
    ) {}

    public launchDungeonScene() {
        return {
            sceneKey: 'DungeonScene',
            entry: { r: this.row, c: this.col },
            tunnelsKnown: this.worldState.getTunnels().length
        };
    }

    public getTunnelKey(): string {
        return `${this.row}_${this.col}`;
    }

    public getPersistedProgress() {
        return this.worldState.getArteryProgress(this.getTunnelKey());
    }

    public savePersistedProgress(brokenVessels: string[], vesselHp: number[], regenStartedAt: number | null) {
        this.worldState.setArteryProgress(this.getTunnelKey(), {
            brokenVessels,
            vesselHp,
            regenStartedAt
        });
    }

    public recordBrokenVessel(vesselId: string, brokenAt: number = Date.now()) {
        this.checkpoints.set(vesselId, { vesselId, brokenAt });
        const existing = this.getPersistedProgress();
        const brokenSet = new Set(existing ? existing.brokenVessels : []);
        brokenSet.add(vesselId);
        this.worldState.setArteryProgress(this.getTunnelKey(), {
            brokenVessels: Array.from(brokenSet),
            vesselHp: existing ? existing.vesselHp : [100, 100, 100],
            regenStartedAt: existing ? existing.regenStartedAt : null
        });
    }

    public getBrokenVessel(vesselId: string): StrainHeartCheckpoint | null {
        return this.checkpoints.get(vesselId) ?? null;
    }

    public getAllBrokenVessels(): StrainHeartCheckpoint[] {
        return [...this.checkpoints.values()];
    }
}
