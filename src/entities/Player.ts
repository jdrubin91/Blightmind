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
        super(scene, x, y, 'player_atlas', 0);
        this.combatEngine = combatEngine;
        this.inputManager = inputManager;

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setCollideWorldBounds(true);
        this.setOrigin(0.35, 0.65); // Recalibrated for internal atlas offset
        this.setBodySize(64, 64); // Larger local hull for stability
        this.setOffset(24, 48); // Compensate for upper-left push
        this.setDisplaySize(32, 32); 

        this.createAnimations();

        // Dynamic Scarf Visual
        this.healthScarf = scene.add.graphics();
        this.healthScarf.setDepth(this.depth - 1);

        // Create a hidden hitbox for attacks
        this.attackHitbox = scene.add.rectangle(0, 0, 48, 48, 0xff0000, 0);
        scene.physics.add.existing(this.attackHitbox);
        (this.attackHitbox.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    }

    private createAnimations() {
        if (this.scene.anims.exists('walk_front')) return;

        this.scene.anims.create({
            key: 'walk_front',
            frames: this.scene.anims.generateFrameNumbers('player_atlas', { start: 0, end: 5 }),
            frameRate: 10,
            repeat: -1
        });
        this.scene.anims.create({
            key: 'walk_back',
            frames: this.scene.anims.generateFrameNumbers('player_atlas', { start: 11, end: 16 }),
            frameRate: 10,
            repeat: -1
        });
        this.scene.anims.create({
            key: 'walk_side',
            frames: this.scene.anims.generateFrameNumbers('player_atlas', { start: 22, end: 27 }),
            frameRate: 10,
            repeat: -1
        });
    }

    public update() {
        if (!this.active) return;

        const input = this.inputManager.poll();

        // 1. Movement & Animation
        if (!this.isAttacking) {
            this.combatEngine.applyVelocity(this as any, input.moveX, input.moveY, 160);
            
            if (input.moveY > 0) {
                this.anims.play('walk_front', true);
                this.setFlipX(false);
            } else if (input.moveY < 0) {
                this.anims.play('walk_back', true);
                this.setFlipX(false);
            } else if (input.moveX !== 0) {
                this.anims.play('walk_side', true);
                this.setFlipX(input.moveX < 0);
            } else {
                this.anims.stop();
                this.setFrame(0);
            }
        } else {
            this.setVelocity(0, 0);
            this.anims.stop();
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

    public expandScarf(amount: number) {
        this.maxHealth += amount;
        this.currentMaxHealth = this.maxHealth;
        this.health = this.maxHealth;
        console.log(`[Player] Scarf expanded by ${amount}. Total Max Health: ${this.maxHealth}`);
    }

    public getHealth() { return this.health; }
    public getMaxHealth() { return this.currentMaxHealth; }
}
