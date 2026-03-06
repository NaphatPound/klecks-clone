import { KlCanvas } from '../../canvas/kl-canvas';
import { Easel } from './easel';
import { BB } from '../../../bb/bb';
import { throwIfNull } from '../../../bb/base/base';
import { TLayerTransform } from '../../animation/animation-controller';

export type TEaselProjectUpdaterParams<T extends string> = {
    klCanvas: KlCanvas;
    easel: Easel<T>;
};

/**
 * Allows KlCanvas to be rendered by Easel.
 * Call update when KlCanvas changed (added layer, moved layer, removed layer, changed selection, redo/undo)
 */
export class EaselProjectUpdater<T extends string> {
    private readonly klCanvas: KlCanvas;
    private readonly easel: Easel<T>;
    private readonly compositeCanvas = BB.canvas(1, 1);
    private layerTransform: TLayerTransform | undefined;

    // ----------------------------------- public -----------------------------------
    constructor(p: TEaselProjectUpdaterParams<T>) {
        this.klCanvas = p.klCanvas;
        this.easel = p.easel;
        this.update();
    }

    setLayerTransform(transform: TLayerTransform | undefined): void {
        this.layerTransform = transform;
    }

    update(): void {
        const width = this.klCanvas.getWidth();
        const height = this.klCanvas.getHeight();
        let layers = this.klCanvas.getLayersFast().map((layer) => {
            return {
                image: layer.compositeObj
                    ? () => {
                          if (
                              this.compositeCanvas.width != width ||
                              this.compositeCanvas.height != height
                          ) {
                              this.compositeCanvas.width = width;
                              this.compositeCanvas.height = height;
                          }
                          const ctx = this.compositeCanvas.getContext('2d')!;
                          ctx.clearRect(0, 0, width, height);
                          ctx.drawImage(layer.canvas, 0, 0);
                          layer.compositeObj?.draw(
                              throwIfNull(this.compositeCanvas.getContext('2d')),
                          );
                          return this.compositeCanvas;
                      }
                    : layer.canvas,
                isVisible: layer.isVisible,
                opacity: layer.opacity,
                mixModeStr: layer.mixModeStr,
                hasClipping: false,
            };
        });
        if (this.layerTransform) {
            layers = this.layerTransform(layers);
        }
        this.easel.setProject({
            width,
            height,
            layers,
            selection: this.klCanvas.getSelection(),
        });
    }

    // if you're not rendering easel for a while
    freeCompositeCanvas(): void {
        this.compositeCanvas.width = 1;
        this.compositeCanvas.height = 1;
    }
}
