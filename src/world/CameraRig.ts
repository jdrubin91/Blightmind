import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';

/**
 * CameraRig — Smooth Follow + Aim Look-Ahead Camera Clamped to Zone Bounds
 *
 * Uses crisp integer-rounded pixel camera zoom (2.0) and smoothly leads toward
 * the Weaver's aim vector up to ±38px without ever leaking outside zone borders.
 */
export class CameraRig {
    private readonly camera: Phaser.Cameras.Scene2D.Camera;
    private readonly zoneWidth: number;
    private readonly zoneHeight: number;
    private focusX: number;
    private focusY: number;
    private lookOffsetX = 0;
    private lookOffsetY = 0;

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
        this.camera.centerOn(x, y);
    }

    public update(
        targetX: number,
        targetY: number,
        aimDirX: number,
        aimDirY: number,
        hasAim: boolean,
        deltaMs: number
    ): void {
        const dtScale = Math.min(2, Math.max(0.25, deltaMs / 16.67));
        const maxLook = GameConfig.v3.cameraLookAheadPx;
        const desiredLookX = hasAim ? aimDirX * maxLook : 0;
        const desiredLookY = hasAim ? aimDirY * maxLook : 0;

        const lookAlpha = 1 - Math.pow(1 - GameConfig.v3.cameraLookAheadLerp, dtScale);
        this.lookOffsetX += (desiredLookX - this.lookOffsetX) * lookAlpha;
        this.lookOffsetY += (desiredLookY - this.lookOffsetY) * lookAlpha;

        const desiredX = targetX + this.lookOffsetX;
        const desiredY = targetY + this.lookOffsetY;

        const followAlpha = 1 - Math.pow(1 - GameConfig.v3.cameraLerp, dtScale);
        this.focusX += (desiredX - this.focusX) * followAlpha;
        this.focusY += (desiredY - this.focusY) * followAlpha;

        // Clamp strictly within world bounds
        const clampedX = Math.max(0, Math.min(this.zoneWidth, this.focusX));
        const clampedY = Math.max(0, Math.min(this.zoneHeight, this.focusY));
        this.camera.centerOn(Math.round(clampedX), Math.round(clampedY));
    }

    public getFocus(): { x: number; y: number } {
        return { x: this.focusX, y: this.focusY };
    }
}
