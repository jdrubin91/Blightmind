import Phaser from 'phaser';
import { CombatEngine } from '../core/CombatEngine';
import { InputManager } from '../core/InputManager';

/**
 * Player (Child with Scarf)
 * 
 * Handles animations, melee attacks, and dynamic 'Scarf Health'.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
    private combatEngine: CombatEngine;
    private inputManager: InputManager;
    private attackHitbox: Phaser.GameObjects.Rectangle;
    private isAttacking: boolean = false;
    private health: number = 100;
    private maxHealth: number = 100;
    private currentMaxHealth: number = 100; // Can be reduced on death
    private healthScarf: Phaser.GameObjects.Graphics;
    private isDead: boolean = false;

    constructor(scene: Phaser.Scene, x: number, y: number, combatEngine: CombatEngine, inputManager: InputManager) {
        super(scene, x, y, 'child');
        this.combatEngine = combatEngine;
        this.inputManager = inputManager;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setBodySize(32, 32);
        this.setDisplaySize(32, 32);

        // Dynamic Scarf Visual
        this.healthScarf = scene.add.graphics();
        this.healthScarf.setDepth(this.depth - 1);

        // Create a hidden hitbox for attacks
        this.attackHitbox = scene.add.rectangle(0, 0, 48, 48, 0xff0000, 0);
        scene.physics.add.existing(this.attackHitbox);
        (this.attackHitbox.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    }

    public update() {
        if (!this.active) return;

        const input = this.inputManager.poll();

        // 1. Movement
        if (!this.isAttacking) {
            this.combatEngine.applyVelocity(this as any, input.moveX, input.moveY, 160);
        } else {
            this.setVelocity(0, 0);
        }

        // 2. Attack Logic
        if (input.attack && !this.isAttacking) {
            this.performAttack();
        }

        // 3. Stun Request
        if (input.stun) {
            this.scene.events.emit('player_request_stun', this.scene.time.now);
        }

        // 4. Scarf Health Visual Update
        this.drawScarf();
        this.updateHitboxPosition();
    }

    private drawScarf() {
        this.healthScarf.clear();
        
        // Scarf length scales with current health / max health
        const scarfLength = 40 * (this.health / this.currentMaxHealth);
        const segments = 5;
        const pts: Phaser.Math.Vector2[] = [];
        
        // Trail slightly behind player movement
        const v = this.body?.velocity || { x: 0, y: 0 };
        const angle = v.x !== 0 || v.y !== 0 ? Math.atan2(v.y, v.x) + Math.PI : Math.PI;

        this.healthScarf.lineStyle(6, 0xff3333, 1.0);
        this.healthScarf.beginPath();
        this.healthScarf.moveTo(this.x, this.y);
        
        for (let i = 1; i <= segments; i++) {
            const sx = this.x + Math.cos(angle) * (i * (scarfLength / segments));
            const sy = this.y + Math.sin(angle) * (i * (scarfLength / segments));
            this.healthScarf.lineTo(sx, sy);
        }
        this.healthScarf.strokePath();
    }

    private performAttack() {
        this.isAttacking = true;
        this.setTint(0xffaaaa);

        this.scene.events.emit('player_attack', this.attackHitbox);
        this.scene.time.delayedCall(200, () => {
            this.isAttacking = false;
            this.clearTint();
        });
    }

    private updateHitboxPosition() {
        let offsetX = 0; let offsetY = 0;
        if (this.body) {
            const v = this.body.velocity;
            if (v.x > 0) offsetX = 30;
            else if (v.x < 0) offsetX = -30;
            else if (v.y > 0) offsetY = 30;
            else if (v.y < 0) offsetY = -30;
            else offsetX = 30;
        }
        this.attackHitbox.setPosition(this.x + offsetX, this.y + offsetY);
    }

    public takeDamage(amount: number) {
        if (this.isDead) return;

        this.health -= amount;
        this.scene.cameras.main.shake(100, 0.01);
        if (this.health <= 0) {
            this.onDeath();
        }
    }

    private onDeath() {
        if (this.isDead) return;
        this.isDead = true;

        console.log('[Player] Hero has fallen. Blight Surge incoming!');
        this.currentMaxHealth = Math.max(30, this.currentMaxHealth - 20); // Penalty
        this.health = 0;
        
        // Notify scene to handle Blight Surge and Fragment spawn
        this.scene.events.emit('player_death', { x: this.x, y: this.y });
        this.setActive(false);
        this.setVisible(false);
    }

    public recoverFragment() {
        this.isDead = false;
        this.currentMaxHealth = this.maxHealth;
        this.health = this.maxHealth;
        this.setActive(true);
        this.setVisible(true);
        console.log('[Player] Scarf Fragment retrieved. Purity restored.');
    }

    public getHealth() { return this.health; }
    public getMaxHealth() { return this.currentMaxHealth; }
}
