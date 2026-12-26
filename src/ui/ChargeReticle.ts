import Phaser from 'phaser';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { TouchInput } from '../core/TouchInput';

export interface ChargeReticleVisualState {
    charge01: number;
    isFullDraw: boolean;
    ringRadius: number;
    crosshairGap: number;
    tickLength: number;
    color: number;
    arcStartAngle: number;
    arcEndAngle: number;
    pulseRadius: number;
    pulseAlpha: number;
}

export interface ReticleUpdateContext {
    playerX: number;
    playerY: number;
    aimX: number;
    aimY: number;
    charge01: number;
    isDead?: boolean;
    isTrackingArrow?: boolean;
    touchInput?: TouchInput | null;
    nowMs?: number;
}

export function computeChargeReticleState(
    rawCharge01: number,
    nowMs: number = Date.now(),
    isTrackingArrow: boolean = false
): ChargeReticleVisualState {
    const charge01 = Math.max(0, Math.min(1, Number.isFinite(rawCharge01) ? rawCharge01 : 0));
    const isFullDraw = charge01 >= 1;
    const baseRadius = GameConfig.ui.reticleBaseRadiusPx;
    const maxExpand = GameConfig.ui.reticleMaxExpandPx;
    const ringRadius = baseRadius + maxExpand * charge01;
    const crosshairGap = 7 - 3 * charge01;
    const tickLength = 5 + 2 * charge01;

    const color = isFullDraw
        ? GameConfig.ui.reticleWhiteRootColor
        : isTrackingArrow && charge01 > 0
            ? 0x3fb6b0
            : GameConfig.ui.brassLight;

    const arcStartAngle = -Math.PI / 2;
    const arcEndAngle = arcStartAngle + Math.PI * 2 * charge01;

    const pulseWave = (Math.sin(nowMs / 65) + 1) / 2;
    const pulseRadius = isFullDraw ? ringRadius + 3 + pulseWave * 4 : ringRadius;
    const pulseAlpha = isFullDraw ? 0.35 + pulseWave * 0.5 : 0;

    return {
        charge01,
        isFullDraw,
        ringRadius,
        crosshairGap,
        tickLength,
        color,
        arcStartAngle,
        arcEndAngle,
        pulseRadius,
        pulseAlpha
    };
}

export function computeReticleFrame(rawCharge01: number): 0 | 1 | 2 | 3 {
    const charge01 = Math.max(0, Math.min(1, Number.isFinite(rawCharge01) ? rawCharge01 : 0));
    if (charge01 >= 1) return 3;
    if (charge01 >= 0.55) return 2;
    if (charge01 > 0) return 1;
    return 0;
}

export function shouldHideCanvasCursor(scene: Partial<Phaser.Scene>, touchOwnsAim: boolean, isDead: boolean): boolean {
    if (isDead || touchOwnsAim) return false;
    if (scene.registry?.get?.('settingsOpen')) return false;
    if (scene.scene?.isActive?.('WeaversWatch')) return false;
    if (scene.scene?.isActive?.('EndingScene')) return false;
    if (scene.scene?.isActive?.('TitleScene')) return false;
    if (typeof scene.scene?.isPaused === 'function' && scene.scene.key && scene.scene.isPaused(scene.scene.key)) {
        return false;
    }
    return true;
}

