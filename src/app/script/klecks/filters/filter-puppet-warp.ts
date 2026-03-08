/**
 * Puppet Warp Filter
 *
 * Interactive mesh-based image deformation tool.
 * Users place pins and drag them to warp the image.
 */
import { BB } from '../../bb/bb';
import { TFilterApply, TFilterGetDialogParam, TFilterGetDialogResult } from '../kl-types';
import { LANG } from '../../language/language';
import { Preview } from '../ui/project-viewport/preview';
import { TProjectViewportProject } from '../ui/project-viewport/project-viewport';
import { css, throwIfNull } from '../../bb/base/base';
import { testIsSmall } from '../ui/utils/test-is-small';
import { getPreviewHeight, getPreviewWidth, MEDIUM_PREVIEW } from '../ui/utils/preview-size';
import { KlSlider } from '../ui/components/kl-slider';
import { Checkbox } from '../ui/components/checkbox';
import { canvasToLayerTiles } from '../history/push-helpers/canvas-to-layer-tiles';
import { createMesh, deformMesh, TMesh, TPin } from './puppet-warp/puppet-warp-mesh';
import { renderWarpedImage, drawMeshWireframe } from './puppet-warp/puppet-warp-render';
import { EVENT_RES_MS } from './filters-consts';

export type TFilterPuppetWarpInput = {
    pins: { ox: number; oy: number; x: number; y: number }[];
    meshDensity: number;
};

const PIN_RADIUS = 6;
const PIN_HIT_RADIUS = 12;

// Per-layer saved state for pin persistence
type TSavedWarpState = {
    pins: { ox: number; oy: number; x: number; y: number }[];
    meshDensity: number;
    width: number;
    height: number;
};
const savedStateMap = new Map<string, TSavedWarpState>();

/**
 * Copy puppet warp state from one layer to another (for layer duplication).
 */
export function copyPuppetWarpState(srcLayerId: string, dstLayerId: string): void {
    const srcState = savedStateMap.get(srcLayerId);
    if (srcState) {
        savedStateMap.set(dstLayerId, {
            pins: srcState.pins.map((p) => ({ ...p })),
            meshDensity: srcState.meshDensity,
            width: srcState.width,
            height: srcState.height,
        });
    }
}

/**
 * Clear puppet warp state for a layer (for layer deletion).
 */
export function clearPuppetWarpState(layerId: string): void {
    savedStateMap.delete(layerId);
}

