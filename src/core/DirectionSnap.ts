/**
 * DirectionSnap — 8-Direction Snap Renderer Utility
 *
 * Pure math functions for snapping an arbitrary angle to one of 8 cardinal/
 * inter-cardinal directions. Used by Player to select the correct sprite
 * frame row for both legs (velocity direction) and torso (aim direction).
 *
 * Direction indices:
 *   0=N  1=NE  2=E  3=SE  4=S  5=SW  6=W  7=NW
 *
 * The sprite sheet only needs 5 hand-drawn directions (N, NE, E, SE, S).
 * SW/W/NW are rendered by mirroring NE/E/SE via setFlipX(true).
 */

/** Number of snap directions. */
export const DIRECTION_COUNT = 8;

/**
 * Snaps an arbitrary angle (radians) to one of 8 direction indices.
 *
 * Input: radians where 0 = East (standard atan2 convention).
 * Output: 0..7 mapped to N/NE/E/SE/S/SW/W/NW.
 *
 * We remap from atan2 (0=East, counter-clockwise-positive on screen
 * where Y is down → clockwise-positive) to our direction system (0=N).
 */
export function snapAngle(radians: number): number {
    // Convert from atan2 convention (0=East, CW on screen) to 0=North
    // atan2 on screen: right=0, down=PI/2, left=±PI, up=-PI/2
    // We want: up=0, right=2, down=4, left=6
    // Shift: dirAngle = atan2 + PI/2, then map to 0..7
    const shifted = radians + Math.PI / 2;
    // Normalize to [0, 2PI)
    const normalized = ((shifted % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    // Each sector is PI/4 wide. Round to nearest.
    const index = Math.round(normalized / (Math.PI / 4)) % DIRECTION_COUNT;
    return index;
}

/**
 * Returns the atlas frame offset for a given snap direction index.
 *
 * The atlas stores `framesPerDir` sequential frames for each of 5 drawn
 * directions (N=0, NE=1, E=2, SE=3, S=4). Mirrored directions (SW=5,
 * W=6, NW=7) map to their source direction's frames.
 */
export function getFrameOffset(dirIndex: number, framesPerDir: number): number {
    const source = getMirrorSource(dirIndex);
    return source * framesPerDir;
}

/**
 * Returns true if the direction index should use setFlipX(true).
 *
 * Directions 5 (SW), 6 (W), and 7 (NW) are mirrors of 3 (SE), 2 (E),
 * and 1 (NE) respectively.
 */
export function shouldMirror(dirIndex: number): boolean {
    return dirIndex >= 5;
}

/**
 * Maps a direction index to its source direction index (for mirrored dirs).
 * Non-mirrored directions return themselves.
 *
 *   5 (SW) → 3 (SE)
 *   6 (W)  → 2 (E)
 *   7 (NW) → 1 (NE)
 */
function getMirrorSource(dirIndex: number): number {
    if (dirIndex === 5) return 3; // SW → SE
    if (dirIndex === 6) return 2; // W  → E
    if (dirIndex === 7) return 1; // NW → NE
    return dirIndex;
}

/**
 * Direction index to human-readable name, for debug logging.
 */
export const DIRECTION_NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export const SNAP_DIRECTION_KEYS = [
    'north',
    'north-east',
    'east',
    'south-east',
    'south',
    'south-west',
    'west',
    'north-west'
] as const;

export function snapDirectionName(radians: number): typeof SNAP_DIRECTION_KEYS[number] {
    return SNAP_DIRECTION_KEYS[snapAngle(radians)];
}
