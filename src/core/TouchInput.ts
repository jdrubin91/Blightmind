import Phaser from 'phaser';
import { InputState } from '../types';
import { GameConfig } from '../config/GameConfig';
import { loadGameSettings } from './GameSettings';
import { snapAngle } from './DirectionSnap';

export type TouchActionButtonId = 'dodge' | 'interact' | 'trap' | 'arrowToggle';

export interface TouchButtonBounds {
    id: TouchActionButtonId;
    label: string;
    x: number;
    y: number;
    radius: number;
}

export interface TouchOverlaySnapshot {
    enabled: boolean;
    compactPortrait: boolean;
    stickMaxRadius: number;
    aimDeadzone: number;
    leftStick: { active: boolean; originX: number; originY: number; currentX: number; currentY: number };
    rightStick: { active: boolean; outsideDeadzone: boolean; originX: number; originY: number; currentX: number; currentY: number };
    buttons: TouchButtonBounds[];
}

export interface TouchLayoutMetrics {
    compactPortrait: boolean;
    buttonScale: number;
    stickScale: number;
    buttonRadius: number;
    stickMaxRadius: number;
    moveDeadzone: number;
    aimDeadzone: number;
}

export function isCompactPortraitViewport(
    windowWidth: number = typeof window !== 'undefined' ? window.innerWidth : 1280,
    windowHeight: number = typeof window !== 'undefined' ? window.innerHeight : 720
): boolean {
    return windowWidth > 0 && windowHeight > windowWidth && windowWidth < GameConfig.touch.compactViewportWidthPx;
}

export function getTouchLayoutMetrics(compactPortrait: boolean): TouchLayoutMetrics {
    const buttonScale = compactPortrait ? GameConfig.touch.compactPortraitScale : 1;
    const stickScale = compactPortrait ? GameConfig.touch.compactStickScale : 1;
    return {
        compactPortrait,
        buttonScale,
        stickScale,
        buttonRadius: Math.round(GameConfig.touch.buttonRadiusPx * buttonScale),
        stickMaxRadius: Math.round(GameConfig.touch.stickMaxRadiusPx * stickScale),
        moveDeadzone: Math.round(GameConfig.touch.moveDeadzonePx * stickScale),
        aimDeadzone: Math.round(GameConfig.touch.aimDeadzonePx * stickScale)
    };
}

export function isTouchQueryActive(search: string = typeof window !== 'undefined' ? window.location.search : ''): boolean {
    if (!search) return false;
    const params = new URLSearchParams(search);
    if (!params.has('touch')) return false;
    const val = params.get('touch');
    return val !== '0' && val !== 'false';
}

export function isTouchCapabilityDetected(
    search: string = typeof window !== 'undefined' ? window.location.search : '',
    viewportWidth: number = typeof window !== 'undefined' ? window.innerWidth : 1280
): boolean {
    if (isTouchQueryActive(search)) return true;
    if (viewportWidth > 0 && viewportWidth < GameConfig.touch.compactViewportWidthPx) return true;
    if (typeof window !== 'undefined') {
        if ('ontouchstart' in window) return true;
        if (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0) return true;
    }
    return false;
}

export function getRightArcButtons(width: number, height: number, compactPortrait: boolean = false): TouchButtonBounds[] {
    if (compactPortrait) {
        const r = Math.round(GameConfig.touch.buttonRadiusPx * GameConfig.touch.compactPortraitScale);
        const anchorX = width - 130;
        const anchorY = height - 130;
        return [
            { id: 'dodge', label: 'ROLL', x: anchorX - 130, y: anchorY + 46, radius: r },
            { id: 'interact', label: 'USE', x: anchorX - 108, y: anchorY - 62, radius: r },
            { id: 'trap', label: 'TRAP', x: anchorX - 16, y: anchorY - 128, radius: r },
            { id: 'arrowToggle', label: 'ARW', x: anchorX + 66, y: anchorY - 168, radius: Math.max(r - 5, GameConfig.touch.buttonRadiusPx) }
        ];
    }

    const r = GameConfig.touch.buttonRadiusPx;
    const anchorX = width - 86;
    const anchorY = height - 92;
    return [
        { id: 'dodge', label: 'ROLL', x: anchorX - 78, y: anchorY + 34, radius: r },
        { id: 'interact', label: 'USE', x: anchorX - 66, y: anchorY - 36, radius: r },
        { id: 'trap', label: 'TRAP', x: anchorX - 10, y: anchorY - 82, radius: r },
        { id: 'arrowToggle', label: 'ARW', x: anchorX + 46, y: anchorY - 108, radius: r - 3 }
    ];
}

