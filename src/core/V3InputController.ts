import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { isCompactPortraitViewport, isTouchCapabilityDetected, getTouchLayoutMetrics } from './TouchInput';

export interface SlingshotDragState {
    active: boolean;
    originScreenX: number;
    originScreenY: number;
    curScreenX: number;
    curScreenY: number;
    pull01: number;
    aimX: number;
    aimY: number;
}

export interface V3InputFrame {
    moveX: number;
    moveY: number;
    aimX: number;
    aimY: number;
    hasAimInput: boolean;
    bowHeld: boolean;
    bowReleased: boolean;
    bowCancelled: boolean;
    bowPull01: number;
    dragState: SlingshotDragState;
    /** Explicit independent roll vector (toward cursor on desktop, or flick direction on mobile; null = fallback to move/facing) */
    rollDir: { x: number; y: number } | null;
    /** Emitted when the player short-clicks/taps the world (< 16px drag) to Use/Interact! */
    worldClickScreenPos: { x: number; y: number } | null;
    /** Current desktop hover pointer screen coords for interactable hover highlighting */
    hoverScreenPos: { x: number; y: number } | null;
    cycleArrowDelta: -1 | 0 | 1;
    selectArrowIndex: 0 | 1 | 2 | null;
    dashPressed: boolean;
    healPressed: boolean;
    interactPressed: boolean;
    pausePressed: boolean;
}

export type V3TouchButtonId = 'roll';

export interface V3TouchButtonBounds {
    id: V3TouchButtonId;
    label: string;
    x: number;
    y: number;
    radius: number;
    active: boolean;
}

export interface V3TouchOverlaySnapshot {
    enabled: boolean;
    compactPortrait: boolean;
    stickMaxRadius: number;
    leftStick: { active: boolean; originX: number; originY: number; currentX: number; currentY: number };
    dragBow: SlingshotDragState;
    buttons: V3TouchButtonBounds[];
}

export type RightDragGestureClassification =
    | { kind: 'roll_flick'; dirX: number; dirY: number }
    | { kind: 'bow_release' }
    | { kind: 'tap' }
    | { kind: 'cancel' };

/**
 * Pure gesture classifier for right-screen pointer release:
 * 1. Fast directional flick (>= 26px AND (<= 280ms OR (<= 340ms & speed >= 0.20 px/ms))) -> Independent-direction Roll!
 * 2. Short tap (< 28px on touch, < 16px on desktop) -> Tap-to-Use world interactable!
 * 3. Deliberate held drag outside deadzone -> Slingshot Bow release!
 * 4. Dragged out and returned inside deadzone -> Clean cancel!
 */
export function classifyRightDragGesture(
    elapsedMs: number,
    maxDragDistPx: number,
    finalDx: number,
    finalDy: number,
    isOutsideDeadzone: boolean,
    isTouch: boolean = true
): RightDragGestureClassification {
    const finalDist = Math.hypot(finalDx, finalDy);
    const speed = finalDist / Math.max(1, elapsedMs);
    if (
        finalDist >= GameConfig.v3.player.rollFlickMinDistPx &&
        (elapsedMs <= GameConfig.v3.player.rollFlickMaxMs ||
            (elapsedMs <= 340 && speed >= GameConfig.v3.player.rollFlickMinSpeedPxPerMs))
    ) {
        return {
            kind: 'roll_flick',
            dirX: finalDx / finalDist,
            dirY: finalDy / finalDist
        };
    }

    const tapMax = isTouch ? GameConfig.v3.player.tapMaxDistTouchPx : GameConfig.v3.bow.dragDeadzonePx;
    if (maxDragDistPx < tapMax) {
        return { kind: 'tap' };
    }

    if (isOutsideDeadzone) {
        return { kind: 'bow_release' };
    }

    return { kind: 'cancel' };
}

export function getV3RightArcButtons(
    _width: number,
    _height: number,
    _compactPortrait: boolean = false
): Omit<V3TouchButtonBounds, 'active'>[] {
    // Pure gesture-based touch controls (flick right screen to roll — zero ROLL button clutter!)
    return [];
}

export const V3_HUD_CLICK_REGISTRY_KEY = 'v3LastHudPointerDownMs';

