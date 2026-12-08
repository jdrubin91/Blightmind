import Phaser from 'phaser';

/**
 * HeartStone — Blue Heron Estates Core Relic
 *
 * Implements Phase 5.1:
 *  - Visual art: 3 damage states (100% healthy, 66% cracked, 33% fractured) + glow anim (additive blend mode)
 *  - HP bar in HUD when near or under attack
 *  - Coordinates at base center [50, 50]
 */
export class HeartStone {
    private scene: Phaser.Scene;
    public readonly x: number;
    public readonly y: number;

    private baseSprite?: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc;
    private glowSprite?: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
    private label?: Phaser.GameObjects.Text;
    private hpBarBg?: Phaser.GameObjects.Rectangle;
    private hpBarFill?: Phaser.GameObjects.Rectangle;
    private glowTween?: Phaser.Tweens.Tween;

    private hp: number = 100;
    private isFallen: boolean = false;
    private underAttackUntil: number = 0;

    constructor(scene: Phaser.Scene, x: number, y: number, initialHp: number = 100) {
        this.scene = scene;
        this.x = x;
        this.y = y;
        this.hp = initialHp;

        this.createVisuals();
        this.updateVisuals();
    }

    private createVisuals() {
        if (typeof this.scene.add?.image === 'function' && this.scene.textures?.exists('heart_stone_glow')) {
            const glow = this.scene.add.image(this.x, this.y, 'heart_stone_glow');
            glow.setDepth(3);
            if (typeof glow.setBlendMode === 'function') {
                glow.setBlendMode(Phaser.BlendModes.ADD);
            }
            this.glowSprite = glow;

            if (typeof this.scene.tweens?.add === 'function') {
                this.glowTween = this.scene.tweens.add({
                    targets: glow,
                    scale: 1.25,
                    alpha: 0.6,
                    duration: 1200,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }
        } else if (typeof this.scene.add?.circle === 'function') {
            this.glowSprite = this.scene.add.circle(this.x, this.y, 44, 0x66ddff, 0.15).setDepth(3);
        }

        if (typeof this.scene.add?.sprite === 'function' && this.scene.textures?.exists('heart_stone')) {
            const sprite = this.scene.add.sprite(this.x, this.y, 'heart_stone', 0);
            sprite.setDepth(4);
            this.baseSprite = sprite;
        } else if (typeof this.scene.add?.circle === 'function') {
            this.baseSprite = this.scene.add.circle(this.x, this.y, 18, 0xcff7ff, 0.95).setDepth(4);
        }

        if (typeof this.scene.add?.text === 'function') {
            this.label = this.scene.add.text(this.x, this.y + 30, 'HEART-STONE 100/100', {
                fontSize: '11px',
                color: '#cfefff',
                fontStyle: 'bold'
            }).setOrigin(0.5).setDepth(4);
        }

        // On-screen floating mini HP bar
        if (typeof this.scene.add?.rectangle === 'function') {
            this.hpBarBg = this.scene.add.rectangle(this.x, this.y - 32, 48, 6, 0x111622, 0.85).setDepth(5).setVisible(false);
            this.hpBarFill = this.scene.add.rectangle(this.x - 23, this.y - 32, 46, 4, 0x3fb6b0, 0.95).setOrigin(0, 0.5).setDepth(6).setVisible(false);
        }
    }

    public updateHp(hp: number, isFallen: boolean) {
        this.hp = Math.max(0, Math.min(100, hp));
        this.isFallen = isFallen;
        this.updateVisuals();
    }

    public takeDamage(amount: number): number {
        this.underAttackUntil = Date.now() + 5000;
        this.hp = Math.max(0, this.hp - amount);
        if (this.hp === 0) {
            this.isFallen = true;
        }
        this.updateVisuals();
        return this.hp;
    }

    public isUnderAttack(): boolean {
        return Date.now() < this.underAttackUntil;
    }

    public updateVisuals() {
        const ratio = this.hp / 100;

        // Update frame / damage state
        if (this.baseSprite && typeof (this.baseSprite as any).setFrame === 'function') {
            let frame = 0;
            if (this.isFallen || this.hp <= 33) {
                frame = 2;
            } else if (this.hp <= 66) {
                frame = 1;
            }
            (this.baseSprite as any).setFrame(frame);

            if (this.isFallen) {
                if (typeof (this.baseSprite as any).setTint === 'function') {
                    (this.baseSprite as any).setTint(0x553344);
                }
            } else {
                if (typeof (this.baseSprite as any).clearTint === 'function') {
                    (this.baseSprite as any).clearTint();
                }
            }
        }

        // Update glow
        if (this.glowSprite) {
            if (this.isFallen) {
                (this.glowSprite as any).setVisible?.(false);
            } else {
                (this.glowSprite as any).setVisible?.(true);
                if (typeof (this.glowSprite as any).setAlpha === 'function') {
                    (this.glowSprite as any).setAlpha(0.2 + ratio * 0.7);
                }
            }
        }

        // Update label
        if (this.label) {
            this.label.setText(this.isFallen ? 'HEART-STONE (FALLEN)' : `HEART-STONE ${Math.ceil(this.hp)}/100`);
            this.label.setColor(this.isFallen ? '#ff5a4f' : (ratio < 0.35 ? '#ffd36b' : '#cfefff'));
        }

        // Update HP bar
        if (this.hpBarFill) {
            const barW = Math.max(0, 46 * ratio);
            this.hpBarFill.width = barW;
            const barColor = ratio > 0.66 ? 0x3fb6b0 : (ratio > 0.33 ? 0xffd36b : 0xff5a4f);
            this.hpBarFill.setFillStyle(barColor);
        }
    }

    public updateHudBarVisibility(playerX: number, playerY: number) {
        const dist = Math.hypot(this.x - playerX, this.y - playerY);
        const shouldShow = (dist <= 300 || this.isUnderAttack() || this.hp < 100) && !this.isFallen;

        if (this.hpBarBg && typeof this.hpBarBg.setVisible === 'function') {
            this.hpBarBg.setVisible(shouldShow);
        }
        if (this.hpBarFill && typeof this.hpBarFill.setVisible === 'function') {
            this.hpBarFill.setVisible(shouldShow);
        }
    }

    public isPlayerNearby(playerX: number, playerY: number, radius = 60): boolean {
        return Math.hypot(this.x - playerX, this.y - playerY) <= radius;
    }

    public getHp(): number {
        return this.hp;
    }

    public destroy() {
        if (this.glowTween) this.glowTween.stop();
        if (this.baseSprite?.destroy) this.baseSprite.destroy();
        if (this.glowSprite?.destroy) this.glowSprite.destroy();
        if (this.label?.destroy) this.label.destroy();
        if (this.hpBarBg?.destroy) this.hpBarBg.destroy();
        if (this.hpBarFill?.destroy) this.hpBarFill.destroy();
    }
}
