import { BB } from '../../bb/bb';
import { TFilterApply, TFilterGetDialogParam, TFilterGetDialogResult } from '../kl-types';
import { LANG } from '../../language/language';
import { KlSlider } from '../ui/components/kl-slider';
import { Checkbox } from '../ui/components/checkbox';
import { EVENT_RES_MS } from './filters-consts';
import { css, throwIfNull } from '../../bb/base/base';
import { Preview } from '../ui/project-viewport/preview';
import { testIsSmall } from '../ui/utils/test-is-small';
import { getPreviewHeight, getPreviewWidth } from '../ui/utils/preview-size';
import { canvasToLayerTiles } from '../history/push-helpers/canvas-to-layer-tiles';

export type TFilterPixelArtInput = {
    size: number;
    applyBelow: boolean;
    autoPixelate: boolean;
};

export function pixelate(
    targetCtx: CanvasRenderingContext2D,
    sourceCanvas: HTMLCanvasElement,
    size: number,
): void {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const scaledW = Math.max(1, Math.ceil(w / size));
    const scaledH = Math.max(1, Math.ceil(h / size));

    const tempCanvas = BB.canvas(scaledW, scaledH);
    const tempCtx = BB.ctx(tempCanvas);

    // Scale down with no smoothing
    tempCtx.imageSmoothingEnabled = false;
    tempCtx.drawImage(sourceCanvas, 0, 0, scaledW, scaledH);

    // Scale back up with no smoothing
    targetCtx.clearRect(0, 0, w, h);
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.drawImage(tempCanvas, 0, 0, w, h);
    targetCtx.imageSmoothingEnabled = true;

    BB.freeCanvas(tempCanvas);
}

export const filterPixelArt = {
    getDialog(params: TFilterGetDialogParam) {
        const context = params.context;
        const klCanvas = params.klCanvas;
        if (!context || !klCanvas) {
            return false;
        }

        const layers = klCanvas.getLayers();
        const selectedLayerIndex = throwIfNull(klCanvas.getLayerIndex(context.canvas));

        const rootEl = BB.el();
        const result: TFilterGetDialogResult<TFilterPixelArtInput> = {
            element: rootEl,
        };
        const isSmall = testIsSmall();
        if (!isSmall) {
            result.width = getPreviewWidth(isSmall);
        }

        const settingsObj: TFilterPixelArtInput = {
            size: params.autoPixelate?.size ?? 8,
            applyBelow: false,
            autoPixelate: params.autoPixelate?.enabled ?? false,
        };

        const sizeSlider = new KlSlider({
            label: LANG('filter-pixel-art-size'),
            width: 300,
            height: 30,
            min: 2,
            max: 64,
            value: settingsObj.size,
            eventResMs: EVENT_RES_MS,
            onChange: (value) => {
                settingsObj.size = Math.round(value);
                updatePreview();
            },
        });
        sizeSlider.getElement().style.marginBottom = '10px';
        rootEl.append(sizeSlider.getElement());

        const applyBelowCheckbox = new Checkbox({
            init: settingsObj.applyBelow,
            label: LANG('filter-pixel-art-all-below'),
            allowTab: true,
            callback: (v) => {
                settingsObj.applyBelow = v;
                updatePreview();
            },
            css: {
                marginBottom: '10px',
            },
            name: 'pixel-art-all-below',
        });
        rootEl.append(applyBelowCheckbox.getElement());

        const autoPixelateCheckbox = new Checkbox({
            init: settingsObj.autoPixelate,
            label: LANG('filter-pixel-art-auto'),
            allowTab: true,
            callback: (v) => {
                settingsObj.autoPixelate = v;
            },
            css: {
                marginBottom: '10px',
            },
            name: 'pixel-art-auto',
        });
        rootEl.append(autoPixelateCheckbox.getElement());

        // Create preview canvases for each layer that could be pixelated
        const previewCanvases: HTMLCanvasElement[] = layers.map((item) => {
            const c = BB.canvas(item.context.canvas.width, item.context.canvas.height);
            return c;
        });
        const previewLayerArr = layers.map((item, i) => {
            return {
                image: previewCanvases[i],
                isVisible: item.isVisible,
                opacity: item.opacity,
                mixModeStr: item.mixModeStr,
                hasClipping: false,
            };
        });

        const preview = new Preview({
            width: getPreviewWidth(isSmall),
            height: getPreviewHeight(isSmall),
            project: {
                width: context.canvas.width,
                height: context.canvas.height,
                layers: previewLayerArr,
            },
        });
        css(preview.getElement(), {
            marginLeft: '-20px',
            marginRight: '-20px',
        });
        rootEl.append(preview.getElement());

        function updatePreview(): void {
            for (let i = 0; i < layers.length; i++) {
                const pCtx = BB.ctx(previewCanvases[i]);
                if (settingsObj.applyBelow ? i <= selectedLayerIndex : i === selectedLayerIndex) {
                    pixelate(pCtx, layers[i].context.canvas, settingsObj.size);
                } else {
                    pCtx.clearRect(0, 0, previewCanvases[i].width, previewCanvases[i].height);
                    pCtx.drawImage(layers[i].context.canvas, 0, 0);
                }
            }
            preview.render();
        }
        updatePreview();
        preview.render();

        result.destroy = (): void => {
            sizeSlider.destroy();
            applyBelowCheckbox.destroy();
            autoPixelateCheckbox.destroy();
            preview.destroy();
            previewCanvases.forEach((c) => BB.freeCanvas(c));
        };
        result.getInput = function (): TFilterPixelArtInput {
            result.destroy!();
            return BB.copyObj(settingsObj);
        };
        return result;
    },

    apply(params: TFilterApply<TFilterPixelArtInput>): boolean {
        const context = params.layer.context;
        const klCanvas = params.klCanvas;
        const klHistory = params.klHistory;
        if (!context || !klCanvas) {
            return false;
        }

        const layers = klCanvas.getLayers();
        const selectedLayerIndex = throwIfNull(klCanvas.getLayerIndex(context.canvas));

        if (params.input.applyBelow) {
            for (let i = 0; i <= selectedLayerIndex; i++) {
                pixelate(layers[i].context, layers[i].context.canvas, params.input.size);
            }
        } else {
            pixelate(context, context.canvas, params.input.size);
        }

        {
            const layerMap = Object.fromEntries(
                layers.map((layerItem, i) => {
                    if (params.input.applyBelow ? i <= selectedLayerIndex : layerItem.id === params.layer.id) {
                        return [
                            layerItem.id,
                            {
                                tiles: canvasToLayerTiles(layerItem.context.canvas),
                            },
                        ];
                    }

                    return [layerItem.id, {}];
                }),
            );
            klHistory.push({
                layerMap,
            });
        }
        return true;
    },
};
