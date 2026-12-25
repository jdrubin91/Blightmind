import Phaser from 'phaser';
import { Events } from '../config/Events';
import { loadGameSettings, saveGameSettings } from '../core/GameSettings';
import { WorldState } from '../core/WorldState';
import { TutorialProgress } from '../types';

export type TutorialStepId =
    | 'move'
    | 'aim_draw'
    | 'kill'
    | 'tracking_arrow'
    | 'trap'
    | 'sparky_loot'
    | 'beacon'
    | 'tunnel';

export interface TutorialStepDefinition {
    id: TutorialStepId;
    title: string;
    desktopText: string;
    touchText: string;
}

export interface TutorialStateSnapshot {
    active: boolean;
    stepId: TutorialStepId | null;
    stepIndex: number;
    totalSteps: number;
    title: string;
    desktopText: string;
    touchText: string;
    completed: boolean;
    skipped: boolean;
}

export const TUTORIAL_STEPS: ReadonlyArray<TutorialStepDefinition> = Object.freeze([
    Object.freeze({
        id: 'move',
        title: 'MOVE WEAVER',
        desktopText: 'Move Weaver: [WASD] / Left Stick',
        touchText: 'Move Weaver: Drag Left Thumb Stick'
    }),
    Object.freeze({
        id: 'aim_draw',
        title: 'DRAW BOW',
        desktopText: 'Aim & hold [LMB] or [F] to charge; release at full glow for White-Root shot',
        touchText: 'Drag Right Stick to aim & draw; release at full glow for White-Root shot'
    }),
    Object.freeze({
        id: 'kill',
        title: 'FELL PREY',
        desktopText: 'Fell a Soot-Walker with Damage or White-Root arrows',
        touchText: 'Fell a Soot-Walker with Damage or White-Root arrows'
    }),
    Object.freeze({
        id: 'tracking_arrow',
        title: 'TRACKING ARROW',
        desktopText: 'Switch with [Q] & mark prey with Tracking Arrow (+25% damage)',
        touchText: 'Tap [ARW] to switch & mark prey with Tracking Arrow (+25% damage)'
    }),
    Object.freeze({
        id: 'trap',
        title: 'DEPLOY SNARE',
        desktopText: 'Select trap [1/2/3] & deploy with [T]',
        touchText: 'Tap [TRAP] to deploy selected snare at your feet'
    }),
    Object.freeze({
        id: 'sparky_loot',
        title: 'SALVAGE RUINS',
        desktopText: 'Salvage scrap, wood, or rubble near ruins ([E] or Sparky auto-loot)',
        touchText: 'Salvage scrap, wood, or rubble near ruins ([USE] or Sparky auto-loot)'
    }),
    Object.freeze({
        id: 'beacon',
        title: 'HEART-BEACON',
        desktopText: 'Claim ground & anchor a Heart-Beacon ([E] on Human soil, 50 Threads)',
        touchText: 'Claim ground & anchor a Heart-Beacon ([USE] on Human soil, 50 Threads)'
    }),
    Object.freeze({
        id: 'tunnel',
        title: 'BLIGHT ARTERY',
        desktopText: 'Descend into a Blight Artery ([E] at glowing crater)',
        touchText: 'Descend into a Blight Artery ([USE] at glowing crater)'
    })
]);

const MOVE_COMPLETION_DISTANCE_PX = 20;

/**
 * TutorialSystem — Phase 7.4 Event-Driven First-Time Onboarding
 *
 * Tracks ordered contextual onboarding steps triggered by live gameplay events,
 * persists progress on `WorldState.getPlayerProfile().tutorialProgress`, and emits
 * `Events.TUTORIAL_UPDATED` for `HudScene` to render in desktop or touch layout.
 */
export class TutorialSystem {
    private scene: Partial<Phaser.Scene>;
    private worldState: WorldState;
    private movedDistancePx: number = 0;

    private sceneListeners: Array<{ emitter: any; event: string; handler: (...args: any[]) => void }> = [];

    constructor(scene: Partial<Phaser.Scene>, worldState: WorldState) {
        this.scene = scene;
        this.worldState = worldState;

        const settings = loadGameSettings(this.scene.registry);
        const progress = this.worldState.getTutorialProgress();
        if (!settings.showTutorial && !progress.completed && !progress.skipped && progress.currentStep === 0) {
            this.worldState.setTutorialProgress({ skipped: true });
        }

        this.bindEventListeners();
        this.emitState();
    }

