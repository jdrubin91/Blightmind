import Phaser from 'phaser';
import { Events } from '../config/Events';

export class Noisemaker extends Phaser.Physics.Arcade.Image {
    private destroyedAt: number | null = null;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        private readonly attractionRadius: number = 180,
        private readonly lureDurationMs: number = 8000
    ) {
        super(scene, x, y, 'trap_noise');
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.setDepth(3);
        (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    }

    public lureEnemies(enemies: Array<{ x: number; y: number; lureTo?: (x: number, y: number, durationMs: number, now?: number) => void }>, now: number = Date.now()) {
        this.scene?.events?.emit(Events.NOISEMAKER_PING, { x: this.x, y: this.y, radius: this.attractionRadius });
        enemies.forEach(enemy => {
            const dist = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y);
            if (dist <= this.attractionRadius) {
                enemy.lureTo?.(this.x, this.y, this.lureDurationMs, now);
            }
        });
    }

    public expire(now: number = Date.now()) {
        this.destroyedAt = now;
        this.setActive(false);
        this.setVisible(false);
        if (this.body) {
            (this.body as Phaser.Physics.Arcade.Body).setEnable(false);
        }
    }

    public getAttractionRadius() {
        return this.attractionRadius;
    }

    public getLureDurationMs() {
        return this.lureDurationMs;
    }

    public getDestroyedAt() {
        return this.destroyedAt;
    }
}
