import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { TextureGenerator } from '../utils/TextureGenerator';
import { loadV3BootManifest, registerAnimations } from '../config/AssetManifest';
import { GameConfig } from '../config/GameConfig';
import { ensureV3FallbackTextures, registerV3Animations } from '../config/V3Assets';

const STALL_WATCHDOG_MS = 5500;
const HARD_BOOT_TIMEOUT_MS = 12000;

/**
 * PreloadScene — Fast, Safari-Safe V3 Bootloader
 *
 * - Loads ONLY the lean V3 boot sprites/images (~33 lightweight PNGs, ZERO blocking `.wav` files)
 * - Caps parallel XHRs (`maxParallelDownloads = 8`) and enforces `xhr.timeout = 8000ms`
 * - Recovers gracefully from individual `loaderror` failures and enforces a 5.5s stall / 12s hard watchdog
 *   so the loader can NEVER freeze at 98% on mobile Safari or flaky connections
 */
export class PreloadScene extends Phaser.Scene {
    private progressBar?: Phaser.GameObjects.Graphics;
    private progressBox?: Phaser.GameObjects.Graphics;
    private loadingText?: Phaser.GameObjects.Text;
    private percentText?: Phaser.GameObjects.Text;

    private bootFinished = false;
    private stallTimer?: ReturnType<typeof setTimeout>;
    private hardTimeoutTimer?: ReturnType<typeof setTimeout>;

    constructor() {
        super('PreloadScene');
    }

    public preload(): void {
        this.bootFinished = false;
        this.clearWatchdogs();

        const width = this.cameras.main.width;
        const height = this.cameras.main.height;

        this.progressBox = this.add.graphics();
        this.progressBar = this.add.graphics();

        this.progressBox.fillStyle(0x13101b, 0.9);
        this.progressBox.fillRect(width / 2 - 160, height / 2 - 25, 320, 50);

        this.loadingText = this.add.text(width / 2, height / 2 - 55, 'Awakening the Loom...', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '18px',
            color: '#bfae98'
        }).setOrigin(0.5);

        this.percentText = this.add.text(width / 2, height / 2, '0%', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#d0c8b0'
        }).setOrigin(0.5);

        // Configure safe mobile concurrency & XHR timeout before queueing assets
        this.load.maxParallelDownloads = 8;
        if (this.load.xhr) {
            this.load.xhr.timeout = 8000;
        }

        const resetStallWatchdog = () => {
            if (this.stallTimer !== undefined) {
                clearTimeout(this.stallTimer);
            }
            this.stallTimer = setTimeout(() => {
                if (this.bootFinished) return;
                console.warn('[PreloadScene] Loader stalled for 5.5s — continuing cleanly with fallback textures.');
                this.forceAbortLoaderAndFinish();
            }, STALL_WATCHDOG_MS);
        };

        this.hardTimeoutTimer = setTimeout(() => {
            if (this.bootFinished) return;
            console.warn('[PreloadScene] Hard 12s boot timeout reached — continuing cleanly with fallback textures.');
            this.forceAbortLoaderAndFinish();
        }, HARD_BOOT_TIMEOUT_MS);

        resetStallWatchdog();

        this.load.on('progress', (value: number) => {
            resetStallWatchdog();
            if (this.progressBar?.scene) {
                this.progressBar.clear();
                this.progressBar.fillStyle(0x4a3b69, 1);
                this.progressBar.fillRect(width / 2 - 150, height / 2 - 15, 300 * value, 30);
            }
            if (this.percentText?.scene) {
                this.percentText.setText(`${Math.floor(value * 100)}%`);
            }
        });

        this.load.on('loaderror', (file: { key?: string; src?: string }) => {
            resetStallWatchdog();
            console.warn('[PreloadScene] Non-fatal asset load error:', file?.key ?? 'unknown');
        });

        this.load.on('complete', () => {
            this.clearWatchdogs();
            this.destroyProgressUi();
        });

        this.events?.once?.('shutdown', () => this.clearWatchdogs());
        this.events?.once?.('destroy', () => this.clearWatchdogs());

        const queuedCount = loadV3BootManifest(this);
        console.log(`[PreloadScene] Queued ${queuedCount} essential V3 boot assets (audio deferred post-gesture).`);
    }

    public async create(): Promise<void> {
        await this.finishBoot();
    }

    private forceAbortLoaderAndFinish(): void {
        try {
            if (this.load && typeof (this.load as any).reset === 'function') {
                (this.load as any).reset();
            }
        } catch {
            // Ignore loader reset errors during stall recovery
        }
        void this.finishBoot();
    }

    public async finishBoot(): Promise<void> {
        if (this.bootFinished) return;
        this.bootFinished = true;
        this.clearWatchdogs();
        this.destroyProgressUi();

        try {
            console.log('[PreloadScene] Generating tactical fallback textures...');
            TextureGenerator.generateFallbackTextures(this);
            ensureV3FallbackTextures(this);
        } catch (err) {
            console.warn('[PreloadScene] Fallback texture generation warning:', err);
        }

        try {
            console.log('[PreloadScene] Registering core animations...');
            registerAnimations(this);
            registerV3Animations(this);
        } catch (err) {
            console.warn('[PreloadScene] Animation registration warning:', err);
        }

        const worldState: WorldState | undefined = this.registry?.get?.('worldState');
        const hostManager: HostManager | undefined = this.registry?.get?.('hostManager');

        try {
            const hadSave = hostManager?.hasSave?.() ?? false;
            if (!hadSave) {
                console.log('[PreloadScene] Fresh voyage detected. Preparing initial world state without creating a save...');
                const mapGrid = this.cache?.json?.get?.('map_grid');
                worldState?.resetForNewVoyage?.(mapGrid);
            } else {
                console.log('[PreloadScene] Preserving existing saved world state and calculating offline drift...');
                await hostManager?.initialize?.();
            }
        } catch (err) {
            console.warn('[PreloadScene] Non-fatal save initialization error:', err);
        }

        console.log('[PreloadScene] Assets and territory stabilized. Launching TitleScene.');
        this.scene?.start?.('TitleScene');
    }

    private destroyProgressUi(): void {
        this.progressBar?.destroy?.();
        this.progressBox?.destroy?.();
        this.loadingText?.destroy?.();
        this.percentText?.destroy?.();
        this.progressBar = undefined;
        this.progressBox = undefined;
        this.loadingText = undefined;
        this.percentText = undefined;
    }

    private clearWatchdogs(): void {
        if (this.stallTimer !== undefined) {
            clearTimeout(this.stallTimer);
            this.stallTimer = undefined;
        }
        if (this.hardTimeoutTimer !== undefined) {
            clearTimeout(this.hardTimeoutTimer);
            this.hardTimeoutTimer = undefined;
        }
    }
}
