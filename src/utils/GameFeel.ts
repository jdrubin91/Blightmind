import { GameConfig } from '../config/GameConfig';
import { loadGameSettings } from '../core/GameSettings';

export interface KnockbackState {
    vx: number;
    vy: number;
    startTime: number;
    endTime: number;
    durationMs: number;
}

export interface BurstParticleOptions {
    minSpeed?: number;
    maxSpeed?: number;
    lifespanMs?: number;
    startScale?: number;
    tint?: number;
    depth?: number;
}

const activeHitStops = new WeakMap<object, boolean>();

/**
 * Triggers a non-stacking hit-stop freeze on physics and animations,
 * clamped to GameConfig.juice.hitStopMaxMs (<= 50ms) while keeping
 * scene.time, camera shake, and HudScene responsive.
 */
export function triggerHitStop(scene: any, durationMs: number): boolean {
    if (!scene || typeof scene !== 'object' || durationMs <= 0) return false;
    if (typeof scene.time?.delayedCall !== 'function') return false;
    if (activeHitStops.get(scene)) return false;

    const clampedMs = Math.min(GameConfig.juice.hitStopMaxMs, Math.max(0, durationMs));
    if (clampedMs <= 0) return false;

    activeHitStops.set(scene, true);

    const wasPhysicsPaused = Boolean(scene.physics?.world?.isPaused);
    if (!wasPhysicsPaused) {
        if (typeof scene.physics?.pause === 'function') {
            scene.physics.pause();
        } else {
            scene.physics?.world?.pause?.();
        }
    }

    const canPauseAnims = typeof scene.anims?.pauseAll === 'function';
    if (canPauseAnims) {
        scene.anims.pauseAll();
    }

    scene.time.delayedCall(clampedMs, () => {
        activeHitStops.set(scene, false);
        if (!wasPhysicsPaused) {
            if (typeof scene.physics?.resume === 'function') {
                scene.physics.resume();
            } else {
                scene.physics?.world?.resume?.();
            }
        }
        if (canPauseAnims && typeof scene.anims?.resumeAll === 'function') {
            scene.anims.resumeAll();
        }
    });

    return true;
}

export function isHitStopActive(scene: any): boolean {
    return Boolean(scene && typeof scene === 'object' && activeHitStops.get(scene));
}

export function isScreenShakeEnabled(scene?: any): boolean {
    try {
        const regSettings = scene?.registry?.get?.('settings');
        if (regSettings && typeof regSettings.screenShake === 'boolean') {
            return regSettings.screenShake;
        }
        return loadGameSettings(scene?.registry).screenShake;
    } catch {
        return GameConfig.ui.screenShakeDefault;
    }
}

/**
 * Triggers a camera shake only when Screen Shake is enabled in GameSettings/registry.
 */
export function triggerCameraShake(scene: any, durationMs: number, intensity: number): boolean {
    if (!scene?.cameras?.main || typeof scene.cameras.main.shake !== 'function') return false;
    if (!isScreenShakeEnabled(scene)) return false;
    scene.cameras.main.shake(durationMs, intensity);
    return true;
}

export function resetHitStop(scene: any): void {
    if (scene && typeof scene === 'object') {
        activeHitStops.delete(scene);
    }
}

export function isTargetRootedOrStunned(target: any, now: number = Date.now()): boolean {
    if (!target) return false;
    if (target.isRooted === true || target.isStunned === true) return true;
    if (typeof target.getIsRooted === 'function' && target.getIsRooted(now)) return true;
    if (typeof target.getIsStunned === 'function' && target.getIsStunned(now)) return true;
    return false;
}

/**
 * Applies directional knockback impulse with short linear decay over `durationMs`.
 * Skips static bodies and rooted/stunned targets.
 */
export function applyDirectionalKnockback(
    target: any,
    dirX: number,
    dirY: number,
    speed: number,
    durationMs: number,
    scene?: any
): boolean {
    if (!target || !target.active || speed <= 0 || durationMs <= 0) return false;
    const simNow = scene?.time?.now ?? Date.now();
    if (isTargetRootedOrStunned(target, simNow)) return false;

    // Phaser StaticBody physicsType === 1
    if (target.body?.physicsType === 1) return false;
    const hasSetVelocity =
        typeof target.setVelocity === 'function' ||
        typeof target.body?.setVelocity === 'function';
    if (!hasSetVelocity) return false;

    const len = Math.hypot(dirX, dirY);
    if (len <= 0.0001) return false;

    const vx = (dirX / len) * speed;
    const vy = (dirY / len) * speed;
    const now = Date.now();

    target._knockback = {
        vx,
        vy,
        startTime: now,
        endTime: now + durationMs,
        durationMs
    } as KnockbackState;

    if (typeof target.setVelocity === 'function') {
        target.setVelocity(vx, vy);
    } else {
        target.body.setVelocity(vx, vy);
    }

    if (typeof scene?.time?.delayedCall === 'function') {
        scene.time.delayedCall(durationMs, () => {
            const kb = target._knockback as KnockbackState | null | undefined;
            if (kb && Date.now() >= kb.endTime) {
                target._knockback = null;
                if (target.active && !target.isRolling) {
                    if (typeof target.setVelocity === 'function') {
                        target.setVelocity(0, 0);
                    } else {
                        target.body?.setVelocity?.(0, 0);
                    }
                }
            }
        });
    }

    return true;
}

