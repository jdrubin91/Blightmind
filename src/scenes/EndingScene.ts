import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { GameConfig } from '../config/GameConfig';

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
        if (typeof this.scene?.bringToTop === 'function') {
            this.scene.bringToTop('EndingScene');
        }
        const { width, height } = this.scale;
        const cx = width / 2;
        const cy = height / 2;

        // Background dark vignette
        this.add.rectangle(cx, cy, width, height, 0x07040d).setOrigin(0.5);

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
            fontStyle: 'bold'
        }).setOrigin(0.5);

        this.add.text(cx, cy - 130, 'The three Blight Arteries wither into ash. The Weaver stands unbroken.', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#9a93a0',
            fontStyle: 'italic'
        }).setOrigin(0.5);

        // Stats Box
        const profile = this.worldState?.getPlayerProfile();
        const stats = profile?.stats ?? { kills: 0, deaths: 0, tunnelsPurified: 3, playTimeMs: 0 };
        const playTimeMin = Math.max(1, Math.floor(stats.playTimeMs / 60000));

        const statBoxY = cy - 20;
        this.add.rectangle(cx, statBoxY, 480, 160, 0x120c18, 0.85).setStrokeStyle(2, 0x3fb6b0, 0.6);

        const statLines = [
            `Arteries Purified:      ${stats.tunnelsPurified} / 3`,
            `Blight Spores Severed:  ${stats.kills}`,
            `Weaver Re-weaves:       ${stats.deaths}`,
            `Expedition Time:        ${playTimeMin} minutes`,
            `Neural Skills Mastered: ${profile?.neuralSkills.length ?? 0}`
        ];

        statLines.forEach((line, idx) => {
            this.add.text(cx - 200, statBoxY - 55 + idx * 26, line, {
                fontSize: '15px',
                color: '#d8d2cf',
                fontFamily: GameConfig.ui.fontFamily
            });
        });

        // Prompt instructions
        const promptText = this.add.text(cx, cy + 140, 'PRESS [SPACE] TO CONTINUE FREE ROAM   •   [ESC] FOR TITLE', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#ffd36b',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        this.tweens.add({
            targets: promptText,
            alpha: { from: 0.5, to: 1.0 },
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
