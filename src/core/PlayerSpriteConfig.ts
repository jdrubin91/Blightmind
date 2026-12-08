export const PLAYER_SPRITE_BASE =
    'assets/sprites/A_child_with_a_flowing_scarf_and_tattered_clothing/A_child_with_a_flowing_scarf_and_tattered_clothing';

export const PLAYER_DIRECTIONS = [
    'south',
    'south-east',
    'east',
    'north-east',
    'north',
    'north-west',
    'west',
    'south-west'
] as const;

export type PlayerDirection = typeof PLAYER_DIRECTIONS[number];

export const PLAYER_IDLE_FRAME_COUNT = 4;
export const PLAYER_WALK_FRAME_COUNT = 6;
export const PLAYER_DODGE_FRAME_COUNT = 6;
export const PLAYER_HURT_FRAME_COUNT = 2;
export const PLAYER_STUMBLE_FRAME_COUNT = 4;
export const PLAYER_DEATH_FRAME_COUNT = 6;

export function playerFrameKey(
    animation: 'idle' | 'walk' | 'dodge' | 'hurt' | 'stumble' | 'death',
    direction: PlayerDirection,
    frame: number
) {
    return `player_${animation}_${direction}_${frame}`;
}

export function playerFramePath(
    animation: 'idle' | 'walk',
    direction: PlayerDirection,
    frame: number
) {
    const folder = animation === 'idle' ? 'Breathing_Idle-8b031b82' : 'Walk-acb557f6';
    return `${PLAYER_SPRITE_BASE}/animations/${folder}/${direction}/frame_${frame.toString().padStart(3, '0')}.png`;
}
