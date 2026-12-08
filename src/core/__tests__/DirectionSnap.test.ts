import { describe, it, expect } from 'vitest';
import { snapAngle, shouldMirror, getFrameOffset, DIRECTION_COUNT } from '../DirectionSnap';

describe('DirectionSnap', () => {
    describe('snapAngle', () => {
        // atan2 convention on screen: right=0, down=PI/2, left=±PI, up=-PI/2
        // Our mapping: 0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW

        it('snaps due east (atan2=0) to direction 2 (E)', () => {
            expect(snapAngle(0)).toBe(2);
        });

        it('snaps due south (atan2=PI/2) to direction 4 (S)', () => {
            expect(snapAngle(Math.PI / 2)).toBe(4);
        });

        it('snaps due west (atan2=PI) to direction 6 (W)', () => {
            expect(snapAngle(Math.PI)).toBe(6);
        });

        it('snaps due north (atan2=-PI/2) to direction 0 (N)', () => {
            expect(snapAngle(-Math.PI / 2)).toBe(0);
        });

        it('snaps NE (atan2=-PI/4) to direction 1 (NE)', () => {
            expect(snapAngle(-Math.PI / 4)).toBe(1);
        });

        it('snaps SE (atan2=PI/4) to direction 3 (SE)', () => {
            expect(snapAngle(Math.PI / 4)).toBe(3);
        });

        it('snaps SW (atan2=3*PI/4) to direction 5 (SW)', () => {
            expect(snapAngle(3 * Math.PI / 4)).toBe(5);
        });

        it('snaps NW (atan2=-3*PI/4) to direction 7 (NW)', () => {
            expect(snapAngle(-3 * Math.PI / 4)).toBe(7);
        });

        it('always returns a value in [0, DIRECTION_COUNT)', () => {
            for (let a = -Math.PI; a <= Math.PI; a += 0.1) {
                const d = snapAngle(a);
                expect(d).toBeGreaterThanOrEqual(0);
                expect(d).toBeLessThan(DIRECTION_COUNT);
            }
        });
    });

    describe('shouldMirror', () => {
        it('returns false for drawn directions (0-4)', () => {
            expect(shouldMirror(0)).toBe(false); // N
            expect(shouldMirror(1)).toBe(false); // NE
            expect(shouldMirror(2)).toBe(false); // E
            expect(shouldMirror(3)).toBe(false); // SE
            expect(shouldMirror(4)).toBe(false); // S
        });

        it('returns true for mirrored directions (5-7)', () => {
            expect(shouldMirror(5)).toBe(true); // SW
            expect(shouldMirror(6)).toBe(true); // W
            expect(shouldMirror(7)).toBe(true); // NW
        });
    });

    describe('getFrameOffset', () => {
        const framesPerDir = 6;

        it('maps N (0) to frame offset 0', () => {
            expect(getFrameOffset(0, framesPerDir)).toBe(0);
        });

        it('maps E (2) to frame offset 12', () => {
            expect(getFrameOffset(2, framesPerDir)).toBe(12);
        });

        it('maps SW (5) to same offset as SE (3)', () => {
            expect(getFrameOffset(5, framesPerDir)).toBe(getFrameOffset(3, framesPerDir));
        });

        it('maps W (6) to same offset as E (2)', () => {
            expect(getFrameOffset(6, framesPerDir)).toBe(getFrameOffset(2, framesPerDir));
        });

        it('maps NW (7) to same offset as NE (1)', () => {
            expect(getFrameOffset(7, framesPerDir)).toBe(getFrameOffset(1, framesPerDir));
        });
    });
});
