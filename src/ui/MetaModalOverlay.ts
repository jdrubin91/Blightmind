import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import {
    canPurchaseUpgrade,
    evaluateQuestChapters,
    getNextUpgradeCost,
    V3_BESTIARY_ENTRIES,
    V3_CODEX_ENTRIES,
    V3_RELICS,
    V3_UPGRADE_TRACKS,
    V3StationMode,
    V3UpgradeState
} from '../config/V3Data';
import { V3_HUD_CLICK_REGISTRY_KEY } from '../core/V3InputController';
import { AudioSystem } from '../systems/AudioSystem';

export interface MetaModalStateSnapshot {
    zoneId?: string;
    threads: number;
    upgrades: V3UpgradeState;
    relics: string[];
    equippedRelics: string[];
    flags: Record<string, boolean>;
    discoveredEnemies: string[];
    unlockedCodex: string[];
}

const TAB_ORDER: ReadonlyArray<{ mode: V3StationMode; label: string }> = [
    { mode: 'workbench', label: 'WORKBENCH' },
    { mode: 'altar', label: 'LOOM-ALTAR' },
    { mode: 'journal', label: 'JOURNAL' },
    { mode: 'bestiary', label: 'BESTIARY' }
];

/**
 * MetaModalOverlay — Weathered-Brass Hub Station, Quest Journal & Bestiary/Codex Modal
 *
 * - Supports 4 clean tabs (`workbench`, `altar`, `journal`, `bestiary`)
 * - Full-screen dim scrim + explicit `[X] CLOSE` button + `ESC` close
 * - Sets `V3_HUD_CLICK_REGISTRY_KEY` on every pointerdown/pointerup so clicks never leak into PlayScene
 */
export class MetaModalOverlay {
    private readonly scene: Phaser.Scene;
    private readonly rootContainer: Phaser.GameObjects.Container;
    private readonly contentContainer: Phaser.GameObjects.Container;
    private readonly tabGraphics: Phaser.GameObjects.Graphics;
    private readonly tabTexts = new Map<V3StationMode, Phaser.GameObjects.Text>();
    private readonly threadsBadge: Phaser.GameObjects.Text;

    private readonly boxX: number;
    private readonly boxY: number;
    private readonly boxW: number;
    private readonly boxH: number;

    private active = false;
    private mode: V3StationMode = 'workbench';
    private openedAtMs = 0;
    private snapshot: MetaModalStateSnapshot = {
        threads: 0,
        upgrades: { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 },
        relics: [],
        equippedRelics: [],
        flags: {},
        discoveredEnemies: [],
        unlockedCodex: ['unravelling']
    };

    private keyEscHandler?: () => void;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        const w = scene.cameras?.main?.width ?? 1280;
        const h = scene.cameras?.main?.height ?? 720;

        this.boxW = Math.min(820, w - 48);
        this.boxH = Math.min(600, h - 42);
        this.boxX = Math.round((w - this.boxW) * 0.5);
        this.boxY = Math.round((h - this.boxH) * 0.5);

        // Full-screen dim scrim — clicking outside the panel closes cleanly
        const scrim = scene.add.rectangle(w * 0.5, h * 0.5, w, h, 0x050408, 0.76)
            .setInteractive();
        scrim.on('pointerdown', () => this.markHudClick());
        scrim.on('pointerup', (ptr: Phaser.Input.Pointer) => {
            this.markHudClick();
            if (!this.canHandleInputNow()) return;
            const insidePanel =
                ptr.x >= this.boxX &&
                ptr.x <= this.boxX + this.boxW &&
                ptr.y >= this.boxY &&
                ptr.y <= this.boxY + this.boxH;
            if (!insidePanel) {
                this.close();
            }
        });

        const panel = scene.add.graphics();
        panel.fillStyle(GameConfig.ui.darkGlass, 0.97);
        panel.fillRoundedRect(this.boxX, this.boxY, this.boxW, this.boxH, 10);
        panel.lineStyle(2, GameConfig.ui.brassLight, 1);
        panel.strokeRoundedRect(this.boxX, this.boxY, this.boxW, this.boxH, 10);
        panel.lineStyle(1, GameConfig.ui.brassDark, 0.85);
        panel.strokeRoundedRect(this.boxX + 5, this.boxY + 5, this.boxW - 10, this.boxH - 10, 7);

        this.tabGraphics = scene.add.graphics();
        const tabY = this.boxY + 18;
        const tabH = 34;
        const tabGap = 8;
        const tabW = Math.floor((this.boxW - 164 - tabGap * (TAB_ORDER.length - 1)) / TAB_ORDER.length);

