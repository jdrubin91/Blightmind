import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { TelemetryBuffer, formatDamageTypeLabel } from '../core/TelemetryBuffer';
import { SpiderBot } from '../entities/SpiderBot';
import { TrapCounts, TrapInventory } from '../traps/TrapInventory';
import { NetworkManager } from '../network/NetworkManager';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { UI_ICON_FRAMES } from '../config/AssetManifest';
import { ResourceNodeType } from '../systems/LootSystem';
import { AudioSystem } from '../systems/AudioSystem';

interface WeaversWatchInitData {
    spiderBot?: SpiderBot;
    nearHeartStone?: boolean;
    initialTab?: number;
}

const TAB_LABELS = [
    '[1] SPARKY',
    '[2] TRAPS & ARROWS',
    '[3] MAP TABLE',
    '[4] UPGRADES',
    '[5] SANCTUARY & LOG'
] as const;

/**
 * WeaversWatch — The Weaver's 5-Tab Weathered-Brass Pocket-Watch UI (D22)
 *
 * Tabs:
 *  0 [1] SPARKY: Cooldown, Patrol/Guard/Follow mode + Recall, Auto-Loot Filter
 *  1 [2] TRAPS & ARROWS: Trap counts + restock hint; White-Root & Tracking Arrow tips
 *  2 [3] MAP TABLE: 100×100 territory map + blurred tagged heat zones + purified arteries + beacons
 *  3 [4] UPGRADES: Leg Servos, Capacitor Tweak, Deep-Scan + right-aligned Lv column
 *  4 [5] SANCTUARY & LOG: Heart-Stone Scarf Mending, Echo-Mind 35% telemetry, Neural Skills
 */
export class WeaversWatch extends Phaser.Scene {
    private worldState!: WorldState;
    private spiderBot: SpiderBot | null = null;
    private nearHeartStone: boolean = false;
    private trapInventory!: TrapInventory;

    private activeTab: number = 0;
    private tabButtons: Phaser.GameObjects.Text[] = [];
    private tabBgs: Phaser.GameObjects.Rectangle[] = [];
    private tabObjects: Array<Array<{ setVisible?: (v: boolean) => any }>> = [[], [], [], [], []];
    private localSparkyMode: 'follow' | 'guard' | 'patrol' = 'follow';
    private modePillButtons: Array<{ mode: 'follow' | 'guard' | 'patrol'; btn: Phaser.GameObjects.Text }> = [];

    // Dynamic UI elements
    private cooldownText: Phaser.GameObjects.Text | null = null;
    private modeText: Phaser.GameObjects.Text | null = null;
    private recallBtn: Phaser.GameObjects.Text | null = null;
    private threadsText: Phaser.GameObjects.Text | null = null;
    private heatZoneGraphics: Phaser.GameObjects.Graphics | null = null;
    private heatZoneCountText: Phaser.GameObjects.Text | null = null;
    private echoMindStatusText: Phaser.GameObjects.Text | null = null;
    private scarfMendStatusText: Phaser.GameObjects.Text | null = null;
    private mendBtn: Phaser.GameObjects.Text | null = null;
    private trapItemTexts: Phaser.GameObjects.Text[] = [];
    private upgradeStatusTexts: Phaser.GameObjects.Text[] = [];
    private filterToggleTexts = new Map<ResourceNodeType, Phaser.GameObjects.Text>();

    private mapPanelX: number = 0;
    private mapPanelY: number = 0;
    private mapCellSize: number = 3;

    constructor() {
        super('WeaversWatch');
    }

    public init(data: WeaversWatchInitData = {}) {
        this.worldState = this.registry.get('worldState');
        this.spiderBot = data.spiderBot ?? null;
        this.nearHeartStone = Boolean(data.nearHeartStone);
        this.activeTab = typeof data.initialTab === 'number'
            ? Math.max(0, Math.min(TAB_LABELS.length - 1, data.initialTab))
            : 0;
        this.localSparkyMode = (this.spiderBot as any)?.getBehaviorMode?.() ?? this.spiderBot?.behaviorMode ?? 'follow';
        this.trapInventory = TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
    }

