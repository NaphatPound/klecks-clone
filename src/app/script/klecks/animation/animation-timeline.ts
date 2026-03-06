import { BB } from '../../bb/bb';
import { css } from '../../bb/base/base';
import { c } from '../../bb/base/c';
import { KlCanvas } from '../canvas/kl-canvas';
import { TAnimationState } from './animation-types';
import { LANG } from '../../language/language';
import { makeUnfocusable } from '../../bb/base/ui';

export type TAnimationTimelineParams = {
    onSelectFrame: (index: number) => void;
    onMoveFrame: (oldIndex: number, newIndex: number) => void;
    onPlay: () => void;
    onPause: () => void;
    onAddFrame: () => void;
    onDuplicateFrame: () => void;
    onRemoveFrame: () => void;
    onFpsChange: (fps: number) => void;
    onToggleOnionSkin: () => void;
    onToggleLoop: () => void;
    onExport: () => void;
};

const TIMELINE_HEIGHT = 80;
const THUMB_WIDTH = 60;
const THUMB_HEIGHT = 45;

export class AnimationTimeline {
    private readonly rootEl: HTMLElement;
    private readonly thumbnailStrip: HTMLElement;
    private readonly playBtn: HTMLButtonElement;
    private readonly loopBtn: HTMLButtonElement;
    private readonly onionSkinBtn: HTMLButtonElement;
    private readonly fpsInput: HTMLInputElement;
    private readonly addFrameBtn: HTMLButtonElement;
    private readonly duplicateFrameBtn: HTMLButtonElement;
    private readonly removeFrameBtn: HTMLButtonElement;
    private readonly exportBtn: HTMLButtonElement;
    private readonly params: TAnimationTimelineParams;
    private thumbCanvases: HTMLCanvasElement[] = [];
    private cleanupFns: (() => void)[] = [];

    private createButton(title: string, content: string): HTMLButtonElement {
        const btn = BB.el({ tagName: 'button' }) as HTMLButtonElement;
        makeUnfocusable(btn);
        btn.title = title;
        btn.textContent = content;
        css(btn, {
            padding: '4px 8px',
            fontSize: '12px',
            cursor: 'pointer',
            minWidth: '28px',
        });
        return btn;
    }

    // ----------------------------------- public -----------------------------------

