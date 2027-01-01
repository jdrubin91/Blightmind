/**
 * Events — String Constants for Game Event Emitters and Listeners
 */
export const Events = Object.freeze({
    // Player
    PLAYER_ATTACK: 'player_attack',
    PLAYER_DEATH: 'player_death',
    ARROW_FIRED: 'arrow_fired',
    ARROW_SWITCHED: 'arrow_switched',

    // Enemies
    STALKER_DEFEATED: 'stalker_defeated',
    STALKER_ATTACK: 'stalker_attack',
    ALPHA_KILLED: 'alpha_killed',
    SIGNAL_ALPHA_DEFEATED: 'signal_alpha_defeated',
    HORDE_DEFEATED: 'horde_defeated',
    NEXUS_MASS_DEFEATED: 'nexus_mass_defeated',
    ENEMY_TAGGED: 'enemy_tagged',
    TAGGED_ENEMY_MOVED: 'tagged_enemy_moved',
    TAGGED_ENEMY_PULSE: 'tagged_enemy_pulse',
    PACK_CLEARED: 'pack_cleared',

    // Boss & Dungeons
    BOSS_SUMMON: 'boss_summon',
    BLIGHT_FOG_ACTIVE: 'blight_fog_active',
    BOSS_DEFEATED: 'boss_defeated',
    DUNGEON_ROOM_CLEARED: 'dungeon_room_cleared',

    // Sparky & Companion
    PANIC_STUN: 'panic_stun',
    PANIC_STUN_SPEED_BUFF: 'panic_stun_speed_buff',
    SPIDER_BOT_REQUEST_TARGET: 'spider_bot_request_target',
    SPIDER_BOT_ATTACK: 'spider_bot_attack',
    SPARKY_NODE_LOOTED: 'sparky_node_looted',
    SPARKY_LOOT_DELIVERED: 'sparky_loot_delivered',

    // UI & System
    WATCH_CLOSED: 'watch_closed',
    HUD_PROMPT: 'hud_prompt',
    HUD_INTERACT_PROMPT: 'hud_interact_prompt',
    TERRITORY_UPDATED: 'territory_updated',
    BEACON_PLACED: 'beacon_placed',
    ARTERY_ENTERED: 'artery_entered',
    TUTORIAL_UPDATED: 'tutorial_updated',
    TUTORIAL_SKIP: 'tutorial_skip',
    TUTORIAL_RESTART: 'tutorial_restart',
    BLIGHT_NIGHT_WARNING: 'blight_night_warning',
    BLIGHT_NIGHT_STARTED: 'blight_night_started',
    BLIGHT_NIGHT_ENDED: 'blight_night_ended',
    SCARF_MENDED: 'scarf_mended',
    SETTINGS_CHANGED: 'settings_changed',
    SETTINGS_MODAL_TOGGLED: 'settings_modal_toggled',

    // Noise & Stealth
    PLAYER_DODGE: 'player_dodge',
    ARROW_FIRED_FULL_DRAW: 'arrow_fired_full_draw',
    TRAP_SELECTED: 'trap_selected',
    TRAP_PLACED: 'trap_placed',
    TRAP_TRIGGERED: 'trap_triggered',
    NOISEMAKER_PING: 'noisemaker_ping',

    // V3 Action-Adventure
    V3_HUD_SYNC: 'v3_hud_sync',
    V3_DIALOGUE_OPEN: 'v3_dialogue_open',
    V3_DIALOGUE_CLOSE: 'v3_dialogue_close',
    V3_INTERACT_PROMPT: 'v3_interact_prompt',
    V3_ZONE_BANNER: 'v3_zone_banner',
    V3_TOAST: 'v3_toast',
    V3_OBJECTIVE_UPDATED: 'v3_objective_updated',
    V3_SHRINE_RESTED: 'v3_shrine_rested',
    V3_RELIC_ACQUIRED: 'v3_relic_acquired',
    V3_GATE_OPENED: 'v3_gate_opened',
    V3_PAUSE_TOGGLED: 'v3_pause_toggled',
    V3_RETURN_TITLE: 'v3_return_title',
    V3_REST_AT_SHRINE_REQUEST: 'v3_rest_at_shrine_request',
    V3_TOUCH_OVERLAY_SYNC: 'v3_touch_overlay_sync',
    V3_HUD_SELECT_ARROW: 'v3_hud_select_arrow',
    V3_HUD_TRIGGER_HEAL: 'v3_hud_trigger_heal',
    V3_HUD_TRIGGER_DASH: 'v3_hud_trigger_dash',
    V3_OPEN_STATION: 'v3_open_station',
    V3_CLOSE_STATION: 'v3_close_station',
    V3_PURCHASE_UPGRADE: 'v3_purchase_upgrade',
    V3_TOGGLE_RELIC: 'v3_toggle_relic',
    V3_OPEN_CODEX: 'v3_open_codex',
    V3_ZONE_TRANSITION: 'v3_zone_transition',
    V3_FAST_TRAVEL_REQUEST: 'v3_fast_travel_request',
    V3_BOSS_HUD_SYNC: 'v3_boss_hud_sync',
    V3_BOSS_DEFEATED: 'v3_boss_defeated'
});
