import Phaser from 'phaser';
import { Stalker, StalkerMutator } from './Stalker';

export class Alpha extends Stalker {
    public pack: Stalker[] = [];
    public grantedMutators: StalkerMutator[] = [];

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        target: Phaser.GameObjects.Sprite,
        resistanceProfile: any
    ) {
        super(scene, x, y, target, resistanceProfile);
        this.isAlpha = true;
        this.setTint(0xaa2244);
    }

    public setPack(pack: Stalker[]) {
        this.pack = pack;
    }

    public assignEngagementSlots() {
        this.pack.forEach((member, index) => {
            member.engagementSlot = index % 8;
            member.setTactical(true);
        });
    }

    public grantMutatorsForPlayerCount(playerCount: number, threshold: number = 3) {
        if (playerCount < threshold) return;

        const rotation: StalkerMutator[] = ['hardenedBark', 'shadowStep'];
        this.grantedMutators = rotation;
        this.pack.forEach((member, index) => {
            member.addMutator(rotation[index % rotation.length]);
        });
    }

    protected override onDeath() {
        this.scene.events.emit('alpha_killed', this);
        this.pack.forEach(member => member.setTactical(false));
        super.onDeath();
    }
}