/**
 * V3InputController — Option 1 Independent-Direction Roll + Drag-the-Screen Slingshot Bow + Click-to-Use
 *
 * - Desktop:
 *   - RMB or Space/Shift -> 360° Independent Acrobatic Dodge-Roll directly toward mouse cursor (cancels active bow draw!).
 *   - LMB Press & Drag (>= 16px) -> Pulls Slingshot Bow back & aims forward (slide back inside 16px to cancel).
 *   - LMB Short Click (< 16px) -> Click-to-Use world objects!
 *   - 1-3 / Q / Mouse Wheel / HUD Pills -> Switch Arrow Type (White-Root, Shock-Bolt, Vine-Barb).
 * - Mobile (`?touch=1`):
 *   - Left 42%: Floating virtual Move Stick (independent!) + Short Tap (< 28px, <= 380ms) -> Tap-to-Use!
 *   - Right 58%: Pure Fast Directional Flick (<= 240ms & >= 28px) = Independent-direction Roll!
 *     Deliberate Hold & Drag = Slingshot Bow! Short Tap (< 28px) = Tap-to-Use! (Zero ROLL button!)
 */
export class V3InputController {
    private readonly scene: Phaser.Scene;
    private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
    private keys: Record<string, Phaser.Input.Keyboard.Key> | null = null;

    private lastAimX = 1;
    private lastAimY = 0;
    private hasDesktopMouseMoved = false;

    // Keyboard & mouse sub-frame latches
    private queuedCycleArrow: -1 | 0 | 1 = 0;
    private queuedSelectArrow: 0 | 1 | 2 | null = null;
    private queuedDash = false;
    private queuedRollDir: { x: number; y: number } | null = null;
    private queuedRollUseCursor = false;
    private queuedHeal = false;
    private queuedInteract = false;
    private queuedPause = false;
    private queuedWorldClick: { x: number; y: number } | null = null;
    private queuedDragRelease: { aimX: number; aimY: number; pull01: number } | null = null;
    private queuedDragCancel = false;

    private wasNonDragBowHeld = false;

    // Slingshot Drag / Mobile Flick State
    private dragPointerId: number | null = null;
    private consumedDragPointerId: number | null = null;
    private dragIsTouch = false;
    private dragDownTimeMs = 0;
    private dragOrigin = { x: 0, y: 0 };
    private dragCurrent = { x: 0, y: 0 };
    private dragRecentSamples: Array<{ x: number; y: number; t: number }> = [];
    private dragMaxDist = 0;
    private dragOutsideDeadzone = false;
    private dragLastAim = { x: 1, y: 0 };
    private dragLastPull01 = 0;

    // Gamepad previous-frame latches
    private padPrev = {
        cycleArrow: false,
        dash: false,
        heal: false,
        interact: false,
        pause: false
    };

    // Touch move stick (supports move dragging, short tap-to-use, AND quick sharp flick-to-roll!)
    private touchEnabled = false;
    private readonly forcedTouchMode: boolean;
    private leftPointerId: number | null = null;
    private leftDownTimeMs = 0;
    private leftMaxDist = 0;
    private moveOrigin = { x: 0, y: 0 };
    private moveCurrent = { x: 0, y: 0 };

    private keyHandlers: Array<{ event: string; fn: (ev?: KeyboardEvent) => void }> = [];
    private pointerDownHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerMoveHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerUpHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerCancelHandler?: (pointer: Phaser.Input.Pointer) => void;
    private wheelHandler?: (_p: any, _go: any, _dx: number, deltaY: number) => void;

    constructor(scene: Phaser.Scene, forceTouch?: boolean) {
        this.scene = scene;
        const w = this.getViewportWidth();
        const winW = typeof window !== 'undefined' ? window.innerWidth : w;
        const urlForcesTouch =
            typeof window !== 'undefined' &&
            typeof window.location?.search === 'string' &&
            /[?&]touch=1(?:&|$)/.test(window.location.search);
        this.forcedTouchMode = forceTouch === true || urlForcesTouch;
        this.touchEnabled = forceTouch ?? isTouchCapabilityDetected(undefined, Math.min(w, winW));

        this.setupKeyboard();
        this.setupPointers();
    }

    private getViewportWidth(): number {
        return this.scene?.scale?.width ?? this.scene?.cameras?.main?.width ?? 1280;
    }

    private getViewportHeight(): number {
        return this.scene?.scale?.height ?? this.scene?.cameras?.main?.height ?? 720;
    }

    private isCompactPortrait(): boolean {
        const w = this.getViewportWidth();
        const h = this.getViewportHeight();
        if (typeof window !== 'undefined' && typeof window.innerWidth === 'number' && typeof window.innerHeight === 'number') {
            return isCompactPortraitViewport(w, h) || isCompactPortraitViewport(window.innerWidth, window.innerHeight);
        }
        return isCompactPortraitViewport(w, h);
    }

