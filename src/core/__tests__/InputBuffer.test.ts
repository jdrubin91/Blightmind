import { describe, it, expect } from 'vitest';
import { InputBuffer } from '../InputBuffer';
import { GameConfig } from '../../config/GameConfig';

describe('InputBuffer (V3-M1)', () => {
    it('queues and consumes buffered actions within the 120ms TTL window', () => {
        const buf = new InputBuffer(GameConfig.v3.player.inputBufferMs);
        buf.queue('melee', 1000);

        expect(buf.peek('melee', 1050)).toBe(true);
        expect(buf.peek('melee', 1120)).toBe(true);
        expect(buf.consume('melee', 1120)).toBe(true);
        // Consumed once -> empty on second attempt
        expect(buf.consume('melee', 1120)).toBe(false);
    });

    it('expires buffered actions strictly after TTL elapses', () => {
        const buf = new InputBuffer(120);
        buf.queue('dash', 500);

        expect(buf.peek('dash', 621)).toBe(false);
        expect(buf.consume('dash', 625)).toBe(false);
        expect(buf.size(625)).toBe(0);
    });

    it('supports priority consumption via consumeAny and extends expiry on re-queue', () => {
        const buf = new InputBuffer(120);
        buf.queue('melee', 1000);
        buf.queue('dash', 1020);

        // Dash takes priority over melee
        expect(buf.consumeAny(['dash', 'melee'], 1060)).toBe('dash');
        // Melee remains available and can be refreshed
        buf.queue('melee', 1100);
        expect(buf.peek('melee', 1200)).toBe(true);
        expect(buf.consumeAny(['dash', 'melee'], 1200)).toBe('melee');
        expect(buf.consumeAny(['dash', 'melee'], 1200)).toBeNull();
    });

    it('clears and prunes stale entries cleanly', () => {
        const buf = new InputBuffer(120);
        buf.queue('heal', 100);
        buf.queue('sparkySkill', 200);

        buf.prune(250);
        expect(buf.size()).toBe(1);
        expect(buf.peek('heal', 250)).toBe(false);
        expect(buf.peek('sparkySkill', 250)).toBe(true);

        buf.clear();
        expect(buf.size()).toBe(0);
    });
});
