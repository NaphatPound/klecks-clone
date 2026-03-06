import { KlCanvas } from '../canvas/kl-canvas';
import { KlHistory } from '../history/kl-history';
import { TAnimationState, TOnionSkinConfig } from './animation-types';
import { TMixMode } from '../kl-types';

export type TLayerTransform = (
    layers: {
        image: HTMLCanvasElement | (() => HTMLCanvasElement);
        isVisible: boolean;
        opacity: number;
        mixModeStr: TMixMode;
        hasClipping: boolean;
    }[],
) => {
    image: HTMLCanvasElement | (() => HTMLCanvasElement);
    isVisible: boolean;
    opacity: number;
    mixModeStr: TMixMode;
    hasClipping: boolean;
}[];

export type TAnimationControllerParams = {
    klCanvas: KlCanvas;
    klHistory: KlHistory;
    onStateChange: (state: TAnimationState) => void;
};

export class AnimationController {
    private readonly klCanvas: KlCanvas;
    private readonly klHistory: KlHistory;
    private readonly onStateChange: (state: TAnimationState) => void;

    private isActive = false;
    private currentFrameIndex = 0;
    private fps = 12;
    private isPlaying = false;
    private isLooping = true;
    private onionSkin: TOnionSkinConfig = {
        enabled: false,
        prevCount: 1,
        nextCount: 0,
        prevOpacity: 0.3,
        nextOpacity: 0.15,
    };

    private playInterval: ReturnType<typeof setInterval> | undefined;
    private savedVisibility: Map<number, boolean> = new Map();

    private getFrameCount(): number {
        return this.klCanvas.getLayerCount();
    }

    private emitState(): void {
        this.onStateChange(this.getState());
    }

    private applyFrameVisibility(): void {
        const count = this.getFrameCount();
        this.klHistory.pause(true);
        for (let i = 0; i < count; i++) {
            this.klCanvas.setLayerIsVisible(i, i === this.currentFrameIndex);
        }
        this.klHistory.pause(false);
    }

    // ----------------------------------- public -----------------------------------

    constructor(p: TAnimationControllerParams) {
        this.klCanvas = p.klCanvas;
        this.klHistory = p.klHistory;
        this.onStateChange = p.onStateChange;
    }

    activate(): void {
        if (this.isActive) {
            return;
        }
        this.isActive = true;

        // Save original visibility
        const count = this.getFrameCount();
        this.savedVisibility.clear();
        for (let i = 0; i < count; i++) {
            const layer = this.klCanvas.getLayerOld(i);
            if (layer) {
                this.savedVisibility.set(i, layer.isVisible);
            }
        }

        // Clamp current frame
        this.currentFrameIndex = Math.min(this.currentFrameIndex, count - 1);
        this.applyFrameVisibility();
        this.emitState();
    }

    deactivate(): void {
        if (!this.isActive) {
            return;
        }
        this.pause();
        this.isActive = false;

        // Restore original visibility
        this.klHistory.pause(true);
        const count = this.getFrameCount();
        for (let i = 0; i < count; i++) {
            const original = this.savedVisibility.get(i);
            this.klCanvas.setLayerIsVisible(i, original ?? true);
        }
        this.klHistory.pause(false);
        this.savedVisibility.clear();

        this.emitState();
    }

    goToFrame(index: number): void {
        const count = this.getFrameCount();
        if (index < 0 || index >= count) {
            return;
        }
        this.currentFrameIndex = index;
        this.applyFrameVisibility();
        this.emitState();
    }

    play(): void {
        if (this.isPlaying || !this.isActive) {
            return;
        }
        this.isPlaying = true;
        this.playInterval = setInterval(() => {
            const count = this.getFrameCount();
            const next = this.currentFrameIndex + 1;
            if (next >= count) {
                if (this.isLooping) {
                    this.goToFrame(0);
                } else {
                    this.pause();
                }
            } else {
                this.goToFrame(next);
            }
        }, 1000 / this.fps);
        this.emitState();
    }

    pause(): void {
        if (!this.isPlaying) {
            return;
        }
        this.isPlaying = false;
        if (this.playInterval !== undefined) {
            clearInterval(this.playInterval);
            this.playInterval = undefined;
        }
        this.emitState();
    }

    setFps(fps: number): void {
        this.fps = Math.max(1, Math.min(30, fps));
        if (this.isPlaying) {
            this.pause();
            this.play();
        }
        this.emitState();
    }

    setLoop(loop: boolean): void {
        this.isLooping = loop;
        this.emitState();
    }

    setOnionSkin(config: Partial<TOnionSkinConfig>): void {
        this.onionSkin = { ...this.onionSkin, ...config };
        this.emitState();
    }

    /**
     * Returns a layer transform function for the easel.
     * Applies onion skinning: previous/next frames shown at reduced opacity.
     */
    getLayerTransform(): TLayerTransform | undefined {
        if (!this.isActive) {
            return undefined;
        }
        return (layers) => {
            return layers.map((layer, i) => {
                if (i === this.currentFrameIndex) {
                    return { ...layer, isVisible: true, opacity: layer.opacity };
                }

                if (this.onionSkin.enabled) {
                    const diff = i - this.currentFrameIndex;
                    // Previous frames
                    if (diff < 0 && diff >= -this.onionSkin.prevCount) {
                        return {
                            ...layer,
                            isVisible: true,
                            opacity: this.onionSkin.prevOpacity * layer.opacity,
                            mixModeStr: 'source-over' as TMixMode,
                        };
                    }
                    // Next frames
                    if (diff > 0 && diff <= this.onionSkin.nextCount) {
                        return {
                            ...layer,
                            isVisible: true,
                            opacity: this.onionSkin.nextOpacity * layer.opacity,
                            mixModeStr: 'source-over' as TMixMode,
                        };
                    }
                }

                return { ...layer, isVisible: false };
            });
        };
    }

    /**
     * Re-apply visibility after undo/redo changes layers.
     */
    refreshVisibility(): void {
        if (!this.isActive) {
            return;
        }
        const count = this.getFrameCount();
        this.currentFrameIndex = Math.min(this.currentFrameIndex, count - 1);
        this.applyFrameVisibility();
    }

    getState(): TAnimationState {
        return {
            isActive: this.isActive,
            currentFrameIndex: this.currentFrameIndex,
            fps: this.fps,
            isPlaying: this.isPlaying,
            isLooping: this.isLooping,
            onionSkin: { ...this.onionSkin },
            frameCount: this.getFrameCount(),
        };
    }

    getIsActive(): boolean {
        return this.isActive;
    }

    getCurrentFrameIndex(): number {
        return this.currentFrameIndex;
    }

    destroy(): void {
        if (this.isActive) {
            this.deactivate();
        }
    }
}