export const filterPuppetWarp = {
    getDialog(params: TFilterGetDialogParam) {
        const context = params.context;
        const klCanvas = params.klCanvas;
        if (!context || !klCanvas) {
            return false;
        }

        const isSmall = testIsSmall();
        const layers = klCanvas.getLayers();
        const selectedLayerIndex = throwIfNull(klCanvas.getLayerIndex(context.canvas));
        const currentLayerId = layers[selectedLayerIndex].id;

        const rootEl = BB.el();
        const result: TFilterGetDialogResult<TFilterPuppetWarpInput> = {
            element: rootEl,
        };
        if (!isSmall) {
            result.width = MEDIUM_PREVIEW.width;
        }

        // Restore saved state for this layer if canvas size matches
        const layerState = savedStateMap.get(currentLayerId);
        const canRestore = layerState &&
            layerState.width === context.canvas.width &&
            layerState.height === context.canvas.height &&
            layerState.pins.length > 0;

        // State
        let meshDensity = canRestore ? layerState!.meshDensity : 8;
        let pins: TPin[] = canRestore
            ? layerState!.pins.map((p, i) => ({ id: i, ox: p.ox, oy: p.oy, x: p.x, y: p.y }))
            : [];
        let nextPinId = pins.length;
        let mesh: TMesh = createMesh(context.canvas.width, context.canvas.height, meshDensity);
        let showMesh = true;
        let draggedPin: TPin | null = null;
        let dragStartX = 0;
        let dragStartY = 0;
        let dragPinStartX = 0;
        let dragPinStartY = 0;

        // Source image copy (never modified)
        const sourceCanvas = BB.canvas(context.canvas.width, context.canvas.height);
        const sourceCtx = BB.ctx(sourceCanvas);
        sourceCtx.drawImage(context.canvas, 0, 0);

        // Output canvas for warped result
        const outputCanvas = BB.canvas(context.canvas.width, context.canvas.height);

        // Pin overlay canvas
        const pinCanvas = BB.canvas(context.canvas.width, context.canvas.height);

        function updateWarp(): void {
            deformMesh(mesh, pins);
            renderWarpedImage(outputCanvas, sourceCanvas, mesh);

            // Draw pin/mesh overlay
            const pctx = BB.ctx(pinCanvas);
            pctx.clearRect(0, 0, pinCanvas.width, pinCanvas.height);

            // Draw warped image onto pin canvas
            pctx.drawImage(outputCanvas, 0, 0);

            // Draw mesh wireframe
            if (showMesh) {
                drawMeshWireframe(pctx, mesh, 'rgba(0, 150, 255, 0.25)', 0.5);
            }

            // Draw pins
            for (const pin of pins) {
                pctx.beginPath();
                pctx.arc(pin.x, pin.y, PIN_RADIUS, 0, Math.PI * 2);
                pctx.fillStyle = 'rgba(255, 100, 50, 0.8)';
                pctx.fill();
                pctx.strokeStyle = '#fff';
                pctx.lineWidth = 1.5;
                pctx.stroke();

                // Draw small connection line from original to current
                if (Math.abs(pin.x - pin.ox) > 1 || Math.abs(pin.y - pin.oy) > 1) {
                    pctx.beginPath();
                    pctx.moveTo(pin.ox, pin.oy);
                    pctx.lineTo(pin.x, pin.y);
                    pctx.strokeStyle = 'rgba(255, 100, 50, 0.4)';
                    pctx.lineWidth = 1;
                    pctx.stroke();
                }
            }

            preview.render();
        }

        function rebuildMesh(): void {
            mesh = createMesh(context.canvas.width, context.canvas.height, meshDensity);
            updateWarp();
        }

        // ---- Controls ----
        const controlsEl = BB.el({
            parent: rootEl,
            css: {
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                marginBottom: '5px',
            },
        });

        const densitySlider = new KlSlider({
            label: LANG('filter-puppet-warp-density'),
            width: isSmall ? 150 : 200,
            height: 30,
            min: 3,
            max: 20,
            value: meshDensity,
            eventResMs: EVENT_RES_MS * 2,
            onChange: (val) => {
                meshDensity = Math.round(val);
                rebuildMesh();
            },
        });
        controlsEl.append(densitySlider.getElement());

        const meshToggle = new Checkbox({
            init: showMesh,
            label: LANG('filter-puppet-warp-show-mesh'),
            callback: (val) => {
                showMesh = val;
                updateWarp();
            },
            name: 'show-mesh',
        });
        controlsEl.append(meshToggle.getElement());

        // Clear Pins button
        const clearPinsBtn = BB.el({
            tagName: 'button',
            content: 'Clear Pins',
            css: {
                fontSize: '12px',
                padding: '2px 8px',
                cursor: 'pointer',
            },
            onClick: () => {
                pins = [];
                nextPinId = 0;
                updatePinCount();
                updateWarp();
            },
        });
        controlsEl.append(clearPinsBtn);

        const pinCountEl = BB.el({
            content: 'Pins: ' + pins.length,
            css: {
                fontSize: '12px',
                opacity: '0.7',
                marginLeft: 'auto',
            },
        });
        controlsEl.append(pinCountEl);

        // ---- Preview ----
        const previewLayerArr: TProjectViewportProject['layers'] = layers.map((item, i) => {
            return {
                image: i === selectedLayerIndex ? pinCanvas : item.context.canvas,
                isVisible: item.isVisible,
                opacity: item.opacity,
                mixModeStr: item.mixModeStr,
                hasClipping: false,
            };
        });

        const previewWidth = getPreviewWidth(isSmall);
        const previewHeight = getPreviewHeight(isSmall);

        const preview = new Preview({
            width: previewWidth,
            height: previewHeight,
            project: {
                width: context.canvas.width,
                height: context.canvas.height,
                layers: previewLayerArr,
            },
            hasEditMode: true,
        });
        css(preview.getElement(), {
            overflow: 'hidden',
            marginLeft: '-20px',
            marginRight: '-20px',
        });
        rootEl.append(preview.getElement());

        // ---- Pin interaction overlay ----
        const overlayEl = BB.el({
            css: {
                position: 'absolute',
                left: '0',
                top: '0',
                width: '100%',
                height: '100%',
                cursor: 'crosshair',
                zIndex: '1',
            },
        });
        preview.getElement().append(overlayEl);

        function screenToImage(screenX: number, screenY: number): { x: number; y: number } | null {
            const previewEl = preview.getElement();
            const rect = previewEl.getBoundingClientRect();
            const transform = preview.getTransform();

            // Convert screen coords to preview-local coords
            const localX = screenX - rect.left;
            const localY = screenY - rect.top;

            // Convert to image space using the viewport transform
            const scale = transform.scale;
            const imgX = (localX - transform.x) / scale;
            const imgY = (localY - transform.y) / scale;

            return { x: imgX, y: imgY };
        }

        function findPinAt(imgX: number, imgY: number): TPin | null {
            const transform = preview.getTransform();
            const hitRadius = PIN_HIT_RADIUS / transform.scale;

            for (let i = pins.length - 1; i >= 0; i--) {
                const pin = pins[i];
                const dx = pin.x - imgX;
                const dy = pin.y - imgY;
                if (dx * dx + dy * dy < hitRadius * hitRadius) {
                    return pin;
                }
            }
            return null;
        }

        function updatePinCount(): void {
            pinCountEl.textContent = 'Pins: ' + pins.length;
        }

        // Pointer handling
        let isPointerDown = false;

        overlayEl.addEventListener('pointerdown', (e: PointerEvent) => {
            if (e.button !== 0) return; // left click only
            e.preventDefault();
            overlayEl.setPointerCapture(e.pointerId);

            const imgPos = screenToImage(e.clientX, e.clientY);
            if (!imgPos) return;

            // Check if clicking on an existing pin
            const existingPin = findPinAt(imgPos.x, imgPos.y);

            if (existingPin) {
                // Start dragging
                draggedPin = existingPin;
                dragStartX = e.clientX;
                dragStartY = e.clientY;
                dragPinStartX = existingPin.x;
                dragPinStartY = existingPin.y;
                overlayEl.style.cursor = 'grabbing';
            } else {
                // Add new pin
                const newPin: TPin = {
                    id: nextPinId++,
                    ox: imgPos.x,
                    oy: imgPos.y,
                    x: imgPos.x,
                    y: imgPos.y,
                };
                pins.push(newPin);
                updatePinCount();

                // Start dragging the new pin immediately
                draggedPin = newPin;
                dragStartX = e.clientX;
                dragStartY = e.clientY;
                dragPinStartX = newPin.x;
                dragPinStartY = newPin.y;
                overlayEl.style.cursor = 'grabbing';
            }

            isPointerDown = true;
            updateWarp();
        });

        overlayEl.addEventListener('pointermove', (e: PointerEvent) => {
            if (!isPointerDown || !draggedPin) return;

            const transform = preview.getTransform();
            const dx = (e.clientX - dragStartX) / transform.scale;
            const dy = (e.clientY - dragStartY) / transform.scale;

            draggedPin.x = dragPinStartX + dx;
            draggedPin.y = dragPinStartY + dy;

            updateWarp();
        });

        overlayEl.addEventListener('pointerup', (e: PointerEvent) => {
            isPointerDown = false;
            draggedPin = null;
            overlayEl.style.cursor = 'crosshair';
        });

        // Right-click to remove pin
        overlayEl.addEventListener('contextmenu', (e: MouseEvent) => {
            e.preventDefault();
            const imgPos = screenToImage(e.clientX, e.clientY);
            if (!imgPos) return;

            const pin = findPinAt(imgPos.x, imgPos.y);
            if (pin) {
                pins = pins.filter((p) => p.id !== pin.id);
                updatePinCount();
                updateWarp();
            }
        });

        // Initial render
        updateWarp();

        // ---- Instruction text ----
        const instructionEl = BB.el({
            content: 'Click to place pins. Drag pins to warp. Right-click pin to remove.',
            parent: rootEl,
            css: {
                fontSize: '12px',
                opacity: '0.6',
                textAlign: 'center',
                marginTop: '5px',
            },
        });

        // ---- Result ----
        const destroy = () => {
            densitySlider.destroy();
            meshToggle.destroy();
            preview.destroy();
            BB.freeCanvas(sourceCanvas);
            BB.freeCanvas(outputCanvas);
            BB.freeCanvas(pinCanvas);
        };

        result.destroy = destroy;
        result.getInput = (): TFilterPuppetWarpInput => {
            // Save state for next use.
            // After applying, the image is warped, so the current (x,y)
            // becomes the new "original" position for next time.
            const pinData = pins.map((p) => ({
                ox: p.ox,
                oy: p.oy,
                x: p.x,
                y: p.y,
            }));
            savedStateMap.set(currentLayerId, {
                pins: pins.map((p) => ({
                    ox: p.x,  // warped position becomes new original
                    oy: p.y,
                    x: p.x,
                    y: p.y,
                })),
                meshDensity,
                width: context.canvas.width,
                height: context.canvas.height,
            });

            destroy();
            return {
                pins: pinData,
                meshDensity,
            };
        };

        return result;
    },

    apply(params: TFilterApply<TFilterPuppetWarpInput>): boolean {
        const context = params.layer.context;
        const klHistory = params.klHistory;
        const input = params.input;

        if (!context || !input) {
            return false;
        }

        // No pins = no change, but not an error
        if (input.pins.length === 0) {
            return true;
        }

        // Rebuild mesh and deform
        const width = context.canvas.width;
        const height = context.canvas.height;
        const mesh = createMesh(width, height, input.meshDensity);

        const pins: TPin[] = input.pins.map((p, i) => ({
            id: i,
            ox: p.ox,
            oy: p.oy,
            x: p.x,
            y: p.y,
        }));

        deformMesh(mesh, pins);

        // Render warped image
        const sourceCanvas = BB.canvas(width, height);
        const sourceCtx = BB.ctx(sourceCanvas);
        sourceCtx.drawImage(context.canvas, 0, 0);

        const outputCanvas = BB.canvas(width, height);
        renderWarpedImage(outputCanvas, sourceCanvas, mesh);

        // Apply to layer
        context.clearRect(0, 0, width, height);
        context.drawImage(outputCanvas, 0, 0);

        BB.freeCanvas(sourceCanvas);
        BB.freeCanvas(outputCanvas);

        // Push history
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
            klHistory.push({ layerMap });
        }
        return true;
    },
};