    private isPointInHudStrip(x: number, y: number): boolean {
        const w = this.getViewportWidth();
        const h = this.getViewportHeight();
        if (y <= 84 && x <= 270) return true;
        if (y <= 76 && x >= w - 180) return true;
        if (!this.touchEnabled && y >= h - 62 && x <= 580) return true;
        if (this.touchEnabled && y >= h - 78 && x >= w * 0.25 && x <= w * 0.75) return true;
        return false;
    }

    private wasHudJustClicked(): boolean {
        const lastHudMs = this.scene?.registry?.get?.(V3_HUD_CLICK_REGISTRY_KEY);
        if (typeof lastHudMs !== 'number') return false;
        return Date.now() - lastHudMs < 90;
    }

    private cancelActiveDragForRoll(): void {
        if (this.dragPointerId !== null) {
            this.dragPointerId = null;
            this.dragOutsideDeadzone = false;
            this.dragLastPull01 = 0;
            this.queuedDragRelease = null;
            this.queuedDragCancel = true;
        }
    }

    private setupKeyboard(): void {
        const kb = this.scene?.input?.keyboard;
        if (!kb) return;

        this.cursors = kb.createCursorKeys?.() ?? null;
        this.keys = kb.addKeys?.({
            up: Phaser.Input.Keyboard.KeyCodes.W,
            down: Phaser.Input.Keyboard.KeyCodes.S,
            left: Phaser.Input.Keyboard.KeyCodes.A,
            right: Phaser.Input.Keyboard.KeyCodes.D,
            bow: Phaser.Input.Keyboard.KeyCodes.F,
            dashSpace: Phaser.Input.Keyboard.KeyCodes.SPACE,
            dashShift: Phaser.Input.Keyboard.KeyCodes.SHIFT,
            cycleArrow: Phaser.Input.Keyboard.KeyCodes.Q,
            arrow1: Phaser.Input.Keyboard.KeyCodes.ONE,
            arrow2: Phaser.Input.Keyboard.KeyCodes.TWO,
            arrow3: Phaser.Input.Keyboard.KeyCodes.THREE,
            healR: Phaser.Input.Keyboard.KeyCodes.R,
            interact: Phaser.Input.Keyboard.KeyCodes.E,
            pause: Phaser.Input.Keyboard.KeyCodes.ESC
        }) as Record<string, Phaser.Input.Keyboard.Key>;

        if (typeof kb.on === 'function') {
            const latch = (event: string, cb: () => void) => {
                const fn = (ev?: KeyboardEvent) => {
                    if (ev?.repeat) return;
                    cb();
                };
                this.keyHandlers.push({ event, fn });
                kb.on(event, fn);
            };

            const triggerKeyRoll = () => {
                this.cancelActiveDragForRoll();
                this.queuedDash = true;
                this.queuedRollUseCursor = this.hasDesktopMouseMoved && !this.touchEnabled;
            };

            latch('keydown-Q', () => { this.queuedCycleArrow = 1; });
            latch('keydown-ONE', () => { this.queuedSelectArrow = 0; });
            latch('keydown-TWO', () => { this.queuedSelectArrow = 1; });
            latch('keydown-THREE', () => { this.queuedSelectArrow = 2; });
            latch('keydown-SPACE', triggerKeyRoll);
            latch('keydown-SHIFT', triggerKeyRoll);
            latch('keydown-R', () => { this.queuedHeal = true; });
            latch('keydown-E', () => { this.queuedInteract = true; });
            latch('keydown-ESC', () => { this.queuedPause = true; });
        }
    }

