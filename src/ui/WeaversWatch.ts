import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { SpiderBot } from '../entities/SpiderBot';
import { TrapCounts, TrapInventory } from '../traps/TrapInventory';
import { NetworkManager } from '../network/NetworkManager';

interface WeaversWatchInitData {
    spiderBot?: SpiderBot;
}

export class WeaversWatch extends Phaser.Scene {
    private worldState!: WorldState;
    private spiderBot: SpiderBot | null = null;
    private trapInventory!: TrapInventory;

    constructor() {
        super('WeaversWatch');
    }

    public init(data: WeaversWatchInitData = {}) {
        this.worldState = this.registry.get('worldState');
        this.spiderBot = data.spiderBot ?? null;
        this.trapInventory = TrapInventory.forPlayer(NetworkManager.me());
    }

    public create() {
        const { width, height } = this.scale;
        this.add.rectangle(width / 2, height / 2, width, height, 0x05080d, 0.82).setScrollFactor(0);
        this.add.text(width / 2, 32, "WEAVER'S WATCH", {
            fontSize: '22px',
            color: '#d7f6ff',
            fontStyle: 'bold'
        }).setOrigin(0.5).setScrollFactor(0);

        this.renderPanel(24, 70, 220, 150, 'Sparky');
        this.renderPanel(264, 70, 220, 150, 'Trap Inventory');
        this.renderPanel(504, 70, 272, 260, 'Map Table');
        this.renderPanel(24, 240, 460, 120, 'Upgrades');

        this.renderSparkyPanel(36, 104);
        this.renderTrapPanel(276, 104);
        this.renderMapPanel(516, 104);
        this.renderUpgradePanel(36, 274);

        this.input.keyboard?.on('keydown-TAB', () => this.scene.stop('WeaversWatch'));
    }

    private renderPanel(x: number, y: number, width: number, height: number, title: string) {
        this.add.rectangle(x + width / 2, y + height / 2, width, height, 0x0f1b24, 0.92).setOrigin(0.5).setScrollFactor(0);
        this.add.text(x + 10, y + 8, title, {
            fontSize: '14px',
            color: '#8dd8ff',
            fontStyle: 'bold'
        }).setScrollFactor(0);
    }

    private renderSparkyPanel(x: number, y: number) {
        const cooldown = this.spiderBot ? Math.ceil(this.spiderBot.getCooldownRemainingMs() / 1000) : 0;
        const mode = this.spiderBot?.isDetached ? 'looting' : 'following';
        this.add.text(x, y, [
            `Cooldown: ${cooldown > 0 ? `${cooldown}s` : 'READY'}`,
            `Mode: ${mode}`,
            `Leg Servos: ${this.spiderBot?.upgrades.legServos ?? 0}`,
            `Capacitor: ${this.spiderBot?.upgrades.capacitorTweak ?? 0}`,
            `Deep-Scan: ${this.spiderBot?.upgrades.deepScan ? 'ONLINE' : 'OFFLINE'}`
        ], {
            fontSize: '13px',
            color: '#eef7fb'
        }).setScrollFactor(0);
    }

    private renderTrapPanel(x: number, y: number) {
        const traps: TrapCounts = this.trapInventory.getCounts();
        this.add.text(x, y, [
            `Vine-Snare: ${traps.vineSnare}`,
            `Glass-Spikes: ${traps.glassSpikes}`,
            `Noisemaker: ${traps.noisemaker}`
        ], {
            fontSize: '13px',
            color: '#eef7fb'
        }).setScrollFactor(0);
    }

    private renderMapPanel(x: number, y: number) {
        const map = this.add.graphics().setScrollFactor(0);
        const cellSize = 2;
        const taggedEnemyCount = this.worldState.getTaggedEnemyIds().size;
        const grid = this.worldState.getGrid();

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                const cell = grid[r][c];
                const color = cell.discovered ? (cell.owner === 'human' ? 0x66ffaa : 0x552255) : 0x0b1116;
                map.fillStyle(color, 1);
                map.fillRect(x + c * cellSize, y + r * cellSize, cellSize, cellSize);
            }
        }

        this.add.text(x, y + 210, `Tagged Heat Zones: ${taggedEnemyCount}`, {
            fontSize: '12px',
            color: '#eef7fb'
        }).setScrollFactor(0);
    }

    private renderUpgradePanel(x: number, y: number) {
        this.add.text(x, y, [
            'Pure Scarf-Thread upgrades:',
            'Leg Servos',
            'Capacitor Tweak',
            'Deep-Scan'
        ], {
            fontSize: '13px',
            color: '#eef7fb'
        }).setScrollFactor(0);
    }
}
