import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';

/**
 * CameraRig — Silky Velocity + Aim Look-Ahead, Subtle Bow Draw Focus Zoom & Release Recoil Kick
 *
 * Keeps crisp pixel-aligned scrolling (`roundPixels: true`) strictly clamped to zone bounds.
 */
export class CameraRig {
    private readonly camera: Phaser.Cameras.Scene2D.Camera;
    private readonly zoneWidth: number;
    private readonly zoneHeight: number;
    private focusX: number;
    private focusY: number;
    private lookOffsetX = 0;
    private lookOffsetY = 0;
    private recoilX = 0;
    private recoilY = 0;
    private currentZoom: number = GameConfig.v3.cameraZoom;

    constructor(
        camera: Phaser.Cameras.Scene2D.Camera,
        zoneWidth: number,
        zoneHeight: number,
        initialX: number,
        initialY: number
    ) {
        this.camera = camera;
        this.zoneWidth = zoneWidth;
        this.zoneHeight = zoneHeight;
        this.focusX = initialX;
        this.focusY = initialY;

        this.camera.setZoom(GameConfig.v3.cameraZoom);
        this.camera.setBounds(0, 0, zoneWidth, zoneHeight);
        this.camera.roundPixels = true;
        this.camera.centerOn(initialX, initialY);
    }

    public snapTo(x: number, y: number): void {
        this.focusX = x;
        this.focusY = y;
        this.lookOffsetX = 0;
        this.lookOffsetY = 0;
        this.recoilX = 0;
        this.recoilY = 0;
        this.currentZoom = GameConfig.v3.cameraZoom;
        this.camera.setZoom(this.currentZoom);
        this.camera.centerOn(x, y);
    }

    /**
     * Applies a brief directional recoil kick (e.g., opposite arrow fire vector on bow release).
     */
    public applyRecoilKick(dirX: number, dirY: number, magnitudePx: number = GameConfig.v3.cameraRecoilPx): void {
        const len = Math.hypot(dirX, dirY);
        if (len < 0.001) return;
        this.recoilX -= (dirX / len) * magnitudePx;
        this.recoilY -= (dirY / len) * magnitudePx;
    }

    public update(
        targetX: number,
        targetY: number,
        aimDirX: number,
        aimDirY: number,
        hasAim: boolean,
        deltaMs: number,
        velocityX: number = 0,
        velocityY: number = 0,
        bowCharge01: number = 0
    ): void {
        const dtScale = Math.min(2, Math.max(0.25, deltaMs / 16.67));
        const maxLook = GameConfig.v3.cameraLookAheadPx;

        // Blend velocity momentum lead with cursor/stick aim look-ahead
        const velSpeed = Math.hypot(velocityX, velocityY);
        const velLeadX = velSpeed > 15 ? (velocityX / Math.max(1, GameConfig.v3.player.moveSpeed)) * 18 : 0;
        const velLeadY = velSpeed > 15 ? (velocityY / Math.max(1, GameConfig.v3.player.moveSpeed)) * 14 : 0;
        const aimWeight = bowCharge01 > 0.05 ? 1.0 : 0.72;
        const aimLeadX = hasAim ? aimDirX * maxLook * aimWeight : 0;
        const aimLeadY = hasAim ? aimDirY * maxLook * aimWeight : 0;

        let desiredLookX = velLeadX + aimLeadX;
        let desiredLookY = velLeadY + aimLeadY;
        const desiredLen = Math.hypot(desiredLookX, desiredLookY);
        if (desiredLen > maxLook) {
            desiredLookX = (desiredLookX / desiredLen) * maxLook;
            desiredLookY = (desiredLookY / desiredLen) * maxLook;
        }

        const lookAlpha = 1 - Math.pow(1 - GameConfig.v3.cameraLookAheadLerp, dtScale);
        this.lookOffsetX += (desiredLookX - this.lookOffsetX) * lookAlpha;
        this.lookOffsetY += (desiredLookY - this.lookOffsetY) * lookAlpha;

        // Decay directional recoil spring smoothly
        const recoilDecay = Math.pow(0.74, dtScale);
        this.recoilX *= recoilDecay;
        this.recoilY *= recoilDecay;
        if (Math.abs(this.recoilX) < 0.08) this.recoilX = 0;
        if (Math.abs(this.recoilY) < 0.08) this.recoilY = 0;

        // Gentle focus zoom while charging bow (2.0 -> 2.04)
        const targetZoom = GameConfig.v3.cameraZoom + (GameConfig.v3.cameraDrawZoom - GameConfig.v3.cameraZoom) * bowCharge01;
        const zoomAlpha = 1 - Math.pow(1 - 0.14, dtScale);
        this.currentZoom += (targetZoom - this.currentZoom) * zoomAlpha;
        if (Math.abs(this.currentZoom - GameConfig.v3.cameraZoom) < 0.001 && bowCharge01 <= 0) {
            this.currentZoom = GameConfig.v3.cameraZoom;
        }
        this.camera.setZoom(this.currentZoom);

        const desiredX = targetX + this.lookOffsetX + this.recoilX;
        const desiredY = targetY + this.lookOffsetY + this.recoilY;

        const followAlpha = 1 - Math.pow(1 - GameConfig.v3.cameraLerp, dtScale);
        this.focusX += (desiredX - this.focusX) * followAlpha;
        this.focusY += (desiredY - this.focusY) * followAlpha;

        const clampedX = Math.max(0, Math.min(this.zoneWidth, this.focusX));
        const clampedY = Math.max(0, Math.min(this.zoneHeight, this.focusY));
        this.camera.centerOn(Math.round(clampedX), Math.round(clampedY));
    }

    public getFocus(): { x: number; y: number } {
        return { x: this.focusX, y: this.focusY };
    }
}
