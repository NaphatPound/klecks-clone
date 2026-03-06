import { KlCanvas } from '../canvas/kl-canvas';
import { drawProject } from '../canvas/draw-project';
import { BB } from '../../bb/bb';
import { canvasToBlob } from '../../bb/base/canvas';
import gifWorkerUrl from 'url:gif.js/dist/gif.worker.js';

/**
 * Renders a single frame (layer) from the canvas.
 * Creates a temporary project with only the specified layer visible.
 */
function renderFrame(
    klCanvas: KlCanvas,
    frameIndex: number,
    scale: number,
): HTMLCanvasElement {
    const layers = klCanvas.getLayersFast();
    const width = klCanvas.getWidth();
    const height = klCanvas.getHeight();

    const project = {
        width,
        height,
        layers: layers.map((layer, i) => ({
            image: layer.canvas,
            isVisible: i === frameIndex,
            opacity: layer.opacity,
            mixModeStr: layer.mixModeStr,
        })),
    };

    return drawProject(project, scale);
}

/**
 * Renders a frame onto a white background (for GIF which doesn't support alpha).
 */
function renderFrameOnWhite(
    klCanvas: KlCanvas,
    frameIndex: number,
    scale: number,
): HTMLCanvasElement {
    const frame = renderFrame(klCanvas, frameIndex, scale);
    const w = frame.width;
    const h = frame.height;
    const result = BB.canvas(w, h);
    const ctx = BB.ctx(result);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(frame, 0, 0);
    BB.freeCanvas(frame);
    return result;
}

/**
 * Export animation as GIF using gif.js
 */
export async function exportGif(
    klCanvas: KlCanvas,
    fps: number,
    scale: number,
): Promise<Blob> {
    const gifMod = await import('gif.js');
    const GIF = (gifMod as any).default || gifMod;
    const frameCount = klCanvas.getLayerCount();
    const delay = Math.round(1000 / fps);

    const firstFrame = renderFrameOnWhite(klCanvas, 0, scale);
    const width = firstFrame.width;
    const height = firstFrame.height;

    return new Promise((resolve, reject) => {
        const gif = new GIF({
            workers: 2,
            quality: 10,
            width,
            height,
            workerScript: gifWorkerUrl,
        });

        gif.addFrame(firstFrame, { delay, copy: true });
        BB.freeCanvas(firstFrame);

        for (let i = 1; i < frameCount; i++) {
            const frame = renderFrameOnWhite(klCanvas, i, scale);
            gif.addFrame(frame, { delay, copy: true });
            BB.freeCanvas(frame);
        }

        gif.on('finished', (blob: Blob) => {
            resolve(blob);
        });

        gif.on('error', (err: Error) => {
            reject(err);
        });

        gif.render();
    });
}

/**
 * Export animation as sprite sheet (all frames side by side in a single PNG).
 */
export async function exportSpriteSheet(
    klCanvas: KlCanvas,
    scale: number,
): Promise<Blob> {
    const frameCount = klCanvas.getLayerCount();
    const frameWidth = Math.max(1, Math.round(klCanvas.getWidth() * scale));
    const frameHeight = Math.max(1, Math.round(klCanvas.getHeight() * scale));
    const totalWidth = frameWidth * frameCount;

    const result = BB.canvas(totalWidth, frameHeight);
    const ctx = BB.ctx(result);

    for (let i = 0; i < frameCount; i++) {
        const frame = renderFrame(klCanvas, i, scale);
        ctx.drawImage(frame, i * frameWidth, 0);
        BB.freeCanvas(frame);
    }

    return canvasToBlob(result, 'image/png');
}

/**
 * Export each frame as an individual PNG, bundled in a ZIP file.
 */
export async function exportPngZip(
    klCanvas: KlCanvas,
    scale: number,
): Promise<Blob> {
    const jszipMod = await import('jszip');
    const JSZip = (jszipMod as any).default || jszipMod;
    const frameCount = klCanvas.getLayerCount();
    const zip = new JSZip();

    for (let i = 0; i < frameCount; i++) {
        const frame = renderFrame(klCanvas, i, scale);
        const blob = await canvasToBlob(frame, 'image/png');
        BB.freeCanvas(frame);
        const padded = String(i + 1).padStart(String(frameCount).length, '0');
        zip.file(`frame_${padded}.png`, blob);
    }

    return zip.generateAsync({ type: 'blob' });
}

/**
 * Export animation as APNG using UPNG.js
 */
export async function exportApng(
    klCanvas: KlCanvas,
    fps: number,
    scale: number,
): Promise<Blob> {
    const upngMod = await import('upng-js');
    const UPNG = (upngMod as any).default || upngMod;
    const frameCount = klCanvas.getLayerCount();
    const delay = Math.round(1000 / fps);

    const frames: ArrayBuffer[] = [];
    const delays: number[] = [];
    let width = 0;
    let height = 0;

    for (let i = 0; i < frameCount; i++) {
        const frame = renderFrame(klCanvas, i, scale);
        if (i === 0) {
            width = frame.width;
            height = frame.height;
        }
        const ctx = BB.ctx(frame);
        const imageData = ctx.getImageData(0, 0, frame.width, frame.height);
        frames.push(imageData.data.buffer);
        delays.push(delay);
        BB.freeCanvas(frame);
    }

    const apngBuffer = UPNG.encode(frames, width, height, 0, delays);
    return new Blob([apngBuffer], { type: 'image/png' });
}
