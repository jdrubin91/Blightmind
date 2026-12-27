import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { sampleWind, WindSample } from './WindField';

export interface ClothNode {
    x: number;
    y: number;
    prevX: number;
    prevY: number;
}

export interface ScarfStepParams {
    anchorX: number;
    anchorY: number;
    playerVx: number;
    playerVy: number;
    facingX: number;
    facingY: number;
    bowCharge01: number;
    isDashing: boolean;
    rollProgress01?: number;
    timeMs: number;
    deltaMs: number;
}

/**
 * ScarfCloth — 14-Node Verlet Wind-Cloth Simulation + 4-Pass 16-Bit Pixel Shaded Ribbon
 *
 * Features:
 * - Collar-exact anchor with stride bob
 * - Shared WindField gusts + perpendicular harmonic cloth flutter wave (flows vividly even at idle!)
 * - Velocity drag S-curves, bow-draw heroic lift, and taut horizontal dash snap
 * - Tapered ribbon (5.5px -> 3px) splitting into a forked 2-strand swallowtail fluttering tip
 * - 4-pass crisp pixel shading: #120c18 outline, #7a1f24 underside fold, #c4343a crimson body, #ff5a4f windward rim
 */
export class ScarfCloth {
    public readonly nodes: ClothNode[] = [];
    private readonly nodeCount: number;
    private readonly segLen: number;
    private readonly forkNodes: ClothNode[] = [];
    private lastWind: WindSample = { vx: 36, vy: 11, gust01: 0 };

    constructor(
        startX: number,
        startY: number,
        nodeCount: number = GameConfig.v3.scarf.nodeCount,
        segLen: number = GameConfig.v3.scarf.segmentLengthPx
    ) {
        this.nodeCount = Math.max(6, nodeCount);
        this.segLen = Math.max(1.5, segLen);

        for (let i = 0; i < this.nodeCount; i++) {
            const nx = startX + i * this.segLen;
            const ny = startY + i * 0.4;
            this.nodes.push({ x: nx, y: ny, prevX: nx, prevY: ny });
        }

        // Secondary 3-node forked swallowtail strand branching off node[nodeCount - 4]
        const branchBase = this.nodes[this.nodeCount - 4];
        for (let j = 0; j < 3; j++) {
            const fx = branchBase.x + (j + 1) * this.segLen;
            const fy = branchBase.y + (j + 1) * 1.4;
            this.forkNodes.push({ x: fx, y: fy, prevX: fx, prevY: fy });
        }
    }

    public reset(x: number, y: number): void {
        for (let i = 0; i < this.nodeCount; i++) {
            const nx = x + i * this.segLen;
            const ny = y + i * 0.4;
            this.nodes[i].x = nx;
            this.nodes[i].y = ny;
            this.nodes[i].prevX = nx;
            this.nodes[i].prevY = ny;
        }
        const base = this.nodes[this.nodeCount - 4];
        for (let j = 0; j < this.forkNodes.length; j++) {
            const fx = base.x + (j + 1) * this.segLen;
            const fy = base.y + (j + 1) * 1.4;
            this.forkNodes[j].x = fx;
            this.forkNodes[j].y = fy;
            this.forkNodes[j].prevX = fx;
            this.forkNodes[j].prevY = fy;
        }
    }

    public getLastWind(): WindSample {
        return this.lastWind;
    }