/**
 * Advances active knockback decay for the current frame.
 * Returns true while knockback owns entity velocity so movement AI yields.
 */
export function stepEntityKnockback(target: any, now: number = Date.now()): boolean {
    const kb = target?._knockback as KnockbackState | null | undefined;
    if (!kb) return false;

    if (now >= kb.endTime || isTargetRootedOrStunned(target)) {
        target._knockback = null;
        return false;
    }

    const t = Math.max(0, Math.min(1, (kb.endTime - now) / kb.durationMs));
    if (typeof target.setVelocity === 'function') {
        target.setVelocity(kb.vx * t, kb.vy * t);
    } else {
        target.body?.setVelocity?.(kb.vx * t, kb.vy * t);
    }
    return true;
}

export function clearEntityKnockback(target: any): void {
    if (target) {
        target._knockback = null;
    }
}

/**
 * Standardized 60ms white hit-flash using setTintFill(0xffffff) -> clearTint()
 * with optional post-clear restore callback (e.g. Player charge tint or Enemy resistance sheen).
 */
export function triggerWhiteHitFlash(
    target: any,
    scene: any,
    onRestore?: () => void,
    durationMs: number = GameConfig.juice.hitFlashMs
): void {
    if (!target) return;
    target._isHitFlashing = true;

    if (typeof target.setTintFill === 'function') {
        target.setTintFill(0xffffff);
    } else if (typeof target.setTint === 'function') {
        target.setTint(0xffffff);
    }

    if (typeof scene?.time?.delayedCall === 'function') {
        scene.time.delayedCall(durationMs, () => {
            target._isHitFlashing = false;
            const isDestroyed = 'scene' in target && !target.scene;
            if (isDestroyed) return;
            if (typeof target.clearTint === 'function') {
                target.clearTint();
            }
            if (target.active !== false) {
                onRestore?.();
            }
        });
    } else {
        target._isHitFlashing = false;
        onRestore?.();
    }
}

/**
 * Spawns a capped micro-particle burst (<= GameConfig.juice.maxBurstParticles = 8).
 * Safe no-op when particle textures or Phaser particle emitters are unavailable in mocks.
 */
export function spawnBurstParticles(
    scene: any,
    x: number,
    y: number,
    textureKey: string,
    count: number,
    options: BurstParticleOptions = {}
): number {
    if (!scene || !scene.textures?.exists?.(textureKey)) return 0;

    const clampedCount = Math.min(GameConfig.juice.maxBurstParticles, Math.max(0, Math.round(count)));
    if (clampedCount <= 0) return 0;

    const minSpeed = options.minSpeed ?? 30;
    const maxSpeed = options.maxSpeed ?? 95;
    const lifespanMs = options.lifespanMs ?? 260;
    const startScale = options.startScale ?? 1.0;
    const depth = options.depth ?? 15;

    if (typeof scene.add?.particles === 'function') {
        const emitter = scene.add.particles(x, y, textureKey, {
            speed: { min: minSpeed, max: maxSpeed },
            angle: { min: 0, max: 360 },
            scale: { start: startScale, end: 0 },
            alpha: { start: 0.9, end: 0 },
            lifespan: lifespanMs,
            emitting: false,
            ...(options.tint !== undefined ? { tint: options.tint } : {})
        });
        emitter.setDepth?.(depth);
        emitter.explode?.(clampedCount);
        scene.time?.delayedCall?.(lifespanMs + 50, () => emitter.destroy?.());
        return clampedCount;
    }

    if (typeof scene.add?.image === 'function' && typeof scene.tweens?.add === 'function') {
        for (let i = 0; i < clampedCount; i++) {
            const angle = (i / clampedCount) * Math.PI * 2 + (Math.random() * 0.5 - 0.25);
            const dist = (minSpeed + Math.random() * (maxSpeed - minSpeed)) * (lifespanMs / 1000);
            const fleck = scene.add.image(x, y, textureKey);
            fleck.setDepth?.(depth);
            fleck.setScale?.(startScale);
            if (options.tint !== undefined) {
                fleck.setTint?.(options.tint);
            }
            scene.tweens.add({
                targets: fleck,
                x: x + Math.cos(angle) * dist,
                y: y + Math.sin(angle) * dist,
                scale: 0,
                alpha: 0,
                duration: lifespanMs,
                ease: 'Quad.easeOut',
                onComplete: () => fleck.destroy?.()
            });
        }
        return clampedCount;
    }

    return 0;
}
