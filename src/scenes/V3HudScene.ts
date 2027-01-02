import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { UI_ICON_FRAMES } from '../config/AssetManifest';
import { DialogueOverlay, DialoguePayload } from '../ui/DialogueOverlay';
import { MetaModalOverlay, MetaModalStateSnapshot } from '../ui/MetaModalOverlay';
import { getRelicById, V3StationMode, V3UpgradeState } from '../config/V3Data';
import { V3_HUD_CLICK_REGISTRY_KEY, V3TouchOverlaySnapshot } from '../core/V3InputController';
import { isCompactPortraitViewport, isTouchCapabilityDetected } from '../core/TouchInput';
import { ArrowType } from '../combat/PlayerStateMachine';
import { loadGameSettings, saveGameSettings } from '../core/GameSettings';
import { AudioSystem } from '../systems/AudioSystem';

export interface V3HudSyncPayload {
    zoneId?: string;
    hp: number;
    maxHp: number;
    threadEnergy: number;
    maxThreadEnergy: number;
    activeArrowType: ArrowType;
    spoolCharges: number;
    maxSpoolCharges: number;
    dashCharges: number;
    maxDashCharges: number;
    sparkyCooldown01: number;
    threads: number;
    relics: string[];
    equippedRelics: string[];
    upgrades: V3UpgradeState;
    flags: Record<string, boolean>;
    discoveredEnemies: string[];
    unlockedCodex: string[];
    objective: string;
    nearInteractable: boolean;
}

export interface V3BossHudSyncPayload {
    visible: boolean;
    name: string;
    statusTag: string;
    hp: number;
    maxHp: number;
    posture: number;
    maxPosture: number;
    phase2: boolean;
    staggered: boolean;
}

const ARROW_HUD_META: Record<ArrowType, { name: string; short: string; cost: number; color: number; hex: string }> = {
    white_root: { name: 'WHITE-ROOT', short: 'W-Root', cost: 0, color: 0x9ef0e6, hex: '#9ef0e6' },
    shock_bolt: { name: 'SHOCK-BOLT', short: 'Shock', cost: GameConfig.v3.bow.shockBolt.energyCost, color: 0xffd166, hex: '#ffd166' },
    vine_barb: { name: 'VINE-BARB', short: 'Vine', cost: GameConfig.v3.bow.vineBarb.energyCost, color: 0x5fe39b, hex: '#5fe39b' }
};

/**
 * V3HudScene — Ultra-Minimal Slingshot Bow-First HUD Overlay (Zoom 1.0)
 *
 * - Clickable top-left Mending Spools (tap to heal; also auto-mends on lethal hit!)
 * - Clickable Arrow Switcher pills (White-Root, Shock-Bolt, Vine-Barb) on Desktop & Mobile
 * - Desktop Dock: DRAG Pull Bow · CLICK Use · [1] W-Root [2] Shock [3] Vine · RMB/SPC Roll · AUTO Sparky
 * - Mobile Touch: Left floating move stick + right-side pure flick-to-roll & drag bow (zero ROLL button!)
 */
export class V3HudScene extends Phaser.Scene {
    private barGraphics!: Phaser.GameObjects.Graphics;
    private hpText!: Phaser.GameObjects.Text;
    private activeArrowTopText!: Phaser.GameObjects.Text;
    private relicBadgeText!: Phaser.GameObjects.Text;
    private threadsIcon?: Phaser.GameObjects.Image;
    private threadsText!: Phaser.GameObjects.Text;
    private pauseBtn!: Phaser.GameObjects.Text;
    private objectiveText!: Phaser.GameObjects.Text;

    // Compact bottom-left desktop dock (hidden during Dialogue or Touch Mode)
    private dockGraphics!: Phaser.GameObjects.Graphics;
    private dockTexts: Phaser.GameObjects.Text[] = [];
    private dockHitZones: Phaser.GameObjects.Rectangle[] = [];
    private sparkySlotLabel!: Phaser.GameObjects.Text;
    private arrowSlotLabels: Record<ArrowType, Phaser.GameObjects.Text> = {} as any;

    // Mobile bottom-center clickable arrow pills (visible only in Touch Mode when Dialogue is closed)
    private mobileArrowGraphics!: Phaser.GameObjects.Graphics;
    private mobileArrowTexts: Record<ArrowType, Phaser.GameObjects.Text> = {} as any;
    private mobileArrowHitZones: Phaser.GameObjects.Rectangle[] = [];

    // Transient Zone Banner & Toast
    private bannerContainer!: Phaser.GameObjects.Container;
    private bannerTitle!: Phaser.GameObjects.Text;
    private bannerSub!: Phaser.GameObjects.Text;
    private bannerTimer?: Phaser.Time.TimerEvent;

    private toastText!: Phaser.GameObjects.Text;
    private toastTimer?: Phaser.Time.TimerEvent;

    // Dialogue, Meta Station & Pause modals
    private dialogue!: DialogueOverlay;
    private metaModal!: MetaModalOverlay;
    private pauseContainer!: Phaser.GameObjects.Container;
    private shakeToggleText!: Phaser.GameObjects.Text;
    private fastTravelBtn!: Phaser.GameObjects.Text;
    private isPaused = false;
    private isDialogueOpen = false;
    private isStationOpen = false;
    private isTouchActive = false;
    private isCompactMobileHud = false;
    private keyJournalHandler?: () => void;
    private keyBestiaryHandler?: () => void;

    // Mobile Touch Overlay (only visible when touch is active)
    private touchGraphics!: Phaser.GameObjects.Graphics;
    private touchButtonLabels = new Map<string, Phaser.GameObjects.Text>();