/**
 * TouchInput — Multi-Pointer Twin-Stick Virtual Input Source (D8 / D23)
 *
 * - Left virtual joystick (`leftPointerId`): Movement (moveX, moveY)
 * - Right virtual joystick (`rightPointerId`): Drag-to-aim/charge with center-deadzone cancel,
 *   release-to-fire latch, and optional mobile Aim-Snap Assist from Settings
 * - Right-arc action buttons: dodge, interact, trap, arrowToggle (+ virtual watch trigger)
 */
export class TouchInput {
    private scene: Phaser.Scene;
    private enabled: boolean = false;

    private leftPointerId: number | null = null;
    private moveOrigin = { x: 0, y: 0 };
    private moveCurrent = { x: 0, y: 0 };

    private rightPointerId: number | null = null;
    private aimOrigin = { x: 0, y: 0 };
    private aimCurrent = { x: 0, y: 0 };
    private aimOutsideDeadzone: boolean = false;
    private lastAimX: number = 0;
    private lastAimY: number = 1;
    private queuedDrawRelease: boolean = false;

    // Single-frame latched action flags from virtual buttons
    private isDodgePressed: boolean = false;
    private isInteractPressed: boolean = false;
    private isWatchPressed: boolean = false;
    private isPlaceTrapPressed: boolean = false;
    private isSwitchArrowPressed: boolean = false;

    private pointerDownHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerMoveHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerUpHandler?: (pointer: Phaser.Input.Pointer) => void;

    constructor(scene: Phaser.Scene, forceEnabled?: boolean) {
        this.scene = scene;
        const sceneWidth = this.getViewportWidth();
        const winWidth = typeof window !== 'undefined' && typeof window.innerWidth === 'number'
            ? window.innerWidth
            : sceneWidth;
        const effectiveWidth = Math.min(sceneWidth, winWidth);
        this.enabled = forceEnabled ?? isTouchCapabilityDetected(undefined, effectiveWidth);
        this.setupTouchControls();
    }

    private isCompactPortrait(): boolean {
        const scenePortrait = isCompactPortraitViewport(this.getViewportWidth(), this.getViewportHeight());
        if (typeof window !== 'undefined' && typeof window.innerWidth === 'number' && typeof window.innerHeight === 'number') {
            return scenePortrait || isCompactPortraitViewport(window.innerWidth, window.innerHeight);
        }
        return scenePortrait;
    }

    public getLayoutMetrics(): TouchLayoutMetrics {
        return getTouchLayoutMetrics(this.isCompactPortrait());
    }

    private getViewportWidth(): number {
        return this.scene?.scale?.width ?? this.scene?.cameras?.main?.width ?? 1280;
    }

    private getViewportHeight(): number {
        return this.scene?.scale?.height ?? this.scene?.cameras?.main?.height ?? 720;
    }

    private setupTouchControls(): void {
        if (!this.scene?.input || typeof this.scene.input.on !== 'function') return;

        // Ensure Phaser supports simultaneous twin-stick + button multi-touch (default is only 2 pointers)
        const existingPointers =
            (this.scene.input as any).manager?.pointers?.length ??
            (this.scene.input as any).pointers?.length ??
            2;
        if (existingPointers < 4 && typeof this.scene.input.addPointer === 'function') {
            this.scene.input.addPointer(4 - existingPointers);
        }

        this.pointerDownHandler = (pointer: Phaser.Input.Pointer) => {
            this.handlePointerDown(pointer);
        };
        this.pointerMoveHandler = (pointer: Phaser.Input.Pointer) => {
            this.handlePointerMove(pointer);
        };
        this.pointerUpHandler = (pointer: Phaser.Input.Pointer) => {
            this.handlePointerUp(pointer);
        };

        this.scene.input.on('pointerdown', this.pointerDownHandler);
        this.scene.input.on('pointermove', this.pointerMoveHandler);
        this.scene.input.on('pointerup', this.pointerUpHandler);
        this.scene.input.on('pointerupoutside', this.pointerUpHandler);
        this.scene.input.on('pointercancel', this.pointerUpHandler);
    }

    public destroy(): void {
        if (!this.scene?.input || typeof this.scene.input.off !== 'function') return;
        if (this.pointerDownHandler) this.scene.input.off('pointerdown', this.pointerDownHandler);
        if (this.pointerMoveHandler) this.scene.input.off('pointermove', this.pointerMoveHandler);
        if (this.pointerUpHandler) {
            this.scene.input.off('pointerup', this.pointerUpHandler);
            this.scene.input.off('pointerupoutside', this.pointerUpHandler);
            this.scene.input.off('pointercancel', this.pointerUpHandler);
        }
    }

    public isEnabled(): boolean {
        return this.enabled;
    }

