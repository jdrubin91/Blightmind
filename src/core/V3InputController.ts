import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { isCompactPortraitViewport, isTouchCapabilityDetected, getTouchLayoutMetrics } from './TouchInput';

export interface V3InputFrame {
    moveX: number;
    moveY: number;
    aimX: number;
    aimY: number;
    hasAimInput: boolean;
    bowHeld: boolean;
    bowReleased: boolean;
    cycleArrowDelta: -1 | 0 | 1;
    selectArrowIndex: 0 | 1 | 2 | null;
    dashPressed: boolean;
    healPressed: boolean;
    interactPressed: boolean;
    pausePressed: boolean;
}

export type V3TouchButtonId = 'bow' | 'arrow' | 'dash' | 'heal' | 'interact';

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
    rightAimStick: { active: boolean; originX: number; originY: number; currentX: number; currentY: number };
    buttons: V3TouchButtonBounds[];
}

export function getV3RightArcButtons(
    width: number,
    height: number,
    compactPortrait: boolean = false
): Omit<V3TouchButtonBounds, 'active'>[] {
    if (compactPortrait) {
        const r = Math.round(GameConfig.touch.buttonRadiusPx * 1.65);
        const ax = width - 104;
        const ay = height - 122;
        return [
            { id: 'bow', label: 'BOW', x: ax, y: ay, radius: r + 10 },
            { id: 'arrow', label: 'ARROW', x: ax - 118, y: ay - 26, radius: r + 2 },
            { id: 'dash', label: 'DASH', x: ax - 94, y: ay + 74, radius: r },
            { id: 'heal', label: 'HEAL', x: ax - 16, y: ay - 122, radius: r },
            { id: 'interact', label: 'USE', x: ax - 134, y: ay - 128, radius: r - 2 }
        ];
    }

    const r = GameConfig.touch.buttonRadiusPx + 2;
    const ax = width - 80;
    const ay = height - 80;
    return [
        { id: 'bow', label: 'BOW', x: ax, y: ay, radius: r + 8 },
        { id: 'arrow', label: 'ARROW', x: ax - 74, y: ay - 18, radius: r },
        { id: 'dash', label: 'DASH', x: ax - 54, y: ay + 48, radius: r - 2 },
        { id: 'heal', label: 'HEAL', x: ax - 12, y: ay - 76, radius: r - 2 },
        { id: 'interact', label: 'USE', x: ax - 84, y: ay - 80, radius: r - 4 }
    ];
}

/**
 * V3InputController — Bow-First Desktop, Gamepad & Mobile Input Layer for PlayScene
 *
 * - Primary Right-Hand Action (LMB / F / Pad RT / Mobile BOW drag): Draw & Shoot Bow
 * - Arrow Switch (RMB / Q / 1-2-3 / Mouse Wheel / Pad Y-LB / Mobile ARROW): Cycle White-Root, Shock-Bolt, Vine-Barb
 * - Explicit player world-coords aiming (zero camera._follow private property hacks)
 * - Sub-frame rising-edge latches + flushActionLatches() for modal safety
 */
export class V3InputController {
    private readonly scene: Phaser.Scene;
    private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
    private keys: Record<string, Phaser.Input.Keyboard.Key> | null = null;

    private lastAimX = 1;
    private lastAimY = 0;

    // Keyboard & mouse sub-frame latches
    private queuedCycleArrow: -1 | 0 | 1 = 0;
    private queuedSelectArrow: 0 | 1 | 2 | null = null;
    private queuedDash = false;
    private queuedHeal = false;
    private queuedInteract = false;
    private queuedPause = false;
    private wasBowHeld = false;
    private wasMouseRightDown = false;

    // Gamepad previous-frame latches
    private padPrev = {
        cycleArrow: false,
        dash: false,
        heal: false,
        interact: false,
        pause: false
    };

    // Touch state
    private touchEnabled = false;
    private leftPointerId: number | null = null;
    private moveOrigin = { x: 0, y: 0 };
    private moveCurrent = { x: 0, y: 0 };
    private bowTouchPointerId: number | null = null;
    private bowTouchOrigin = { x: 0, y: 0 };
    private bowTouchCurrent = { x: 0, y: 0 };
    private activeTouchButtons = new Set<V3TouchButtonId>();

    private keyHandlers: Array<{ event: string; fn: (ev?: KeyboardEvent) => void }> = [];
    private pointerDownHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerMoveHandler?: (pointer: Phaser.Input.Pointer) => void;
    private pointerUpHandler?: (pointer: Phaser.Input.Pointer) => void;
    private wheelHandler?: (_p: any, _go: any, _dx: number, deltaY: number) => void;

