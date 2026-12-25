import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TutorialSystem, TUTORIAL_STEPS } from '../../systems/TutorialSystem';
import { WorldState } from '../WorldState';
import { HostManager } from '../HostManager';
import { Events } from '../../config/Events';
import { loadGameSettings } from '../GameSettings';

function makeMockScene() {
    const sceneListeners = new Map<string, Set<Function>>();
    const gameListeners = new Map<string, Set<Function>>();
    const reg = new Map<string, any>();

    const makeEmitter = (map: Map<string, Set<Function>>) => ({
        on: vi.fn((event: string, fn: Function) => {
            if (!map.has(event)) map.set(event, new Set());
            map.get(event)!.add(fn);
        }),
        off: vi.fn((event: string, fn: Function) => {
            map.get(event)?.delete(fn);
        }),
        emit: vi.fn((event: string, ...args: any[]) => {
            map.get(event)?.forEach(fn => fn(...args));
        })
    });

    const scene: any = {
        registry: {
            get: (k: string) => reg.get(k),
            set: (k: string, v: any) => reg.set(k, v)
        },
        events: makeEmitter(sceneListeners),
        game: {
            events: makeEmitter(gameListeners)
        }
    };
    return scene;
}

describe('TutorialSystem (Phase 7.4 Onboarding)', () => {
    let mockStorage: Record<string, string> = {};

    beforeEach(() => {
        mockStorage = {};
        vi.stubGlobal('localStorage', {
            getItem: vi.fn((k: string) => mockStorage[k] ?? null),
            setItem: vi.fn((k: string, v: string) => { mockStorage[k] = v; }),
            removeItem: vi.fn((k: string) => { delete mockStorage[k]; }),
            clear: vi.fn(() => { mockStorage = {}; })
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('advances through all 8 ordered steps on live gameplay events and emits completion toast', () => {
        const worldState = new WorldState(7);
        const scene = makeMockScene();
        const updates: any[] = [];
        const toasts: any[] = [];

        scene.game.events.on(Events.TUTORIAL_UPDATED, (s: any) => updates.push(s));
        scene.game.events.on(Events.HUD_PROMPT, (p: any) => toasts.push(p));

        const tutorial = new TutorialSystem(scene, worldState);
        expect(TUTORIAL_STEPS).toHaveLength(8);
        expect(tutorial.getCurrentStep()?.id).toBe('move');
        expect(tutorial.isActive()).toBe(true);

        // Out-of-order event does not skip step 1
        scene.events.emit(Events.TRAP_PLACED);
        expect(tutorial.getCurrentStep()?.id).toBe('move');

        // 1. move
        tutorial.recordMovement(10);
        expect(tutorial.getCurrentStep()?.id).toBe('move');
        tutorial.recordMovement(12);
        expect(tutorial.getCurrentStep()?.id).toBe('aim_draw');

        // 2. aim_draw
        scene.events.emit(Events.ARROW_FIRED);
        expect(tutorial.getCurrentStep()?.id).toBe('kill');

        // 3. kill
        scene.events.emit(Events.STALKER_DEFEATED);
        expect(tutorial.getCurrentStep()?.id).toBe('tracking_arrow');

        // 4. tracking_arrow
        scene.events.emit(Events.ENEMY_TAGGED);
        expect(tutorial.getCurrentStep()?.id).toBe('trap');

        // 5. trap
        scene.events.emit(Events.TRAP_PLACED);
        expect(tutorial.getCurrentStep()?.id).toBe('sparky_loot');

        // 6. sparky_loot
        scene.events.emit(Events.SPARKY_NODE_LOOTED);
        expect(tutorial.getCurrentStep()?.id).toBe('beacon');

        // 7. beacon
        scene.game.events.emit(Events.BEACON_PLACED);
        expect(tutorial.getCurrentStep()?.id).toBe('tunnel');

        // 8. tunnel
        scene.game.events.emit(Events.ARTERY_ENTERED);
        expect(tutorial.isActive()).toBe(false);
        expect(tutorial.getCurrentStep()).toBeNull();
        expect(worldState.getTutorialProgress()).toEqual({
            currentStep: 8,
            completed: true,
            skipped: false
        });
        expect(toasts.length).toBe(1);
        expect(updates.length).toBeGreaterThanOrEqual(8);
    });

    it('supports skip and restart via methods and game events while persisting GameSettings.showTutorial', () => {
        const worldState = new WorldState(11);
        const scene = makeMockScene();
        const tutorial = new TutorialSystem(scene, worldState);

        tutorial.recordMovement(25);
        expect(tutorial.getCurrentStep()?.id).toBe('aim_draw');

        scene.game.events.emit(Events.TUTORIAL_SKIP);
        expect(tutorial.isActive()).toBe(false);
        expect(worldState.getTutorialProgress().skipped).toBe(true);
        expect(loadGameSettings(scene.registry).showTutorial).toBe(false);

        scene.game.events.emit(Events.TUTORIAL_RESTART);
        expect(tutorial.isActive()).toBe(true);
        expect(tutorial.getCurrentStep()?.id).toBe('move');
        expect(worldState.getTutorialProgress()).toEqual({
            currentStep: 0,
            completed: false,
            skipped: false
        });
        expect(loadGameSettings(scene.registry).showTutorial).toBe(true);
    });

    it('round-trips tutorialProgress cleanly and migrates legacy saves lacking tutorialProgress', async () => {
        const ws1 = new WorldState(21);
        ws1.setTutorialProgress({ currentStep: 4, completed: false, skipped: false });
        const host1 = new HostManager(ws1);
        host1.saveState();

        const ws2 = new WorldState();
        const host2 = new HostManager(ws2);
        await host2.initialize();
        expect(ws2.getTutorialProgress()).toEqual({
            currentStep: 4,
            completed: false,
            skipped: false
        });

        // Legacy save missing tutorialProgress
        const raw = JSON.parse(mockStorage['blightmind_world_state']);
        delete raw.playerProfile.tutorialProgress;
        mockStorage['blightmind_world_state'] = JSON.stringify(raw);

        const wsLegacy = new WorldState();
        const hostLegacy = new HostManager(wsLegacy);
        await hostLegacy.initialize();
        expect(wsLegacy.getTutorialProgress()).toEqual({
            currentStep: 0,
            completed: false,
            skipped: false
        });
    });
});