    constructor(p: TAnimationTimelineParams) {
        this.params = p;

        this.rootEl = BB.el({
            className: 'kl-timeline',
            css: {
                height: TIMELINE_HEIGHT + 'px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0 8px',
                background: 'var(--ui-bg-color)',
                borderTop: '1px solid rgba(0,0,0,0.2)',
                overflow: 'hidden',
                position: 'absolute',
                bottom: '0',
                left: '0',
                right: '0',
            },
        });

        // Left controls
        this.playBtn = this.createButton(LANG('animation-play'), '\u25B6');
        this.playBtn.onclick = () => p.onPlay();

        this.loopBtn = this.createButton(LANG('animation-loop'), '\uD83D\uDD01');
        this.loopBtn.onclick = () => p.onToggleLoop();

        const leftControls = c(',flex,gap-5', [this.playBtn, this.loopBtn]);
        css(leftControls, { flexShrink: '0' });

        // Center - thumbnail strip
        this.thumbnailStrip = BB.el({
            className: 'kl-timeline__thumbnails',
            css: {
                display: 'flex',
                gap: '4px',
                overflowX: 'auto',
                overflowY: 'hidden',
                flex: '1',
                alignItems: 'center',
                padding: '4px 0',
                minWidth: '0',
            },
        });

        // Right controls
        this.addFrameBtn = this.createButton(LANG('animation-add-frame'), '+');
        this.addFrameBtn.onclick = () => p.onAddFrame();

        this.duplicateFrameBtn = this.createButton(LANG('layers-duplicate'), '\u2398');
        this.duplicateFrameBtn.onclick = () => p.onDuplicateFrame();

        this.removeFrameBtn = this.createButton(LANG('animation-remove-frame'), '\u2212');
        this.removeFrameBtn.onclick = () => p.onRemoveFrame();

        // FPS input
        const fpsLabel = BB.el({
            content: LANG('animation-fps'),
            css: { fontSize: '11px', whiteSpace: 'nowrap' },
        });
        this.fpsInput = BB.el({
            tagName: 'input',
        }) as HTMLInputElement;
        this.fpsInput.type = 'number';
        this.fpsInput.min = '1';
        this.fpsInput.max = '30';
        this.fpsInput.value = '12';
        css(this.fpsInput, {
            width: '40px',
            fontSize: '12px',
            padding: '2px 4px',
        });
        this.fpsInput.onchange = () => {
            const val = parseInt(this.fpsInput.value);
            if (!isNaN(val)) {
                p.onFpsChange(Math.max(1, Math.min(30, val)));
            }
        };

        this.onionSkinBtn = this.createButton(LANG('animation-onion-skin'), '\uD83E\uDDA7');
        this.onionSkinBtn.onclick = () => p.onToggleOnionSkin();

        this.exportBtn = this.createButton(LANG('animation-export'), '\u21E9');
        this.exportBtn.onclick = () => p.onExport();

        const fpsGroup = BB.el({
            css: {
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
            },
        });
        fpsGroup.append(fpsLabel, this.fpsInput);

        const rightControls = c(',flex,gap-5', [
            this.addFrameBtn,
            this.duplicateFrameBtn,
            this.removeFrameBtn,
            fpsGroup,
            this.onionSkinBtn,
            this.exportBtn,
        ]);
        css(rightControls, { flexShrink: '0' });

        this.rootEl.append(leftControls, this.thumbnailStrip, rightControls);
    }