    constructor(scene: Phaser.Scene, forceTouch?: boolean) {
        this.scene = scene;
        const w = this.getViewportWidth();
        const winW = typeof window !== 'undefined' ? window.innerWidth : w;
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

            latch('keydown-Q', () => { this.queuedCycleArrow = 1; });
            latch('keydown-ONE', () => { this.queuedSelectArrow = 0; });
            latch('keydown-TWO', () => { this.queuedSelectArrow = 1; });
            latch('keydown-THREE', () => { this.queuedSelectArrow = 2; });
            latch('keydown-SPACE', () => { this.queuedDash = true; });
            latch('keydown-SHIFT', () => { this.queuedDash = true; });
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
            const isTouch = Boolean((pointer as any).wasTouch || (pointer as any).pointerType === 'touch');
            if (isTouch && !this.touchEnabled) {
                this.touchEnabled = true;
            }

            if (this.touchEnabled && (isTouch || this.isTouchZoneHit(pointer.x, pointer.y))) {
                this.handleTouchDown(pointer);
                return;
            }

            // Desktop RMB click -> Cycle Arrow Type
            if (pointer.rightButtonDown?.() || pointer.button === 2) {
                this.queuedCycleArrow = 1;
            }
        };

        this.pointerMoveHandler = (pointer: Phaser.Input.Pointer) => {
            if (!this.touchEnabled) return;
            if (this.leftPointerId !== null && pointer.id === this.leftPointerId) {
                this.moveCurrent = { x: pointer.x, y: pointer.y };
            }
            if (this.bowTouchPointerId !== null && pointer.id === this.bowTouchPointerId) {
                this.bowTouchCurrent = { x: pointer.x, y: pointer.y };
            }
        };

        this.pointerUpHandler = (pointer: Phaser.Input.Pointer) => {
            if (this.leftPointerId !== null && pointer.id === this.leftPointerId) {
                this.leftPointerId = null;
            }
            if (this.bowTouchPointerId !== null && pointer.id === this.bowTouchPointerId) {
                this.bowTouchPointerId = null;
                this.activeTouchButtons.delete('bow');
            }
            this.activeTouchButtons.delete('arrow');
            this.activeTouchButtons.delete('dash');
            this.activeTouchButtons.delete('heal');
            this.activeTouchButtons.delete('interact');
        };

        this.wheelHandler = (_p: any, _go: any, _dx: number, deltaY: number) => {
            if (Math.abs(deltaY) < 1) return;
            this.queuedCycleArrow = deltaY > 0 ? 1 : -1;
        };