    private bindEventListeners(): void {
        const sceneEvents = (this.scene as any)?.events;
        const gameEvents = (this.scene as any)?.game?.events;

        const addListener = (emitter: any, event: string, handler: (...args: any[]) => void) => {
            if (!emitter || typeof emitter.on !== 'function') return;
            emitter.on(event, handler);
            this.sceneListeners.push({ emitter, event, handler });
        };

        const bindGameplay = (event: string, stepId: TutorialStepId) => {
            const handler = () => this.completeStep(stepId);
            addListener(sceneEvents, event, handler);
            if (gameEvents && gameEvents !== sceneEvents) {
                addListener(gameEvents, event, handler);
            }
        };

        bindGameplay(Events.ARROW_FIRED, 'aim_draw');
        bindGameplay(Events.ARROW_FIRED_FULL_DRAW, 'aim_draw');
        bindGameplay(Events.STALKER_DEFEATED, 'kill');
        bindGameplay(Events.ALPHA_KILLED, 'kill');
        bindGameplay(Events.ENEMY_TAGGED, 'tracking_arrow');
        bindGameplay(Events.TRAP_PLACED, 'trap');
        bindGameplay(Events.SPARKY_NODE_LOOTED, 'sparky_loot');
        bindGameplay(Events.SPARKY_LOOT_DELIVERED, 'sparky_loot');
        bindGameplay(Events.BEACON_PLACED, 'beacon');
        bindGameplay(Events.ARTERY_ENTERED, 'tunnel');

        const skipHandler = () => this.skip();
        const restartHandler = () => this.restart();
        const controlEmitter = gameEvents ?? sceneEvents;
        addListener(controlEmitter, Events.TUTORIAL_SKIP, skipHandler);
        addListener(controlEmitter, Events.TUTORIAL_RESTART, restartHandler);
    }

    public getProgress(): TutorialProgress {
        return this.worldState.getTutorialProgress();
    }

    public isActive(): boolean {
        const progress = this.getProgress();
        return !progress.completed && !progress.skipped && progress.currentStep < TUTORIAL_STEPS.length;
    }

    public getCurrentStep(): TutorialStepDefinition | null {
        if (!this.isActive()) return null;
        const progress = this.getProgress();
        return TUTORIAL_STEPS[progress.currentStep] ?? null;
    }

    public getState(): TutorialStateSnapshot {
        const progress = this.getProgress();
        const activeStep = this.isActive() ? TUTORIAL_STEPS[progress.currentStep] : null;
        return {
            active: activeStep !== null,
            stepId: activeStep?.id ?? null,
            stepIndex: Math.min(progress.currentStep, TUTORIAL_STEPS.length),
            totalSteps: TUTORIAL_STEPS.length,
            title: activeStep?.title ?? '',
            desktopText: activeStep ? `(${progress.currentStep + 1}/${TUTORIAL_STEPS.length}) ${activeStep.desktopText}` : '',
            touchText: activeStep ? `(${progress.currentStep + 1}/${TUTORIAL_STEPS.length}) ${activeStep.touchText}` : '',
            completed: progress.completed,
            skipped: progress.skipped
        };
    }

    public recordMovement(distancePx: number): boolean {
        if (!Number.isFinite(distancePx) || distancePx <= 0) return false;
        const current = this.getCurrentStep();
        if (!current || current.id !== 'move') return false;

        this.movedDistancePx += distancePx;
        if (this.movedDistancePx >= MOVE_COMPLETION_DISTANCE_PX) {
            return this.completeStep('move');
        }
        return false;
    }

    public completeStep(stepId: TutorialStepId): boolean {
        const current = this.getCurrentStep();
        if (!current || current.id !== stepId) return false;

        const progress = this.getProgress();
        const nextIndex = progress.currentStep + 1;
        const finished = nextIndex >= TUTORIAL_STEPS.length;

        this.worldState.setTutorialProgress({
            currentStep: Math.min(nextIndex, TUTORIAL_STEPS.length),
            completed: finished,
            skipped: false
        });

        this.movedDistancePx = 0;
        this.emitState();

        if (finished) {
            this.emitGameEvent(Events.HUD_PROMPT, {
                message: 'The Weaver’s path is yours. Walk the Silent Weald unguided.',
                durationMs: 4000
            });
        }
        return true;
    }

    public skip(): void {
        this.worldState.setTutorialProgress({ skipped: true });
        saveGameSettings({ showTutorial: false }, this.scene.registry);
        this.emitState();
    }

    public restart(): void {
        this.movedDistancePx = 0;
        this.worldState.setTutorialProgress({
            currentStep: 0,
            completed: false,
            skipped: false
        });
        saveGameSettings({ showTutorial: true }, this.scene.registry);
        this.emitState();
    }

    public emitState(): void {
        this.emitGameEvent(Events.TUTORIAL_UPDATED, this.getState());
    }

    private emitGameEvent(event: string, payload?: unknown): void {
        const emitter = (this.scene as any)?.game?.events ?? (this.scene as any)?.events;
        emitter?.emit?.(event, payload);
    }

    public destroy(): void {
        for (const entry of this.sceneListeners) {
            entry.emitter?.off?.(entry.event, entry.handler);
        }
        this.sceneListeners = [];
    }
}