    public create() {
        if (typeof this.scene?.bringToTop === 'function') {
            this.scene.bringToTop('WeaversWatch');
        }
        this.tabButtons = [];
        this.tabBgs = [];
        this.tabObjects = [[], [], [], [], []];
        this.modePillButtons = [];
        this.trapItemTexts = [];
        this.upgradeStatusTexts = [];
        this.filterToggleTexts.clear();

        const { width, height } = this.scale;
        const offsetX = width > 800 ? Math.round((width - 800) / 2) : 0;
        const offsetY = height > 600 ? Math.round((height - 600) / 2) : 0;

        // Backdrop
        this.add.rectangle(width / 2, height / 2, width, height, 0x05080d, 0.84).setScrollFactor(0);

        // ART-07 Pocket-Watch Weathered-Brass Frame (behind inner dark-glass panels)
        const hasWatchFrame = Boolean(this.textures?.exists?.('ui_watch_frame') && typeof this.add?.image === 'function');
        if (hasWatchFrame) {
            this.add.image(offsetX + 400, offsetY + 300, 'ui_watch_frame')
                .setOrigin(0.5)
                .setScrollFactor(0);
        }

        // Outer pocket-watch dark-glass & weathered-brass casing
        const frame = this.add.rectangle(offsetX + 400, offsetY + 306, 772, 554, GameConfig.ui.darkGlass, hasWatchFrame ? 0.82 : 0.96)
            .setOrigin(0.5)
            .setScrollFactor(0);
        (frame as any).setStrokeStyle?.(2, GameConfig.ui.brassLight, 0.95);

        if (typeof this.add.graphics === 'function') {
            const brassBorder = this.add.graphics().setScrollFactor(0);
            brassBorder.lineStyle?.(2, GameConfig.ui.brassLight, 0.95);
            brassBorder.strokeRect?.(offsetX + 14, offsetY + 29, 772, 554);
            brassBorder.lineStyle?.(1, GameConfig.ui.brassDark, 0.8);
            brassBorder.strokeRect?.(offsetX + 20, offsetY + 102, 760, 474);
        }

        const headerY = offsetY > 0 ? offsetY + 38 : 32;
        this.add.text(width / 2, headerY, "WEAVER'S WATCH", {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '22px',
            color: '#f2d9a2',
            fontStyle: 'bold'
        }).setOrigin(0.5).setScrollFactor(0);

        // Close button anchored inside Watch frame header bar, clear of HudScene THREADS:
        const closeX = offsetX + 768;
        const closeY = offsetY > 0 ? headerY : offsetY + 76;
        const closeBtn = this.add.text(closeX, closeY, '[ X ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#e5bc73',
            fontStyle: 'bold'
        }).setOrigin(1, offsetY > 0 ? 0.5 : 0).setScrollFactor(0).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.closeWatch());
        closeBtn.on('pointerover', () => closeBtn.setColor('#ffffff'));
        closeBtn.on('pointerout', () => closeBtn.setColor('#e5bc73'));

        // 5-Tab Bar
        const tabBarY = offsetY + 66;
        const tabWidth = 148;
        const tabGap = 4;
        const tabStartX = offsetX + 22;

        TAB_LABELS.forEach((label, idx) => {
            const tx = tabStartX + idx * (tabWidth + tabGap);
            const tabBg = this.add.rectangle(tx + tabWidth / 2, tabBarY + 14, tabWidth, 28, 0x1c1626, 0.95)
                .setOrigin(0.5)
                .setScrollFactor(0);
            (tabBg as any).setStrokeStyle?.(1, GameConfig.ui.brassDark, 0.9);

            const tabBtn = this.add.text(tx + tabWidth / 2, tabBarY + 14, label, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '12px',
                color: '#b8a990',
                fontStyle: 'bold'
            }).setOrigin(0.5).setScrollFactor(0).setInteractive({ useHandCursor: true });

            tabBtn.on('pointerdown', () => this.setActiveTab(idx));
            tabBtn.on('pointerover', () => {
                if (this.activeTab !== idx) tabBtn.setColor('#fff2d6');
            });
            tabBtn.on('pointerout', () => {
                if (this.activeTab !== idx) tabBtn.setColor('#b8a990');
            });

            this.tabBgs.push(tabBg);
            this.tabButtons.push(tabBtn);
        });

        // Build all 5 tabs into discrete visibility groups
        const contentX = offsetX + 24;
        const contentY = offsetY + 106;
        this.tabObjects[0] = this.buildSparkyTab(contentX, contentY);
        this.tabObjects[1] = this.buildTrapsArrowsTab(contentX, contentY);
        this.tabObjects[2] = this.buildMapTableTab(contentX, contentY);
        this.tabObjects[3] = this.buildUpgradesTab(contentX, contentY);
        this.tabObjects[4] = this.buildSanctuaryLogTab(contentX, contentY);

        this.setActiveTab(this.activeTab);

        // Keyboard navigation: ESC closes; 1-5 & LEFT/RIGHT switch tabs
        this.input.keyboard?.on('keydown-ESC', () => this.closeWatch());
        this.input.keyboard?.on('keydown-ONE', () => this.setActiveTab(0));
        this.input.keyboard?.on('keydown-TWO', () => this.setActiveTab(1));
        this.input.keyboard?.on('keydown-THREE', () => this.setActiveTab(2));
        this.input.keyboard?.on('keydown-FOUR', () => this.setActiveTab(3));
        this.input.keyboard?.on('keydown-FIVE', () => this.setActiveTab(4));
        this.input.keyboard?.on('keydown-LEFT', () => this.setActiveTab((this.activeTab + TAB_LABELS.length - 1) % TAB_LABELS.length));
        this.input.keyboard?.on('keydown-RIGHT', () => this.setActiveTab((this.activeTab + 1) % TAB_LABELS.length));
    }

    public getActiveTab(): number {
        return this.activeTab;
    }

    public getTabCount(): number {
        return TAB_LABELS.length;
    }

    public getTabButtons(): Phaser.GameObjects.Text[] {
        return this.tabButtons;
    }

    public setActiveTab(index: number): void {
        const clamped = Math.max(0, Math.min(TAB_LABELS.length - 1, index));
        const changed = clamped !== this.activeTab;
        this.activeTab = clamped;
        if (changed) {
            AudioSystem.playFromScene(this, 'sfx_ui_move');
        }

        this.tabButtons.forEach((btn, idx) => {
            const isActive = idx === clamped;
            btn.setColor(isActive ? '#fff2d6' : '#b8a990');
            const bg = this.tabBgs[idx] as any;
            if (bg) {
                bg.setFillStyle?.(isActive ? 0x2c2119 : 0x181322, 0.98);
                bg.setStrokeStyle?.(isActive ? 2 : 1, isActive ? GameConfig.ui.brassLight : GameConfig.ui.brassDark, 1);
            }
        });

        this.tabObjects.forEach((objs, idx) => {
            const visible = idx === clamped;
            for (const obj of objs) {
                obj?.setVisible?.(visible);
            }
        });

        // Conditional visibility inside active tab
        if (this.recallBtn) {
            this.recallBtn.setVisible(clamped === 0 && (this.spiderBot?.isDetached ?? false));
        }
        if (this.heatZoneGraphics && clamped !== 2) {
            this.heatZoneGraphics.clear();
        }
    }

    private closeWatch() {
        AudioSystem.playFromScene(this, 'sfx_ui_back');
        this.game.events.emit(Events.WATCH_CLOSED);
        this.scene.stop('WeaversWatch');
    }

    private renderSectionBox(x: number, y: number, w: number, h: number, title: string): Array<{ setVisible?: (v: boolean) => any }> {
        const box = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x181323, 0.92).setOrigin(0.5).setScrollFactor(0);
        (box as any).setStrokeStyle?.(1, GameConfig.ui.brassDark, 0.9);
        const heading = this.add.text(x + 12, y + 10, title, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#e5bc73',
            fontStyle: 'bold'
        }).setScrollFactor(0);
        return [box, heading];
    }

    private hasUiIcons(): boolean {
        return Boolean(this.textures?.exists?.('ui_icons') && typeof this.add?.sprite === 'function');
    }

    private addUiIcon(x: number, y: number, frame: number, scale: number = 1.25): Phaser.GameObjects.Sprite | null {
        if (!this.hasUiIcons()) return null;
        return this.add.sprite(x, y, 'ui_icons', frame)
            .setOrigin(0, 0.5)
            .setScale(scale)
            .setScrollFactor(0);
    }

    // ─── Tab 0: [1] SPARKY ────────────────────────────────────────────────────

    private buildSparkyTab(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const items: Array<{ setVisible?: (v: boolean) => any }> = [];
        items.push(...this.renderSectionBox(x + 12, y + 12, 356, 444, 'Sparky — Companion Status & Mode'));
        items.push(...this.renderSectionBox(x + 384, y + 12, 356, 444, 'Auto-Loot Filter (<=150px)'));

        const sx = x + 28;
        const sy = y + 48;
        const iconPad = this.hasUiIcons() ? 24 : 0;
        const style = { fontFamily: GameConfig.ui.fontFamily, fontSize: '14px', color: '#e9dfd0' };

        const sparkyIcon = this.addUiIcon(sx, sy + 8, UI_ICON_FRAMES.sparky);
        if (sparkyIcon) items.push(sparkyIcon);

        this.cooldownText = this.add.text(sx + iconPad, sy, 'Cooldown: READY', style).setScrollFactor(0);
        this.modeText = this.add.text(sx + iconPad, sy + 26, `Mode: ${this.localSparkyMode.toUpperCase()}`, style).setScrollFactor(0);
        items.push(this.cooldownText, this.modeText);

        const modeHeader = this.add.text(sx, sy + 60, 'Tactical Directive:', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#c6b79f'
        }).setScrollFactor(0);
        items.push(modeHeader);

        const modes: Array<{ mode: 'follow' | 'guard' | 'patrol'; label: string }> = [
            { mode: 'follow', label: 'FOLLOW' },
            { mode: 'guard', label: 'GUARD' },
            { mode: 'patrol', label: 'PATROL' }
        ];
        modes.forEach((entry, i) => {
            const btn = this.add.text(sx + i * 106, sy + 86, `[ ${entry.label} ]`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '13px',
                color: this.localSparkyMode === entry.mode ? '#fff2d6' : '#9c8f7d',
                backgroundColor: this.localSparkyMode === entry.mode ? '#3d2d1d' : '#13101b',
                padding: { x: 8, y: 5 }
            }).setScrollFactor(0).setInteractive({ useHandCursor: true });

            btn.on('pointerdown', () => {
                this.localSparkyMode = entry.mode;
                (this.spiderBot as any)?.setBehaviorMode?.(entry.mode);
                this.refreshModeButtons();
                AudioSystem.playFromScene(this, 'sfx_ui_select');
            });
            this.modePillButtons.push({ mode: entry.mode, btn });
            items.push(btn);
        });

        const specSummary = this.add.text(sx, sy + 136, [
            `Leg Servos: Lv ${this.spiderBot?.upgrades.legServos ?? 0}`,
            `Capacitor Tweak: Lv ${this.spiderBot?.upgrades.capacitorTweak ?? 0}/3`,
            `Deep-Scan Array: ${this.spiderBot?.upgrades.deepScan ? 'ONLINE' : 'OFFLINE'}`
        ], {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#bfb3a0',
            lineSpacing: 8
        }).setScrollFactor(0);
        items.push(specSummary);

        this.recallBtn = this.add.text(sx, sy + 230, '[ RECALL SPARKY ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#ffcc00',
            fontStyle: 'bold',
            backgroundColor: '#2c2119',
            padding: { x: 10, y: 6 }
        }).setScrollFactor(0).setInteractive({ useHandCursor: true });
        this.recallBtn.on('pointerdown', () => {
            if (this.spiderBot?.isDetached) {
                this.spiderBot.returnToPlayer();
                AudioSystem.playFromScene(this, 'sfx_sparky_chirp');
            }
        });
        this.recallBtn.on('pointerover', () => this.recallBtn?.setColor('#ffffff'));
        this.recallBtn.on('pointerout', () => this.recallBtn?.setColor('#ffcc00'));
        this.recallBtn.setVisible(this.spiderBot?.isDetached ?? false);
        items.push(this.recallBtn);

        items.push(...this.buildAutoLootFilterPanel(x + 402, y + 48));
        return items;
    }

    private refreshModeButtons(): void {
        for (const entry of this.modePillButtons) {
            const active = entry.mode === this.localSparkyMode;
            entry.btn.setColor(active ? '#fff2d6' : '#9c8f7d');
            (entry.btn as any).setBackgroundColor?.(active ? '#3d2d1d' : '#13101b');
        }
        if (this.modeText) {
            const modeLabel = this.spiderBot?.isDetached ? 'LOOTING' : this.localSparkyMode.toUpperCase();
            this.modeText.setText(`Mode: ${modeLabel}`);
        }
    }

    // ─── Tab 1: [2] TRAPS & ARROWS ────────────────────────────────────────────

    private buildTrapsArrowsTab(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const items: Array<{ setVisible?: (v: boolean) => any }> = [];
        items.push(...this.renderSectionBox(x + 12, y + 12, 356, 444, 'Field Traps [1/2/3 + T]'));
        items.push(...this.renderSectionBox(x + 384, y + 12, 356, 444, 'Loom-Bow & Arrow Quiver [Q]'));

        items.push(...this.buildTrapPanel(x + 28, y + 52));

        const restockHint = this.add.text(x + 28, y + 168, [
            'Deployment Tips:',
            '• [1] Vine-Snare: Roots Soot-Walkers (5s)',
            '• [2] Glass-Spikes: Permanent -40% speed',
            '• [3] Noisemaker: Lures packs for 8s',
            '',
            `Restock at Heart-Stone or Beacon:`,
            `[R] ${GameConfig.traps.restockCost} Threads per trap`
        ], {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#c9beac',
            lineSpacing: 6
        }).setScrollFactor(0);
        items.push(restockHint);

        const iconPad = this.hasUiIcons() ? 24 : 0;
        const dmgArrowIcon = this.addUiIcon(x + 402, y + 60, UI_ICON_FRAMES.damage_arrow);
        const trkArrowIcon = this.addUiIcon(x + 402, y + 158, UI_ICON_FRAMES.tracking_arrow);
        if (dmgArrowIcon) items.push(dmgArrowIcon);
        if (trkArrowIcon) items.push(trkArrowIcon);

        const arrowInfo = this.add.text(x + 402 + iconPad, y + 52, [
            'WHITE-ROOT DAMAGE ARROW',
            '• Infinite charges — hold draw to charge.',
            `• Full draw (>= ${GameConfig.bow.fullDrawMs}ms): ${GameConfig.bow.damageMax} WHITE-ROOT dmg`,
            '  + heavy knockback.',
            '',
            'TRACKING ARROW (3/3)',
            '• Tags target for 10 min (+25% dmg taken).',
            '• Pulses on Map Table & triggers Sparky',
            '  300px proximity ping.',
            '• Free recharge at Heart-Stone / Beacons.'
        ], {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#d8e6df',
            lineSpacing: 6,
            wordWrap: { width: 296 }
        }).setScrollFactor(0);
        items.push(arrowInfo);

        return items;
    }

    // ─── Tab 2: [3] MAP TABLE ─────────────────────────────────────────────────

    private buildMapTableTab(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const items: Array<{ setVisible?: (v: boolean) => any }> = [];
        items.push(...this.renderSectionBox(x + 12, y + 12, 728, 444, 'Overworld Cartography & Heat Zones'));

        const mapX = x + 32;
        const mapY = y + 48;
        const cellSize = 3;
        this.mapPanelX = mapX;
        this.mapPanelY = mapY;
        this.mapCellSize = cellSize;
        (this as any)._mapPanelX = mapX;
        (this as any)._mapPanelY = mapY;
        (this as any)._mapCellSize = cellSize;

        if (typeof this.add.graphics === 'function') {
            const map = this.add.graphics().setScrollFactor(0);
            const grid = this.worldState.getGrid();

            for (let r = 0; r < WorldState.GRID_SIZE; r++) {
                for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                    const cell = grid[r][c];
                    const color = cell.discovered
                        ? (cell.owner === 'human' ? 0x54b878 : cell.owner === 'blight' ? 0x622a66 : 0x2c3645)
                        : 0x0b1116;
                    map.fillStyle(color, 1);
                    map.fillRect(mapX + c * cellSize, mapY + r * cellSize, cellSize, cellSize);
                }
            }

            // Heart-Stone core marker
            const hc = GameConfig.world.baseCenterCell;
            map.fillStyle(0x7be8ff, 1);
            map.fillRect(mapX + hc * cellSize - 2, mapY + hc * cellSize - 2, 7, 7);

            // Heart-Beacons
            for (const beacon of this.worldState.getBeacons()) {
                map.fillStyle(0xf2c14e, 1);
                map.fillCircle(mapX + beacon.c * cellSize + 1, mapY + beacon.r * cellSize + 1, 3);
            }

            // Blight Arteries (Purified teal vs Unpurified magenta)
            for (const tunnel of this.worldState.getTunnels()) {
                const purified = this.worldState.isPurified(tunnel.r, tunnel.c);
                map.fillStyle(purified ? 0x3fb6b0 : 0xff44aa, 1);
                map.fillRect(mapX + tunnel.c * cellSize - 2, mapY + tunnel.r * cellSize - 2, 6, 6);
            }
            items.push(map);

            this.heatZoneGraphics = this.add.graphics().setScrollFactor(0);
            items.push(this.heatZoneGraphics);
        }

        this.heatZoneCountText = this.add.text(mapX, mapY + 312, 'Tagged Heat Zones: 0', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#eef7fb'
        }).setScrollFactor(0);
        items.push(this.heatZoneCountText);

        const purifiedCount = this.worldState.getTunnels().filter(t => this.worldState.isPurified(t.r, t.c)).length;
        const beaconCount = this.worldState.getBeacons().length;
        const legend = this.add.text(mapX + 332, mapY + 4, [
            'TERRITORY LEDGER',
            `• Arteries Purified: ${purifiedCount} / ${this.worldState.getTunnels().length}`,
            `• Heart-Beacons Active: ${beaconCount} / ${GameConfig.territory.maxBeacons}`,
            `• Blight Population: ${this.worldState.getTotalBlightPopulation()}`,
            '',
            'CARTOGRAPHY KEY',
            '• Green: Reclaimed Hollow Territory',
            '• Violet: Steady Breath / Blight Creep',
            '• Cyan Square: Heart-Stone / Purified Artery',
            '• Magenta Square: Active Blight Artery',
            '• Gold Dot: Forward Heart-Beacon',
            '• Crimson Pulse: Tagged Prey Heat Zone'
        ], {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#d9d0c1',
            lineSpacing: 7
        }).setScrollFactor(0);
        items.push(legend);

        // Compact sanctuary & fortification icon strip beneath the Cartography Key
        const sanctFrames = [
            UI_ICON_FRAMES.heart_stone,
            UI_ICON_FRAMES.beacon,
            UI_ICON_FRAMES.wall,
            UI_ICON_FRAMES.turret,
            UI_ICON_FRAMES.spike_pit,
            UI_ICON_FRAMES.pit
        ];
        sanctFrames.forEach((frameIdx, i) => {
            const ic = this.addUiIcon(mapX + 332 + i * 28, mapY + 292, frameIdx, 1.25);
            if (ic) items.push(ic);
        });

        return items;
    }

    // ─── Tab 3: [4] UPGRADES ──────────────────────────────────────────────────

    private buildUpgradesTab(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const items: Array<{ setVisible?: (v: boolean) => any }> = [];
        items.push(...this.renderSectionBox(x + 12, y + 12, 728, 444, 'Sparky Brasswork Upgrades'));
        items.push(...this.buildUpgradePanel(x + 32, y + 52));
        return items;
    }

    // ─── Tab 4: [5] SANCTUARY & LOG ───────────────────────────────────────────

    private buildSanctuaryLogTab(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const items: Array<{ setVisible?: (v: boolean) => any }> = [];
        items.push(...this.renderSectionBox(x + 12, y + 12, 728, 210, 'Echo-Mind Telemetry & Neural Skills'));
        items.push(...this.renderSectionBox(x + 12, y + 236, 728, 220, 'Heart-Stone Scarf Mending'));

        items.push(...this.buildTelemetryAndHeartStonePanel(x + 32, y + 48, x + 32, y + 272));
        return items;
    }

    // ─── Preserved Builder Helpers (Tested by LoreCompliance & WeaversWatch.test) ──

    private buildTrapPanel(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        this.trapItemTexts = [];
        const created: Array<{ setVisible?: (v: boolean) => any }> = [];
        const iconPad = this.hasUiIcons() ? 24 : 0;
        const traps: TrapCounts = this.trapInventory.getCounts();
        const items: [string, number, number][] = [
            ['Vine-Snare', traps.vineSnare, UI_ICON_FRAMES.vine_snare],
            ['Glass-Spikes', traps.glassSpikes, UI_ICON_FRAMES.glass_spikes],
            ['Noisemaker', traps.noisemaker, UI_ICON_FRAMES.noisemaker]
        ];

        items.forEach(([name, count, iconFrame], i) => {
            const color = count > 0 ? '#66ffaa' : '#ff6666';
            const indicator = count > 0 ? '●' : '○';
            const ic = this.addUiIcon(x, y + i * 26 + 8, iconFrame);
            if (ic) created.push(ic);
            const textObj = this.add.text(x + iconPad, y + i * 26, `${indicator} ${name}: ${count}`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '15px',
                color
            }).setScrollFactor(0);
            this.trapItemTexts.push(textObj);
            created.push(textObj);
        });
        return created;
    }

    private refreshTrapPanel() {
        if (this.trapItemTexts.length < 3 || !this.trapInventory) return;
        const traps: TrapCounts = this.trapInventory.getCounts();
        const items: [string, number][] = [
            ['Vine-Snare', traps.vineSnare],
            ['Glass-Spikes', traps.glassSpikes],
            ['Noisemaker', traps.noisemaker]
        ];
        items.forEach(([name, count], i) => {
            const textObj = this.trapItemTexts[i];
            if (!textObj) return;
            const color = count > 0 ? '#66ffaa' : '#ff6666';
            const indicator = count > 0 ? '●' : '○';
            textObj.setText(`${indicator} ${name}: ${count}`);
            textObj.setColor(color);
        });
    }

    private buildUpgradePanel(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const created: Array<{ setVisible?: (v: boolean) => any }> = [];
        const iconPad = this.hasUiIcons() ? 24 : 0;
        const style = { fontFamily: GameConfig.ui.fontFamily, fontSize: '14px', color: '#eef7fb' };
        const threads = this.worldState.getInventory().threads;

        const threadsIcon = this.addUiIcon(x, y + 10, UI_ICON_FRAMES.threads);
        if (threadsIcon) created.push(threadsIcon);

        this.threadsText = this.add.text(x + iconPad, y, `Threads: ${threads}`, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#f2c14e',
            fontStyle: 'bold'
        }).setScrollFactor(0);
        created.push(this.threadsText);

        const upgrades: { label: string; cost: number; desc: string; iconFrame: number; action: () => void; statusFn: () => string }[] = [
            {
                label: 'Leg Servos +1',
                cost: 100,
                desc: 'Increases Sparky scuttle & salvage speed (+20 px/s per level)',
                iconFrame: UI_ICON_FRAMES.leg_servos,
                action: () => { if (this.spiderBot) this.spiderBot.upgrades.legServos++; },
                statusFn: () => `Lv ${this.spiderBot?.upgrades.legServos ?? 0}`
            },
            {
                label: 'Capacitor Tweak +1',
                cost: 150,
                desc: 'Reduces Ancient Light Panic Stun cooldown toward 5m floor',
                iconFrame: UI_ICON_FRAMES.capacitor,
                action: () => { if (this.spiderBot && this.spiderBot.upgrades.capacitorTweak < 3) this.spiderBot.upgrades.capacitorTweak++; },
                statusFn: () => `Lv ${this.spiderBot?.upgrades.capacitorTweak ?? 0}/3`
            },
            {
                label: 'Deep-Scan',
                cost: 200,
                desc: 'Unlocks long-range Artery & hidden vent telemetry',
                iconFrame: UI_ICON_FRAMES.deep_scan,
                action: () => { if (this.spiderBot) this.spiderBot.upgrades.deepScan = true; },
                statusFn: () => this.spiderBot?.upgrades.deepScan ? 'ONLINE' : 'OFFLINE'
            }
        ];

        upgrades.forEach((upg, i) => {
            const btnY = y + 36 + i * 72;

            const upgIcon = this.addUiIcon(x, btnY + 14, upg.iconFrame);
            if (upgIcon) created.push(upgIcon);

            const btn = this.add.text(x + iconPad, btnY, `[ ${upg.label} — ${upg.cost} threads ]`, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '14px',
                color: '#88ddff',
                backgroundColor: '#13101b',
                padding: { x: 10, y: 6 }
            }).setScrollFactor(0).setInteractive({ useHandCursor: true });

            btn.on('pointerdown', () => {
                const inv = this.worldState.getInventory();
                if (inv.threads >= upg.cost) {
                    inv.threads -= upg.cost;
                    upg.action();
                    this.threadsText?.setText(`Threads: ${inv.threads}`);
                    console.log(`[WeaversWatch] Upgrade purchased: ${upg.label}`);
                    AudioSystem.playFromScene(this, 'sfx_repair');
                    this.cameras.main.flash(200, 100, 200, 255);
                } else {
                    AudioSystem.playFromScene(this, 'sfx_ui_back');
                    console.log('[WeaversWatch] Insufficient Threads.');
                }
            });

            btn.on('pointerover', () => btn.setColor('#ffffff'));
            btn.on('pointerout', () => btn.setColor('#88ddff'));

            const statusColX = x + 620;
            const statusText = this.add.text(statusColX, btnY + 6, upg.statusFn(), style)
                .setOrigin(1, 0)
                .setScrollFactor(0);
            this.upgradeStatusTexts.push(statusText);
            (statusText as any)._statusFn = upg.statusFn;

            const descText = this.add.text(x + iconPad + 8, btnY + 34, upg.desc, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '12px',
                color: '#a3998a'
            }).setScrollFactor(0);

            created.push(btn, statusText, descText);
        });

        return created;
    }

    private buildTelemetryAndHeartStonePanel(
        telemetryX: number,
        telemetryY: number,
        mendX: number = telemetryX,
        mendY: number = telemetryY + 120
    ): Array<{ setVisible?: (v: boolean) => any }> {
        const created: Array<{ setVisible?: (v: boolean) => any }> = [];
        const dominant = TelemetryBuffer.getDominantAdaptationFrom(this.worldState.getTelemetry());
        const statusMsg = dominant
            ? `ECHO-MIND: ADAPTING TO ${formatDamageTypeLabel(dominant.type)} (${dominant.percent}%)`
            : 'ECHO-MIND: NO ADAPTATION ACTIVE (<10%)';

        this.echoMindStatusText = this.add.text(telemetryX, telemetryY, statusMsg, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: dominant ? '#e08cff' : '#9ab0bf',
            fontStyle: 'bold'
        }).setScrollFactor(0);

        const countersInfo = this.add.text(telemetryX, telemetryY + 26, 'Counters: Tracking (+25%), White-Root Full-Draw, Sparky, Traps', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '12px',
            color: '#93d5b2'
        }).setScrollFactor(0);

        const iconPad = this.hasUiIcons() ? 24 : 0;
        const profile = this.worldState.getPlayerProfile();
        const skills = new Set(profile?.neuralSkills ?? []);
        const momentumIcon = this.addUiIcon(telemetryX, telemetryY + 86, UI_ICON_FRAMES.momentum, 1.0);
        const silentIcon = this.addUiIcon(telemetryX, telemetryY + 106, UI_ICON_FRAMES.silent_thread, 1.0);
        if (momentumIcon) created.push(momentumIcon);
        if (silentIcon) created.push(silentIcon);

        const neuralLines = this.add.text(telemetryX + iconPad, telemetryY + 60, [
            'Permanent Neural Skills (Artery Unlocks):',
            `• Momentum (+20% Speed): ${skills.has('momentum') ? 'UNLOCKED' : 'SEALED'}`,
            `• Silent Thread (-50% Noise): ${skills.has('silentThread') ? 'UNLOCKED' : 'SEALED'}`
        ], {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#d9d0c1',
            lineSpacing: 6
        }).setScrollFactor(0);

        const mendCost = GameConfig.player.scarfMendCostThreads;
        const mendAmt = GameConfig.player.scarfMendAmount;

        const heartStoneIcon = this.addUiIcon(mendX, mendY + 8, UI_ICON_FRAMES.heart_stone);
        if (heartStoneIcon) created.push(heartStoneIcon);

        this.scarfMendStatusText = this.add.text(
            mendX + iconPad,
            mendY,
            `Heart-Stone Scarf: ${profile.currentMaxScarf}/${profile.maxScarf}`,
            { fontFamily: GameConfig.ui.fontFamily, fontSize: '14px', color: '#eef7fb' }
        ).setScrollFactor(0);

        const mendLabel = this.nearHeartStone
            ? `[ Mend Lost Scarf (+${mendAmt} Max) — ${mendCost} Threads ]`
            : `[ Mend Lost Scarf (+${mendAmt} Max) — Return near Heart-Stone ]`;
        this.mendBtn = this.add.text(mendX, mendY + 34, mendLabel, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: this.nearHeartStone ? '#ffdd88' : '#7b7485',
            backgroundColor: '#1a2433',
            padding: { x: 10, y: 6 }
        }).setScrollFactor(0).setInteractive({ useHandCursor: this.nearHeartStone });

        this.mendBtn.on('pointerdown', () => {
            this.tryMendScarfFromWatch();
        });
        this.mendBtn.on('pointerover', () => {
            if (this.nearHeartStone) this.mendBtn?.setColor('#ffffff');
        });
        this.mendBtn.on('pointerout', () => {
            this.mendBtn?.setColor(this.nearHeartStone ? '#ffdd88' : '#7b7485');
        });

        created.push(this.echoMindStatusText, countersInfo, neuralLines, this.scarfMendStatusText, this.mendBtn);
        return created;
    }

    public tryMendScarfFromWatch(): boolean {
        if (!this.nearHeartStone) {
            console.log('[WeaversWatch] Return near Hollow Haven Heart-Stone to mend lost Scarf.');
            return false;
        }
        const profile = this.worldState.getPlayerProfile();
        const missing = Math.max(0, profile.maxScarf - profile.currentMaxScarf);
        const cost = GameConfig.player.scarfMendCostThreads;
        const inv = this.worldState.getInventory();
        if (missing <= 0 || inv.threads < cost) {
            return false;
        }
        inv.threads -= cost;
        const mended = Math.min(missing, GameConfig.player.scarfMendAmount);
        profile.currentMaxScarf += mended;
        profile.scarf = Math.min(profile.currentMaxScarf, profile.scarf + mended);
        this.worldState.setPlayerProfile(profile);
        this.threadsText?.setText(`Threads: ${inv.threads}`);
        this.scarfMendStatusText?.setText(`Heart-Stone Scarf: ${profile.currentMaxScarf}/${profile.maxScarf}`);
        this.game?.events?.emit?.(Events.SCARF_MENDED, {
            currentMaxScarf: profile.currentMaxScarf,
            scarf: profile.scarf
        });
        this.cameras?.main?.flash?.(200, 180, 220, 255);
        return true;
    }

    private buildAutoLootFilterPanel(x: number, y: number): Array<{ setVisible?: (v: boolean) => any }> {
        const created: Array<{ setVisible?: (v: boolean) => any }> = [];
        this.filterToggleTexts.clear();
        const header = this.add.text(x, y, 'Idle Auto-Loot (<=150px):', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#c6b79f'
        }).setScrollFactor(0);
        created.push(header);

        const entries: Array<{ type: ResourceNodeType; label: string }> = [
            { type: 'scrap', label: 'Scrap' },
            { type: 'wood', label: 'Wood' },
            { type: 'rubble', label: 'Rubble' }
        ];
        const filter = this.worldState.getAutoLootFilter();

        entries.forEach((entry, idx) => {
            const enabled = filter[entry.type];
            const btn = this.add.text(
                x,
                y + 30 + idx * 36,
                this.formatFilterLabel(entry.label, enabled),
                {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '14px',
                    color: enabled ? '#66ffaa' : '#ff6666',
                    backgroundColor: '#13101b',
                    padding: { x: 10, y: 6 }
                }
            ).setScrollFactor(0).setInteractive({ useHandCursor: true });

            btn.on('pointerdown', () => {
                const next = this.worldState.toggleAutoLootFilter(entry.type);
                btn.setText(this.formatFilterLabel(entry.label, next));
                btn.setColor(next ? '#66ffaa' : '#ff6666');
                AudioSystem.playFromScene(this, 'sfx_ui_select');
            });
            btn.on('pointerover', () => btn.setColor('#ffffff'));
            btn.on('pointerout', () => {
                const curr = this.worldState.getAutoLootFilter()[entry.type];
                btn.setColor(curr ? '#66ffaa' : '#ff6666');
            });
            this.filterToggleTexts.set(entry.type, btn);
            created.push(btn);
        });
        return created;
    }

    private formatFilterLabel(label: string, enabled: boolean): string {
        return `[${enabled ? 'ON ' : 'OFF'}] ${label}`;
    }

    // ─── Per-frame update ─────────────────────────────────────────────────────

    public update(time: number) {
        // Sparky cooldown (real-time)
        if (this.cooldownText && this.spiderBot) {
            const remainMs = this.spiderBot.getCooldownRemainingMs();
            if (remainMs > 0) {
                const totalSec = Math.ceil(remainMs / 1000);
                const h = Math.floor(totalSec / 3600);
                const m = Math.floor((totalSec % 3600) / 60);
                const s = totalSec % 60;
                const label = h > 0
                    ? `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`
                    : `${m}m ${s.toString().padStart(2, '0')}s`;
                this.cooldownText.setText(`Cooldown: ${label}`);
                this.cooldownText.setColor('#ff8888');
            } else {
                this.cooldownText.setText('Cooldown: READY');
                this.cooldownText.setColor('#66ffaa');
            }
        }

        // Sparky mode
        if (this.modeText && this.spiderBot) {
            const modeLabel = this.spiderBot.isDetached ? 'LOOTING' : this.localSparkyMode.toUpperCase();
            this.modeText.setText(`Mode: ${modeLabel}`);
        }

        // Recall button visibility (only on Tab 0 when detached)
        if (this.recallBtn) {
            this.recallBtn.setVisible(this.activeTab === 0 && (this.spiderBot?.isDetached ?? false));
        }

        // Heat zone pulsing overlay (only rendered on Map Table Tab 2)
        if (this.heatZoneGraphics) {
            this.heatZoneGraphics.clear();
            if (this.activeTab === 2) {
                const mapX = this.mapPanelX || 78;
                const mapY = this.mapPanelY || 154;
                const cellSize = this.mapCellSize || 3;

                const taggedLocations = typeof this.worldState.getTaggedLocations === 'function'
                    ? this.worldState.getTaggedLocations()
                    : [];
                const pulse = (Math.sin(time / 400) + 1) / 2;

                let zoneCount = 0;
                for (const loc of taggedLocations) {
                    const hx = mapX + loc.c * cellSize + cellSize / 2;
                    const hy = mapY + loc.r * cellSize + cellSize / 2;
                    const fade = Math.max(0.08, 1 - (loc.ageMs / GameConfig.world.tagDurationMs));
                    const alpha = fade * (0.3 + pulse * 0.4);

                    this.heatZoneGraphics.fillStyle(0xff1144, alpha * 0.25);
                    this.heatZoneGraphics.fillCircle(hx, hy, 12);
                    this.heatZoneGraphics.fillStyle(0xff3355, alpha * 0.55);
                    this.heatZoneGraphics.fillCircle(hx, hy, 7);
                    this.heatZoneGraphics.fillStyle(0x3fb6b0, alpha * 0.85);
                    this.heatZoneGraphics.fillCircle(hx, hy, 3);
                    zoneCount++;
                }

                if (this.heatZoneCountText) {
                    this.heatZoneCountText.setText(`Tagged Heat Zones: ${zoneCount}`);
                }
            }
        }

        // Live Echo-Mind telemetry
        if (this.echoMindStatusText) {
            const dominant = TelemetryBuffer.getDominantAdaptationFrom(this.worldState.getTelemetry());
            if (dominant) {
                this.echoMindStatusText.setText(`ECHO-MIND: ADAPTING TO ${formatDamageTypeLabel(dominant.type)} (${dominant.percent}%)`);
                this.echoMindStatusText.setColor('#e08cff');
            } else {
                this.echoMindStatusText.setText('ECHO-MIND: NO ADAPTATION ACTIVE (<10%)');
                this.echoMindStatusText.setColor('#9ab0bf');
            }
        }

        // Live threads & Scarf mend status
        this.threadsText?.setText(`Threads: ${this.worldState.getInventory().threads}`);
        if (this.scarfMendStatusText) {
            const prof = this.worldState.getPlayerProfile();
            this.scarfMendStatusText.setText(`Heart-Stone Scarf: ${prof.currentMaxScarf}/${prof.maxScarf}`);
        }

        // Live trap counts
        this.refreshTrapPanel();

        // Upgrade status texts
        this.upgradeStatusTexts.forEach(text => {
            const fn = (text as any)._statusFn;
            if (fn) text.setText(fn());
        });
    }
}
