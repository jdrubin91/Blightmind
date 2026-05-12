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

    public recordBrokenVessel(vesselId: string, brokenAt: number = Date.now()) {
        this.checkpoints.set(vesselId, { vesselId, brokenAt });
    }

    public getBrokenVessel(vesselId: string): StrainHeartCheckpoint | null {
        return this.checkpoints.get(vesselId) ?? null;
    }

    public getAllBrokenVessels(): StrainHeartCheckpoint[] {
        return [...this.checkpoints.values()];
    }
}
