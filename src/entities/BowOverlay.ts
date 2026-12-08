import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { PlayerDirection } from '../core/PlayerSpriteConfig';

/**
 * BowOverlay
 *
 * Renders the small recurve bow and arms overlay attached to the Weaver.
 * Follows the snapped aim direction and charge progress per ART_ASSET_PLAN.md §4.
 *
 * Layout (32x32 frames on 96x96 sheet):
 *   Rows: 0=East, 1=North-East, 2=North
 *   Cols: 0=Rest (<0.33), 1=Half (<1.0), 2=Full (==1.0)
 */
export class BowOverlay extends Phaser.GameObjects.Sprite {
    constructor(scene: Phaser.Scene, x: number, y: number) {
        super(scene, x, y, 'bow_overlay', 0);
        if (scene.add && typeof scene.add.existing === 'function') {
            scene.add.existing(this);
        }
        this.setOrigin(0.5, 0.5);
    }

    public updateOverlay(
        playerX: number,
        playerY: number,
        aimDirection: PlayerDirection,
        charge01: number,
        playerDepth: number,
        isDead: boolean,
        isVisible: boolean
    ): void {
        if (isDead || !isVisible) {
            this.setVisible(false);
            return;
        }

        this.setVisible(true);

        const offsets = GameConfig.bow.handOffsets as Record<string, {
            row: number;
            flipX: boolean;
            flipY: boolean;
            x: number;
            y: number;
            behind: boolean;
        }>;

        const cfg = offsets[aimDirection] || offsets.south;

        this.setPosition(playerX + cfg.x, playerY + cfg.y);
        this.setFlip(cfg.flipX, cfg.flipY);
        this.setDepth(cfg.behind ? playerDepth - 1 : playerDepth + 1);

        const col = charge01 < 0.33 ? 0 : (charge01 < 1.0 ? 1 : 2);
        const frameIndex = cfg.row * 3 + col;

        if (typeof this.setFrame === 'function') {
            try {
                this.setFrame(frameIndex);
            } catch {
                // Ignore if texture is not a spritesheet in unit test mocks
            }
        }
    }
}