    public step(params: ScarfStepParams): void {
        const dt = Math.min(0.04, Math.max(0.001, params.deltaMs / 1000));
        const dt2 = dt * dt;
        const tSec = params.timeMs / 1000;

        const wind = sampleWind(params.timeMs, params.anchorX, params.anchorY);
        this.lastWind = wind;

        // Lock node 0 strictly to the Weaver's collar
        const root = this.nodes[0];
        root.x = params.anchorX;
        root.y = params.anchorY;
        root.prevX = params.anchorX;
        root.prevY = params.anchorY;

        const speed = Math.hypot(params.playerVx, params.playerVy);
        const windMag = Math.max(1, Math.hypot(wind.vx, wind.vy));
        const windPerpX = -wind.vy / windMag;
        const windPerpY = wind.vx / windMag;

        // Strong cloth responsiveness during runs/dashes, silky wave flutter at idle
        const damping = params.isDashing ? 0.78 : 0.86;
        const effectiveSegLen = params.isDashing ? this.segLen * 1.2 : this.segLen;

        for (let i = 1; i < this.nodeCount; i++) {
            const node = this.nodes[i];
            const ratio = i / (this.nodeCount - 1); // 0..1 from collar to fluttering tip

            const velX = (node.x - node.prevX) * damping;
            const velY = (node.y - node.prevY) * damping;
            node.prevX = node.x;
            node.prevY = node.y;

            // Wind push strengthens smoothly toward free tail tip + gust surge
            const windGain = (2.8 + 4.4 * ratio) * (1 + wind.gust01 * 0.85);
            let ax = wind.vx * windGain;
            let ay = wind.vy * windGain;

            // Perpendicular traveling cloth wave ripple (vivid flowing motion even when standing still!)
            const rippleFreq = 7.8 + wind.gust01 * 5.2 + Math.min(4, speed * 0.02);
            const rippleAmp = (68 + 115 * ratio + 90 * wind.gust01) * (params.isDashing ? 0.45 : 1.0);
            const wave = Math.sin(tSec * rippleFreq - i * 0.62) + 0.35 * Math.sin(tSec * rippleFreq * 1.7 - i * 1.05);
            ax += windPerpX * wave * rippleAmp;
            ay += windPerpY * wave * rippleAmp;

            // Player velocity air drag (creates expressive S-curves on turns & taut roll trail!)
            const dragScale = params.isDashing ? 5.2 : 2.3;
            ax -= params.playerVx * dragScale * (0.45 + 0.55 * ratio);
            ay -= params.playerVy * dragScale * (0.45 + 0.55 * ratio);

            // Sweeping transverse somersault whip arc during acrobatic dodge-roll!
            if (params.isDashing) {
                const rp = params.rollProgress01 ?? 0.5;
                const pSpeed = Math.max(1, speed);
                const perpRollX = -params.playerVy / pSpeed;
                const perpRollY = params.playerVx / pSpeed;
                const whipArc = Math.sin(rp * Math.PI * 1.35) * (240 + 260 * ratio);
                ax += perpRollX * whipArc;
                ay += perpRollY * whipArc - Math.sin(rp * Math.PI) * 140 * ratio;
            }

            // Heroic upward-back flare during bow draw!
            if (params.bowCharge01 > 0.05) {
                const lift = params.bowCharge01 * (95 + 110 * ratio);
                ax -= params.facingX * lift * 0.85;
                ay -= params.facingY * lift * 0.4 + lift * 0.65;
            }

            // Gentle gravity droop when air is calm
            ay += 32 * (1 - wind.gust01 * 0.6) * (1 - params.bowCharge01 * 0.7);

            const nextX = node.x + velX + ax * dt2;
            const nextY = node.y + velY + ay * dt2;

            // Clamp against numerical explosion
            node.x = Number.isFinite(nextX) ? nextX : params.anchorX + i * this.segLen;
            node.y = Number.isFinite(nextY) ? nextY : params.anchorY;
        }

        // Integrate forked swallowtail lower strand branching off node[nodeCount - 4]
        const branchIdx = this.nodeCount - 4;
        for (let j = 0; j < this.forkNodes.length; j++) {
            const fn = this.forkNodes[j];
            const velX = (fn.x - fn.prevX) * 0.85;
            const velY = (fn.y - fn.prevY) * 0.85;
            fn.prevX = fn.x;
            fn.prevY = fn.y;

            const phaseWave = Math.sin(tSec * (8.4 + wind.gust01 * 5) - (branchIdx + j + 1) * 0.72 + 1.35);
            const ax = wind.vx * 6.5 - params.playerVx * 2.4 + windPerpX * phaseWave * 145;
            const ay = wind.vy * 6.5 - params.playerVy * 2.4 + windPerpY * phaseWave * 145 + 48;

            const nx = fn.x + velX + ax * dt2;
            const ny = fn.y + velY + ay * dt2;
            fn.x = Number.isFinite(nx) ? nx : this.nodes[branchIdx].x + (j + 1) * this.segLen;
            fn.y = Number.isFinite(ny) ? ny : this.nodes[branchIdx].y + (j + 1) * 1.5;
        }

        // Distance constraint relaxation (4 iterations -> crisp, non-stretchy woven cloth!)
        const iters = GameConfig.v3.scarf.constraintIterations;
        for (let iter = 0; iter < iters; iter++) {
            this.nodes[0].x = params.anchorX;
            this.nodes[0].y = params.anchorY;

            for (let i = 1; i < this.nodeCount; i++) {
                const a = this.nodes[i - 1];
                const b = this.nodes[i];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.hypot(dx, dy) || 0.0001;
                const diff = (dist - effectiveSegLen) / dist;
                if (i === 1) {
                    b.x -= dx * diff;
                    b.y -= dy * diff;
                } else {
                    a.x += dx * diff * 0.35;
                    a.y += dy * diff * 0.35;
                    b.x -= dx * diff * 0.65;
                    b.y -= dy * diff * 0.65;
                }
            }

            // Relax forked swallowtail strand from branch anchor
            let prev = this.nodes[branchIdx];
            for (let j = 0; j < this.forkNodes.length; j++) {
                const cur = this.forkNodes[j];
                const dx = cur.x - prev.x;
                const dy = cur.y - prev.y;
                const dist = Math.hypot(dx, dy) || 0.0001;
                const diff = (dist - effectiveSegLen * 0.96) / dist;
                cur.x -= dx * diff;
                cur.y -= dy * diff;
                prev = cur;
            }
        }
    }

