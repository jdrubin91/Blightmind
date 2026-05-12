export interface PressurePlateAssignment {
    plateId: string;
    assignedTo: 'player' | 'sparky';
}

export class DungeonSession {
    public readonly playerCount: number;
    private stealthRoutesActive: boolean = false;
    private synchroCoordinationActive: boolean = false;
    private plateAssignments: PressurePlateAssignment[] = [];

    constructor(playerCount: number) {
        this.playerCount = playerCount;

        if (playerCount === 1) {
            this.activateStealthRoutes();
        } else if (playerCount >= 2) {
            this.enableSynchroCoordination();
        }
    }

    public loadLayout(): { mode: 'solo' | 'group'; corridors: number } {
        return {
            mode: this.playerCount === 1 ? 'solo' : 'group',
            corridors: Math.max(1, this.playerCount + 1)
        };
    }

    public activateStealthRoutes() {
        this.stealthRoutesActive = true;
    }

    public enableSynchroCoordination() {
        this.synchroCoordinationActive = true;
    }

    public assignSparkyToPressurePlate(plateId: string) {
        this.plateAssignments.push({ plateId, assignedTo: 'sparky' });
    }

    public getPlateAssignments(): PressurePlateAssignment[] {
        return [...this.plateAssignments];
    }

    public isStealthRoutesActive(): boolean {
        return this.stealthRoutesActive;
    }

    public isSynchroCoordinationActive(): boolean {
        return this.synchroCoordinationActive;
    }
}