export function resolveReticleWorldPosition(
    scene: Partial<Phaser.Scene>,
    ctx: ReticleUpdateContext
): { x: number; y: number; visible: boolean; touchAimActive: boolean } {
    const touchSnapshot = ctx.touchInput?.getOverlaySnapshot?.();
    const touchEnabled = Boolean(touchSnapshot?.enabled);
    const touchAiming = Boolean(touchSnapshot?.rightStick?.active && touchSnapshot?.rightStick?.outsideDeadzone);
    const pointer = (scene.input as any)?.activePointer;
    const pointerIsTouch = Boolean(pointer?.wasTouch || pointer?.pointerType === 'touch');

    if (touchEnabled && (touchAiming || ctx.touchInput?.hasActivePointers() || pointerIsTouch)) {
        const len = Math.hypot(ctx.aimX, ctx.aimY) || 1;
        const dist = GameConfig.ui.reticleTouchProjectPx;
        return {
            x: ctx.playerX + (ctx.aimX / len) * dist,
            y: ctx.playerY + (ctx.aimY / len) * dist,
            visible: touchAiming || ctx.charge01 > 0,
            touchAimActive: true
        };
    }

    const cam = (scene.cameras as any)?.main;
    if (pointer && cam && typeof cam.getWorldPoint === 'function') {
        const hasPointerMoved = (pointer.x ?? 0) !== 0 || (pointer.y ?? 0) !== 0;
        if (hasPointerMoved) {
            const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
            if (Number.isFinite(worldPt?.x) && Number.isFinite(worldPt?.y)) {
                return { x: worldPt.x, y: worldPt.y, visible: true, touchAimActive: false };
            }
        }
    }

    const len = Math.hypot(ctx.aimX, ctx.aimY) || 1;
    const dist = GameConfig.ui.reticleTouchProjectPx;
    return {
        x: ctx.playerX + (ctx.aimX / len) * dist,
        y: ctx.playerY + (ctx.aimY / len) * dist,
        visible: true,
        touchAimActive: false
    };
}

/**
 * ChargeReticle — Diegetic Brass & White-Root Bow Charge Reticle (§7.2 / §7.5)
 *
 * Shared across MainScene and DungeonScene:
 * - Tracks mouse pointer world position on desktop, or projected right-stick vector on touch
 * - Scales radial charge arc & crosshair contraction with `player.getBowCharge01()`
 * - Shifts brass `#b6894a` -> glowing White-Root `#9ef0e6` with flash pulse at 100% draw
 * - Sets `canvas.style.cursor = 'none'` strictly during active unpaused desktop play
 */
export class ChargeReticle {
    private scene: Phaser.Scene;
    private graphics: Phaser.GameObjects.Graphics | null = null;
    private sprite: Phaser.GameObjects.Sprite | null = null;
    private onSettingsToggledBound?: (open: boolean) => void;
    private onPauseBound?: () => void;
    private onShutdownBound?: () => void;

    constructor(scene: Phaser.Scene, depth: number = 50) {
        this.scene = scene;
        if (typeof scene.add?.graphics === 'function') {
            this.graphics = scene.add.graphics();
            this.graphics.setDepth?.(depth);
            this.graphics.setVisible?.(false);
        }
        if (scene.textures?.exists?.('ui_reticle') && typeof scene.add?.sprite === 'function') {
            this.sprite = scene.add.sprite(0, 0, 'ui_reticle', 0);
            this.sprite.setOrigin?.(0.5, 0.5);
            this.sprite.setDepth?.(depth);
            this.sprite.setVisible?.(false);
        }
        this.bindLifecycleEvents();
    }

    private bindLifecycleEvents(): void {
        this.onSettingsToggledBound = (open: boolean) => {
            if (open) {
                this.hideAndRestoreCursor();
            }
        };
        this.onPauseBound = () => {
            this.hideAndRestoreCursor();
        };
        this.onShutdownBound = () => {
            this.destroy();
        };

        this.scene.game?.events?.on?.(Events.SETTINGS_MODAL_TOGGLED, this.onSettingsToggledBound);
        this.scene.events?.on?.('pause', this.onPauseBound);
        this.scene.events?.on?.('shutdown', this.onShutdownBound);
    }

    public static restoreCanvasCursor(game?: Partial<Phaser.Game> | null): void {
        const canvas = game?.canvas as HTMLCanvasElement | undefined;
        if (canvas?.style) {
            canvas.style.cursor = '';
        }
    }

    private setCursorHidden(hidden: boolean): void {
        const canvas = this.scene.game?.canvas as HTMLCanvasElement | undefined;
        if (canvas?.style) {
            canvas.style.cursor = hidden ? 'none' : '';
        }
    }

