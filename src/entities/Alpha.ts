import Phaser from 'phaser';
import { Stalker, StalkerMutator } from './Stalker';
import { Events } from '../config/Events';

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
        this.isAlphaLed = true;
        if (scene.textures?.exists && scene.textures.exists('alpha')) {
            if (typeof this.setTexture === 'function') this.setTexture('alpha');
            if (typeof this.clearTint === 'function') this.clearTint();
        } else if (typeof this.setTint === 'function') {
            this.setTint(0xaa2244);
        }
    }

    public setPack(pack: Stalker[]) {
        this.pack = pack;
        this.pack.forEach(member => {
            member.isAlphaLed = true;
        });
    }

    public assignEngagementSlots() {
        this.pack.forEach((member, index) => {
            member.engagementSlot = index % 8;
            member.setTactical(true);
            member.isAlphaLed = true;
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

    public grantMutatorsForWorldAgeTier(tier: number) {
        if (tier < 2) return;
        const rotation: StalkerMutator[] = tier >= 3 ? ['hardenedBark', 'shadowStep'] : ['hardenedBark'];
        this.grantedMutators = rotation;
        this.pack.forEach((member, index) => {
            member.addMutator(rotation[index % rotation.length]);
        });
    }

    protected override onDeath() {
        this.pack.forEach(member => member.setTactical(false));
        super.onDeath();
        this.scene?.events?.emit(Events.ALPHA_KILLED, this);
    }
}
