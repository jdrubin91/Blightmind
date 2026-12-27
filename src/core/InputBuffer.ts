import { GameConfig } from '../config/GameConfig';

export type BufferedAction = 'melee' | 'dash' | 'heal' | 'sparkySkill';

/**
 * InputBuffer — 120ms Action Queue for Responsive Action-RPG Combat
 *
 * Queues player action inputs pressed slightly before a recovery/state transition
 * finishes so melee combos, dash-cancels, Mending Spools, and Sparky Arc-Pulse
 * never feel dropped or unresponsive.
 */
export class InputBuffer<T extends string = BufferedAction> {
    private readonly entries = new Map<T, number>();
    private readonly defaultTtlMs: number;

    constructor(defaultTtlMs: number = GameConfig.v3.player.inputBufferMs) {
        this.defaultTtlMs = Math.max(0, defaultTtlMs);
    }

    public queue(action: T, nowMs: number, ttlMs: number = this.defaultTtlMs): void {
        const expiresAt = nowMs + Math.max(0, ttlMs);
        const existing = this.entries.get(action);
        if (existing === undefined || expiresAt > existing) {
            this.entries.set(action, expiresAt);
        }
    }

    public peek(action: T, nowMs: number): boolean {
        const expiresAt = this.entries.get(action);
        if (expiresAt === undefined) return false;
        if (nowMs > expiresAt) {
            this.entries.delete(action);
            return false;
        }
        return true;
    }

    public consume(action: T, nowMs: number): boolean {
        if (!this.peek(action, nowMs)) return false;
        this.entries.delete(action);
        return true;
    }

    public consumeAny(actions: readonly T[], nowMs: number): T | null {
        for (const action of actions) {
            if (this.consume(action, nowMs)) {
                return action;
            }
        }
        return null;
    }

    public prune(nowMs: number): void {
        for (const [action, expiresAt] of this.entries.entries()) {
            if (nowMs > expiresAt) {
                this.entries.delete(action);
            }
        }
    }

    public clear(): void {
        this.entries.clear();
    }

    public size(nowMs?: number): number {
        if (nowMs !== undefined) {
            this.prune(nowMs);
        }
        return this.entries.size;
    }
}