    public setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        if (!enabled) {
            this.leftPointerId = null;
            this.rightPointerId = null;
            this.aimOutsideDeadzone = false;
            this.queuedDrawRelease = false;
        }
    }

    public hasActivePointers(): boolean {
        return this.leftPointerId !== null || this.rightPointerId !== null || this.queuedDrawRelease;
    }

    public handlePointerDown(pointer: Partial<Phaser.Input.Pointer> & { x: number; y: number }): void {
        const pointerType = (pointer as any).pointerType;
        if (pointerType === 'touch' && !this.enabled) {
            this.enabled = true;
        }
        if (!this.enabled) return;

        const id = pointer.id ?? 0;
        const width = this.getViewportWidth();
        const height = this.getViewportHeight();
        const compactPortrait = this.isCompactPortrait();

        // Check right-arc buttons before claiming right stick
        const buttons = getRightArcButtons(width, height, compactPortrait);
        for (const btn of buttons) {
            if (Math.hypot(pointer.x - btn.x, pointer.y - btn.y) <= btn.radius + 6) {
                this.triggerButtonAction(btn.id);
                return;
            }
        }

        if (pointer.x < width / 2) {
            if (this.leftPointerId === null) {
                this.leftPointerId = id;
                this.moveOrigin = { x: pointer.x, y: pointer.y };
                this.moveCurrent = { x: pointer.x, y: pointer.y };
            }
        } else if (this.rightPointerId === null) {
            this.rightPointerId = id;
            this.aimOrigin = { x: pointer.x, y: pointer.y };
            this.aimCurrent = { x: pointer.x, y: pointer.y };
            this.aimOutsideDeadzone = false;
        }
    }

    public handlePointerMove(pointer: Partial<Phaser.Input.Pointer> & { x: number; y: number }): void {
        if (!this.enabled) return;
        const id = pointer.id ?? 0;

        if (this.leftPointerId !== null && id === this.leftPointerId) {
            this.moveCurrent = { x: pointer.x, y: pointer.y };
        }
        if (this.rightPointerId !== null && id === this.rightPointerId) {
            this.aimCurrent = { x: pointer.x, y: pointer.y };
            const dx = this.aimCurrent.x - this.aimOrigin.x;
            const dy = this.aimCurrent.y - this.aimOrigin.y;
            const len = Math.hypot(dx, dy);
            const metrics = this.getLayoutMetrics();
            if (len > metrics.aimDeadzone) {
                const snapped = this.computeAimVector(dx / len, dy / len);
                this.lastAimX = snapped.x;
                this.lastAimY = snapped.y;
                this.aimOutsideDeadzone = true;
            } else {
                this.aimOutsideDeadzone = false;
            }
        }
    }

    public handlePointerUp(pointer: Partial<Phaser.Input.Pointer> & { x?: number; y?: number }): void {
        const id = pointer.id ?? 0;

        if (this.leftPointerId !== null && id === this.leftPointerId) {
            this.leftPointerId = null;
        }

        if (this.rightPointerId !== null && id === this.rightPointerId) {
            const metrics = this.getLayoutMetrics();
            if (typeof pointer.x === 'number' && typeof pointer.y === 'number') {
                const dx = pointer.x - this.aimOrigin.x;
                const dy = pointer.y - this.aimOrigin.y;
                const len = Math.hypot(dx, dy);
                if (len > metrics.aimDeadzone) {
                    const snapped = this.computeAimVector(dx / len, dy / len);
                    this.lastAimX = snapped.x;
                    this.lastAimY = snapped.y;
                    this.aimOutsideDeadzone = true;
                } else {
                    this.aimOutsideDeadzone = false;
                }
            }

            if (this.aimOutsideDeadzone) {
                this.queuedDrawRelease = true;
            }
            this.rightPointerId = null;
            this.aimOutsideDeadzone = false;
        }
    }

    private triggerButtonAction(id: TouchActionButtonId): void {
        switch (id) {
            case 'dodge':
                this.triggerVirtualDodge();
                break;
            case 'interact':
                this.triggerVirtualInteract();
                break;
            case 'trap':
                this.triggerVirtualPlaceTrap();
                break;
            case 'arrowToggle':
                this.triggerVirtualSwitchArrow();
                break;
        }
    }

    private isAimSnapEnabled(): boolean {
        return loadGameSettings(this.scene?.registry).mobileAimSnap;
    }

    private computeAimVector(nx: number, ny: number): { x: number; y: number } {
        if (!this.isAimSnapEnabled()) {
            return { x: nx, y: ny };
        }

        // 1. Optional target-assisted snap toward nearest active enemy within aim cone
        const player = (this.scene as any)?.player;
        const enemiesObj = (this.scene as any)?.enemies;
        const enemyList: any[] = typeof enemiesObj?.getChildren === 'function' ? enemiesObj.getChildren() : [];
        if (player && enemyList.length > 0) {
            let bestDot: number = GameConfig.touch.aimSnapConeCos;
            let bestVec: { x: number; y: number } | null = null;
            for (const enemy of enemyList) {
                if (!enemy?.active) continue;
                const ex = enemy.x - player.x;
                const ey = enemy.y - player.y;
                const dist = Math.hypot(ex, ey);
                if (dist < 1 || dist > GameConfig.touch.aimSnapMaxRangePx) continue;
                const ux = ex / dist;
                const uy = ey / dist;
                const dot = ux * nx + uy * ny;
                if (dot >= bestDot) {
                    bestDot = dot;
                    bestVec = { x: ux, y: uy };
                }
            }
            if (bestVec) return bestVec;
        }

        // 2. Fallback: crisp 8-direction snap matching Weaver bow overlay angles
        const rawAngle = Math.atan2(ny, nx);
        const dirIndex = snapAngle(rawAngle);
        const snappedRad = (dirIndex * Math.PI) / 4 - Math.PI / 2;
        return {
            x: Math.cos(snappedRad),
            y: Math.sin(snappedRad)
        };
    }

    /**
     * Poll virtual controls and merge into shared InputState.
     */
    public poll(state: InputState): InputState {
        if (!this.enabled) return state;

        const metrics = this.getLayoutMetrics();

        if (this.leftPointerId !== null) {
            const dx = this.moveCurrent.x - this.moveOrigin.x;
            const dy = this.moveCurrent.y - this.moveOrigin.y;
            const len = Math.hypot(dx, dy);
            if (len > metrics.moveDeadzone) {
                const mag = Math.min(1, len / metrics.stickMaxRadius);
                state.moveX = (dx / len) * mag;
                state.moveY = (dy / len) * mag;
            }
        }

        if (this.rightPointerId !== null) {
            const dx = this.aimCurrent.x - this.aimOrigin.x;
            const dy = this.aimCurrent.y - this.aimOrigin.y;
            const len = Math.hypot(dx, dy);
            if (len > metrics.aimDeadzone) {
                const aim = this.computeAimVector(dx / len, dy / len);
                this.lastAimX = aim.x;
                this.lastAimY = aim.y;
                this.aimOutsideDeadzone = true;
                state.aimX = aim.x;
                state.aimY = aim.y;
                state.drawHeld = true;
            } else {
                this.aimOutsideDeadzone = false;
                state.drawHeld = false;
            }
        } else if (this.queuedDrawRelease) {
            state.aimX = this.lastAimX;
            state.aimY = this.lastAimY;
            state.drawHeld = false;
            state.drawRelease = true;
            this.queuedDrawRelease = false;
        }

        if (this.isDodgePressed) {
            state.dodge = true;
            this.isDodgePressed = false;
        }
        if (this.isInteractPressed) {
            state.interact = true;
            this.isInteractPressed = false;
        }
        if (this.isWatchPressed) {
            state.watch = true;
            this.isWatchPressed = false;
        }
        if (this.isPlaceTrapPressed) {
            state.placeTrap = true;
            this.isPlaceTrapPressed = false;
        }
        if (this.isSwitchArrowPressed) {
            state.switchArrow = true;
            this.isSwitchArrowPressed = false;
        }

        return state;
    }

    public getOverlaySnapshot(): TouchOverlaySnapshot {
        const metrics = this.getLayoutMetrics();
        return {
            enabled: this.enabled,
            compactPortrait: metrics.compactPortrait,
            stickMaxRadius: metrics.stickMaxRadius,
            aimDeadzone: metrics.aimDeadzone,
            leftStick: {
                active: this.leftPointerId !== null,
                originX: this.moveOrigin.x,
                originY: this.moveOrigin.y,
                currentX: this.moveCurrent.x,
                currentY: this.moveCurrent.y
            },
            rightStick: {
                active: this.rightPointerId !== null,
                outsideDeadzone: this.aimOutsideDeadzone,
                originX: this.aimOrigin.x,
                originY: this.aimOrigin.y,
                currentX: this.aimCurrent.x,
                currentY: this.aimCurrent.y
            },
            buttons: getRightArcButtons(this.getViewportWidth(), this.getViewportHeight(), metrics.compactPortrait)
        };
    }

    public triggerVirtualDodge(): void { this.isDodgePressed = true; }
    public triggerVirtualInteract(): void { this.isInteractPressed = true; }
    public triggerVirtualWatch(): void { this.isWatchPressed = true; }
    public triggerVirtualPlaceTrap(): void { this.isPlaceTrapPressed = true; }
    public triggerVirtualSwitchArrow(): void { this.isSwitchArrowPressed = true; }
}
