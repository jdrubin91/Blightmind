import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { DebugFlags } from '../config/DebugFlags';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { UI_ICON_FRAMES } from '../config/AssetManifest';
import { TelemetryBuffer, formatDamageTypeLabel } from '../core/TelemetryBuffer';
import { Minimap } from '../ui/Minimap';
import { GameSettingsData, loadGameSettings, saveGameSettings } from '../core/GameSettings';
import { TouchOverlaySnapshot, isCompactPortraitViewport } from '../core/TouchInput';
import { TutorialStateSnapshot } from '../systems/TutorialSystem';
import { ChargeReticle } from '../ui/ChargeReticle';
import { HostManager } from '../core/HostManager';
import { AudioSystem } from '../systems/AudioSystem';

export type HudToastPayload = string | { message: string; durationMs?: number };

/**
 * HudScene
 * 
 * Crisp, non-zoomed overlay scene (zoom 1.0) providing diegetic weathered-brass tactical status:
 * - Top-left weathered-brass & dark-glass status card:
 *     - Scarf Integrity visual bar (crimson >= 35%, slate ash < 35%) + numeric readout
 *     - Active Arrow chip & Tracking Charges
 *     - 3-slot Trap selector pills (1:VINE, 2:GLASS, 3:NOISE)
 *     - D15 Echo-Mind adaptation chip & D11 Sparky 300px tracking pulse chip
 * - Top-right brass card:
 *     - Thread balance, Sparky readiness badge/ring, framed Minimap (depth 10), [SETTINGS / ESC] button
 * - Pause / Settings Modal (ESC when Watch is closed) with persistent `blightmind_settings`
 * - Contextual Interaction Prompt (hidden when Watch or Settings is open)
 * - Timed Toast Banner spaced cleanly below Dusk Threat (y = 44)
 * - Touch twin-stick & right-arc overlay when touch mode is active
 */
export class HudScene extends Phaser.Scene {
    private scarfText!: Phaser.GameObjects.Text;
    private scarfBarGraphics?: Phaser.GameObjects.Graphics;
    private arrowText!: Phaser.GameObjects.Text;
    private threadText!: Phaser.GameObjects.Text;
    private trapText!: Phaser.GameObjects.Text;
    private trapHeaderText?: Phaser.GameObjects.Text;
    private trapPillTexts: Phaser.GameObjects.Text[] = [];
    private trapPillIcons: Phaser.GameObjects.Sprite[] = [];
    private trapPillGraphics?: Phaser.GameObjects.Graphics;
    private arrowIcon?: Phaser.GameObjects.Sprite;
    private threadsIcon?: Phaser.GameObjects.Sprite;
    private sparkyIcon?: Phaser.GameObjects.Sprite;
    private sparkyText!: Phaser.GameObjects.Text;
    private sparkyRingGraphics?: Phaser.GameObjects.Graphics;
    private echoMindText!: Phaser.GameObjects.Text;
    private trackingPulseText!: Phaser.GameObjects.Text;
    private duskThreatText!: Phaser.GameObjects.Text;
    private promptText!: Phaser.GameObjects.Text;
    private toastText!: Phaser.GameObjects.Text;
    private settingsButton?: Phaser.GameObjects.Text;
    private minimap?: Minimap;
    private debugText?: Phaser.GameObjects.Text;
    private touchOverlayGraphics?: Phaser.GameObjects.Graphics;
    private touchButtonLabels: Phaser.GameObjects.Text[] = [];
    private leftStickBase?: Phaser.GameObjects.Image;
    private leftStickKnob?: Phaser.GameObjects.Image;
    private rightStickBase?: Phaser.GameObjects.Image;
    private rightStickKnob?: Phaser.GameObjects.Image;
    private hasUiIcons: boolean = false;
    private tutorialBg?: Phaser.GameObjects.Graphics;
    private tutorialText?: Phaser.GameObjects.Text;
    private tutorialState: TutorialStateSnapshot | null = null;
    private portraitTipText?: Phaser.GameObjects.Text;
    private portraitTipDismissed: boolean = false;
    private isCompactPortrait: boolean = false;

    private toastTimer?: Phaser.Time.TimerEvent;
    private activeInteractPrompt: string = '';
    private lastScarfKey: string = '';
    private lastTrapKey: string = '';
    private lastWatchClosedAt: number = 0;

    // Pause / Settings Modal state
    private settingsOpen: boolean = false;
    private pausedGameplaySceneKey: string | null = null;
    private settingsModalObjects: Array<{ setVisible?: (v: boolean) => any }> = [];
    private currentSettings: GameSettingsData = loadGameSettings();
    private masterValText?: Phaser.GameObjects.Text;
    private sfxValText?: Phaser.GameObjects.Text;
    private ambienceValText?: Phaser.GameObjects.Text;
    private shakeToggleText?: Phaser.GameObjects.Text;
    private aimSnapToggleText?: Phaser.GameObjects.Text;
    private tutorialToggleText?: Phaser.GameObjects.Text;

    private onInteractPromptHandler?: (prompt: string) => void;
    private onHudToastHandler?: (payload: HudToastPayload) => void;
    private onTerritoryUpdatedHandler?: () => void;
    private onTaggedPulseHandler?: (payload: { active: boolean; count: number; nearestDist: number | null }) => void;
    private onBlightNightWarningHandler?: (payload: { pending?: boolean; active?: boolean; remainingMs?: number }) => void;
    private onBlightNightStartedHandler?: () => void;
    private onBlightNightEndedHandler?: () => void;
    private onWatchClosedHandler?: () => void;
    private onTutorialUpdatedHandler?: (state: TutorialStateSnapshot) => void;
    private onEscKeyHandler?: () => void;

    constructor() {
        super('HudScene');
    }