    private setupPointers(): void {
        const input = this.scene?.input;
        if (!input) return;

        input.mouse?.disableContextMenu?.();

        const existingPointers = (input as any).manager?.pointers?.length ?? 2;
        if (existingPointers < 4 && typeof input.addPointer === 'function') {
            input.addPointer(4 - existingPointers);
        }

        if (typeof input.on !== 'function') return;

        this.pointerDownHandler = (pointer: Phaser.Input.Pointer) => {
            if (this.wasHudJustClicked() || this.isPointInHudStrip(pointer.x, pointer.y)) {
                return;
            }

            const isTouch = Boolean((pointer as any).wasTouch || (pointer as any).pointerType === 'touch');
            if (isTouch && !this.touchEnabled) {
                this.touchEnabled = true;
            } else if (!isTouch) {
                this.hasDesktopMouseMoved = true;
                if (this.touchEnabled && !this.forcedTouchMode) {
                    this.touchEnabled = false;
                }
            }

            // Desktop RMB -> Dedicated 360° Independent Dodge-Roll toward cursor (cancels active bow draw!)
            if (!isTouch && (pointer.rightButtonDown?.() || pointer.button === 2)) {
                this.cancelActiveDragForRoll();
                this.queuedDash = true;
                this.queuedRollUseCursor = true;
                return;
            }

            const w = this.getViewportWidth();

            if (this.touchEnabled) {
                // 1. Left 42% of screen -> Floating silky virtual move stick (also emits Tap-to-Use on short tap!)
                if (pointer.x < w * 0.42 && this.leftPointerId === null) {
                    this.leftPointerId = pointer.id;
                    this.leftDownTimeMs = this.nowMs();
                    this.leftMaxDist = 0;
                    this.moveOrigin = { x: pointer.x, y: pointer.y };
                    this.moveCurrent = { x: pointer.x, y: pointer.y };
                    return;
                }

                // 2. Right 58% of screen -> Pure Fast Flick = Directional Roll | Hold Drag = Slingshot Bow | Short Tap = Use!
                if (this.dragPointerId === null) {
                    this.beginDragPointer(pointer.id, pointer.x, pointer.y, true);
                }
                return;
            }

            // Desktop LMB -> Drag-the-Screen Slingshot Bow OR Short Click-to-Use!
            if ((pointer.leftButtonDown?.() || pointer.button === 0) && this.dragPointerId === null) {
                this.beginDragPointer(pointer.id, pointer.x, pointer.y, false);
            }
        };

        this.pointerMoveHandler = (pointer: Phaser.Input.Pointer) => {
            if (this.consumedDragPointerId !== null && pointer.id === this.consumedDragPointerId) {
                return;
            }
            const isTouch = Boolean((pointer as any).wasTouch || (pointer as any).pointerType === 'touch');
            if (!isTouch) {
                this.hasDesktopMouseMoved = true;
            }
            if (this.leftPointerId !== null && pointer.id === this.leftPointerId) {
                this.moveCurrent = { x: pointer.x, y: pointer.y };
                const d = Math.hypot(pointer.x - this.moveOrigin.x, pointer.y - this.moveOrigin.y);
                if (d > this.leftMaxDist) this.leftMaxDist = d;
            }
            if (this.dragPointerId !== null && pointer.id === this.dragPointerId) {
                this.updateDragPointer(pointer.x, pointer.y, true);
            }
        };

        this.pointerUpHandler = (pointer: Phaser.Input.Pointer) => {
            this.handlePointerRelease(pointer, false);
        };

        this.pointerCancelHandler = (pointer: Phaser.Input.Pointer) => {
            this.handlePointerRelease(pointer, true);
        };

        this.wheelHandler = (_p: any, _go: any, _dx: number, deltaY: number) => {
            if (Math.abs(deltaY) < 1) return;
            this.queuedCycleArrow = deltaY > 0 ? 1 : -1;
        };

        input.on('pointerdown', this.pointerDownHandler);
        input.on('pointermove', this.pointerMoveHandler);
        input.on('pointerup', this.pointerUpHandler);
        input.on('pointerupoutside', this.pointerUpHandler);
        input.on('pointercancel', this.pointerCancelHandler);
        input.on('wheel', this.wheelHandler);
    }

    private handlePointerRelease(pointer: Phaser.Input.Pointer, isCancel: boolean): void {
        if (this.consumedDragPointerId !== null && pointer.id === this.consumedDragPointerId) {
            this.consumedDragPointerId = null;
            return;
        }

        if (this.leftPointerId !== null && pointer.id === this.leftPointerId) {
            const useLastMovePos =
                isCancel || (pointer.x === 0 && pointer.y === 0 && this.leftMaxDist >= GameConfig.v3.player.rollFlickMinDistPx);
            const endX = useLastMovePos ? this.moveCurrent.x : pointer.x;
            const endY = useLastMovePos ? this.moveCurrent.y : pointer.y;
            const dx = endX - this.moveOrigin.x;
            const dy = endY - this.moveOrigin.y;
            const finalDist = Math.hypot(dx, dy);
            if (finalDist > this.leftMaxDist) this.leftMaxDist = finalDist;
            const elapsedMs = Math.max(0, this.nowMs() - this.leftDownTimeMs);
            const speed = finalDist / Math.max(1, elapsedMs);

            // Fast sharp left-thumb flick -> fallback directional Roll (one-handed / left-half flick!)
            if (elapsedMs <= 220 && finalDist >= 48 && speed >= 0.35) {
                this.queuedDash = true;
                this.queuedRollDir = { x: dx / finalDist, y: dy / finalDist };
                this.queuedRollUseCursor = false;
            } else if (!isCancel && this.leftMaxDist < GameConfig.v3.player.tapMaxDistTouchPx && elapsedMs <= 380) {
                this.queuedWorldClick = { x: endX, y: endY };
            }
            this.leftPointerId = null;
            this.leftMaxDist = 0;
        }

        if (this.dragPointerId !== null && pointer.id === this.dragPointerId) {
            this.endDragPointer(pointer.x, pointer.y, isCancel);
        }
    }