    // Weathered-Brass Boss HP + Posture HUD Bar
    private bossBarGraphics!: Phaser.GameObjects.Graphics;
    private bossNameText!: Phaser.GameObjects.Text;
    private bossStatusText!: Phaser.GameObjects.Text;
    private bossState: V3BossHudSyncPayload = {
        visible: false,
        name: 'THE SUNKEN CONDUCTOR',
        statusTag: 'ARTERY #1 CORE',
        hp: 340,
        maxHp: 340,
        posture: 120,
        maxPosture: 120,
        phase2: false,
        staggered: false
    };

    private lastState: V3HudSyncPayload = {
        hp: GameConfig.v3.player.maxHealth,
        maxHp: GameConfig.v3.player.maxHealth,
        threadEnergy: 40,
        maxThreadEnergy: GameConfig.v3.player.maxThreadEnergy,
        activeArrowType: 'white_root',
        spoolCharges: GameConfig.v3.healSpool.maxCharges,
        maxSpoolCharges: GameConfig.v3.healSpool.maxCharges,
        dashCharges: GameConfig.v3.player.maxDashCharges,
        maxDashCharges: GameConfig.v3.player.maxDashCharges,
        sparkyCooldown01: 0,
        threads: 0,
        relics: [],
        equippedRelics: [],
        upgrades: { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 },
        flags: {},
        discoveredEnemies: [],
        unlockedCodex: ['unravelling'],
        objective: 'Explore the Hollow Courtyard → Open the Cloister Gate',
        nearInteractable: false
    };

    private eventBindings: Array<{ event: string; fn: (...args: any[]) => void }> = [];

    constructor() {
        super('V3HudScene');
    }

    private markHudClick(): void {
        this.registry?.set?.(V3_HUD_CLICK_REGISTRY_KEY, Date.now());
    }

