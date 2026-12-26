import Phaser from 'phaser';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';

export class VineSnare extends Phaser.Physics.Arcade.Image {
    private triggered: boolean = false;

    constructor(scene: Phaser.Scene, x: number, y: number) {
        super(scene, x, y, 'trap_vine');
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.setDepth(3);
        (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    }

    public trigger(enemy: { stun?: (duration: number, now?: number) => void }, now?: number) {
        if (this.triggered) return false;
        this.triggered = true;
        if (now !== undefined) {
            enemy.stun?.(GameConfig.traps.vineSnareRootMs, now);
        } else {
            enemy.stun?.(GameConfig.traps.vineSnareRootMs);
        }
        this.scene?.events?.emit(Events.TRAP_TRIGGERED, { type: 'vineSnare', x: this.x, y: this.y });
        this.consume();
        return true;
    }

    private consume() {
        this.setActive(false);
        this.setVisible(false);
        if (this.body) {
            (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
        }
    }
}