    private nowMs(): number {
        return this.scene?.time?.now ?? Date.now();
    }

    private beginDragPointer(id: number, x: number, y: number, isTouch: boolean): void {
        const now = this.nowMs();
        if (this.consumedDragPointerId === id) {
            this.consumedDragPointerId = null;
        }
        this.dragPointerId = id;
        this.dragIsTouch = isTouch;
        this.dragDownTimeMs = now;
        this.dragOrigin = { x, y };
        this.dragCurrent = { x, y };
        this.dragRecentSamples = [{ x, y, t: now }];
        this.dragMaxDist = 0;
        this.dragOutsideDeadzone = false;
        this.dragLastPull01 = 0;
    }

    private updateDragPointer(x: number, y: number, allowInstantFlick: boolean): void {
        const now = this.nowMs();
        this.dragCurrent = { x, y };
        const pullX = this.dragOrigin.x - x;
        const pullY = this.dragOrigin.y - y;
        const dist = Math.hypot(pullX, pullY);
        if (dist > this.dragMaxDist) this.dragMaxDist = dist;

        // Track recent pointer motion samples (~95ms window) for instant velocity-triggered flick detection
        this.dragRecentSamples.push({ x, y, t: now });
        while (this.dragRecentSamples.length > 2 && now - this.dragRecentSamples[0].t > 100) {
            this.dragRecentSamples.shift();
        }

        // Instant mid-swipe flick-to-roll on touch: 0ms latency & immune to canvas-edge pointercancel!
        if (allowInstantFlick && this.dragIsTouch) {
            const elapsedMs = Math.max(1, now - this.dragDownTimeMs);
            if (
                elapsedMs <= GameConfig.v3.player.rollFlickInstantMaxMs &&
                dist >= GameConfig.v3.player.rollFlickInstantDistPx
            ) {
                const avgSpeed = dist / elapsedMs;
                const refSample = this.dragRecentSamples[0];
                const segDt = Math.max(1, now - refSample.t);
                const segDist = Math.hypot(x - refSample.x, y - refSample.y);
                const recentSpeed = segDt >= 8 ? segDist / segDt : avgSpeed;
                const peakSpeed = Math.max(avgSpeed, recentSpeed);

                if (peakSpeed >= GameConfig.v3.player.rollFlickInstantSpeedPxPerMs) {
                    const swipeDx = x - this.dragOrigin.x;
                    const swipeDy = y - this.dragOrigin.y;
                    this.queuedDash = true;
                    this.queuedRollDir = { x: swipeDx / dist, y: swipeDy / dist };
                    this.queuedRollUseCursor = false;
                    this.queuedDragRelease = null;
                    this.queuedDragCancel = true;
                    this.consumedDragPointerId = this.dragPointerId;
                    this.dragPointerId = null;
                    this.dragOutsideDeadzone = false;
                    this.dragLastPull01 = 0;
                    return;
                }
            }
        }

        const deadzone = this.dragIsTouch
            ? GameConfig.v3.player.tapMaxDistTouchPx
            : GameConfig.v3.bow.dragDeadzonePx;
        const fullPull = GameConfig.v3.bow.dragFullPullPx;

        if (dist >= deadzone) {
            this.dragOutsideDeadzone = true;
            this.dragLastAim = { x: pullX / dist, y: pullY / dist };
            this.dragLastPull01 = Math.max(0, Math.min(1, (dist - deadzone) / Math.max(1, fullPull - deadzone)));
        } else {
            if (this.dragOutsideDeadzone) {
                this.queuedDragCancel = true;
            }
            this.dragOutsideDeadzone = false;
            this.dragLastPull01 = 0;
        }
    }