    public hideAndRestoreCursor(): void {
        this.graphics?.setVisible?.(false);
        this.sprite?.setVisible?.(false);
        this.setCursorHidden(false);
    }

    public update(ctx: ReticleUpdateContext): void {
        const isDead = Boolean(ctx.isDead);
        if (
            isDead ||
            this.scene.registry?.get?.('settingsOpen') ||
            this.scene.scene?.isActive?.('WeaversWatch') ||
            this.scene.scene?.isActive?.('EndingScene')
        ) {
            this.hideAndRestoreCursor();
            return;
        }

        const target = resolveReticleWorldPosition(this.scene, ctx);
        const hideCursor = shouldHideCanvasCursor(this.scene, target.touchAimActive, isDead);
        this.setCursorHidden(hideCursor);

        if (!this.graphics && !this.sprite) return;
        if (!target.visible) {
            this.graphics?.setVisible?.(false);
            this.sprite?.setVisible?.(false);
            return;
        }

        const nowMs = ctx.nowMs ?? Date.now();
        const visual = computeChargeReticleState(ctx.charge01, nowMs, Boolean(ctx.isTrackingArrow));

        if (this.sprite) {
            this.sprite.setVisible?.(true);
            this.sprite.setPosition?.(target.x, target.y);
            this.sprite.setFrame?.(computeReticleFrame(visual.charge01));
        }

        if (!this.graphics) return;

        this.graphics.setVisible?.(true);
        this.graphics.setPosition?.(target.x, target.y);
        this.graphics.clear();

        // Outer ambient brass ring (when procedural fallback is active)
        if (!this.sprite) {
            this.graphics.lineStyle?.(1.5, GameConfig.ui.brassLight, visual.charge01 > 0 ? 0.35 : 0.6);
            this.graphics.strokeCircle?.(0, 0, visual.ringRadius);
        }

        // Dynamic radial charge arc
        if (visual.charge01 > 0) {
            this.graphics.lineStyle?.(2.5, visual.color, 0.95);
            this.graphics.beginPath?.();
            this.graphics.arc?.(0, 0, visual.ringRadius, visual.arcStartAngle, visual.arcEndAngle, false);
            this.graphics.strokePath?.();
        }

        // 100% White-Root flash pulse ring
        if (visual.isFullDraw && visual.pulseAlpha > 0) {
            this.graphics.lineStyle?.(2, GameConfig.ui.reticleWhiteRootColor, visual.pulseAlpha);
            this.graphics.strokeCircle?.(0, 0, visual.pulseRadius);
        }

        // Inner crosshairs (procedural fallback when ui_reticle sprite is absent)
        if (!this.sprite) {
            const g = visual.crosshairGap;
            const t = visual.tickLength;
            this.graphics.lineStyle?.(2, visual.color, 0.95);
            this.graphics.lineBetween?.(-g - t, 0, -g, 0);
            this.graphics.lineBetween?.(g, 0, g + t, 0);
            this.graphics.lineBetween?.(0, -g - t, 0, -g);
            this.graphics.lineBetween?.(0, g, 0, g + t);

            this.graphics.fillStyle?.(visual.isFullDraw ? 0xffffff : visual.color, 0.95);
            this.graphics.fillCircle?.(0, 0, visual.isFullDraw ? 2.2 : 1.5);
        }
    }

    public destroy(): void {
        this.setCursorHidden(false);
        if (this.onSettingsToggledBound) {
            this.scene.game?.events?.off?.(Events.SETTINGS_MODAL_TOGGLED, this.onSettingsToggledBound);
            this.onSettingsToggledBound = undefined;
        }
        if (this.onPauseBound) {
            this.scene.events?.off?.('pause', this.onPauseBound);
            this.onPauseBound = undefined;
        }
        if (this.onShutdownBound) {
            this.scene.events?.off?.('shutdown', this.onShutdownBound);
            this.onShutdownBound = undefined;
        }
        this.graphics?.destroy?.();
        this.graphics = null;
        this.sprite?.destroy?.();
        this.sprite = null;
    }
}
