import Phaser from 'phaser';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';

/**
 * Player (Main Hero)
 * 
 * Handles animations, melee attacks, and combat-engine integration.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
    private combatEngine: CombatEngine;
    private inputManager: InputManager;
    private attackHitbox: Phaser.GameObjects.Rectangle;
    private isAttacking: boolean = false;
    private health: number = 100;

    constructor(scene: Phaser.Scene, x: number, y: number, combatEngine: CombatEngine, inputManager: InputManager) {
        super(scene, x, y, 'squire');
        this.combatEngine = combatEngine;
        this.inputManager = inputManager;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(32, 32);      // Physics box
        this.setDisplaySize(32, 32);   // Render box

        // Create a hidden hitbox for attacks
        this.attackHitbox = scene.add.rectangle(0, 0, 48, 48, 0xff0000, 0);
        scene.physics.add.existing(this.attackHitbox);
        (this.attackHitbox.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);

    }

    public update() {
        if (!this.active) return;

        const input = this.inputManager.poll();

        // Movement
        if (!this.isAttacking) {
            this.combatEngine.applyVelocity(this as any, input.moveX, input.moveY, 160);
        } else {
            this.setVelocity(0, 0);
        }

        // Attack Logic
        if (input.attack && !this.isAttacking) {
            this.performAttack();
        }

        // Update Attack Hitbox Position (Face forward)
        this.updateHitboxPosition();
    }

    private performAttack() {
        this.isAttacking = true;
        this.setTint(0xffaaaa); // Visual feedback for attack

        // Notify scene or engine to check for hits against enemies
        this.scene.events.emit('player_attack', this.attackHitbox);

        this.scene.time.delayedCall(200, () => {
            this.isAttacking = false;
            this.clearTint();
        });
    }

    private updateHitboxPosition() {
        // Offset hitbox based on movement/facing
        let offsetX = 0;
        let offsetY = 0;

        if (this.body) {
            const v = this.body.velocity;
            if (v.x > 0) offsetX = 30;
            else if (v.x < 0) offsetX = -30;
            else if (v.y > 0) offsetY = 30;
            else if (v.y < 0) offsetY = -30;
            else offsetX = 30; // Default facing right
        }

        this.attackHitbox.setPosition(this.x + offsetX, this.y + offsetY);
    }

    public takeDamage(amount: number) {
        this.health -= amount;
        this.scene.cameras.main.shake(100, 0.01);
        if (this.health <= 0) {
            console.log('Player Fallen.');
            // Scene handles game over
        }
    }

    public getHealth() { return this.health; }
}