    private endDragPointer(x: number, y: number, isCancel: boolean = false): void {
        // Preserve last known dragCurrent when iOS Safari cancels a swipe at the canvas edge with (0, 0)
        const preserveLastPos =
            isCancel || (x === 0 && y === 0 && this.dragMaxDist >= GameConfig.v3.player.rollFlickMinDistPx);
        const endX = preserveLastPos ? this.dragCurrent.x : x;
        const endY = preserveLastPos ? this.dragCurrent.y : y;

        if (!preserveLastPos) {
            this.updateDragPointer(endX, endY, false);
        }
        const elapsedMs = Math.max(0, this.nowMs() - this.dragDownTimeMs);
        const swipeDx = endX - this.dragOrigin.x;
        const swipeDy = endY - this.dragOrigin.y;

        if (this.dragIsTouch) {
            // Mobile right-side: fast flick triggers independent-direction Roll; short tap triggers Use; held drag shoots Bow!
            const gesture = classifyRightDragGesture(
                elapsedMs,
                this.dragMaxDist,
                swipeDx,
                swipeDy,
                this.dragOutsideDeadzone,
                true
            );

            if (gesture.kind === 'roll_flick') {
                this.queuedDragCancel = true;
                this.queuedDash = true;
                this.queuedRollDir = { x: gesture.dirX, y: gesture.dirY };
                this.queuedRollUseCursor = false;
            } else if (gesture.kind === 'bow_release' && !isCancel) {
                this.queuedDragRelease = {
                    aimX: this.dragLastAim.x,
                    aimY: this.dragLastAim.y,
                    pull01: this.dragLastPull01
                };
            } else if (gesture.kind === 'tap' && !isCancel) {
                this.queuedWorldClick = { x: endX, y: endY };
            } else {
                this.queuedDragCancel = true;
            }
        } else {
            // Desktop LMB: Slingshot Bow release or short Click-to-Use
            if (this.dragOutsideDeadzone && !isCancel) {
                this.queuedDragRelease = {
                    aimX: this.dragLastAim.x,
                    aimY: this.dragLastAim.y,
                    pull01: this.dragLastPull01
                };
            } else if (!isCancel && this.dragMaxDist < GameConfig.v3.bow.dragDeadzonePx) {
                this.queuedWorldClick = { x: endX, y: endY };
            } else {
                this.queuedDragCancel = true;
            }
        }

        this.dragPointerId = null;
        this.dragOutsideDeadzone = false;
        this.dragLastPull01 = 0;
        this.dragRecentSamples = [];
    }