        input.on('pointerdown', this.pointerDownHandler);
        input.on('pointermove', this.pointerMoveHandler);
        input.on('pointerup', this.pointerUpHandler);
        input.on('pointerupoutside', this.pointerUpHandler);
        input.on('pointercancel', this.pointerUpHandler);
        input.on('wheel', this.wheelHandler);
    }

    private isTouchZoneHit(x: number, y: number): boolean {
        const w = this.getViewportWidth();
        const h = this.getViewportHeight();
        if (x < w * 0.45) return true;
        const buttons = getV3RightArcButtons(w, h, this.isCompactPortrait());
        for (const btn of buttons) {
            if (Math.hypot(x - btn.x, y - btn.y) <= btn.radius + 10) {
                return true;
            }
        }
        return false;
    }

    private handleTouchDown(pointer: Phaser.Input.Pointer): void {
        const w = this.getViewportWidth();
        const h = this.getViewportHeight();
        const buttons = getV3RightArcButtons(w, h, this.isCompactPortrait());

        for (const btn of buttons) {
            if (Math.hypot(pointer.x - btn.x, pointer.y - btn.y) <= btn.radius + 10) {
                this.activeTouchButtons.add(btn.id);
                if (btn.id === 'arrow') this.queuedCycleArrow = 1;
                else if (btn.id === 'dash') this.queuedDash = true;
                else if (btn.id === 'heal') this.queuedHeal = true;
                else if (btn.id === 'interact') this.queuedInteract = true;
                else if (btn.id === 'bow') {
                    this.bowTouchPointerId = pointer.id;
                    this.bowTouchOrigin = { x: btn.x, y: btn.y };
                    this.bowTouchCurrent = { x: pointer.x, y: pointer.y };
                }
                return;
            }
        }

        if (pointer.x < w * 0.5 && this.leftPointerId === null) {
            this.leftPointerId = pointer.id;
            this.moveOrigin = { x: pointer.x, y: pointer.y };
            this.moveCurrent = { x: pointer.x, y: pointer.y };
        }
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
        let healPressed = this.queuedHeal;
        let interactPressed = this.queuedInteract;
        let pausePressed = this.queuedPause;

        this.queuedCycleArrow = 0;
        this.queuedSelectArrow = null;
        this.queuedDash = false;
        this.queuedHeal = false;
        this.queuedInteract = false;
        this.queuedPause = false;

        // 1. Keyboard movement & Bow hold (F)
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

        // 2. Desktop Mouse: LMB = Bow Hold/Release, RMB = Cycle Arrow, Cursor = Explicit Aim
        let mouseBowHeld = false;
        const ptr = this.scene?.input?.activePointer;
        const ptrIsTouch = Boolean((ptr as any)?.wasTouch || (ptr as any)?.pointerType === 'touch');

        if (ptr && !ptrIsTouch && !this.touchEnabled) {
            mouseBowHeld = Boolean(ptr.leftButtonDown?.());
            const rightDownNow = Boolean(ptr.rightButtonDown?.());
            if (rightDownNow && !this.wasMouseRightDown && cycleArrowDelta === 0) {
                cycleArrowDelta = 1;
            }
            this.wasMouseRightDown = rightDownNow;

            const cam = this.scene?.cameras?.main;
            if (cam && typeof cam.getWorldPoint === 'function') {
                const wp = cam.getWorldPoint(ptr.x, ptr.y);
                const dx = wp.x - playerWorldPos.x;
                const dy = wp.y - playerWorldPos.y;
                const len = Math.hypot(dx, dy);
                if (len > 4) {
                    aimX = dx / len;
                    aimY = dy / len;
                    hasAimInput = true;
                }
            }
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

            const pCycle = Boolean(pad.buttons[3]?.pressed || pad.buttons[4]?.pressed); // Y or LB
            const pDash = Boolean(pad.buttons[5]?.pressed || pad.buttons[1]?.pressed); // RB or B
            const pHeal = Boolean(pad.buttons[2]?.pressed); // X
            const pInteract = Boolean(pad.buttons[0]?.pressed); // A
            const pPause = Boolean(pad.buttons[9]?.pressed); // Start
            padBowHeld = Boolean(pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.25); // RT

            if (pCycle && !this.padPrev.cycleArrow && cycleArrowDelta === 0) cycleArrowDelta = 1;
            if (pDash && !this.padPrev.dash) dashPressed = true;
            if (pHeal && !this.padPrev.heal) healPressed = true;
            if (pInteract && !this.padPrev.interact) interactPressed = true;
            if (pPause && !this.padPrev.pause) pausePressed = true;

            this.padPrev = { cycleArrow: pCycle, dash: pDash, heal: pHeal, interact: pInteract, pause: pPause };
        }

        // 4. Touch virtual move stick & right-hand Bow drag-aim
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

        const touchBowHeld = this.bowTouchPointerId !== null;
        if (touchBowHeld) {
            const dx = this.bowTouchCurrent.x - this.bowTouchOrigin.x;
            const dy = this.bowTouchCurrent.y - this.bowTouchOrigin.y;
            const len = Math.hypot(dx, dy);
            if (len > 10) {
                aimX = dx / len;
                aimY = dy / len;
                hasAimInput = true;
            }
        }

        // Reconcile bow hold/release edge
        const bowHeld = keyBowHeld || mouseBowHeld || padBowHeld || touchBowHeld;
        const bowReleased = this.wasBowHeld && !bowHeld;
        this.wasBowHeld = bowHeld;

        // Aim fallback: if no explicit aim vector (e.g. touch tap or keyboard-only), align with movement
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

        return {
            moveX,
            moveY,
            aimX,
            aimY,
            hasAimInput,
            bowHeld,
            bowReleased,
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
        const rawButtons = getV3RightArcButtons(this.getViewportWidth(), this.getViewportHeight(), compactPortrait);
        return {
            enabled: this.touchEnabled,
            compactPortrait,
            stickMaxRadius: metrics.stickMaxRadius,
            leftStick: {
                active: this.leftPointerId !== null,
                originX: this.moveOrigin.x,
                originY: this.moveOrigin.y,
                currentX: this.moveCurrent.x,
                currentY: this.moveCurrent.y
            },
            rightAimStick: {
                active: this.bowTouchPointerId !== null,
                originX: this.bowTouchOrigin.x,
                originY: this.bowTouchOrigin.y,
                currentX: this.bowTouchCurrent.x,
                currentY: this.bowTouchCurrent.y
            },
            buttons: rawButtons.map((b) => ({
                ...b,
                active: this.activeTouchButtons.has(b.id)
            }))
        };
    }

    public isTouchEnabled(): boolean {
        return this.touchEnabled;
    }

    /**
     * Clears all latched single-frame action queues so closing a modal (Dialogue / Pause)
     * with E or ESC never bleeds through into PlayScene on the same or next frame.
     */
    public flushActionLatches(): void {
        this.queuedCycleArrow = 0;
        this.queuedSelectArrow = null;
        this.queuedDash = false;
        this.queuedHeal = false;
        this.queuedInteract = false;
        this.queuedPause = false;
        this.wasBowHeld = false;
        this.wasMouseRightDown = false;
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
                input.off('pointercancel', this.pointerUpHandler);
            }
            if (this.wheelHandler) input.off('wheel', this.wheelHandler);
        }
    }
}
