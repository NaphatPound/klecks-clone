import { BB } from '../../bb/bb';
import { TFilterApply, TFilterGetDialogParam, TFilterGetDialogResult } from '../kl-types';
import { LANG } from '../../language/language';
import { KlSlider } from '../ui/components/kl-slider';
import { Checkbox } from '../ui/components/checkbox';
import { ColorOptions } from '../ui/components/color-options';
import { EVENT_RES_MS } from './filters-consts';
import { css, throwIfNull } from '../../bb/base/base';
import { Preview } from '../ui/project-viewport/preview';
import { getPreviewHeight, getPreviewWidth } from '../ui/utils/preview-size';
import { testIsSmall } from '../ui/utils/test-is-small';
import { canvasToLayerTiles } from '../history/push-helpers/canvas-to-layer-tiles';

export type TFilterBorderEffectInput = {
    thickness: number; // 1-50
    color: string; // rgb() string
    opacity: number; // 0-1
    antiAliasing: boolean;
    autoBorder?: boolean;
};

function parseRgbStr(color: string): { r: number; g: number; b: number } {
    const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    return m ? { r: parseInt(m[1]), g: parseInt(m[2]), b: parseInt(m[3]) } : { r: 0, g: 0, b: 0 };
}

export function drawBorderEffect(
    ctx: CanvasRenderingContext2D,
    settings: TFilterBorderEffectInput,
): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    if (w === 0 || h === 0) {
        return;
    }

    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;
    const thickness = Math.round(settings.thickness);
    const { r, g, b } = parseRgbStr(settings.color);

    const originalAlpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
        originalAlpha[i] = data[i * 4 + 3];
    }

    const hDistSq = new Int32Array(w * h);
    const INF = thickness + 2;

    for (let y = 0; y < h; y++) {
        const off = y * w;
        let d = INF;
        for (let x = 0; x < w; x++) {
            if (originalAlpha[off + x] > 0) {
                d = 0;
            } else {
                d = d < INF ? d + 1 : INF;
            }
            hDistSq[off + x] = d * d;
        }
        d = INF;
        for (let x = w - 1; x >= 0; x--) {
            if (originalAlpha[off + x] > 0) {
                d = 0;
            } else {
                d = d < INF ? d + 1 : INF;
            }
            const dSq = d * d;
            if (dSq < hDistSq[off + x]) {
                hDistSq[off + x] = dSq;
            }
        }
    }

    const distSq = new Int32Array(w * h);
    const thickPlus = thickness + 1;
    const INFSQ = INF * INF;
    for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
            let best = INFSQ;
            const yMin = Math.max(0, y - thickPlus);
            const yMax = Math.min(h - 1, y + thickPlus);
            for (let ky = yMin; ky <= yMax; ky++) {
                const dy = y - ky;
                const val = hDistSq[ky * w + x] + dy * dy;
                if (val < best) {
                    best = val;
                    if (best === 0) break;
                }
            }
            distSq[y * w + x] = best;
        }
    }

    const borderCanvas = BB.canvas(w, h);
    const borderCtx = BB.ctx(borderCanvas);
    const borderData = borderCtx.createImageData(w, h);
    const bd = borderData.data;

    const thickSq = thickness * thickness;
    const aaRange = settings.antiAliasing ? Math.max(1.0, thickness * 0.5) : 0;
    const innerThickSq = settings.antiAliasing
        ? (thickness - aaRange) * (thickness - aaRange)
        : 0;

    for (let i = 0; i < w * h; i++) {
        const dSq = distSq[i];
        if (dSq > 0 && dSq <= thickSq && originalAlpha[i] < 255) {
            let alpha = 255;
            if (settings.antiAliasing && dSq > innerThickSq) {
                const dist = Math.sqrt(dSq);
                alpha = Math.round(255 * Math.max(0, thickness - dist) / aaRange);
            }
            alpha = Math.min(255, alpha);
            if (alpha > 0) {
                const pixIdx = i * 4;
                bd[pixIdx] = r;
                bd[pixIdx + 1] = g;
                bd[pixIdx + 2] = b;
                bd[pixIdx + 3] = Math.round(alpha * settings.opacity);
            }
        }
    }

    borderCtx.putImageData(borderData, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(borderCanvas, 0, 0);
    ctx.restore();
    BB.freeCanvas(borderCanvas);
}