    public poll(playerWorldPos: { x: number; y: number }): V3InputFrame {
        let moveX = 0;
        let moveY = 0;
        let aimX = 0;
        let aimY = 0;
        let hasAimInput = false;

        let cycleArrowDelta: -1 | 0 | 1 = this.queuedCycleArrow;
        const selectArrowIndex: 0 | 1 | 2 | null = this.queuedSelectArrow;
        let dashPressed = this.queuedDash;
        let rollDir = this.queuedRollDir;
        const rollUseCursor = this.queuedRollUseCursor;
        let healPressed = this.queuedHeal;
        let interactPressed = this.queuedInteract;
        let pausePressed = this.queuedPause;
        const worldClickScreenPos = this.queuedWorldClick;
        const dragRelease = this.queuedDragRelease;
        const bowCancelled = this.queuedDragCancel;

        this.queuedCycleArrow = 0;
        this.queuedSelectArrow = null;
        this.queuedDash = false;
        this.queuedRollDir = null;
        this.queuedRollUseCursor = false;
        this.queuedHeal = false;
        this.queuedInteract = false;
        this.queuedPause = false;
        this.queuedWorldClick = null;
        this.queuedDragRelease = null;
        this.queuedDragCancel = false;

        // 1. Keyboard movement & F bow hold
        const leftDown = Boolean(this.keys?.left?.isDown || this.cursors?.left?.isDown);
        const rightDown = Boolean(this.keys?.right?.isDown || this.cursors?.right?.isDown);
        const upDown = Boolean(this.keys?.up?.isDown || this.cursors?.up?.isDown);
        const downDown = Boolean(this.keys?.down?.isDown || this.cursors?.down?.isDown);

        if (leftDown) moveX -= 1;
        if (rightDown) moveX += 1;
        if (upDown) moveY -= 1;
        if (downDown) moveY += 1;

        if (moveX !== 0 && moveY !== 0) {
            const inv = 1 / Math.SQRT2;
            moveX *= inv;
            moveY *= inv;
        }

        const keyBowHeld = Boolean(this.keys?.bow?.isDown);

        // 2. Desktop hover position & cursor vector (for independent 360° cursor roll & F aim)
        let hoverScreenPos: { x: number; y: number } | null = null;
        let cursorDir: { x: number; y: number } | null = null;
        const ptr = this.scene?.input?.activePointer;
        const ptrIsTouch = Boolean((ptr as any)?.wasTouch || (ptr as any)?.pointerType === 'touch');

        if (ptr && !ptrIsTouch && !this.touchEnabled) {
            hoverScreenPos = { x: ptr.x, y: ptr.y };
            const cam = this.scene?.cameras?.main;
            if (cam && typeof cam.getWorldPoint === 'function') {
                const wp = cam.getWorldPoint(ptr.x, ptr.y);
                const dx = wp.x - playerWorldPos.x;
                const dy = wp.y - playerWorldPos.y;
                const len = Math.hypot(dx, dy);
                if (len > 4) {
                    cursorDir = { x: dx / len, y: dy / len };
                    aimX = cursorDir.x;
                    aimY = cursorDir.y;
                    hasAimInput = true;
                }
            }
        }

        // Resolve independent cursor roll vector for Desktop RMB / Space!
        if (dashPressed && !rollDir && rollUseCursor && cursorDir) {
            rollDir = cursorDir;
        }

        // 3. Gamepad polling with rising-edge latches
        let padBowHeld = false;
        const pads = this.scene?.input?.gamepad?.gamepads ?? [];
        if (pads.length > 0 && pads[0]) {
            const pad = pads[0];
            if (Math.hypot(pad.leftStick.x, pad.leftStick.y) > 0.15) {
                moveX = pad.leftStick.x;
                moveY = pad.leftStick.y;
            }
            const rsLen = Math.hypot(pad.rightStick.x, pad.rightStick.y);
            if (rsLen > 0.18) {
                aimX = pad.rightStick.x / rsLen;
                aimY = pad.rightStick.y / rsLen;
                hasAimInput = true;
            }

            const pCycle = Boolean(pad.buttons[3]?.pressed || pad.buttons[4]?.pressed);
            const pDash = Boolean(pad.buttons[5]?.pressed || pad.buttons[1]?.pressed);
            const pHeal = Boolean(pad.buttons[2]?.pressed);
            const pInteract = Boolean(pad.buttons[0]?.pressed);
            const pPause = Boolean(pad.buttons[9]?.pressed);
            padBowHeld = Boolean(pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.25);

            if (pCycle && !this.padPrev.cycleArrow && cycleArrowDelta === 0) cycleArrowDelta = 1;
            if (pDash && !this.padPrev.dash) {
                dashPressed = true;
                if (rsLen > 0.18) {
                    rollDir = { x: pad.rightStick.x / rsLen, y: pad.rightStick.y / rsLen };
                }
            }
            if (pHeal && !this.padPrev.heal) healPressed = true;
            if (pInteract && !this.padPrev.interact) interactPressed = true;
            if (pPause && !this.padPrev.pause) pausePressed = true;

            this.padPrev = { cycleArrow: pCycle, dash: pDash, heal: pHeal, interact: pInteract, pause: pPause };
        }

        // 4. Touch floating left move stick
        if (this.touchEnabled && this.leftPointerId !== null) {
            const dx = this.moveCurrent.x - this.moveOrigin.x;
            const dy = this.moveCurrent.y - this.moveOrigin.y;
            const len = Math.hypot(dx, dy);
            const metrics = getTouchLayoutMetrics(this.isCompactPortrait());
            if (len > metrics.moveDeadzone) {
                const mag = Math.min(1, len / metrics.stickMaxRadius);
                moveX = (dx / len) * mag;
                moveY = (dy / len) * mag;
            }
        }

        // 5. Reconcile Slingshot Drag Bow vs Keyboard/Gamepad Bow (suppress bow preview on mobile during quick flick window!)
        const nonDragBowHeld = keyBowHeld || padBowHeld;
        const nonDragBowReleased = this.wasNonDragBowHeld && !nonDragBowHeld;
        this.wasNonDragBowHeld = nonDragBowHeld;

        const touchHoldElapsed = this.dragIsTouch ? Math.max(0, this.nowMs() - this.dragDownTimeMs) : 999;
        const dragBowActive =
            this.dragPointerId !== null &&
            this.dragOutsideDeadzone &&
            (!this.dragIsTouch || touchHoldElapsed >= GameConfig.v3.player.touchBowHoldDelayMs);

        let bowHeld = !dashPressed && (nonDragBowHeld || dragBowActive);
        let bowReleased = !dashPressed && (nonDragBowReleased || dragRelease !== null);
        let bowPull01 = 0;

        if (dragBowActive && !dashPressed) {
            aimX = this.dragLastAim.x;
            aimY = this.dragLastAim.y;
            hasAimInput = true;
            bowPull01 = this.dragLastPull01;
            bowReleased = false;
        } else if (dragRelease && !dashPressed) {
            aimX = dragRelease.aimX;
            aimY = dragRelease.aimY;
            hasAimInput = true;
            bowPull01 = dragRelease.pull01;
            bowHeld = false;
            bowReleased = true;
        }

        if (!hasAimInput) {
            const moveLen = Math.hypot(moveX, moveY);
            if (moveLen > 0.1) {
                aimX = moveX / moveLen;
                aimY = moveY / moveLen;
            } else {
                aimX = this.lastAimX;
                aimY = this.lastAimY;
            }
        }

        if (Math.hypot(aimX, aimY) > 0.1) {
            this.lastAimX = aimX;
            this.lastAimY = aimY;
        }

        const dragState: SlingshotDragState = {
            active: dragBowActive && !dashPressed,
            originScreenX: this.dragOrigin.x,
            originScreenY: this.dragOrigin.y,
            curScreenX: this.dragCurrent.x,
            curScreenY: this.dragCurrent.y,
            pull01: dragBowActive && !dashPressed ? this.dragLastPull01 : 0,
            aimX: this.dragLastAim.x,
            aimY: this.dragLastAim.y
        };

        return {
            moveX,
            moveY,
            aimX,
            aimY,
            hasAimInput,
            bowHeld,
            bowReleased,
            bowCancelled: bowCancelled || (dashPressed && dragBowActive),
            bowPull01,
            dragState,
            rollDir,
            worldClickScreenPos,
            hoverScreenPos,
            cycleArrowDelta,
            selectArrowIndex,
            dashPressed,
            healPressed,
            interactPressed,
            pausePressed
        };
    }