        const tabHitZones: Phaser.GameObjects.GameObject[] = [];
        for (let i = 0; i < TAB_ORDER.length; i++) {
            const t = TAB_ORDER[i];
            const tx = this.boxX + 20 + i * (tabW + tabGap);
            const txt = scene.add.text(tx + tabW * 0.5, tabY + tabH * 0.5, t.label, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '13px',
                fontStyle: 'bold',
                color: '#cfc5b4'
            }).setOrigin(0.5);
            this.tabTexts.set(t.mode, txt);

            const hit = scene.add.rectangle(tx + tabW * 0.5, tabY + tabH * 0.5, tabW, tabH, 0x000000, 0)
                .setInteractive({ useHandCursor: true });
            hit.on('pointerdown', () => this.markHudClick());
            hit.on('pointerup', () => {
                this.markHudClick();
                if (!this.active) return;
                AudioSystem.playFromScene(this.scene, 'sfx_ui_move');
                this.mode = t.mode;
                this.rebuildContent();
            });
            tabHitZones.push(txt, hit);
        }

        // Right-aligned in sub-header bar (well below tabs -> zero overlap at any viewport width!)
        this.threadsBadge = scene.add.text(this.boxX + this.boxW - 24, this.boxY + 75, '0 THREADS', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#f2d9a2',
            backgroundColor: '#1a1527',
            padding: { x: 8, y: 3 }
        }).setOrigin(1, 0.5);

        const closeBtn = scene.add.text(this.boxX + this.boxW - 20, tabY + tabH * 0.5, '[X] CLOSE', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#e2d7c5',
            backgroundColor: '#2c233f',
            padding: { x: 10, y: 6 }
        }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.markHudClick());
        closeBtn.on('pointerup', () => {
            this.markHudClick();
            this.close();
        });

        this.contentContainer = scene.add.container(0, 0);

        this.rootContainer = scene.add.container(0, 0, [
            scrim,
            panel,
            this.tabGraphics,
            ...tabHitZones,
            this.threadsBadge,
            closeBtn,
            this.contentContainer
        ]);
        this.rootContainer.setDepth(2450).setVisible(false);

        const kb = scene.input?.keyboard;
        if (kb && typeof kb.on === 'function') {
            this.keyEscHandler = () => {
                if (this.active && this.canHandleInputNow()) {
                    this.close();
                }
            };
            kb.on('keydown-ESC', this.keyEscHandler);
        }
    }

    private markHudClick(): void {
        this.scene.registry?.set?.(V3_HUD_CLICK_REGISTRY_KEY, Date.now());
    }

    private canHandleInputNow(): boolean {
        const now = this.scene.time?.now ?? Date.now();
        return now - this.openedAtMs >= 140;
    }

    public isOpen(): boolean {
        return this.active;
    }

    public open(mode: V3StationMode, snapshot: MetaModalStateSnapshot): void {
        this.mode = mode;
        this.snapshot = snapshot;
        this.active = true;
        this.openedAtMs = this.scene.time?.now ?? Date.now();
        this.markHudClick();
        this.rebuildContent();
        this.rootContainer.setVisible(true);
        AudioSystem.playFromScene(this.scene, 'sfx_ui_select');
    }

    public syncState(snapshot: MetaModalStateSnapshot): void {
        this.snapshot = snapshot;
        if (this.active) {
            this.rebuildContent();
        }
    }

    public close(): void {
        if (!this.active) return;
        this.active = false;
        this.markHudClick();
        this.rootContainer.setVisible(false);
        AudioSystem.playFromScene(this.scene, 'sfx_ui_back');
        this.scene.game?.events?.emit(Events.V3_CLOSE_STATION);
    }

    private rebuildContent(): void {
        this.contentContainer.removeAll(true);
        this.threadsBadge.setText(`${this.snapshot.threads} THREADS`);

        // Redraw active tab pills
        this.tabGraphics.clear();
        const tabY = this.boxY + 18;
        const tabH = 34;
        const tabGap = 8;
        const tabW = Math.floor((this.boxW - 164 - tabGap * (TAB_ORDER.length - 1)) / TAB_ORDER.length);
        for (let i = 0; i < TAB_ORDER.length; i++) {
            const t = TAB_ORDER[i];
            const tx = this.boxX + 20 + i * (tabW + tabGap);
            const active = t.mode === this.mode;
            this.tabGraphics.fillStyle(active ? 0x2c2440 : 0x151120, 0.96);
            this.tabGraphics.fillRoundedRect(tx, tabY, tabW, tabH, 6);
            this.tabGraphics.lineStyle(active ? 2 : 1, active ? 0x9ef0e6 : GameConfig.ui.brassDark, 0.95);
            this.tabGraphics.strokeRoundedRect(tx, tabY, tabW, tabH, 6);
            this.tabTexts.get(t.mode)?.setColor(active ? '#9ef0e6' : '#bfb5a4');
        }

        const bodyX = this.boxX + 24;
        const bodyY = this.boxY + 68;
        const bodyW = this.boxW - 48;

        if (this.mode === 'workbench') {
            this.renderWorkbench(bodyX, bodyY, bodyW);
        } else if (this.mode === 'altar') {
            this.renderLoomAltar(bodyX, bodyY, bodyW);
        } else if (this.mode === 'journal') {
            this.renderJournal(bodyX, bodyY, bodyW);
        } else {
            this.renderBestiaryCodex(bodyX, bodyY, bodyW);
        }
    }

    private renderWorkbench(x: number, y: number, w: number): void {
        const header = this.scene.add.text(
            x,
            y,
            'OLD ENGINEER WORKBENCH — Fortify Weaver gear with salvaged Threads.',
            { fontFamily: GameConfig.ui.fontFamily, fontSize: '14px', color: '#cfc5b4', wordWrap: { width: w - 150 } }
        );
        this.contentContainer.add(header);

        const cardH = 112;
        const gap = 14;
        for (let i = 0; i < V3_UPGRADE_TRACKS.length; i++) {
            const track = V3_UPGRADE_TRACKS[i];
            const cy = y + 34 + i * (cardH + gap);
            const lv = this.snapshot.upgrades[track.id];
            const cost = getNextUpgradeCost(track.id, lv);
            const canBuy = canPurchaseUpgrade(this.snapshot.threads, this.snapshot.upgrades, track.id);

            const bg = this.scene.add.graphics();
            bg.fillStyle(0x161221, 0.94);
            bg.fillRoundedRect(x, cy, w, cardH, 7);
            bg.lineStyle(1.5, canBuy ? 0x9ef0e6 : GameConfig.ui.brassDark, 0.9);
            bg.strokeRoundedRect(x, cy, w, cardH, 7);

            const title = this.scene.add.text(x + 18, cy + 16, `${track.name}   (Lv ${lv} / ${track.maxLevel})`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '17px',
                fontStyle: 'bold',
                color: '#f2d9a2'
            });
            const curDesc = this.scene.add.text(x + 18, cy + 44, `Current: ${track.describeLevel(lv)}`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                color: '#9ef0e6'
            });
            const nextDesc = this.scene.add.text(
                x + 18,
                cy + 68,
                cost === null ? 'MASTERWORK — Maximum Weaver Resonance Reached' : track.describeNext(lv),
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '13px',
                    color: cost === null ? '#5fe39b' : '#bfb5a4'
                }
            );

            this.contentContainer.add([bg, title, curDesc, nextDesc]);

            const btnLabel = cost === null ? 'MAXED' : `UPGRADE (${cost} T)`;
            const btn = this.scene.add.text(x + w - 20, cy + cardH * 0.5, btnLabel, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                fontStyle: 'bold',
                color: cost === null ? '#5fe39b' : canBuy ? '#0b0a10' : '#7a7285',
                backgroundColor: cost === null ? '#1a2b24' : canBuy ? '#9ef0e6' : '#231e30',
                padding: { x: 16, y: 10 }
            }).setOrigin(1, 0.5);

            if (canBuy) {
                btn.setInteractive({ useHandCursor: true });
                btn.on('pointerdown', () => this.markHudClick());
                btn.on('pointerup', () => {
                    this.markHudClick();
                    this.scene.game?.events?.emit(Events.V3_PURCHASE_UPGRADE, track.id);
                });
            }
            this.contentContainer.add(btn);
        }
    }

    private renderLoomAltar(x: number, y: number, w: number): void {
        const equippedCount = this.snapshot.equippedRelics.length;
        const maxEq = GameConfig.v3.relics.maxEquipped;
        const header = this.scene.add.text(
            x,
            y,
            `LOOM-ALTAR — Bind up to ${maxEq} Relics (${equippedCount}/${maxEq} Equipped).`,
            { fontFamily: GameConfig.ui.fontFamily, fontSize: '14px', color: '#cfc5b4', wordWrap: { width: w - 150 } }
        );
        this.contentContainer.add(header);

        const cardH = 66;
        const gap = 6;
        for (let i = 0; i < V3_RELICS.length; i++) {
            const relic = V3_RELICS[i];
            const cy = y + 26 + i * (cardH + gap);
            const owned = this.snapshot.relics.includes(relic.id);
            const equipped = this.snapshot.equippedRelics.includes(relic.id);

            const bg = this.scene.add.graphics();
            bg.fillStyle(equipped ? 0x221c33 : 0x14101d, 0.94);
            bg.fillRoundedRect(x, cy, w, cardH, 7);
            bg.lineStyle(equipped ? 2 : 1.2, equipped ? 0x9ef0e6 : owned ? GameConfig.ui.brassLight : 0x3b3447, 0.95);
            bg.strokeRoundedRect(x, cy, w, cardH, 7);

            const nameTxt = this.scene.add.text(
                x + 16,
                cy + 10,
                owned ? relic.name : `??? (${relic.shortTag})`,
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '15px',
                    fontStyle: 'bold',
                    color: owned ? relic.accentHex : '#736b80'
                }
            );
            const descTxt = this.scene.add.text(
                x + 16,
                cy + 31,
                owned ? relic.description : `Undiscovered — ${relic.hint}`,
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '12px',
                    color: owned ? '#e2d7c5' : '#8a8296',
                    wordWrap: { width: w - 170 }
                }
            );
            this.contentContainer.add([bg, nameTxt, descTxt]);

            const btnText = !owned ? 'LOCKED' : equipped ? 'EQUIPPED ✓' : 'EQUIP';
            const btn = this.scene.add.text(x + w - 18, cy + cardH * 0.5, btnText, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '13px',
                fontStyle: 'bold',
                color: !owned ? '#6a6275' : equipped ? '#0b0a10' : '#f2d9a2',
                backgroundColor: !owned ? '#1d1828' : equipped ? '#9ef0e6' : '#2d2442',
                padding: { x: 14, y: 9 }
            }).setOrigin(1, 0.5);

            if (owned) {
                btn.setInteractive({ useHandCursor: true });
                btn.on('pointerdown', () => this.markHudClick());
                btn.on('pointerup', () => {
                    this.markHudClick();
                    this.scene.game?.events?.emit(Events.V3_TOGGLE_RELIC, relic.id);
                });
            }
            this.contentContainer.add(btn);
        }
    }

    private renderJournal(x: number, y: number, w: number): void {
        const header = this.scene.add.text(
            x,
            y,
            'WEAVER VOYAGE JOURNAL — Sanctuary, Courtyard, Avenue & Subway Sump milestones.',
            { fontFamily: GameConfig.ui.fontFamily, fontSize: '13px', color: '#cfc5b4', wordWrap: { width: w - 150 } }
        );
        this.contentContainer.add(header);

        const chapters = evaluateQuestChapters(this.snapshot.flags, this.snapshot.relics);
        let curY = y + 22;
        for (const ch of chapters) {
            const boxH = 24 + ch.steps.length * 16;
            const bg = this.scene.add.graphics();
            bg.fillStyle(0x161221, 0.93);
            bg.fillRoundedRect(x, curY, w, boxH, 6);
            bg.lineStyle(1.3, ch.completed ? 0x5fe39b : GameConfig.ui.brassLight, 0.9);
            bg.strokeRoundedRect(x, curY, w, boxH, 6);

            const title = this.scene.add.text(
                x + 14,
                curY + 6,
                ch.completed ? `${ch.title}   [COMPLETE]` : ch.title,
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '13px',
                    fontStyle: 'bold',
                    color: ch.completed ? '#5fe39b' : '#f2d9a2'
                }
            );
            this.contentContainer.add([bg, title]);

            for (let s = 0; s < ch.steps.length; s++) {
                const st = ch.steps[s];
                const line = this.scene.add.text(
                    x + 26,
                    curY + 23 + s * 16,
                    `${st.done ? '✓' : '○'}  ${st.label}`,
                    {
                        fontFamily: GameConfig.ui.fontFamily,
                        fontSize: '11px',
                        color: st.done ? '#9ef0e6' : '#e2d7c5'
                    }
                );
                this.contentContainer.add(line);
            }

            curY += boxH + 5;
        }

        // Fast Travel Beacon button once Boulevard Heart-Beacon is lit!
        if (this.snapshot.flags.avenue_beacon_lit) {
            const canReturnHaven =
                this.snapshot.zoneId === 'overgrown_avenue' ||
                this.snapshot.zoneId === 'subway_sump' ||
                this.snapshot.zoneId === 'platform_zero_vault';
            const warpLabel = canReturnHaven
                ? '[ FAST TRAVEL → HOLLOW HAVEN ]'
                : '[ FAST TRAVEL → AVENUE HEART-BEACON ]';
            const warpBtn = this.scene.add.text(x + w * 0.5, curY + 14, warpLabel, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '13px',
                fontStyle: 'bold',
                color: '#0b0a10',
                backgroundColor: '#9ef0e6',
                padding: { x: 16, y: 6 }
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            warpBtn.on('pointerdown', () => this.markHudClick());
            warpBtn.on('pointerup', () => {
                this.markHudClick();
                this.close();
                this.scene.game?.events?.emit(Events.V3_FAST_TRAVEL_REQUEST);
            });
            this.contentContainer.add(warpBtn);
        }
    }

    private renderBestiaryCodex(x: number, y: number, w: number): void {
        const colW = Math.floor((w - 16) * 0.5);

        const leftHdr = this.scene.add.text(x, y, 'ECHO-MIND BESTIARY', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#f2d9a2'
        });
        const rightHdr = this.scene.add.text(x + colW + 16, y, 'OLD ENGINEER CODEX', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#9ef0e6'
        });
        this.contentContainer.add([leftHdr, rightHdr]);

        // Left column: Bestiary entries (4 entries fit cleanly)
        let ly = y + 26;
        for (const entry of V3_BESTIARY_ENTRIES) {
            const discovered = this.snapshot.discoveredEnemies.includes(entry.id);
            const cardH = 104;
            const bg = this.scene.add.graphics();
            bg.fillStyle(0x161221, 0.94);
            bg.fillRoundedRect(x, ly, colW, cardH, 6);
            bg.lineStyle(1.2, discovered ? GameConfig.ui.brassLight : 0x3b3447, 0.9);
            bg.strokeRoundedRect(x, ly, colW, cardH, 6);

            const title = this.scene.add.text(
                x + 12,
                ly + 8,
                discovered ? `${entry.name} · ${entry.classification}` : '??? · Uncatalogued Threat',
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '12px',
                    fontStyle: 'bold',
                    color: discovered ? '#f2d9a2' : '#736b80'
                }
            );
            const body = this.scene.add.text(
                x + 12,
                ly + 26,
                discovered
                    ? `${entry.lore}\nTactic: ${entry.tactics}`
                    : 'Encounter or defeat this threat in the ruins to log Archivist-Unit 04 tactical data.',
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '10px',
                    color: discovered ? '#d8cfc0' : '#7d758a',
                    wordWrap: { width: colW - 24 },
                    lineSpacing: 2
                }
            );
            this.contentContainer.add([bg, title, body]);
            ly += cardH + 8;
        }

        // Right column: Codex lore entries (compact 68px cards so all 6 fit cleanly!)
        const rx = x + colW + 16;
        let ry = y + 26;
        for (const entry of V3_CODEX_ENTRIES) {
            const unlocked = this.snapshot.unlockedCodex.includes(entry.id);
            const cardH = 68;
            const bg = this.scene.add.graphics();
            bg.fillStyle(0x161221, 0.94);
            bg.fillRoundedRect(rx, ry, colW, cardH, 6);
            bg.lineStyle(1.2, unlocked ? 0x9ef0e6 : 0x3b3447, 0.9);
            bg.strokeRoundedRect(rx, ry, colW, cardH, 6);

            const title = this.scene.add.text(
                rx + 12,
                ry + 7,
                unlocked ? `${entry.title}` : '??? · Encrypted Log',
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '12px',
                    fontStyle: 'bold',
                    color: unlocked ? '#9ef0e6' : '#736b80'
                }
            );
            const body = this.scene.add.text(
                rx + 12,
                ry + 24,
                unlocked
                    ? entry.body
                    : 'Speak with Sanctuary automatons or read Old Engineer terminals to decrypt.',
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '10px',
                    color: unlocked ? '#d8cfc0' : '#7d758a',
                    wordWrap: { width: colW - 24 },
                    lineSpacing: 2
                }
            );
            this.contentContainer.add([bg, title, body]);
            ry += cardH + 6;
        }
    }

    public destroy(): void {
        const kb = this.scene.input?.keyboard;
        if (kb && typeof kb.off === 'function' && this.keyEscHandler) {
            kb.off('keydown-ESC', this.keyEscHandler);
        }
        this.rootContainer.destroy();
    }
}
