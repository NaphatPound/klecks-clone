export type TAnimationExportFormat = 'gif' | 'spritesheet' | 'apng' | 'png-zip';

export type TOnionSkinConfig = {
    enabled: boolean;
    prevCount: number; // 1-2
    nextCount: number; // 0-1
    prevOpacity: number; // e.g. 0.3
    nextOpacity: number; // e.g. 0.15
};

export type TAnimationState = {
    isActive: boolean;
    currentFrameIndex: number;
    fps: number;
    isPlaying: boolean;
    isLooping: boolean;
    onionSkin: TOnionSkinConfig;
    frameCount: number;
};