    public getTouchOverlaySnapshot(): V3TouchOverlaySnapshot {
        const compactPortrait = this.isCompactPortrait();
        const metrics = getTouchLayoutMetrics(compactPortrait);
        const touchHoldElapsed = this.dragIsTouch ? Math.max(0, this.nowMs() - this.dragDownTimeMs) : 999;
        const dragBowVisiblyActive =
            this.dragPointerId !== null &&
            this.dragOutsideDeadzone &&
            (!this.dragIsTouch || touchHoldElapsed >= GameConfig.v3.player.touchBowHoldDelayMs);
        return {
            enabled: this.touchEnabled,
            compactPortrait,
            stickMaxRadius: metrics.stickMaxRadius,
            leftStick: {
                active: this.leftPointerId !== null && this.leftMaxDist >= metrics.moveDeadzone,
                originX: this.moveOrigin.x,
                originY: this.moveOrigin.y,
                currentX: this.moveCurrent.x,
                currentY: this.moveCurrent.y
            },
            dragBow: {
                active: dragBowVisiblyActive,
                originScreenX: this.dragOrigin.x,
                originScreenY: this.dragOrigin.y,
                curScreenX: this.dragCurrent.x,
                curScreenY: this.dragCurrent.y,
                pull01: dragBowVisiblyActive ? this.dragLastPull01 : 0,
                aimX: this.dragLastAim.x,
                aimY: this.dragLastAim.y
            },
            buttons: []
        };
    }

    public isTouchEnabled(): boolean {
        return this.touchEnabled;
    }

    public flushActionLatches(): void {
        this.queuedCycleArrow = 0;
        this.queuedSelectArrow = null;
        this.queuedDash = false;
        this.queuedRollDir = null;
        this.queuedRollUseCursor = false;
        this.queuedHeal = false;
        this.queuedInteract = false;
        this.queuedPause = false;
        this.queuedWorldClick = null;
        this.queuedDragRelease = null;
        this.queuedDragCancel = false;
        this.wasNonDragBowHeld = false;
        this.leftPointerId = null;
        this.leftMaxDist = 0;
        this.dragPointerId = null;
        this.consumedDragPointerId = null;
        this.dragRecentSamples = [];
        this.dragOutsideDeadzone = false;
        this.dragLastPull01 = 0;
        this.padPrev = {
            cycleArrow: false,
            dash: false,
            heal: false,
            interact: false,
            pause: false
        };
    }

    public destroy(): void {
        const kb = this.scene?.input?.keyboard;
        if (kb && typeof kb.off === 'function') {
            for (const { event, fn } of this.keyHandlers) {
                kb.off(event, fn);
            }
        }
        this.keyHandlers = [];

        const input = this.scene?.input;
        if (input && typeof input.off === 'function') {
            if (this.pointerDownHandler) input.off('pointerdown', this.pointerDownHandler);
            if (this.pointerMoveHandler) input.off('pointermove', this.pointerMoveHandler);
            if (this.pointerUpHandler) {
                input.off('pointerup', this.pointerUpHandler);
                input.off('pointerupoutside', this.pointerUpHandler);
            }
            if (this.pointerCancelHandler) {
                input.off('pointercancel', this.pointerCancelHandler);
            }
            if (this.wheelHandler) input.off('wheel', this.wheelHandler);
        }
    }
}