    public create(): void {
        const width = this.cameras?.main?.width ?? 1280;
        const height = this.cameras?.main?.height ?? 720;
        this.cameras?.main?.setZoom?.(1);

        this.settingsOpen = false;
        this.pausedGameplaySceneKey = null;
        this.settingsModalObjects = [];
        this.trapPillTexts = [];
        this.trapPillIcons = [];
        this.arrowIcon = undefined;
        this.threadsIcon = undefined;
        this.sparkyIcon = undefined;
        this.leftStickBase = undefined;
        this.leftStickKnob = undefined;
        this.rightStickBase = undefined;
        this.rightStickKnob = undefined;
        this.touchButtonLabels = [];
        this.activeInteractPrompt = '';
        this.lastScarfKey = '';
        this.lastTrapKey = '';
        this.tutorialState = null;
        this.portraitTipDismissed = false;
        this.isCompactPortrait = isCompactPortraitViewport() || isCompactPortraitViewport(width, height);
        this.currentSettings = loadGameSettings(this.registry);
        this.hasUiIcons = Boolean(this.textures?.exists?.('ui_icons') && typeof this.add?.sprite === 'function');

        const compactScale = this.isCompactPortrait ? GameConfig.ui.hudCompactScale : 1;
        const px = (n: number) => Math.round(n * compactScale);
        const topLeftCardW = this.hasUiIcons ? px(398) : px(368);

        // Top-Left Weathered-Brass & Dark-Glass Tactical Status Card
        const topLeftBg = this.add.graphics?.();
        if (topLeftBg) {
            topLeftBg.setDepth?.(1);
            topLeftBg.setScrollFactor?.(0);
            topLeftBg.fillStyle(GameConfig.ui.darkGlass, 0.88);
            topLeftBg.fillRect(12, 12, topLeftCardW, px(96));
            topLeftBg.lineStyle?.(2, GameConfig.ui.brassLight, 0.95);
            topLeftBg.strokeRect?.(12, 12, topLeftCardW, px(96));
            topLeftBg.lineStyle?.(1, GameConfig.ui.brassDark, 0.75);
            topLeftBg.strokeRect?.(15, 15, topLeftCardW - 6, px(96) - 6);
        }

        this.scarfText = this.add.text(20, 18, 'SCARF: 100 / 100', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(15)}px`,
            color: '#e2d7c5'
        }).setDepth(3);

        this.scarfBarGraphics = this.add.graphics?.();
        this.scarfBarGraphics?.setDepth?.(3);
        this.scarfBarGraphics?.setScrollFactor?.(0);
        this.drawScarfBar(100, 100);

        const arrowIconPad = this.hasUiIcons ? px(20) : 0;
        if (this.hasUiIcons) {
            this.arrowIcon = this.add.sprite(20, 12 + px(42), 'ui_icons', UI_ICON_FRAMES.damage_arrow)
                .setOrigin(0, 0.5)
                .setScale(compactScale)
                .setDepth(3);
        }

        this.arrowText = this.add.text(20 + arrowIconPad, 12 + px(32), 'ARROW: WHITE-ROOT DAMAGE [Q]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(13)}px`,
            color: '#93b589',
            backgroundColor: '#1b1626cc',
            padding: { x: 6, y: 3 }
        }).setDepth(3);

        this.trapHeaderText = this.add.text(20, 12 + px(62), 'TRAPS [T]:', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(12)}px`,
            color: '#d9ccb8'
        }).setDepth(3);

        // Kept synced for HudScene/TrapSystem contract while 3-slot brass pills render visually
        this.trapText = this.add.text(20, 12 + px(62), 'TRAPS [T]: [1:VINE(3)] 2:GLASS(3) 3:NOISE(3)', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(12)}px`,
            color: '#d9ccb8'
        }).setDepth(3).setVisible(false);

        this.trapPillGraphics = this.add.graphics?.();
        this.trapPillGraphics?.setDepth?.(2);
        this.trapPillGraphics?.setScrollFactor?.(0);

        const pillStep = this.hasUiIcons ? 104 : 92;
        const pillTextOffset = this.hasUiIcons ? 20 : 4;
        const pillDefaults = ['1:VINE(3)', '2:GLASS(3)', '3:NOISE(3)'];
        const trapIconFrames = [UI_ICON_FRAMES.vine_snare, UI_ICON_FRAMES.glass_spikes, UI_ICON_FRAMES.noisemaker];
        pillDefaults.forEach((label, idx) => {
            const boxX = 12 + px(82 + idx * pillStep);
            if (this.hasUiIcons) {
                const ic = this.add.sprite(boxX + px(10), 12 + px(69), 'ui_icons', trapIconFrames[idx])
                    .setOrigin(0.5, 0.5)
                    .setScale(0.8 * compactScale)
                    .setDepth(3);
                this.trapPillIcons.push(ic);
            }
            const pill = this.add.text(boxX + px(pillTextOffset), 12 + px(61), label, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: `${px(12)}px`,
                color: idx === 0 ? '#fff2d6' : '#9c8f7d'
            }).setDepth(3);
            this.trapPillTexts.push(pill);
        });
        this.drawTrapPills('vineSnare');

        // D15: Telegraphed Echo-Mind Adaptive Resistance Chip
        this.echoMindText = this.add.text(20, 12 + px(102), '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(12)}px`,
            color: '#e08cff',
            backgroundColor: '#1d1029dd',
            padding: { x: 8, y: 4 }
        }).setDepth(5).setVisible(false);

        // D11: Sparky 300px Tracking Proximity Indicator
        this.trackingPulseText = this.add.text(20, 12 + px(128), '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(12)}px`,
            color: '#3fb6b0',
            backgroundColor: '#101d22dd',
            padding: { x: 8, y: 4 }
        }).setDepth(5).setVisible(false);

        // D13: Dusk Threat / Blight Night Countdown Banner
        this.duskThreatText = this.add.text(width / 2, 10, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(13)}px`,
            color: '#ff9a3c',
            backgroundColor: '#1c1020e6',
            padding: { x: 10, y: 4 }
        }).setOrigin(0.5, 0).setDepth(28).setVisible(false);

        // Top-Right Weathered-Brass Card: Economy, Sparky Readiness, Minimap
        const cardW = px(240);
        const cardH = px(190);
        const topRightBg = this.add.graphics?.();
        if (topRightBg) {
            topRightBg.setDepth?.(1);
            topRightBg.setScrollFactor?.(0);
            topRightBg.fillStyle(GameConfig.ui.darkGlass, 0.88);
            topRightBg.fillRect(width - cardW - 12, 12, cardW, cardH);
            topRightBg.lineStyle?.(2, GameConfig.ui.brassLight, 0.95);
            topRightBg.strokeRect?.(width - cardW - 12, 12, cardW, cardH);
            topRightBg.lineStyle?.(1, GameConfig.ui.brassDark, 0.75);
            topRightBg.strokeRect?.(width - cardW - 9, 15, cardW - 6, cardH - 6);
        }

        this.threadText = this.add.text(width - 20, 18, 'THREADS: 0', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(15)}px`,
            color: '#f2c14e'
        }).setOrigin(1, 0).setDepth(3);

        if (this.hasUiIcons) {
            this.threadsIcon = this.add.sprite(width - 20, 18 + px(9), 'ui_icons', UI_ICON_FRAMES.threads)
                .setOrigin(1, 0.5)
                .setScale(compactScale)
                .setDepth(3);
            this.syncThreadsIconPosition();
        }

        this.sparkyText = this.add.text(width - 12 - px(30), 12 + px(36), 'SPARKY: READY', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(13)}px`,
            color: '#ffdd66'
        }).setOrigin(1, 0).setDepth(3);

        this.sparkyRingGraphics = this.add.graphics?.();
        this.sparkyRingGraphics?.setDepth?.(3);
        this.sparkyRingGraphics?.setScrollFactor?.(0);
        this.drawSparkyBadge(true);

        if (this.hasUiIcons) {
            this.sparkyIcon = this.add.sprite(width - 12 - px(14), 12 + px(44), 'ui_icons', UI_ICON_FRAMES.sparky)
                .setOrigin(0.5, 0.5)
                .setScale(0.8 * compactScale)
                .setDepth(4);
        }

        const worldState: WorldState | undefined = this.registry?.get?.('worldState');
        if (worldState) {
            const minimapSize = GameConfig.ui.minimapSize;
            const pad = GameConfig.ui.minimapPadding;
            const minimapX = width - pad * compactScale - (minimapSize * compactScale) / 2 - 2;
            const minimapY = 12 + px(80) + (minimapSize * compactScale) / 2 + 2;
            this.minimap = new Minimap(this, minimapX, minimapY, worldState);
            this.minimap.setScale?.(compactScale);
            this.minimap.setDepth(10);
        }

        // Settings / Pause button neatly below top-right card
        this.settingsButton = this.add.text(width - 14, 12 + cardH + 8, '[SETTINGS / ESC]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(12)}px`,
            color: '#e5bc73',
            backgroundColor: '#1a1424ee',
            padding: { x: 8, y: 4 }
        }).setOrigin(1, 0).setDepth(20);
        this.settingsButton.setInteractive?.({ useHandCursor: true });
        this.settingsButton.on?.('pointerup', () => this.toggleSettingsModal());
        this.settingsButton.on?.('pointerover', () => this.settingsButton?.setColor('#ffffff'));
        this.settingsButton.on?.('pointerout', () => this.settingsButton?.setColor('#e5bc73'));

        // Portrait orientation dismissible brass tip (positioned below top-left card bottom edge at y=148)
        this.portraitTipText = this.add.text(width / 2, 148, 'Rotate device for wider view  [✕]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(12)}px`,
            color: '#f2d9a2',
            backgroundColor: '#1c1528ee',
            padding: { x: 12, y: 5 }
        })
            .setOrigin(0.5, 0)
            .setDepth(29)
            .setVisible(this.isCompactPortrait);
        this.portraitTipText.setInteractive?.({ useHandCursor: true });
        this.portraitTipText.on?.('pointerup', () => this.dismissPortraitTip());

        // Top Center: Timed Lore / Status Toast Banner spaced cleanly below duskThreatText (y = 44)
        this.toastText = this.add.text(width / 2, GameConfig.ui.toastY, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(15)}px`,
            color: '#f3e5c8',
            backgroundColor: '#1b1426e6',
            padding: { x: 14, y: 6 }
        })
            .setOrigin(0.5, 0)
            .setDepth(30)
            .setVisible(false);

        // Mid-Bottom Brass Tutorial Hint Pill (above interact prompt, clear of top cards & Watch/Settings)
        this.tutorialBg = this.add.graphics?.();
        this.tutorialBg?.setDepth?.(23);
        this.tutorialBg?.setScrollFactor?.(0);
        this.tutorialBg?.setVisible?.(false);

        this.tutorialText = this.add.text(width / 2, height - GameConfig.ui.tutorialBannerYOffset, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(14)}px`,
            color: '#f2d9a2',
            align: 'center',
            wordWrap: { width: Math.min(580, width - 48) }
        })
            .setOrigin(0.5)
            .setDepth(24)
            .setVisible(false);

        // Bottom Center: Persistent Contextual Interaction Prompt
        this.promptText = this.add.text(width / 2, height - 70, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${px(18)}px`,
            color: '#ffffaa',
            backgroundColor: '#231d30ee',
            padding: { x: 16, y: 8 }
        })
            .setOrigin(0.5)
            .setDepth(25)
            .setVisible(false);

        // Debug overlay
        if (DebugFlags.enabled) {
            this.debugText = this.add.text(20, height - 40, 'DEBUG MODE ACTIVE', {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '12px',
                color: '#66ff88',
                backgroundColor: '#0b0a10cc',
                padding: { x: 6, y: 4 }
            }).setDepth(20);
        }

        // Touch twin-stick overlay graphics (visible only when TouchInput is enabled)
        this.touchOverlayGraphics = this.add.graphics?.();
        this.touchOverlayGraphics?.setDepth?.(18);
        this.touchOverlayGraphics?.setScrollFactor?.(0);

        // Build Pause / Settings Modal (initially hidden)
        this.buildSettingsModal(width, height);

        // ESC toggles Pause/Settings when Watch is not open
        this.onEscKeyHandler = () => {
            const watchOpen = Boolean(this.scene?.isActive?.('WeaversWatch'));
            const endingOpen = Boolean(this.scene?.isActive?.('EndingScene'));
            if (watchOpen || endingOpen) return;
            if (Date.now() - this.lastWatchClosedAt < 100) return;
            this.toggleSettingsModal();
        };
        this.input?.keyboard?.on?.('keydown-ESC', this.onEscKeyHandler);

        // Global event listeners
        this.onInteractPromptHandler = (prompt: string) => {
            this.activeInteractPrompt = prompt || '';
            const watchOpen = Boolean(this.scene?.isActive?.('WeaversWatch'));
            if (this.activeInteractPrompt && !watchOpen && !this.settingsOpen) {
                this.promptText.setText(this.activeInteractPrompt);
                this.promptText.setVisible(true);
            } else {
                this.promptText.setVisible(false);
            }
        };
        this.onHudToastHandler = (payload: HudToastPayload) => {
            const message = typeof payload === 'string' ? payload : payload?.message ?? '';
            const durationMs = typeof payload === 'object' && payload !== null ? payload.durationMs : undefined;
            this.showToast(message, durationMs);
        };
        this.onTerritoryUpdatedHandler = () => {
            this.minimap?.updateMap();
        };
        this.onTaggedPulseHandler = (payload) => {
            if (!this.trackingPulseText) return;
            if (payload?.active) {
                const distLabel = payload.nearestDist !== null && Number.isFinite(payload.nearestDist)
                    ? `${Math.round(payload.nearestDist)}px`
                    : '<=300px';
                this.trackingPulseText.setText(`SPARKY PING: TAGGED PREY (${payload.count}) [${distLabel}]`);
                this.trackingPulseText.setColor(payload.count > 0 ? '#ff6677' : '#3fb6b0');
                this.trackingPulseText.setVisible(true);
            } else {
                this.trackingPulseText.setVisible(false);
            }
        };
        this.onBlightNightWarningHandler = (payload) => {
            if (!this.duskThreatText) return;
            if (payload?.active && typeof payload.remainingMs === 'number' && payload.remainingMs > 0) {
                const totalSec = Math.ceil(payload.remainingMs / 1000);
                const mins = Math.floor(totalSec / 60);
                const secs = totalSec % 60;
                const timeStr = mins > 0 ? `${mins}m ${secs.toString().padStart(2, '0')}s` : `${secs}s`;
                this.duskThreatText.setText(`DUSK THREAT: BLIGHT NIGHT IN ${timeStr}`);
                this.duskThreatText.setColor('#ff9a3c');
                this.duskThreatText.setVisible(true);
            } else if (payload?.pending) {
                this.duskThreatText.setText('DUSK THREAT: RETURN TO HOLLOW HAVEN TO PREPARE');
                this.duskThreatText.setColor('#e08cff');
                this.duskThreatText.setVisible(true);
            } else {
                this.duskThreatText.setVisible(false);
            }
        };
        this.onBlightNightStartedHandler = () => {
            if (!this.duskThreatText) return;
            this.duskThreatText.setText('BLIGHT NIGHT: DEFEND THE HEART-STONE');
            this.duskThreatText.setColor('#ff3355');
            this.duskThreatText.setVisible(true);
        };
        this.onBlightNightEndedHandler = () => {
            this.duskThreatText?.setVisible(false);
        };
        this.onWatchClosedHandler = () => {
            this.lastWatchClosedAt = Date.now();
        };
        this.onTutorialUpdatedHandler = (state: TutorialStateSnapshot) => {
            this.tutorialState = state;
            this.refreshTutorialBanner();
        };

        this.game.events.on(Events.HUD_INTERACT_PROMPT, this.onInteractPromptHandler);
        this.game.events.on(Events.HUD_PROMPT, this.onHudToastHandler);
        this.game.events.on(Events.TERRITORY_UPDATED, this.onTerritoryUpdatedHandler);
        this.game.events.on(Events.TAGGED_ENEMY_PULSE, this.onTaggedPulseHandler);
        this.game.events.on(Events.BLIGHT_NIGHT_WARNING, this.onBlightNightWarningHandler);
        this.game.events.on(Events.BLIGHT_NIGHT_STARTED, this.onBlightNightStartedHandler);
        this.game.events.on(Events.BLIGHT_NIGHT_ENDED, this.onBlightNightEndedHandler);
        this.game.events.on(Events.WATCH_CLOSED, this.onWatchClosedHandler);
        this.game.events.on(Events.TUTORIAL_UPDATED, this.onTutorialUpdatedHandler);

        const initialMain = this.scene?.get?.('MainScene') as any;
        if (initialMain?.getTutorialState) {
            this.tutorialState = initialMain.getTutorialState();
            this.refreshTutorialBanner();
        }

        this.events?.on?.('shutdown', () => {
            if (this.onInteractPromptHandler) this.game?.events?.off?.(Events.HUD_INTERACT_PROMPT, this.onInteractPromptHandler);
            if (this.onHudToastHandler) this.game?.events?.off?.(Events.HUD_PROMPT, this.onHudToastHandler);
            if (this.onTerritoryUpdatedHandler) this.game?.events?.off?.(Events.TERRITORY_UPDATED, this.onTerritoryUpdatedHandler);
            if (this.onTaggedPulseHandler) this.game?.events?.off?.(Events.TAGGED_ENEMY_PULSE, this.onTaggedPulseHandler);
            if (this.onBlightNightWarningHandler) this.game?.events?.off?.(Events.BLIGHT_NIGHT_WARNING, this.onBlightNightWarningHandler);
            if (this.onBlightNightStartedHandler) this.game?.events?.off?.(Events.BLIGHT_NIGHT_STARTED, this.onBlightNightStartedHandler);
            if (this.onBlightNightEndedHandler) this.game?.events?.off?.(Events.BLIGHT_NIGHT_ENDED, this.onBlightNightEndedHandler);
            if (this.onWatchClosedHandler) this.game?.events?.off?.(Events.WATCH_CLOSED, this.onWatchClosedHandler);
            if (this.onTutorialUpdatedHandler) this.game?.events?.off?.(Events.TUTORIAL_UPDATED, this.onTutorialUpdatedHandler);
            if (this.onEscKeyHandler) this.input?.keyboard?.off?.('keydown-ESC', this.onEscKeyHandler);
            this.toastTimer?.remove?.(false);
            this.toastTimer = undefined;
            this.touchButtonLabels = [];
            this.trapPillTexts = [];
            this.trapPillIcons.forEach(ic => ic.destroy?.());
            this.trapPillIcons = [];
            this.arrowIcon?.destroy?.();
            this.arrowIcon = undefined;
            this.threadsIcon?.destroy?.();
            this.threadsIcon = undefined;
            this.sparkyIcon?.destroy?.();
            this.sparkyIcon = undefined;
            this.leftStickBase?.destroy?.();
            this.leftStickKnob?.destroy?.();
            this.rightStickBase?.destroy?.();
            this.rightStickKnob?.destroy?.();
            this.leftStickBase = undefined;
            this.leftStickKnob = undefined;
            this.rightStickBase = undefined;
            this.rightStickKnob = undefined;
            this.settingsModalObjects = [];
            this.minimap = undefined;
            this.tutorialBg = undefined;
            this.tutorialText = undefined;
            this.portraitTipText = undefined;
        });
    }

    private drawScarfBar(hp: number, maxHp: number): void {
        if (!this.scarfBarGraphics) return;
        const key = `${hp}/${maxHp}/${this.isCompactPortrait ? 1 : 0}`;
        if (key === this.lastScarfKey) return;
        this.lastScarfKey = key;

        const scale = this.isCompactPortrait ? GameConfig.ui.hudCompactScale : 1;
        const barX = 12 + Math.round(174 * scale);
        const barY = 12 + Math.round(8 * scale);
        const barW = Math.round(182 * scale);
        const barH = Math.round(12 * scale);
        const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
        const fillColor = ratio >= GameConfig.ui.scarfLowThreshold
            ? GameConfig.ui.scarfHealthyColor
            : GameConfig.ui.scarfLowColor;

        this.scarfBarGraphics.clear();
        this.scarfBarGraphics.fillStyle(0x0b0910, 1);
        this.scarfBarGraphics.fillRect(barX, barY, barW, barH);
        this.scarfBarGraphics.fillStyle(fillColor, 1);
        this.scarfBarGraphics.fillRect(barX + 1, barY + 1, Math.max(0, Math.round((barW - 2) * ratio)), barH - 2);
        this.scarfBarGraphics.lineStyle?.(1, GameConfig.ui.brassLight, 0.95);
        this.scarfBarGraphics.strokeRect?.(barX, barY, barW, barH);
    }

    private drawTrapPills(selected: string): void {
        if (!this.trapPillGraphics) return;
        this.trapPillGraphics.clear();
        const scale = this.isCompactPortrait ? GameConfig.ui.hudCompactScale : 1;
        const pillStep = this.hasUiIcons ? 104 : 92;
        const pillW = this.hasUiIcons ? 100 : 88;
        const slots = ['vineSnare', 'glassSpikes', 'noisemaker'];
        slots.forEach((slot, idx) => {
            const px = 12 + Math.round((82 + idx * pillStep) * scale);
            const py = 12 + Math.round(58 * scale);
            const pw = Math.round(pillW * scale);
            const ph = Math.round(22 * scale);
            const isSel = selected === slot;
            this.trapPillGraphics!.fillStyle(isSel ? 0x2d2118 : 0x171322, 0.95);
            this.trapPillGraphics!.fillRect(px, py, pw, ph);
            this.trapPillGraphics!.lineStyle?.(isSel ? 2 : 1, isSel ? GameConfig.ui.brassLight : GameConfig.ui.brassDark, 1);
            this.trapPillGraphics!.strokeRect?.(px, py, pw, ph);
        });
    }

    private drawSparkyBadge(ready: boolean): void {
        if (!this.sparkyRingGraphics) return;
        const width = this.cameras?.main?.width ?? 1280;
        const scale = this.isCompactPortrait ? GameConfig.ui.hudCompactScale : 1;
        const cx = width - 12 - Math.round(14 * scale);
        const cy = 12 + Math.round(44 * scale);
        const innerR = Math.round(7 * scale);
        const outerR = Math.round(9 * scale);
        this.sparkyRingGraphics.clear();
        this.sparkyRingGraphics.fillStyle(ready ? 0x3fb6b0 : 0x3a3245, 0.9);
        this.sparkyRingGraphics.fillCircle?.(cx, cy, innerR);
        this.sparkyRingGraphics.lineStyle?.(2, ready ? 0xffdd66 : GameConfig.ui.brassDark, 1);
        this.sparkyRingGraphics.strokeCircle?.(cx, cy, outerR);
    }

    // ─── Pause / Settings Modal ───────────────────────────────────────────────

    private buildSettingsModal(width: number, height: number): void {
        this.settingsModalObjects = [];
        const cx = width / 2;
        const cy = height / 2;
        const modalW = 580;
        const modalH = 480;
        const left = cx - modalW / 2;
        const top = cy - modalH / 2;

        const backdrop = this.add.rectangle(cx, cy, width, height, 0x050408, 0.78)
            .setOrigin?.(0.5)
            ?.setDepth?.(48);
        const panel = this.add.rectangle(cx, cy, modalW, modalH, GameConfig.ui.darkGlass, 0.98)
            .setOrigin?.(0.5)
            ?.setDepth?.(49);
        (panel as any)?.setStrokeStyle?.(2, GameConfig.ui.brassLight, 1);

        const title = this.add.text(cx, top + 28, "WEAVER'S SETTINGS", {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '20px',
            color: '#f2d9a2',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(50);

        this.settingsModalObjects.push(backdrop, panel, title);

        const addVolumeRow = (
            rowY: number,
            label: string,
            key: 'masterVolume' | 'sfxVolume' | 'ambienceVolume'
        ): Phaser.GameObjects.Text => {
            const lbl = this.add.text(left + 32, rowY, label, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                color: '#d9ccb8'
            }).setDepth(50);

            const minus = this.add.text(left + 250, rowY - 2, '[-]', {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                color: '#e5bc73',
                backgroundColor: '#231a16',
                padding: { x: 8, y: 2 }
            }).setDepth(50);
            minus.setInteractive?.({ useHandCursor: true });
            minus.on?.('pointerup', () => this.adjustVolume(key, -0.1));

            const val = this.add.text(left + 318, rowY, `${Math.round(this.currentSettings[key] * 100)}%`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                color: '#fff2d6'
            }).setOrigin(0.5, 0).setDepth(50);

            const plus = this.add.text(left + 356, rowY - 2, '[+]', {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                color: '#e5bc73',
                backgroundColor: '#231a16',
                padding: { x: 8, y: 2 }
            }).setDepth(50);
            plus.setInteractive?.({ useHandCursor: true });
            plus.on?.('pointerup', () => this.adjustVolume(key, 0.1));

            this.settingsModalObjects.push(lbl, minus, val, plus);
            return val;
        };

        this.masterValText = addVolumeRow(top + 66, 'Master Volume', 'masterVolume');
        this.sfxValText = addVolumeRow(top + 100, 'SFX Volume', 'sfxVolume');
        this.ambienceValText = addVolumeRow(top + 134, 'Ambience Volume', 'ambienceVolume');

        const shakeLbl = this.add.text(left + 32, top + 174, 'Screen Shake', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#d9ccb8'
        }).setDepth(50);
        this.shakeToggleText = this.add.text(left + 250, top + 172, this.formatBoolBadge(this.currentSettings.screenShake), {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: this.currentSettings.screenShake ? '#66ffaa' : '#ff8888',
            backgroundColor: '#231a16',
            padding: { x: 10, y: 2 }
        }).setDepth(50);
        this.shakeToggleText.setInteractive?.({ useHandCursor: true });
        this.shakeToggleText.on?.('pointerup', () => this.toggleSettingFlag('screenShake'));

        const snapLbl = this.add.text(left + 32, top + 208, 'Mobile Aim-Snap Assist', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#d9ccb8'
        }).setDepth(50);
        this.aimSnapToggleText = this.add.text(left + 250, top + 206, this.formatBoolBadge(this.currentSettings.mobileAimSnap), {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: this.currentSettings.mobileAimSnap ? '#66ffaa' : '#ff8888',
            backgroundColor: '#231a16',
            padding: { x: 10, y: 2 }
        }).setDepth(50);
        this.aimSnapToggleText.setInteractive?.({ useHandCursor: true });
        this.aimSnapToggleText.on?.('pointerup', () => this.toggleSettingFlag('mobileAimSnap'));

        const controlsHeader = this.add.text(left + 32, top + 286, 'EXPEDITION CONTROLS', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#e5bc73',
            fontStyle: 'bold'
        }).setDepth(50);

        const controlsBody = this.add.text(left + 32, top + 308, [
            '• Move: WASD | Aim/Bow: Mouse/F | Dodge: Space | Interact: E',
            '• Arrows: Q / Wheel | Watch: TAB | Traps: 1/2/3 + T',
            '• Hollow Haven Build: Z Wall, X Sentry, C Spikes, V Pit, B Repair'
        ].join('\n'), {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '12px',
            color: '#bfb3a0',
            lineSpacing: 6
        }).setDepth(50);

        const tutorialLbl = this.add.text(left + 32, top + 244, 'Onboarding Hints', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#d9ccb8'
        }).setDepth(50);
        this.tutorialToggleText = this.add.text(left + 250, top + 242, this.getTutorialToggleLabel(), {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#e5bc73',
            backgroundColor: '#231a16',
            padding: { x: 10, y: 2 }
        }).setDepth(50);
        this.tutorialToggleText.setInteractive?.({ useHandCursor: true });
        this.tutorialToggleText.on?.('pointerup', () => this.toggleTutorialSetting());

        const resumeBtn = this.add.text(cx - 122, top + modalH - 36, '[ RESUME (ESC) ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#fff2d6',
            backgroundColor: '#3d2d1d',
            padding: { x: 16, y: 7 }
        }).setOrigin(0.5).setDepth(50);
        resumeBtn.setInteractive?.({ useHandCursor: true });
        resumeBtn.on?.('pointerup', () => this.closeSettingsModal());

        const saveQuitBtn = this.add.text(cx + 124, top + modalH - 36, '[ SAVE & QUIT TO TITLE ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#ffd38a',
            backgroundColor: '#331d22',
            padding: { x: 16, y: 7 }
        }).setOrigin(0.5).setDepth(50);
        saveQuitBtn.setInteractive?.({ useHandCursor: true });
        saveQuitBtn.on?.('pointerup', () => this.saveAndQuitToTitle());

        this.settingsModalObjects.push(
            shakeLbl,
            this.shakeToggleText,
            snapLbl,
            this.aimSnapToggleText,
            tutorialLbl,
            this.tutorialToggleText,
            controlsHeader,
            controlsBody,
            resumeBtn,
            saveQuitBtn
        );

        this.setSettingsModalVisible(false);
    }

    private formatBoolBadge(val: boolean): string {
        return val ? '[ ON ]' : '[ OFF ]';
    }

    private setSettingsModalVisible(visible: boolean): void {
        for (const obj of this.settingsModalObjects) {
            obj?.setVisible?.(visible);
        }
    }

    public adjustVolume(key: 'masterVolume' | 'sfxVolume' | 'ambienceVolume', delta: number): GameSettingsData {
        const nextVal = Math.max(0, Math.min(1, Math.round((this.currentSettings[key] + delta) * 10) / 10));
        this.currentSettings = saveGameSettings({ [key]: nextVal }, this.registry);
        this.refreshSettingsModalTexts();
        this.game?.events?.emit?.(Events.SETTINGS_CHANGED, this.currentSettings);
        AudioSystem.playFromScene(this, 'sfx_ui_move');
        return this.currentSettings;
    }

    public toggleSettingFlag(key: 'screenShake' | 'mobileAimSnap'): GameSettingsData {
        this.currentSettings = saveGameSettings({ [key]: !this.currentSettings[key] }, this.registry);
        this.refreshSettingsModalTexts();
        this.game?.events?.emit?.(Events.SETTINGS_CHANGED, this.currentSettings);
        AudioSystem.playFromScene(this, 'sfx_ui_select');
        return this.currentSettings;
    }

    private getTutorialToggleLabel(): string {
        const worldState: WorldState | undefined = this.registry?.get?.('worldState');
        const prog = worldState?.getTutorialProgress?.();
        const isSkippedOrDone = Boolean(prog?.skipped || prog?.completed || !this.currentSettings.showTutorial);
        return isSkippedOrDone ? '[ RESTART TUTORIAL ]' : '[ SKIP TUTORIAL ]';
    }

    public toggleTutorialSetting(): void {
        const worldState: WorldState | undefined = this.registry?.get?.('worldState');
        const prog = worldState?.getTutorialProgress?.();
        const isSkippedOrDone = Boolean(prog?.skipped || prog?.completed || !this.currentSettings.showTutorial);

        if (isSkippedOrDone) {
            this.currentSettings = saveGameSettings({ showTutorial: true }, this.registry);
            worldState?.setTutorialProgress?.({ currentStep: 0, completed: false, skipped: false });
            this.game?.events?.emit?.(Events.TUTORIAL_RESTART);
        } else {
            this.currentSettings = saveGameSettings({ showTutorial: false }, this.registry);
            worldState?.setTutorialProgress?.({ skipped: true });
            this.game?.events?.emit?.(Events.TUTORIAL_SKIP);
        }

        this.refreshSettingsModalTexts();
        this.game?.events?.emit?.(Events.SETTINGS_CHANGED, this.currentSettings);
        AudioSystem.playFromScene(this, 'sfx_ui_select');
    }

    public saveAndQuitToTitle(): void {
        const mainScene: any = this.scene?.get?.('MainScene');
        mainScene?.syncProfileToWorldState?.();

        const hostManager: HostManager | undefined = this.registry?.get?.('hostManager');
        hostManager?.saveState?.();

        this.settingsOpen = false;
        this.pausedGameplaySceneKey = null;
        this.registry?.set?.('settingsOpen', false);
        this.setSettingsModalVisible(false);
        ChargeReticle.restoreCanvasCursor(this.game);

        if (this.scene?.isActive?.('WeaversWatch') || this.scene?.isPaused?.('WeaversWatch')) {
            this.scene.stop('WeaversWatch');
        }
        if (this.scene?.isActive?.('DungeonScene') || this.scene?.isPaused?.('DungeonScene')) {
            this.scene.stop('DungeonScene');
        }
        this.scene?.stop?.('MainScene');
        this.scene?.stop?.('HudScene');
        this.scene?.start?.('TitleScene');
    }

    private refreshSettingsModalTexts(): void {
        this.masterValText?.setText(`${Math.round(this.currentSettings.masterVolume * 100)}%`);
        this.sfxValText?.setText(`${Math.round(this.currentSettings.sfxVolume * 100)}%`);
        this.ambienceValText?.setText(`${Math.round(this.currentSettings.ambienceVolume * 100)}%`);
        this.shakeToggleText?.setText(this.formatBoolBadge(this.currentSettings.screenShake));
        this.shakeToggleText?.setColor(this.currentSettings.screenShake ? '#66ffaa' : '#ff8888');
        this.aimSnapToggleText?.setText(this.formatBoolBadge(this.currentSettings.mobileAimSnap));
        this.aimSnapToggleText?.setColor(this.currentSettings.mobileAimSnap ? '#66ffaa' : '#ff8888');
        this.tutorialToggleText?.setText(this.getTutorialToggleLabel());
    }

    public isSettingsOpen(): boolean {
        return this.settingsOpen;
    }

    public getSettings(): GameSettingsData {
        return { ...this.currentSettings };
    }

    public openSettingsModal(): void {
        if (this.settingsOpen) return;
        this.settingsOpen = true;
        this.currentSettings = loadGameSettings(this.registry);
        this.refreshSettingsModalTexts();
        this.setSettingsModalVisible(true);
        this.promptText?.setVisible(false);
        this.refreshTutorialBanner();
        this.registry?.set?.('settingsOpen', true);
        ChargeReticle.restoreCanvasCursor(this.game);

        const dungeonActive = Boolean(this.scene?.isActive?.('DungeonScene'));
        const mainActive = Boolean(this.scene?.isActive?.('MainScene'));
        this.pausedGameplaySceneKey = dungeonActive ? 'DungeonScene' : mainActive ? 'MainScene' : null;
        if (this.pausedGameplaySceneKey) {
            this.scene?.pause?.(this.pausedGameplaySceneKey);
        }
        this.game?.events?.emit?.(Events.SETTINGS_MODAL_TOGGLED, true);
        AudioSystem.playFromScene(this, 'sfx_ui_select');
    }

    public closeSettingsModal(): void {
        if (!this.settingsOpen) return;
        this.settingsOpen = false;
        AudioSystem.playFromScene(this, 'sfx_ui_back');
        this.setSettingsModalVisible(false);
        this.registry?.set?.('settingsOpen', false);

        if (this.pausedGameplaySceneKey) {
            this.scene?.resume?.(this.pausedGameplaySceneKey);
            this.pausedGameplaySceneKey = null;
        }
        const watchOpen = Boolean(this.scene?.isActive?.('WeaversWatch'));
        if (this.activeInteractPrompt && !watchOpen) {
            this.promptText?.setText(this.activeInteractPrompt);
            this.promptText?.setVisible(true);
        }
        this.refreshTutorialBanner();
        this.game?.events?.emit?.(Events.SETTINGS_MODAL_TOGGLED, false);
    }

    public toggleSettingsModal(): void {
        if (this.settingsOpen) {
            this.closeSettingsModal();
        } else {
            this.openSettingsModal();
        }
    }

    // ─── Toast & Minimap ──────────────────────────────────────────────────────

    public showToast(message: string, durationMs: number = GameConfig.ui.toastDurationMs): void {
        if (!this.toastText) return;

        this.toastTimer?.remove?.(false);
        this.toastTimer = undefined;
        this.tweens?.killTweensOf?.(this.toastText);

        if (!message) {
            this.toastText.setVisible(false);
            return;
        }

        const watchOpen = Boolean(this.scene?.isActive?.('WeaversWatch'));
        const height = this.cameras?.main?.height ?? 720;
        if (watchOpen) {
            this.toastText.setPosition?.(this.toastText.x, height - 24);
            this.toastText.setOrigin?.(0.5, 1);
        } else {
            this.toastText.setPosition?.(this.toastText.x, GameConfig.ui.toastY);
            this.toastText.setOrigin?.(0.5, 0);
        }

        this.toastText.setText(message);
        this.toastText.setAlpha?.(1);
        this.toastText.setVisible(true);

        if (this.time?.delayedCall) {
            this.toastTimer = this.time.delayedCall(durationMs, () => {
                if (this.tweens?.add) {
                    this.tweens.add({
                        targets: this.toastText,
                        alpha: 0,
                        duration: GameConfig.ui.toastFadeMs,
                        onComplete: () => {
                            this.toastText?.setVisible(false);
                            this.toastText?.setAlpha?.(1);
                        }
                    });
                } else {
                    this.toastText?.setVisible(false);
                }
            });
        }
    }

    public getTrapPillTexts(): Phaser.GameObjects.Text[] {
        return this.trapPillTexts;
    }

    public getTrapHeaderText(): Phaser.GameObjects.Text | undefined {
        return this.trapHeaderText;
    }

    public getMinimap(): Minimap | undefined {
        return this.minimap;
    }

    private renderTouchOverlay(snapshot: TouchOverlaySnapshot | null, hidden: boolean): void {
        if (!this.touchOverlayGraphics) return;
        this.touchOverlayGraphics.clear();

        const hideSticks = () => {
            this.leftStickBase?.setVisible?.(false);
            this.leftStickKnob?.setVisible?.(false);
            this.rightStickBase?.setVisible?.(false);
            this.rightStickKnob?.setVisible?.(false);
        };

        if (!snapshot || !snapshot.enabled || hidden) {
            this.touchButtonLabels.forEach(lbl => lbl.setVisible(false));
            hideSticks();
            return;
        }

        // Left & right joystick visualization (ART-07 brass joystick sprites when loaded, procedural fallback otherwise)
        const stickRadius = snapshot.stickMaxRadius || GameConfig.touch.stickMaxRadiusPx;
        const aimDeadzone = snapshot.aimDeadzone || GameConfig.touch.aimDeadzonePx;
        const knobRadius = snapshot.compactPortrait ? 22 : 16;
        const labelFontSize = snapshot.compactPortrait ? '16px' : '11px';
        const hasJoystickArt = Boolean(
            this.textures?.exists?.('ui_joystick_base') &&
            this.textures?.exists?.('ui_joystick_knob') &&
            typeof this.add?.image === 'function'
        );

        if (hasJoystickArt) {
            const baseScale = (stickRadius * 2) / 96;
            const knobScale = (knobRadius * 2) / 48;

            if (snapshot.leftStick.active) {
                if (!this.leftStickBase) {
                    this.leftStickBase = this.add.image(0, 0, 'ui_joystick_base').setScrollFactor(0).setDepth(18);
                }
                if (!this.leftStickKnob) {
                    this.leftStickKnob = this.add.image(0, 0, 'ui_joystick_knob').setScrollFactor(0).setDepth(19);
                }
                this.leftStickBase.setPosition(snapshot.leftStick.originX, snapshot.leftStick.originY).setScale(baseScale).setAlpha(0.85).setVisible(true);
                this.leftStickKnob.setPosition(snapshot.leftStick.currentX, snapshot.leftStick.currentY).setScale(knobScale).setAlpha(0.95).setVisible(true);
            } else {
                this.leftStickBase?.setVisible(false);
                this.leftStickKnob?.setVisible(false);
            }

            if (snapshot.rightStick.active) {
                if (!this.rightStickBase) {
                    this.rightStickBase = this.add.image(0, 0, 'ui_joystick_base').setScrollFactor(0).setDepth(18);
                }
                if (!this.rightStickKnob) {
                    this.rightStickKnob = this.add.image(0, 0, 'ui_joystick_knob').setScrollFactor(0).setDepth(19);
                }
                this.rightStickBase.setPosition(snapshot.rightStick.originX, snapshot.rightStick.originY).setScale(baseScale).setAlpha(0.85).setVisible(true);
                this.rightStickKnob.setPosition(snapshot.rightStick.currentX, snapshot.rightStick.currentY).setScale(knobScale).setAlpha(0.95).setVisible(true);
                if (snapshot.rightStick.outsideDeadzone) {
                    this.rightStickKnob.setTint?.(0x9ef0e6);
                } else {
                    this.rightStickKnob.clearTint?.();
                }
                // Keep subtle aim-deadzone cancel cue
                this.touchOverlayGraphics.lineStyle?.(1, 0xff8888, 0.45);
                this.touchOverlayGraphics.strokeCircle?.(snapshot.rightStick.originX, snapshot.rightStick.originY, aimDeadzone);
            } else {
                this.rightStickBase?.setVisible(false);
                this.rightStickKnob?.setVisible(false);
            }
        } else {
            hideSticks();
            if (snapshot.leftStick.active) {
                this.touchOverlayGraphics.lineStyle?.(2, GameConfig.ui.brassLight, 0.7);
                this.touchOverlayGraphics.strokeCircle?.(snapshot.leftStick.originX, snapshot.leftStick.originY, stickRadius);
                this.touchOverlayGraphics.fillStyle(0xe5bc73, 0.55);
                this.touchOverlayGraphics.fillCircle?.(snapshot.leftStick.currentX, snapshot.leftStick.currentY, knobRadius);
            }
            if (snapshot.rightStick.active) {
                this.touchOverlayGraphics.lineStyle?.(2, snapshot.rightStick.outsideDeadzone ? 0x3fb6b0 : GameConfig.ui.brassDark, 0.75);
                this.touchOverlayGraphics.strokeCircle?.(snapshot.rightStick.originX, snapshot.rightStick.originY, stickRadius);
                this.touchOverlayGraphics.lineStyle?.(1, 0xff8888, 0.55);
                this.touchOverlayGraphics.strokeCircle?.(snapshot.rightStick.originX, snapshot.rightStick.originY, aimDeadzone);
                this.touchOverlayGraphics.fillStyle(snapshot.rightStick.outsideDeadzone ? 0x3fb6b0 : 0x8a7d72, 0.6);
                this.touchOverlayGraphics.fillCircle?.(snapshot.rightStick.currentX, snapshot.rightStick.currentY, knobRadius - 1);
            }
        }

        // Right-arc buttons
        snapshot.buttons.forEach((btn, idx) => {
            this.touchOverlayGraphics!.fillStyle(GameConfig.ui.darkGlass, 0.72);
            this.touchOverlayGraphics!.fillCircle?.(btn.x, btn.y, btn.radius);
            this.touchOverlayGraphics!.lineStyle?.(2, GameConfig.ui.brassLight, 0.9);
            this.touchOverlayGraphics!.strokeCircle?.(btn.x, btn.y, btn.radius);

            if (!this.touchButtonLabels[idx]) {
                const lbl = this.add.text(btn.x, btn.y, btn.label, {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: labelFontSize,
                    color: '#f2d9a2',
                    fontStyle: 'bold'
                }).setOrigin(0.5).setDepth(19);
                this.touchButtonLabels[idx] = lbl;
            } else {
                this.touchButtonLabels[idx].setPosition(btn.x, btn.y);
                this.touchButtonLabels[idx].setFontSize?.(labelFontSize);
                this.touchButtonLabels[idx].setVisible(true);
            }
        });
    }

    public dismissPortraitTip(): void {
        this.portraitTipDismissed = true;
        this.portraitTipText?.setVisible(false);
    }

    public isPortraitTipVisible(): boolean {
        return Boolean(this.portraitTipText && (this.portraitTipText as any).visible);
    }

    private refreshTutorialBanner(): void {
        if (!this.tutorialText) return;
        const watchOpen = Boolean(this.scene?.isActive?.('WeaversWatch'));
        const inDungeon = Boolean(this.scene?.isActive?.('DungeonScene'));
        const endingOpen = Boolean(this.scene?.isActive?.('EndingScene'));

        if (!this.tutorialState?.active || watchOpen || this.settingsOpen || inDungeon || endingOpen) {
            this.tutorialText.setVisible(false);
            this.tutorialBg?.setVisible?.(false);
            return;
        }

        const mainScene: any = this.scene?.get?.('MainScene');
        const touchEnabled = Boolean(mainScene?.getTouchInput?.()?.isEnabled?.());
        const text = touchEnabled ? this.tutorialState.touchText : this.tutorialState.desktopText;
        this.tutorialText.setText(text);
        this.tutorialText.setVisible(true);

        if (this.tutorialBg) {
            const width = this.cameras?.main?.width ?? 1280;
            const height = this.cameras?.main?.height ?? 720;
            const textW = (this.tutorialText as any).width ?? Math.min(540, text.length * 8);
            const textH = (this.tutorialText as any).height ?? 24;
            const pillW = Math.min(width - 32, Math.max(240, textW + 28));
            const pillH = Math.max(30, textH + 12);
            const cx = width / 2;
            const cy = height - GameConfig.ui.tutorialBannerYOffset;
            this.tutorialBg.clear();
            this.tutorialBg.fillStyle(GameConfig.ui.darkGlass, 0.9);
            this.tutorialBg.fillRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH);
            this.tutorialBg.lineStyle?.(2, GameConfig.ui.brassLight, 0.95);
            this.tutorialBg.strokeRect?.(cx - pillW / 2, cy - pillH / 2, pillW, pillH);
            this.tutorialBg.setVisible?.(true);
        }
    }

    private syncThreadsIconPosition(): void {
        if (!this.threadsIcon || !this.threadText) return;
        const scale = this.isCompactPortrait ? GameConfig.ui.hudCompactScale : 1;
        const measuredW = typeof (this.threadText as any).width === 'number' && (this.threadText as any).width > 0
            ? (this.threadText as any).width
            : (this.threadText.text?.length ?? 10) * Math.round(9 * scale);
        this.threadsIcon.setPosition?.(
            this.threadText.x - measuredW - Math.round(6 * scale),
            this.threadText.y + Math.round(9 * scale)
        );
    }

    public update(): void {
        const worldState: WorldState = this.registry.get('worldState');
        if (!worldState) return;

        // Sync threads
        const inv = worldState.getInventory();
        this.threadText.setText(`THREADS: ${inv.threads}`);
        this.syncThreadsIconPosition();

        // Try reading player & trap state from active scenes
        const mainScene: any = this.scene?.get?.('MainScene');
        const dungeonScene: any = this.scene?.get?.('DungeonScene');
        const inDungeon = Boolean(dungeonScene?.scene?.isActive?.());
        const activeScene = inDungeon ? dungeonScene : mainScene;

        this.minimap?.setVisible?.(!inDungeon);

        const watchOpen = Boolean(this.scene?.isActive?.('WeaversWatch'));
        const hudHeight = this.cameras?.main?.height ?? 720;
        if (this.toastText) {
            if (watchOpen) {
                this.toastText.setPosition?.(this.toastText.x, hudHeight - 24);
                this.toastText.setOrigin?.(0.5, 1);
            } else {
                this.toastText.setPosition?.(this.toastText.x, GameConfig.ui.toastY);
                this.toastText.setOrigin?.(0.5, 0);
            }
        }

        // Hide contextual prompt while WeaversWatch or Settings modal is open
        if (this.promptText) {
            const shouldShowPrompt = Boolean(this.activeInteractPrompt) && !watchOpen && !this.settingsOpen;
            this.promptText.setVisible(shouldShowPrompt);
        }

        // Sync tutorial banner & portrait rotate tip visibility
        if (!this.tutorialState && mainScene?.getTutorialState) {
            this.tutorialState = mainScene.getTutorialState();
        }
        this.refreshTutorialBanner();

        const camW = this.cameras?.main?.width ?? 1280;
        const camH = this.cameras?.main?.height ?? 720;
        const portraitNow = isCompactPortraitViewport() || isCompactPortraitViewport(camW, camH);
        if (this.portraitTipText) {
            const endingOpen = Boolean(this.scene?.isActive?.('EndingScene'));
            const showTip = portraitNow && !this.portraitTipDismissed && !watchOpen && !this.settingsOpen && !endingOpen;
            if (showTip) {
                this.portraitTipText.setPosition?.(this.portraitTipText.x, 148);
            }
            this.portraitTipText.setVisible(showTip);
        }

        const profile = worldState.getPlayerProfile();
        if (profile?.traps) {
            const selected = activeScene?.getSelectedTrap ? activeScene.getSelectedTrap() : 'vineSnare';
            const vine = selected === 'vineSnare'
                ? `[1:VINE(${profile.traps.vineSnare})]`
                : `1:VINE(${profile.traps.vineSnare})`;
            const glass = selected === 'glassSpikes'
                ? `[2:GLASS(${profile.traps.glassSpikes})]`
                : `2:GLASS(${profile.traps.glassSpikes})`;
            const noise = selected === 'noisemaker'
                ? `[3:NOISE(${profile.traps.noisemaker})]`
                : `3:NOISE(${profile.traps.noisemaker})`;
            this.trapText?.setText?.(`TRAPS [T]: ${vine} ${glass} ${noise}`);

            const trapKey = `${selected}:${profile.traps.vineSnare}:${profile.traps.glassSpikes}:${profile.traps.noisemaker}`;
            if (trapKey !== this.lastTrapKey) {
                this.lastTrapKey = trapKey;
                this.drawTrapPills(selected);
                const labels = [
                    `1:VINE(${profile.traps.vineSnare})`,
                    `2:GLASS(${profile.traps.glassSpikes})`,
                    `3:NOISE(${profile.traps.noisemaker})`
                ];
                labels.forEach((lbl, i) => {
                    const pill = this.trapPillTexts[i];
                    if (pill) {
                        const isSel =
                            (i === 0 && selected === 'vineSnare') ||
                            (i === 1 && selected === 'glassSpikes') ||
                            (i === 2 && selected === 'noisemaker');
                        pill.setText(lbl);
                        pill.setColor(isSel ? '#fff2d6' : '#9c8f7d');
                    }
                });
            }
        }

        if (activeScene && activeScene.player) {
            const player = activeScene.player;
            const hp = player.getHealth ? player.getHealth() : 100;
            const maxHp = player.getMaxHealth ? player.getMaxHealth() : 100;
            this.scarfText.setText(`SCARF: ${hp} / ${maxHp}`);
            this.drawScarfBar(hp, maxHp);

            const arrowType = player.getArrowType ? player.getArrowType() : 'damage';
            const trackingRemaining = player.getTrackingArrows ? player.getTrackingArrows() : 3;
            if (arrowType === 'tracking') {
                this.arrowText.setText(`ARROW: TRACKING (${trackingRemaining}/3) [Q]`);
                this.arrowText.setColor('#88ddff');
                this.arrowIcon?.setFrame?.(UI_ICON_FRAMES.tracking_arrow);
            } else {
                this.arrowText.setText('ARROW: WHITE-ROOT DAMAGE [Q]');
                this.arrowText.setColor('#93b589');
                this.arrowIcon?.setFrame?.(UI_ICON_FRAMES.damage_arrow);
            }
        }

        if (activeScene && activeScene.spiderBot) {
            const spiderBot = activeScene.spiderBot;
            if (spiderBot.isStunReady && spiderBot.isStunReady()) {
                this.sparkyText.setText('SPARKY: ANCIENT LIGHT READY');
                this.sparkyText.setColor('#ffdd66');
                this.drawSparkyBadge(true);
            } else if (spiderBot.getCooldownRemainingMs) {
                const remainingSec = Math.ceil(spiderBot.getCooldownRemainingMs() / 1000);
                const hours = Math.floor(remainingSec / 3600);
                const mins = Math.floor((remainingSec % 3600) / 60);
                const secs = remainingSec % 60;
                const label = hours > 0
                    ? `${hours}h ${mins.toString().padStart(2, '0')}m`
                    : `${mins}m ${secs.toString().padStart(2, '0')}s`;
                this.sparkyText.setText(`SPARKY: RECHARGING (${label})`);
                this.sparkyText.setColor('#887d99');
                this.drawSparkyBadge(false);
            }
        }

        // D15: Echo-Mind adaptive resistance chip
        if (this.echoMindText) {
            const dominant = TelemetryBuffer.getDominantAdaptationFrom(worldState.getTelemetry());
            if (dominant) {
                this.echoMindText.setText(`ECHO-MIND: ADAPTING TO ${formatDamageTypeLabel(dominant.type)} (${dominant.percent}%)`);
                this.echoMindText.setVisible(true);
            } else {
                this.echoMindText.setVisible(false);
            }
        }

        // D11: Pulse tagged prey blips on minimap through fog
        if (!inDungeon && this.minimap) {
            this.minimap.updateTaggedOverlay?.(Date.now());
        }

        // Touch twin-stick overlay
        const touchSnapshot: TouchOverlaySnapshot | null = activeScene?.getTouchInput?.()?.getOverlaySnapshot?.() ?? null;
        this.renderTouchOverlay(touchSnapshot, watchOpen || this.settingsOpen);

        if (this.debugText && activeScene && activeScene.player) {
            const px = inDungeon
                ? Math.floor(activeScene.player.x / 32)
                : Math.floor((activeScene.player.x - GameConfig.world.margin) / GameConfig.world.cellSize);
            const py = inDungeon
                ? Math.floor(activeScene.player.y / 32)
                : Math.floor((activeScene.player.y - GameConfig.world.margin) / GameConfig.world.cellSize);
            const fps = Math.round(this.game?.loop?.actualFps ?? 0);
            const pop = worldState.getTotalBlightPopulation();
            const god = DebugFlags.isGodMode ? 'ON' : 'OFF';
            this.debugText.setText(`DEBUG | POS: [${px}:${py}] | POP: ${pop} | GOD: ${god} | FPS: ${fps}`);
        }
    }
}