export const filterBorderEffect = {
    getDialog(params: TFilterGetDialogParam) {
        const context = params.context;
        const klCanvas = params.klCanvas;
        if (!context || !klCanvas) {
            return false;
        }

        const layers = klCanvas.getLayers();
        const selectedLayerIndex = throwIfNull(klCanvas.getLayerIndex(context.canvas));

        const rootEl = BB.el();
        const result: TFilterGetDialogResult<TFilterBorderEffectInput> = {
            element: rootEl,
        };
        const isSmall = testIsSmall();
        if (!isSmall) {
            result.width = getPreviewWidth(isSmall);
        }

        const settingsObj: TFilterBorderEffectInput = {
            thickness: params.autoBorder?.thickness ?? 3,
            color: params.autoBorder?.color ?? 'rgb(0, 0, 0)',
            opacity: params.autoBorder?.opacity ?? 1,
            antiAliasing: params.autoBorder?.antiAliasing ?? true,
            autoBorder: params.autoBorder?.enabled ?? false,
        };

        let selectedRgbaObj = { r: 0, g: 0, b: 0, a: 1 };

        const thicknessSlider = new KlSlider({
            label: LANG('filter-border-effect-thickness'),
            width: 300,
            height: 30,
            min: 1,
            max: 50,
            value: settingsObj.thickness,
            eventResMs: EVENT_RES_MS,
            onChange: (value) => {
                settingsObj.thickness = Math.round(value);
                updatePreview();
            },
        });
        thicknessSlider.getElement().style.marginBottom = '10px';
        rootEl.append(thicknessSlider.getElement());

        const colorOptionsArr = [
            { r: 0, g: 0, b: 0, a: 1 },
            { r: 255, g: 255, b: 255, a: 1 },
        ];
        colorOptionsArr.push({
            r: params.currentColorRgb.r,
            g: params.currentColorRgb.g,
            b: params.currentColorRgb.b,
            a: 1,
        });
        colorOptionsArr.push({
            r: params.secondaryColorRgb.r,
            g: params.secondaryColorRgb.g,
            b: params.secondaryColorRgb.b,
            a: 1,
        });

        const colorOptions = new ColorOptions({
            label: LANG('shape-stroke'),
            colorArr: colorOptionsArr,
            onChange: function (rgbaObj) {
                selectedRgbaObj = rgbaObj!;
                settingsObj.color = BB.ColorConverter.toRgbStr(selectedRgbaObj);
                updatePreview();
            },
        });

        const opacitySlider = new KlSlider({
            label: LANG('opacity'),
            width: 300,
            height: 30,
            min: 1 / 100,
            max: 1,
            value: settingsObj.opacity,
            eventResMs: EVENT_RES_MS,
            toValue: (displayValue) => displayValue / 100,
            toDisplayValue: (value) => value * 100,
            onChange: (value) => {
                settingsObj.opacity = value;
                updatePreview();
            },
        });
        opacitySlider.getElement().style.marginBottom = '10px';

        const aaCheckbox = new Checkbox({
            init: settingsObj.antiAliasing,
            label: 'Anti-aliasing',
            callback: (val) => {
                settingsObj.antiAliasing = val;
                updatePreview();
            },
            allowTab: true,
            name: 'border-effect-aa',
        });

        const autoBorderCheckbox = new Checkbox({
            init: settingsObj.autoBorder ?? false,
            label: LANG('filter-border-effect-auto'),
            callback: (val) => {
                settingsObj.autoBorder = val;
            },
            allowTab: true,
            css: {
                marginBottom: '10px',
            },
            name: 'border-effect-auto',
        });

        const row = BB.el({
            css: {
                display: 'flex',
                alignItems: 'center',
                marginBottom: '10px',
            },
        });
        row.append(
            colorOptions.getElement(),
            BB.el({ css: { flexGrow: '1' } }),
            aaCheckbox.getElement(),
        );

        rootEl.append(opacitySlider.getElement(), row, autoBorderCheckbox.getElement());

        const previewCanvas = BB.canvas(context.canvas.width, context.canvas.height);
        const previewCtx = BB.ctx(previewCanvas);
        const previewLayerArr = layers.map((item, i) => {
            return {
                image: i === selectedLayerIndex ? previewCanvas : item.context.canvas,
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
            previewCtx.save();
            previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
            previewCtx.drawImage(context.canvas, 0, 0);
            drawBorderEffect(previewCtx, settingsObj);
            previewCtx.restore();
            preview.render();
        }
        updatePreview();
        preview.render();

        result.destroy = (): void => {
            thicknessSlider.destroy();
            opacitySlider.destroy();
            aaCheckbox.destroy();
            autoBorderCheckbox.destroy();
            colorOptions.destroy();
            preview.destroy();
            BB.freeCanvas(previewCanvas);
        };
        result.getInput = function (): TFilterBorderEffectInput {
            result.destroy!();
            return BB.copyObj(settingsObj);
        };
        return result;
    },

    apply(params: TFilterApply<TFilterBorderEffectInput>): boolean {
        const context = params.layer.context;
        const klCanvas = params.klCanvas;
        const klHistory = params.klHistory;
        if (!context || !klCanvas) {
            return false;
        }

        drawBorderEffect(context, params.input);

        {
            const layerMap = Object.fromEntries(
                params.klCanvas.getLayers().map((layerItem) => {
                    if (layerItem.id === params.layer.id) {
                        return [
                            layerItem.id,
                            {
                                tiles: canvasToLayerTiles(params.layer.canvas),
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
