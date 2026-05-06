import Phaser from 'phaser';

/**
 * Weeping Mass (Mini-Boss)
 * 
 * A stationary, pulsing heart of the Blight.
 * Does not move or attack directly, but buffs nearby Stalkers.
 */
export class WeepingMass extends Phaser.Physics.Arcade.Sprite {
    private health: number = 500;
    private maxHealth: number = 500;
    private sceneRef: Phaser.Scene;
    private buffCircle: Phaser.GameObjects.Graphics;

    constructor(scene: Phaser.Scene, x: number, y: number) {
        super(scene, x, y, 'weeping_mass'); 
        this.health = this.maxHealth;
        this.sceneRef = scene;

        scene.add.existing(this);
        scene.physics.add.existing(this, true); // Stationary body

        this.setTint(0xcc0000); // Dark Magenta/Crimson
        this.setDisplaySize(128, 128); // 4x larger than regular enemies
        
        this.buffCircle = scene.add.graphics();
        this.buffCircle.setDepth(-1);
    }

    public update(time: number, enemies: Phaser.Physics.Arcade.Group) {
        if (!this.active) return;

        // Visual Pulse
        const pulse = (Math.sin(time / 400) + 1) / 2;
        this.setScale(4 + pulse * 0.2);
        
        // Buff Logic: Find enemies in range (250px)
        this.buffCircle.clear();
        this.buffCircle.lineStyle(2, 0xff00ff, 0.3);
        this.buffCircle.strokeCircle(this.x, this.y, 250);

        enemies.getChildren().forEach((enemy: any) => {
            if (enemy.active) {
                const dist = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y);
                if (dist < 250) {
                    enemy.setTint(0xff00ff); // Highlight buffed
                    (enemy as any).speed = 120; // Haste
                }
            }
        });
    }

    public takeDamage(amount: number) {
        if (!this.active) return;
        this.health -= amount;
        
        this.setTint(0xffffff);
        this.sceneRef.time.delayedCall(100, () => {
            if (this.active) this.setTint(0xcc0000);
        });

        if (this.health <= 0) {
            this.sceneRef.events.emit('nexus_mass_defeated', this);
            this.buffCircle.destroy();
            this.setActive(false);
            this.setVisible(false);
            this.destroy();
        }
    }

    public getHealth() { return this.health; }
    public getMaxHealth() { return this.maxHealth; }
}