    /**
     * Renders the 14-node cloth ribbon + swallowtail fork in 4 crisp pixel-art shading passes:
     * 1. #120c18 dark outer outline
     * 2. #7a1f24 deep shadow fold underside
     * 3. #c4343a rich Weaver crimson main body (desaturates slightly at low HP)
     * 4. #ff5a4f bright windward rim highlight along top-left edge
     */
    public render(
        graphics: Phaser.GameObjects.Graphics,
        playerDepth: number,
        facingNorth: boolean,
        healthRatio: number,
        isDead: boolean
    ): void {
        graphics.clear();
        if (isDead) return;

        graphics.setDepth(facingNorth ? playerDepth + 0.5 : playerDepth - 0.5);

        const isLow = healthRatio <= GameConfig.ui.scarfLowThreshold;
        const outlineColor = 0x120c18;
        const shadowColor = isLow ? 0x454a54 : 0x7a1f24;
        const bodyColor = isLow ? 0x6f7582 : 0xc4343a;
        const rimColor = isLow ? 0x9aa0ad : 0xff5a4f;

        const branchIdx = this.nodeCount - 4;

        const drawSpineRibbon = (
            pts: readonly { x: number; y: number }[],
            baseWidths: readonly number[],
            color: number,
            widthBoost: number,
            offsetX: number,
            offsetY: number,
            alpha: number = 1
        ) => {
            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i];
                const b = pts[i + 1];
                const w = Math.max(1, baseWidths[i] + widthBoost);
                graphics.lineStyle(w, color, alpha);
                graphics.lineBetween(
                    Math.round(a.x + offsetX),
                    Math.round(a.y + offsetY),
                    Math.round(b.x + offsetX),
                    Math.round(b.y + offsetY)
                );
            }
        };

        // Tapered widths along main 14-node ribbon (5.5px collar -> 4.6px mid -> 2.8px -> 1.6px tip)
        const mainWidths: number[] = [];
        for (let i = 0; i < this.nodeCount; i++) {
            const t = i / (this.nodeCount - 1);
            const w = t < 0.72
                ? 5.5 - t * 2.2
                : 3.9 - ((t - 0.72) / 0.28) * 2.3;
            mainWidths.push(Math.max(1.5, w));
        }

        const forkPts = [this.nodes[branchIdx], ...this.forkNodes];
        const forkWidths = [3.2, 2.4, 1.8, 1.4];

        // Pass 1: Crisp dark pixel outline (#120c18)
        drawSpineRibbon(this.nodes, mainWidths, outlineColor, 2.2, 0, 0, 0.96);
        drawSpineRibbon(forkPts, forkWidths, outlineColor, 2.0, 0, 0, 0.94);

        // Pass 2: Deep crimson underside fold shadow (#7a1f24)
        drawSpineRibbon(this.nodes, mainWidths, shadowColor, 0.2, 0.7, 1.0, 0.98);
        drawSpineRibbon(forkPts, forkWidths, shadowColor, 0, 0.6, 0.9, 0.96);

        // Pass 3: Rich Weaver crimson cloth body (#c4343a)
        drawSpineRibbon(this.nodes, mainWidths, bodyColor, -0.4, 0, 0, 1);
        drawSpineRibbon(forkPts, forkWidths, bodyColor, -0.4, 0, 0, 0.98);

        // Pass 4: Bright windward top-left rim highlight (#ff5a4f)
        for (let i = 0; i < this.nodeCount - 2; i++) {
            const a = this.nodes[i];
            const b = this.nodes[i + 1];
            const w = Math.max(1, mainWidths[i] * 0.34);
            graphics.lineStyle(w, rimColor, 0.88);
            graphics.lineBetween(
                Math.round(a.x - 0.6),
                Math.round(a.y - 1.1),
                Math.round(b.x - 0.6),
                Math.round(b.y - 1.1)
            );
        }
    }
}