    public create(): void {
        this.cameras.main.setZoom(1.0);
        const w = this.cameras.main.width;
        const h = this.cameras.main.height;
        const winW = typeof window !== 'undefined' ? window.innerWidth : w;
        const winH = typeof window !== 'undefined' ? window.innerHeight : h;

        this.isDialogueOpen = false;
        this.isTouchActive = isTouchCapabilityDetected(undefined, Math.min(w, winW));
        this.isCompactMobileHud = this.isTouchActive && (winW <= 500 || isCompactPortraitViewport(winW, winH));
        const sHud = this.isCompactMobileHud ? 1.4 : 1.0;

        // ─── 1. Top-Left Vitals Cluster (Scarf HP, Thread Energy, Clickable Spools, Dash Pips) ───
        this.barGraphics = this.add.graphics().setDepth(100);

        this.hpText = this.add.text(Math.round(22 + 152 * sHud + 10), Math.round(14 + 6 * sHud), '100/100', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(12 * sHud)}px`,
            color: '#e2d7c5',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0, 0.5).setDepth(102);

        this.activeArrowTopText = this.add.text(Math.round(22 + 124 * sHud + 10), Math.round(14 + 20 * sHud + 3.5 * sHud), 'WHITE-ROOT', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(10 * sHud)}px`,
            color: '#9ef0e6',
            stroke: '#0b0a10',
            strokeThickness: 2
        }).setOrigin(0, 0.5).setDepth(102);

        this.relicBadgeText = this.add.text(22, Math.round(14 + 60 * sHud), '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(11 * sHud)}px`,
            color: '#f2d9a2',
            backgroundColor: '#1a1524',
            padding: { x: 6, y: 2 }
        }).setDepth(102).setVisible(false);

        // Clickable hit-zone over the 3 Mending Spool circles -> Tap/Click to heal immediately!
        const spoolHitY = Math.round(14 + 42 * sHud);
        const spoolHit = this.add.rectangle(Math.round(50 * sHud), spoolHitY, Math.round(72 * sHud), Math.round(26 * sHud), 0x000000, 0)
            .setDepth(110)
            .setInteractive({ useHandCursor: true });
        spoolHit.on('pointerdown', () => {
            this.markHudClick();
            this.game.events.emit(Events.V3_HUD_TRIGGER_HEAL);
        });

        // ─── 2. Top-Right Threads & 1-Line Objective Whisper ───
        this.pauseBtn = this.add.text(w - 16, Math.round(24 * sHud), '[ESC]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(12 * sHud)}px`,
            color: '#9d93a8',
            stroke: '#0b0a10',
            strokeThickness: 2
        }).setOrigin(1, 0.5).setDepth(102).setInteractive({ useHandCursor: true });
        this.pauseBtn.setPadding?.(8, 6, 8, 6);
        this.pauseBtn.on('pointerdown', () => this.markHudClick());
        this.pauseBtn.on('pointerup', () => {
            this.markHudClick();
            this.game.events.emit(Events.V3_PAUSE_TOGGLED);
        });

        this.threadsText = this.add.text(w - Math.round(86 * sHud), Math.round(24 * sHud), '0', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(17 * sHud)}px`,
            color: '#f2d9a2',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(1, 0.5).setDepth(102);

        if (this.textures?.exists?.('ui_icons')) {
            this.threadsIcon = this.add.image(w - Math.round(106 * sHud), Math.round(24 * sHud), 'ui_icons', UI_ICON_FRAMES.threads)
                .setScale(1.25 * sHud)
                .setDepth(102);
        }
        this.layoutTopRightCluster();

        this.objectiveText = this.add.text(w - 22, Math.round(24 * sHud + 22 * sHud), this.lastState.objective, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(12 * sHud)}px`,
            color: '#c9bfb0',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(1, 0.5).setDepth(102).setInteractive({ useHandCursor: true });
        this.objectiveText.on('pointerdown', () => this.markHudClick());
        this.objectiveText.on('pointerup', () => {
            this.markHudClick();
            if (!this.isDialogueOpen && !this.isPaused && !this.isStationOpen) {
                this.game.events.emit(Events.V3_OPEN_STATION, 'journal' as V3StationMode);
            }
        });

        // ─── 3. Bottom-Left Ultra-Minimal Desktop Dock (Clickable Arrow Pills!) ───
        this.dockGraphics = this.add.graphics().setDepth(100);
        this.dockTexts = [];
        this.dockHitZones = [];
        const dockY = h - 34;

        const addDockText = (x: number, y: number, txt: string, color: string, size = '10px') => {
            const t = this.add.text(x, y, txt, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: size,
                color
            }).setDepth(103);
            this.dockTexts.push(t);
            return t;
        };

        // Main gesture hint: DRAG Pull Bow · CLICK Use
        addDockText(28, dockY - 7, 'DRAG', '#f2d9a2');
        addDockText(28, dockY + 5, 'Pull Bow', '#cfc5b4');

        addDockText(98, dockY - 7, 'CLICK', '#f2d9a2');
        addDockText(98, dockY + 5, 'Use World', '#cfc5b4');

        // 3 Clickable Arrow Type Pills
        const arrowSlots: Array<{ idx: 0 | 1 | 2; type: ArrowType; key: string; label: string; x: number; w: number }> = [
            { idx: 0, type: 'white_root', key: '1', label: 'W-Root', x: 168, w: 66 },
            { idx: 1, type: 'shock_bolt', key: '2', label: 'Shock 20E', x: 240, w: 74 },
            { idx: 2, type: 'vine_barb', key: '3', label: 'Vine 15E', x: 320, w: 70 }
        ];
        for (const slot of arrowSlots) {
            addDockText(slot.x + 6, dockY - 7, `[${slot.key}]`, '#f2d9a2');
            this.arrowSlotLabels[slot.type] = addDockText(slot.x + 6, dockY + 5, slot.label, '#cfc5b4');

            const hit = this.add.rectangle(slot.x + slot.w * 0.5, dockY + 1, slot.w, 32, 0x000000, 0)
                .setDepth(110)
                .setInteractive({ useHandCursor: true });
            hit.on('pointerdown', () => {
                this.markHudClick();
                this.game.events.emit(Events.V3_HUD_SELECT_ARROW, slot.idx);
            });
            this.dockHitZones.push(hit);
        }

        // RMB/SPC Independent Roll & AUTO Sparky status
        addDockText(404, dockY - 7, 'RMB/SPC', '#f2d9a2');
        addDockText(404, dockY + 5, 'Roll →Cur', '#cfc5b4');

        addDockText(482, dockY - 7, 'AUTO', '#9ef0e6');
        this.sparkySlotLabel = addDockText(482, dockY + 5, 'Sparky', '#cfc5b4');

        // ─── 3b. Mobile Bottom-Center Clickable Arrow Pills ───
        this.mobileArrowGraphics = this.add.graphics().setDepth(181);
        this.mobileArrowHitZones = [];
        const mobPillW = this.isCompactMobileHud ? 124 : 96;
        const mobPillH = this.isCompactMobileHud ? 44 : 34;
        const mobGap = 10;
        const mobTotalW = mobPillW * 3 + mobGap * 2;
        const mobStartX = Math.round((w - mobTotalW) * 0.5);
        const mobY = h - mobPillH - 18;
        const mobTypes: Array<{ idx: 0 | 1 | 2; type: ArrowType }> = [
            { idx: 0, type: 'white_root' },
            { idx: 1, type: 'shock_bolt' },
            { idx: 2, type: 'vine_barb' }
        ];
        for (let i = 0; i < mobTypes.length; i++) {
            const mt = mobTypes[i];
            const px = mobStartX + i * (mobPillW + mobGap);
            const meta = ARROW_HUD_META[mt.type];
            const txt = this.add.text(px + mobPillW * 0.5, mobY + mobPillH * 0.5, meta.short, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: this.isCompactMobileHud ? '16px' : '13px',
                fontStyle: 'bold',
                color: meta.hex,
                stroke: '#0b0a10',
                strokeThickness: 3
            }).setOrigin(0.5).setDepth(183);
            this.mobileArrowTexts[mt.type] = txt;

            const hit = this.add.rectangle(px + mobPillW * 0.5, mobY + mobPillH * 0.5, mobPillW, mobPillH, 0x000000, 0)
                .setDepth(185)
                .setInteractive({ useHandCursor: true });
            hit.on('pointerdown', () => {
                this.markHudClick();
                this.game.events.emit(Events.V3_HUD_SELECT_ARROW, mt.idx);
            });
            this.mobileArrowHitZones.push(hit);
        }

        // ─── 4. Transient Zone Banner & Toast ───
        const toastY = Math.round(70 * sHud);
        const bannerTop = Math.round(104 * sHud);
        const bannerBg = this.add.graphics();
        bannerBg.fillStyle(0x0d0b14, 0.72);
        bannerBg.fillRect(w * 0.5 - 210, bannerTop, 420, 48);
        bannerBg.lineStyle(1, GameConfig.ui.brassLight, 0.75);
        bannerBg.lineBetween(w * 0.5 - 190, bannerTop, w * 0.5 + 190, bannerTop);
        bannerBg.lineBetween(w * 0.5 - 190, bannerTop + 48, w * 0.5 + 190, bannerTop + 48);

        this.bannerTitle = this.add.text(w * 0.5, bannerTop + 16, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '20px',
            color: '#f2d9a2',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0.5);

        this.bannerSub = this.add.text(w * 0.5, bannerTop + 37, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '11px',
            color: '#c9bfb0'
        }).setOrigin(0.5);

        this.bannerContainer = this.add.container(0, 0, [bannerBg, this.bannerTitle, this.bannerSub]);
        this.bannerContainer.setDepth(220).setAlpha(0);

        this.toastText = this.add.text(w * 0.5, toastY, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#9ef0e6',
            backgroundColor: '#13101b',
            padding: { x: 12, y: 5 }
        }).setOrigin(0.5).setDepth(230).setAlpha(0);

        // ─── 5. Dialogue, Station & Pause Modals ───
        this.dialogue = new DialogueOverlay(this);
        this.metaModal = new MetaModalOverlay(this);
        this.buildPauseModal(w, h);

        // Quick keyboard shortcuts for Quest Journal [J] and Bestiary/Codex [B]
        const kb = this.input?.keyboard;
        if (kb && typeof kb.on === 'function') {
            this.keyJournalHandler = () => {
                if (!this.isDialogueOpen && !this.isPaused && !this.isStationOpen) {
                    this.game.events.emit(Events.V3_OPEN_STATION, 'journal' as V3StationMode);
                }
            };
            this.keyBestiaryHandler = () => {
                if (!this.isDialogueOpen && !this.isPaused && !this.isStationOpen) {
                    this.game.events.emit(Events.V3_OPEN_STATION, 'bestiary' as V3StationMode);
                }
            };
            kb.on('keydown-J', this.keyJournalHandler);
            kb.on('keydown-B', this.keyBestiaryHandler);
        }

        // ─── 6. Touch Overlay Layer & Boss Bar ───
        this.touchGraphics = this.add.graphics().setDepth(180);

        const bossCenterY = this.isCompactMobileHud ? h - 92 : h - 98;
        const bossBarW = this.isCompactMobileHud ? Math.min(340, w - 32) : Math.min(460, w - 48);
        const bossLeftX = Math.round((w - bossBarW) * 0.5);
        this.bossBarGraphics = this.add.graphics().setDepth(190);
        this.bossNameText = this.add.text(bossLeftX + 10, bossCenterY - 14, 'THE SUNKEN CONDUCTOR', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: this.isCompactMobileHud ? '11px' : '13px',
            fontStyle: 'bold',
            color: '#f2d9a2',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0, 0.5).setDepth(192).setVisible(false);
        this.bossStatusText = this.add.text(bossLeftX + bossBarW - 10, bossCenterY - 14, 'ARTERY #1 CORE', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: this.isCompactMobileHud ? '10px' : '11px',
            fontStyle: 'bold',
            color: '#9ef0e6',
            stroke: '#0b0a10',
            strokeThickness: 2
        }).setOrigin(1, 0.5).setDepth(192).setVisible(false);

        // ─── 7. Event Listeners ───
        this.bindGameEvent(Events.V3_HUD_SYNC, (payload: V3HudSyncPayload) => {
            this.lastState = payload;
            this.metaModal?.syncState(this.toMetaSnapshot(payload));
            this.redrawHud();
        });
        this.bindGameEvent(Events.V3_BOSS_HUD_SYNC, (payload: V3BossHudSyncPayload) => {
            this.bossState = payload;
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_BOSS_DEFEATED, () => {
            this.bossState = { ...this.bossState, visible: false, hp: 0 };
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_ZONE_BANNER, (data: { title: string; subtitle?: string }) => {
            this.showZoneBanner(data.title, data.subtitle ?? '');
        });
        this.bindGameEvent(Events.V3_TOAST, (text: string) => {
            this.showToast(text);
        });
        this.bindGameEvent(Events.V3_DIALOGUE_OPEN, (payload: DialoguePayload) => {
            this.isDialogueOpen = true;
            this.touchGraphics.clear();
            for (const lbl of this.touchButtonLabels.values()) lbl.setVisible(false);
            this.dialogue.open(payload);
            this.redrawHud();
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_DIALOGUE_CLOSE, () => {
            this.isDialogueOpen = false;
            this.redrawHud();
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_OPEN_STATION, (mode: V3StationMode = 'workbench') => {
            this.isStationOpen = true;
            this.isPaused = false;
            this.pauseContainer.setVisible(false);
            this.touchGraphics.clear();
            for (const lbl of this.touchButtonLabels.values()) lbl.setVisible(false);
            this.metaModal.open(mode, this.toMetaSnapshot(this.lastState));
            this.redrawHud();
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_OPEN_CODEX, () => {
            this.game.events.emit(Events.V3_OPEN_STATION, 'bestiary' as V3StationMode);
        });
        this.bindGameEvent(Events.V3_CLOSE_STATION, () => {
            this.isStationOpen = false;
            this.redrawHud();
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_PAUSE_TOGGLED, (paused?: boolean) => {
            const next = typeof paused === 'boolean' ? paused : !this.isPaused;
            this.isPaused = next;
            this.syncFastTravelButton();
            this.pauseContainer.setVisible(next);
            this.redrawBossBar();
        });
        this.bindGameEvent(Events.V3_TOUCH_OVERLAY_SYNC, (snapshot: V3TouchOverlaySnapshot) => {
            const changedTouch = this.isTouchActive !== snapshot.enabled;
            this.isTouchActive = snapshot.enabled;
            if (changedTouch) {
                this.redrawHud();
            }
            this.redrawTouchOverlay(snapshot);
        });

        this.events.on('shutdown', () => this.cleanup());
        this.events.on('destroy', () => this.cleanup());

        this.redrawHud();
    }

    public update(_time: number, delta: number): void {
        this.dialogue?.update(delta);
    }

    private bindGameEvent(event: string, fn: (...args: any[]) => void): void {
        this.game.events.on(event, fn);
        this.eventBindings.push({ event, fn });
    }

    private redrawHud(): void {
        const s = this.lastState;
        const w = this.cameras.main.width;
        const h = this.cameras.main.height;
        const sHud = this.isCompactMobileHud ? 1.4 : 1.0;
        const activeMeta = ARROW_HUD_META[s.activeArrowType] ?? ARROW_HUD_META.white_root;

        this.barGraphics.clear();

        // 1. Scarf HP Bar
        const hpX = 22;
        const hpY = 14;
        const hpW = Math.round(152 * sHud);
        const hpH = Math.round(12 * sHud);
        const hpRatio = Math.max(0, Math.min(1, s.hp / Math.max(1, s.maxHp)));

        this.barGraphics.fillStyle(0x110e18, 0.92);
        this.barGraphics.fillRect(hpX - 2, hpY - 2, hpW + 4, hpH + 4);
        const scarfColor = hpRatio <= GameConfig.ui.scarfLowThreshold
            ? GameConfig.ui.scarfLowColor
            : GameConfig.ui.scarfHealthyColor;
        this.barGraphics.fillStyle(scarfColor, 1);
        this.barGraphics.fillRect(hpX, hpY, Math.round(hpW * hpRatio), hpH);

        this.barGraphics.lineStyle(1, 0x0b0a10, 0.5);
        for (let i = 1; i < 4; i++) {
            const tx = hpX + Math.round((hpW * i) / 4);
            this.barGraphics.lineBetween(tx, hpY, tx, hpY + hpH);
        }
        this.barGraphics.lineStyle(1.5, GameConfig.ui.brassLight, 0.95);
        this.barGraphics.strokeRect(hpX - 1, hpY - 1, hpW + 2, hpH + 2);

        this.hpText.setText(`${Math.ceil(s.hp)}/${s.maxHp}`);

        // 2. Thread Energy Bar
        const enX = 22;
        const enY = Math.round(14 + 20 * sHud);
        const enW = Math.round(124 * sHud);
        const enH = Math.round(7 * sHud);
        const enRatio = Math.max(0, Math.min(1, s.threadEnergy / Math.max(1, s.maxThreadEnergy)));
        const canAffordActive = s.threadEnergy >= activeMeta.cost;

        this.barGraphics.fillStyle(0x110e18, 0.9);
        this.barGraphics.fillRect(enX - 1, enY - 1, enW + 2, enH + 2);
        this.barGraphics.fillStyle(canAffordActive ? activeMeta.color : 0x456066, 1);
        this.barGraphics.fillRect(enX, enY, Math.round(enW * enRatio), enH);
        this.barGraphics.lineStyle(1, GameConfig.ui.brassDark, 0.9);
        this.barGraphics.strokeRect(enX - 1, enY - 1, enW + 2, enH + 2);

        this.activeArrowTopText
            .setText(activeMeta.cost > 0 ? `${activeMeta.name} (${activeMeta.cost}E)` : activeMeta.name)
            .setColor(canAffordActive ? activeMeta.hex : '#8b8394');

        // 3. Mending Spool Charges (clickable to heal + auto-mends on lethal hit!)
        const pipY = Math.round(14 + 42 * sHud);
        const pipR = Math.round(6 * sHud);
        for (let i = 0; i < s.maxSpoolCharges; i++) {
            const cx = Math.round(30 + i * 20 * sHud);
            const filled = i < s.spoolCharges;
            this.barGraphics.fillStyle(filled ? 0xc83748 : 0x1e1928, 1);
            this.barGraphics.fillCircle(cx, pipY, pipR);
            this.barGraphics.lineStyle(1.5, filled ? 0xf2d9a2 : 0x4f4759, 1);
            this.barGraphics.strokeCircle(cx, pipY, pipR);
        }

        // 4. Dash Stamina Pips
        for (let i = 0; i < s.maxDashCharges; i++) {
            const dx = Math.round(22 + 82 * sHud + i * 18 * sHud);
            const filled = i < s.dashCharges;
            this.barGraphics.fillStyle(filled ? 0x9ef0e6 : 0x1e1928, 1);
            this.barGraphics.beginPath();
            this.barGraphics.moveTo(dx, pipY - pipR);
            this.barGraphics.lineTo(dx + pipR, pipY);
            this.barGraphics.lineTo(dx, pipY + pipR);
            this.barGraphics.lineTo(dx - pipR, pipY);
            this.barGraphics.closePath();
            this.barGraphics.fillPath();
            this.barGraphics.lineStyle(1.2, filled ? 0xf2d9a2 : 0x4f4759, 1);
            this.barGraphics.strokePath();
        }

        // 5. Equipped Relic Badges
        const equippedTags = (s.equippedRelics ?? [])
            .map((id) => getRelicById(id)?.shortTag ?? id.toUpperCase());
        if (equippedTags.length > 0) {
            this.relicBadgeText.setText(`RELICS: ${equippedTags.join(' · ')}`).setVisible(true);
        } else {
            this.relicBadgeText.setVisible(false);
        }

        // 6. Top-Right Threads & Objective
        this.threadsText.setText(String(s.threads));
        this.layoutTopRightCluster();
        this.objectiveText.setText(s.objective);

        // 7. Mobile Bottom-Center Clickable Arrow Pills
        this.mobileArrowGraphics.clear();
        const modalBlocking = this.isDialogueOpen || this.isStationOpen;
        const showMobileArrows = this.isTouchActive && !modalBlocking;
        const mobPillW = this.isCompactMobileHud ? 124 : 96;
        const mobPillH = this.isCompactMobileHud ? 44 : 34;
        const mobGap = 10;
        const mobTotalW = mobPillW * 3 + mobGap * 2;
        const mobStartX = Math.round((w - mobTotalW) * 0.5);
        const mobY = h - mobPillH - 18;
        const mobOrder: ArrowType[] = ['white_root', 'shock_bolt', 'vine_barb'];

        for (let i = 0; i < mobOrder.length; i++) {
            const t = mobOrder[i];
            const meta = ARROW_HUD_META[t];
            const selected = s.activeArrowType === t;
            this.mobileArrowTexts[t]?.setVisible(showMobileArrows);
            this.mobileArrowHitZones[i]?.setVisible(showMobileArrows);
            if (showMobileArrows) {
                const px = mobStartX + i * (mobPillW + mobGap);
                this.mobileArrowGraphics.fillStyle(selected ? 0x261f38 : GameConfig.ui.darkGlass, selected ? 0.94 : 0.78);
                this.mobileArrowGraphics.fillRoundedRect(px, mobY, mobPillW, mobPillH, 7);
                this.mobileArrowGraphics.lineStyle(selected ? 2.2 : 1.4, selected ? meta.color : GameConfig.ui.brassDark, 0.95);
                this.mobileArrowGraphics.strokeRoundedRect(px, mobY, mobPillW, mobPillH, 7);
                this.mobileArrowTexts[t]?.setColor(selected ? meta.hex : s.threadEnergy >= meta.cost ? '#cfc5b4' : '#6d6675');
            }
        }

        // 8. Bottom-Left Desktop Action Dock (hidden during Dialogue, Station Modal, OR Touch Mode)
        this.dockGraphics.clear();
        const showDesktopDock = !modalBlocking && !this.isTouchActive;
        for (const t of this.dockTexts) t.setVisible(showDesktopDock);
        for (const z of this.dockHitZones) z.setVisible(showDesktopDock);
        if (!showDesktopDock) {
            this.redrawBossBar();
            return;
        }

        const dockY = h - 46;
        const drawSlotBox = (x: number, boxW: number, borderColor: number, activeBg: boolean, cd: number = 0) => {
            this.dockGraphics.fillStyle(activeBg ? 0x221c33 : GameConfig.ui.darkGlass, activeBg ? 0.94 : 0.84);
            this.dockGraphics.fillRoundedRect(x, dockY, boxW, 30, 5);
            if (cd > 0) {
                this.dockGraphics.fillStyle(0x09080f, 0.65);
                this.dockGraphics.fillRect(x + 1, dockY + 1, Math.round((boxW - 2) * cd), 28);
            }
            this.dockGraphics.lineStyle(activeBg ? 1.8 : 1.2, borderColor, 0.95);
            this.dockGraphics.strokeRoundedRect(x, dockY, boxW, 30, 5);
        };

        drawSlotBox(22, 66, activeMeta.color, false); // DRAG Pull Bow
        drawSlotBox(92, 70, GameConfig.ui.brassLight, false); // CLICK Use

        const arrowBoxes: Array<{ type: ArrowType; x: number; w: number }> = [
            { type: 'white_root', x: 168, w: 66 },
            { type: 'shock_bolt', x: 240, w: 74 },
            { type: 'vine_barb', x: 320, w: 70 }
        ];
        for (const ab of arrowBoxes) {
            const meta = ARROW_HUD_META[ab.type];
            const isSelected = s.activeArrowType === ab.type;
            const affordable = s.threadEnergy >= meta.cost;
            drawSlotBox(ab.x, ab.w, isSelected ? meta.color : GameConfig.ui.brassDark, isSelected);
            const lbl = this.arrowSlotLabels[ab.type];
            if (lbl) {
                lbl.setColor(isSelected ? meta.hex : affordable ? '#cfc5b4' : '#6d6675');
            }
        }

        drawSlotBox(398, 72, s.dashCharges > 0 ? 0x9ef0e6 : GameConfig.ui.brassDark, false); // RMB/SPC Roll
        drawSlotBox(476, 68, s.sparkyCooldown01 <= 0 ? 0x9ef0e6 : GameConfig.ui.brassDark, false, s.sparkyCooldown01); // AUTO Sparky

        if (this.sparkySlotLabel) {
            this.sparkySlotLabel.setText(s.sparkyCooldown01 > 0 ? 'Rechg' : 'Sparky');
        }
        this.redrawBossBar();
    }

    private redrawBossBar(): void {
        if (!this.bossBarGraphics || !this.cameras?.main) return;
        this.bossBarGraphics.clear();
        const show = !this.isPaused && !this.isDialogueOpen && !this.isStationOpen && Boolean(this.bossState?.visible);
        this.bossBarGraphics.setVisible?.(show);
        this.bossNameText?.setVisible(show);
        this.bossStatusText?.setVisible(show);
        if (!show) return;

        const w = this.cameras.main.width;
        const h = this.cameras.main.height;
        const bossCenterY = this.isCompactMobileHud ? h - 92 : h - 98;
        const bossBarW = this.isCompactMobileHud ? Math.min(340, w - 32) : Math.min(460, w - 48);
        const bossLeftX = Math.round((w - bossBarW) * 0.5);
        const plateTop = bossCenterY - 25;
        const plateH = 46;

        // Weathered-brass plate & inner trim
        this.bossBarGraphics.fillStyle(0x0d0b14, 0.88);
        this.bossBarGraphics.fillRoundedRect(bossLeftX, plateTop, bossBarW, plateH, 6);
        this.bossBarGraphics.lineStyle(
            1.6,
            this.bossState.staggered ? 0x9ef0e6 : this.bossState.phase2 ? 0xc084fc : GameConfig.ui.brassLight,
            0.95
        );
        this.bossBarGraphics.strokeRoundedRect(bossLeftX, plateTop, bossBarW, plateH, 6);

        const innerX = bossLeftX + 10;
        const innerW = bossBarW - 20;
        const hpY = bossCenterY - 4;
        const hpH = this.isCompactMobileHud ? 9 : 10;
        const hpRatio = Math.max(0, Math.min(1, this.bossState.hp / Math.max(1, this.bossState.maxHp)));

        // HP bar
        this.bossBarGraphics.fillStyle(0x181322, 0.95);
        this.bossBarGraphics.fillRect(innerX, hpY, innerW, hpH);
        this.bossBarGraphics.fillStyle(this.bossState.phase2 ? 0xe05263 : 0xc83748, 1);
        this.bossBarGraphics.fillRect(innerX, hpY, Math.round(innerW * hpRatio), hpH);
        this.bossBarGraphics.lineStyle(1, GameConfig.ui.brassDark, 0.9);
        this.bossBarGraphics.strokeRect(innerX, hpY, innerW, hpH);

        // Posture bar underneath
        const pY = hpY + hpH + 4;
        const pH = 4;
        const pRatio = Math.max(0, Math.min(1, this.bossState.posture / Math.max(1, this.bossState.maxPosture)));
        this.bossBarGraphics.fillStyle(0x14111d, 0.95);
        this.bossBarGraphics.fillRect(innerX, pY, innerW, pH);
        this.bossBarGraphics.fillStyle(this.bossState.staggered ? 0xffd166 : 0x9ef0e6, 0.95);
        this.bossBarGraphics.fillRect(innerX, pY, Math.round(innerW * pRatio), pH);

        this.bossNameText
            .setPosition(bossLeftX + 10, bossCenterY - 14)
            .setText(this.bossState.name);
        this.bossStatusText
            .setPosition(bossLeftX + bossBarW - 10, bossCenterY - 14)
            .setText(this.bossState.statusTag)
            .setColor(this.bossState.staggered ? '#9ef0e6' : this.bossState.phase2 ? '#d896ff' : '#f2d9a2');
    }

    private showZoneBanner(title: string, subtitle: string): void {
        this.bannerTitle.setText(title);
        this.bannerSub.setText(subtitle);
        this.tweens.killTweensOf(this.bannerContainer);
        this.bannerTimer?.remove(false);

        this.tweens.add({
            targets: this.bannerContainer,
            alpha: 1,
            duration: 320,
            ease: 'Quad.easeOut'
        });
        this.bannerTimer = this.time.delayedCall(2500, () => {
            this.tweens.add({
                targets: this.bannerContainer,
                alpha: 0,
                duration: 450,
                ease: 'Quad.easeIn'
            });
        });
    }

    private showToast(message: string): void {
        this.toastText.setText(message);
        this.tweens.killTweensOf(this.toastText);
        this.toastTimer?.remove(false);

        this.tweens.add({
            targets: this.toastText,
            alpha: 1,
            duration: 200
        });
        this.toastTimer = this.time.delayedCall(2600, () => {
            this.tweens.add({
                targets: this.toastText,
                alpha: 0,
                duration: 350
            });
        });
    }

    private buildPauseModal(w: number, h: number): void {
        const cx = Math.round(w * 0.5);
        const cy = Math.round(h * 0.5);
        const boxW = 380;
        const boxH = 426;

        const scrim = this.add.rectangle(cx, cy, w, h, 0x050408, 0.72);
        const panel = this.add.graphics();
        panel.fillStyle(GameConfig.ui.darkGlass, 0.96);
        panel.fillRoundedRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);
        panel.lineStyle(2, GameConfig.ui.brassLight, 1);
        panel.strokeRoundedRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);

        const title = this.add.text(cx, cy - 176, 'VOYAGE PAUSED', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '22px',
            color: '#f2d9a2'
        }).setOrigin(0.5);

        const makeBtn = (y: number, label: string, onClick: () => void) => {
            const btn = this.add.text(cx, y, label, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '15px',
                color: '#e2d7c5',
                backgroundColor: '#231d33',
                padding: { x: 18, y: 7 }
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            btn.on('pointerdown', () => this.markHudClick());
            btn.on('pointerover', () => btn.setColor('#9ef0e6'));
            btn.on('pointerout', () => btn.setColor('#e2d7c5'));
            btn.on('pointerup', () => {
                this.markHudClick();
                AudioSystem.playFromScene(this, 'sfx_ui_select');
                onClick();
            });
            return btn;
        };

        const resumeBtn = makeBtn(cy - 126, 'RESUME', () => {
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
        });
        const journalBtn = makeBtn(cy - 80, 'QUEST JOURNAL [J]', () => {
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
            this.game.events.emit(Events.V3_OPEN_STATION, 'journal' as V3StationMode);
        });
        const bestiaryBtn = makeBtn(cy - 34, 'BESTIARY & CODEX [B]', () => {
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
            this.game.events.emit(Events.V3_OPEN_STATION, 'bestiary' as V3StationMode);
        });
        const shrineBtn = makeBtn(cy + 12, 'REST AT HEART-STONE', () => {
            this.game.events.emit(Events.V3_REST_AT_SHRINE_REQUEST);
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
        });
        this.fastTravelBtn = makeBtn(cy + 58, 'FAST TRAVEL → AVENUE BEACON', () => {
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
            const hasRailyard = Boolean(this.lastState.flags?.railyard_beacon_lit);
            const inOuterZone =
                this.lastState.zoneId === 'overgrown_avenue' ||
                this.lastState.zoneId === 'subway_sump' ||
                this.lastState.zoneId === 'platform_zero_vault' ||
                this.lastState.zoneId === 'sunken_railyard';
            const target = inOuterZone
                ? 'hollow_haven'
                : hasRailyard
                    ? 'sunken_railyard'
                    : 'overgrown_avenue';
            this.game.events.emit(Events.V3_FAST_TRAVEL_REQUEST, target);
        });
        this.fastTravelBtn.setColor('#9ef0e6');

        const settings = loadGameSettings(this.registry);
        this.shakeToggleText = makeBtn(cy + 104, `SCREEN SHAKE: ${settings.screenShake ? 'ON' : 'OFF'}`, () => {
            const cur = loadGameSettings(this.registry);
            const next = { ...cur, screenShake: !cur.screenShake };
            saveGameSettings(next, this.registry);
            this.game.events.emit(Events.SETTINGS_CHANGED, next);
            this.shakeToggleText.setText(`SCREEN SHAKE: ${next.screenShake ? 'ON' : 'OFF'}`);
        });

        const titleBtn = makeBtn(cy + 154, 'SAVE & RETURN TO TITLE', () => {
            this.game.events.emit(Events.V3_RETURN_TITLE);
        });

        this.pauseContainer = this.add.container(0, 0, [
            scrim,
            panel,
            title,
            resumeBtn,
            journalBtn,
            bestiaryBtn,
            shrineBtn,
            this.fastTravelBtn,
            this.shakeToggleText,
            titleBtn
        ]);
        this.pauseContainer.setDepth(2500).setVisible(false);
        this.syncFastTravelButton();
    }

    private layoutTopRightCluster(): void {
        if (!this.pauseBtn || !this.threadsText || !this.cameras?.main) return;
        const w = this.cameras.main.width;
        const sHud = this.isCompactMobileHud ? 1.4 : 1.0;
        const topY = Math.round(24 * sHud);
        const pauseW = (this.pauseBtn.width && this.pauseBtn.width > 0)
            ? this.pauseBtn.width
            : Math.round(52 * sHud);
        const pauseLeftEdge = (w - 16) - pauseW;
        const threadsRightX = Math.round(pauseLeftEdge - 8 * sHud);
        this.threadsText.setPosition?.(threadsRightX, topY);

        const threadsW = (this.threadsText.width && this.threadsText.width > 0)
            ? this.threadsText.width
            : Math.max(12, String(this.lastState?.threads ?? 0).length * Math.round(10 * sHud));
        if (this.threadsIcon) {
            this.threadsIcon.setPosition?.(Math.round(this.threadsText.x - threadsW - 10 * sHud), topY);
        }
    }

    private syncFastTravelButton(): void {
        if (!this.fastTravelBtn) return;
        const hasAvenue = Boolean(this.lastState.flags?.avenue_beacon_lit);
        const hasRailyard = Boolean(this.lastState.flags?.railyard_beacon_lit);
        const lit = hasAvenue || hasRailyard;
        this.fastTravelBtn.setVisible(lit);
        if (lit) {
            const canReturnHaven =
                this.lastState.zoneId === 'overgrown_avenue' ||
                this.lastState.zoneId === 'subway_sump' ||
                this.lastState.zoneId === 'platform_zero_vault' ||
                this.lastState.zoneId === 'sunken_railyard';
            this.fastTravelBtn.setText(
                canReturnHaven
                    ? 'FAST TRAVEL → HOLLOW HAVEN'
                    : hasRailyard
                        ? 'FAST TRAVEL → RAIL YARD BEACON'
                        : 'FAST TRAVEL → AVENUE BEACON'
            );
        }
    }

    private redrawTouchOverlay(snapshot: V3TouchOverlaySnapshot): void {
        this.touchGraphics.clear();
        if (!snapshot.enabled || this.isDialogueOpen || this.isStationOpen) {
            for (const lbl of this.touchButtonLabels.values()) lbl.setVisible(false);
            return;
        }

        // Left floating move stick
        const stick = snapshot.leftStick;
        if (stick.active) {
            this.touchGraphics.fillStyle(0x13101b, 0.38);
            this.touchGraphics.fillCircle(stick.originX, stick.originY, snapshot.stickMaxRadius);
            this.touchGraphics.lineStyle(2, GameConfig.ui.brassLight, 0.72);
            this.touchGraphics.strokeCircle(stick.originX, stick.originY, snapshot.stickMaxRadius);

            const dx = stick.currentX - stick.originX;
            const dy = stick.currentY - stick.originY;
            const len = Math.hypot(dx, dy);
            const clamped = Math.min(len, snapshot.stickMaxRadius);
            const kx = len > 0.1 ? stick.originX + (dx / len) * clamped : stick.originX;
            const ky = len > 0.1 ? stick.originY + (dy / len) * clamped : stick.originY;

            this.touchGraphics.fillStyle(0xf2d9a2, 0.8);
            this.touchGraphics.fillCircle(kx, ky, 18);
        }

        // Hide any stale button labels when buttons list is empty (pure flick-to-roll!)
        const activeIds = new Set(snapshot.buttons.map((b) => b.id));
        for (const [id, lbl] of this.touchButtonLabels.entries()) {
            if (!activeIds.has(id as any)) lbl.setVisible(false);
        }

        const fontSize = snapshot.compactPortrait ? '17px' : '14px';
        const strokeW = snapshot.compactPortrait ? 2.5 : 2;
        for (const btn of snapshot.buttons) {
            this.touchGraphics.fillStyle(btn.active ? 0x2e2547 : 0x13101b, btn.active ? 0.86 : 0.68);
            this.touchGraphics.fillCircle(btn.x, btn.y, btn.radius);
            this.touchGraphics.lineStyle(strokeW, btn.active ? 0x9ef0e6 : GameConfig.ui.brassLight, 0.92);
            this.touchGraphics.strokeCircle(btn.x, btn.y, btn.radius);

            let lbl = this.touchButtonLabels.get(btn.id);
            if (!lbl) {
                lbl = this.add.text(btn.x, btn.y, btn.label, {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize,
                    fontStyle: 'bold',
                    color: '#f2d9a2',
                    stroke: '#0b0a10',
                    strokeThickness: 3
                }).setOrigin(0.5).setDepth(182);
                this.touchButtonLabels.set(btn.id, lbl);
            }
            lbl.setFontSize(fontSize);
            lbl.setPosition(btn.x, btn.y).setVisible(true);
        }
    }

    private toMetaSnapshot(s: V3HudSyncPayload): MetaModalStateSnapshot {
        return {
            zoneId: s.zoneId,
            threads: s.threads,
            upgrades: s.upgrades ?? { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 },
            relics: s.relics ?? [],
            equippedRelics: s.equippedRelics ?? [],
            flags: s.flags ?? {},
            discoveredEnemies: s.discoveredEnemies ?? [],
            unlockedCodex: s.unlockedCodex ?? ['unravelling']
        };
    }

    private cleanup(): void {
        const kb = this.input?.keyboard;
        if (kb && typeof kb.off === 'function') {
            if (this.keyJournalHandler) kb.off('keydown-J', this.keyJournalHandler);
            if (this.keyBestiaryHandler) kb.off('keydown-B', this.keyBestiaryHandler);
        }
        for (const { event, fn } of this.eventBindings) {
            this.game?.events?.off?.(event, fn);
        }
        this.eventBindings = [];
        this.dialogue?.destroy();
        this.metaModal?.destroy();
        this.bannerTimer?.remove(false);
        this.toastTimer?.remove(false);
    }
}