    update(state: TAnimationState, klCanvas: KlCanvas): void {
        // Update play button
        if (state.isPlaying) {
            this.playBtn.textContent = '\u23F8';
            this.playBtn.title = LANG('animation-pause');
            this.playBtn.onclick = () => this.params.onPause();
        } else {
            this.playBtn.textContent = '\u25B6';
            this.playBtn.title = LANG('animation-play');
            this.playBtn.onclick = () => this.params.onPlay();
        }

        // Update loop button
        css(this.loopBtn, {
            opacity: state.isLooping ? '1' : '0.5',
        });

        // Update onion skin button
        css(this.onionSkinBtn, {
            opacity: state.onionSkin.enabled ? '1' : '0.5',
        });

        // Update FPS
        if (document.activeElement !== this.fpsInput) {
            this.fpsInput.value = '' + state.fps;
        }

        // Update add/remove button state
        this.removeFrameBtn.disabled = state.frameCount <= 1;

        // Update thumbnails
        const layers = klCanvas.getLayersFast();
        // Cleanup old drag handlers
        for (const fn of this.cleanupFns) {
            fn();
        }
        this.cleanupFns = [];
        // Clear old thumbnails
        while (this.thumbnailStrip.firstChild) {
            this.thumbnailStrip.removeChild(this.thumbnailStrip.firstChild);
        }
        this.thumbCanvases = [];

        const canvasWidth = klCanvas.getWidth();
        const canvasHeight = klCanvas.getHeight();
        const thumbSlotWidth = THUMB_WIDTH + 4; // 4px gap
        const thumbWrappers: HTMLElement[] = [];

        for (let i = 0; i < layers.length; i++) {
            const thumbWrapper = BB.el({
                className:
                    'kl-timeline__thumb' +
                    (i === state.currentFrameIndex ? ' kl-timeline__thumb--selected' : ''),
                css: {
                    width: THUMB_WIDTH + 'px',
                    height: THUMB_HEIGHT + 'px',
                    flexShrink: '0',
                    cursor: 'pointer',
                    border:
                        i === state.currentFrameIndex
                            ? '2px solid var(--active-highlight-color)'
                            : '2px solid transparent',
                    borderRadius: '3px',
                    overflow: 'hidden',
                    position: 'relative',
                    background: 'var(--kl-checkerboard-background)',
                },
            });

            const dims = BB.fitInto(canvasWidth, canvasHeight, THUMB_WIDTH - 4, THUMB_HEIGHT - 4, 1);
            const thumbCanvas = BB.canvas(dims.width, dims.height);
            const ctx = BB.ctx(thumbCanvas);
            if (dims.width > canvasWidth) {
                ctx.imageSmoothingEnabled = false;
            }
            ctx.drawImage(layers[i].canvas, 0, 0, dims.width, dims.height);
            css(thumbCanvas, {
                display: 'block',
                margin: 'auto',
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
            });
            this.thumbCanvases.push(thumbCanvas);

            // Frame number label
            const label = BB.el({
                content: '' + (i + 1),
                css: {
                    position: 'absolute',
                    bottom: '1px',
                    right: '3px',
                    fontSize: '9px',
                    color: '#666',
                    pointerEvents: 'none',
                },
            });

            thumbWrapper.append(thumbCanvas, label);
            thumbWrappers.push(thumbWrapper);

            // Drag-and-drop via mousedown
            ((frameIndex: number) => {
                thumbWrapper.onmousedown = (e: MouseEvent) => {
                    if (e.button !== 0) return;
                    e.preventDefault();

                    const downX = e.clientX;
                    let isDragging = false;
                    let dropIndex = frameIndex;

                    const onMouseMove = (moveEvent: MouseEvent) => {
                        const offsetX = moveEvent.clientX - downX;

                        if (!isDragging && Math.abs(offsetX) > 5) {
                            isDragging = true;
                            thumbWrapper.classList.add('kl-timeline__thumb--dragging');
                        }

                        if (isDragging) {
                            thumbWrapper.style.transform = 'translateX(' + offsetX + 'px)';

                            // Calculate drop index from pointer position
                            const rect = this.thumbnailStrip.getBoundingClientRect();
                            const relativeX =
                                moveEvent.clientX - rect.left + this.thumbnailStrip.scrollLeft;
                            dropIndex = Math.max(
                                0,
                                Math.min(
                                    layers.length - 1,
                                    Math.round(relativeX / thumbSlotWidth),
                                ),
                            );

                            // Shift other thumbnails to show drop gap
                            for (let j = 0; j < thumbWrappers.length; j++) {
                                if (j === frameIndex) continue;
                                if (frameIndex < dropIndex && j > frameIndex && j <= dropIndex) {
                                    thumbWrappers[j].style.transform =
                                        'translateX(' + -thumbSlotWidth + 'px)';
                                } else if (
                                    frameIndex > dropIndex &&
                                    j >= dropIndex &&
                                    j < frameIndex
                                ) {
                                    thumbWrappers[j].style.transform =
                                        'translateX(' + thumbSlotWidth + 'px)';
                                } else {
                                    thumbWrappers[j].style.transform = '';
                                }
                            }
                        }
                    };

                    const onMouseUp = () => {
                        document.removeEventListener('mousemove', onMouseMove);
                        document.removeEventListener('mouseup', onMouseUp);

                        if (isDragging) {
                            for (const tw of thumbWrappers) {
                                tw.style.transform = '';
                            }
                            thumbWrapper.classList.remove('kl-timeline__thumb--dragging');
                            this.params.onMoveFrame(frameIndex, dropIndex);
                        } else {
                            this.params.onSelectFrame(frameIndex);
                        }
                    };

                    document.addEventListener('mousemove', onMouseMove);
                    document.addEventListener('mouseup', onMouseUp);
                };
            })(i);

            this.thumbnailStrip.append(thumbWrapper);
        }
    }

    getElement(): HTMLElement {
        return this.rootEl;
    }

    getHeight(): number {
        return TIMELINE_HEIGHT;
    }

    destroy(): void {
        for (const fn of this.cleanupFns) {
            fn();
        }
        this.cleanupFns = [];
        this.thumbCanvases = [];
    }
}
