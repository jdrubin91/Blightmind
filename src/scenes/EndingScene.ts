import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { GameConfig } from '../config/GameConfig';
import { ChargeReticle } from '../ui/ChargeReticle';
import { AudioSystem } from '../systems/AudioSystem';

/**
 * EndingScene — Victory / Vertical Slice Complete Screen
 *
 * Implements Phase 6.7 & 7.7 of VERTICAL_SLICE_PLAN.md:
 * - Displays atmospheric victory art & victory message ("The Throat of the World is Cleansed")
 * - Summary of playthrough statistics:
 *     - Play Time
 *     - Enemies Defeated
 *     - Times Fallen (Deaths)
 *     - Arteries Purified (3/3)
 *     - Hollow Haven Reclaimed
 * - Action buttons:
 *     - [SPACE / ENTER] Continue Free Roam in Purified World
 *     - [ESC / T] Return to Title Screen
 */
export class EndingScene extends Phaser.Scene {
    private worldState!: WorldState;

    constructor() {
        super('EndingScene');
    }

    public init(data: any = {}) {
        this.worldState = data.worldState ?? this.registry.get('worldState');
    }

    public create() {
        ChargeReticle.restoreCanvasCursor(this.game);
        const audio = AudioSystem.getInstance(this);
        audio.setMusicSlot('victory');
        audio.setDeepPulseProximity(0);
        if (typeof this.scene?.bringToTop === 'function') {
            this.scene.bringToTop('EndingScene');
        }
        const { width, height } = this.scale;
        const cx = width / 2;
        const cy = height / 2;

        // Background dark vignette + ART-07 Victory Key Art behind readability scrim
        this.add.rectangle(cx, cy, width, height, 0x07040d).setOrigin(0.5);
        if (this.textures?.exists?.('ui_ending_bg') && typeof this.add?.image === 'function') {
            this.add.image(cx, cy, 'ui_ending_bg').setDisplaySize(width, height);
            this.add.rectangle(cx, cy, width, height, 0x07040d, 0.54).setOrigin(0.5);
        }

        // Ambient White-Root bloom glow
        const glow = this.add.circle(cx, cy - 80, 240, 0x3fb6b0, 0.15);
        this.tweens.add({
            targets: glow,
            scale: { from: 0.9, to: 1.15 },
            alpha: { from: 0.12, to: 0.22 },
            duration: 2500,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });

        // Title
        this.add.text(cx, cy - 180, 'THE DEEP-PULSE SILENCED', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '32px',
            color: '#bff7ff',
            fontStyle: 'bold',
            stroke: '#07040d',
            strokeThickness: 5
        }).setOrigin(0.5);

        this.add.text(cx, cy - 130, 'The three Blight Arteries wither into ash. The Weaver stands unbroken.', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#d8d2cf',
            fontStyle: 'italic',
            stroke: '#07040d',
            strokeThickness: 3
        }).setOrigin(0.5);

        // Stats Box
        const profile = this.worldState?.getPlayerProfile();
        const stats = profile?.stats ?? { kills: 0, deaths: 0, tunnelsPurified: 3, playTimeMs: 0 };
        const playTimeMin = Math.max(1, Math.floor(stats.playTimeMs / 60000));
        const playTimeLabel = stats.playTimeMs < 60000
            ? '< 1 minute'
            : `${playTimeMin} ${playTimeMin === 1 ? 'minute' : 'minutes'}`;
        const cellsReclaimed = this.worldState?.getHumanCellCount?.() ?? 0;

        const statBoxY = cy - 10;
        this.add.rectangle(cx, statBoxY, 500, 192, 0x120c18, 0.88).setStrokeStyle(2, GameConfig.ui.brassLight, 0.85);

        const statLines = [
            `Arteries Purified:      ${stats.tunnelsPurified} / 3`,
            `Cells Reclaimed:        ${cellsReclaimed}`,
            `Blight Spores Severed:  ${stats.kills}`,
            `Weaver Re-weaves:       ${stats.deaths}`,
            `Expedition Time:        ${playTimeLabel}`,
            `Neural Skills Mastered: ${profile?.neuralSkills.length ?? 0}`
        ];

        statLines.forEach((line, idx) => {
            this.add.text(cx - 210, statBoxY - 72 + idx * 26, line, {
                fontSize: '15px',
                color: '#d8d2cf',
                fontFamily: GameConfig.ui.fontFamily
            });
        });

        // Clickable & Keyboard Action Buttons
        const freeRoamBtn = this.add.text(cx - 128, cy + 140, '[ SPACE: CONTINUE FREE ROAM ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#ffd36b',
            backgroundColor: '#241b17',
            padding: { x: 12, y: 7 }
        }).setOrigin(0.5);
        freeRoamBtn.setInteractive?.({ useHandCursor: true });
        freeRoamBtn.on?.('pointerup', () => this.continueFreeRoam());

        const titleBtn = this.add.text(cx + 150, cy + 140, '[ ESC: RETURN TO TITLE ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#d8d2cf',
            backgroundColor: '#1b1426',
            padding: { x: 12, y: 7 }
        }).setOrigin(0.5);
        titleBtn.setInteractive?.({ useHandCursor: true });
        titleBtn.on?.('pointerup', () => this.returnToTitle());

        this.tweens?.add?.({
            targets: freeRoamBtn,
            alpha: { from: 0.75, to: 1.0 },
            duration: 800,
            yoyo: true,
            repeat: -1
        });

        // Input handling
        this.input.keyboard?.on('keydown-SPACE', () => this.continueFreeRoam());
        this.input.keyboard?.on('keydown-ENTER', () => this.continueFreeRoam());
        this.input.keyboard?.on('keydown-ESC', () => this.returnToTitle());
        this.input.keyboard?.on('keydown-T', () => this.returnToTitle());
    }

    private continueFreeRoam() {
        this.scene.stop('EndingScene');
        this.scene.resume('MainScene');
    }

    private returnToTitle() {
        this.scene.stop('EndingScene');
        this.scene.stop('MainScene');
        this.scene.stop('HudScene');
        this.scene.start('TitleScene');
    }
}
