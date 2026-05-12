export type FortificationType = 'wall' | 'sentryTurret' | 'spikePit' | 'pit';

export interface FortificationRecord {
    id: string;
    type: FortificationType;
    r: number;
    c: number;
    hp: number;
    maxHp: number;
    repairCost: number;
}

export abstract class Fortification {
    public readonly type: FortificationType;
    public readonly maxHp: number;
    public readonly threadCost: number;
    public readonly repairCost: number;

    protected constructor(type: FortificationType, maxHp: number, threadCost: number, repairCost: number) {
        this.type = type;
        this.maxHp = maxHp;
        this.threadCost = threadCost;
        this.repairCost = repairCost;
    }

    public toRecord(r: number, c: number): FortificationRecord {
        return {
            id: `${this.type}-${r}-${c}`,
            type: this.type,
            r,
            c,
            hp: this.maxHp,
            maxHp: this.maxHp,
            repairCost: this.repairCost
        };
    }
}

export class Wall extends Fortification {
    constructor() {
        super('wall', 120, 30, 10);
    }
}

export class SentryTurret extends Fortification {
    constructor() {
        super('sentryTurret', 90, 45, 15);
    }
}

export class SpikePit extends Fortification {
    constructor() {
        super('spikePit', 80, 25, 8);
    }
}

export class Pit extends Fortification {
    constructor() {
        super('pit', 60, 20, 6);
    }
}

export function createFortification(type: FortificationType): Fortification {
    switch (type) {
        case 'wall':
            return new Wall();
        case 'sentryTurret':
            return new SentryTurret();
        case 'spikePit':
            return new SpikePit();
        case 'pit':
            return new Pit();
    }
}
