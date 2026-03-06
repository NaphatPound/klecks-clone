import { BB } from '../../bb/bb';
import { css } from '../../bb/base/base';
import { KlCanvas } from '../canvas/kl-canvas';
import { showModal } from '../ui/modals/base/showModal';
import { LANG } from '../../language/language';
import { saveAs } from '../../bb/base/save-as';
import { Select } from '../ui/components/select';
import { TAnimationExportFormat } from './animation-types';
import { exportGif, exportSpriteSheet, exportApng, exportPngZip } from './animation-export';

export function showAnimationExportDialog(p: {
    target: HTMLElement;
    klCanvas: KlCanvas;
    fps: number;
}): void {
    let selectedFormat: TAnimationExportFormat = 'gif';
    let selectedScale = 1;

    const contentDiv = BB.el({
        css: {
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            minWidth: '200px',
        },
    });

    // Format selector
    const formatLabel = BB.el({
        content: LANG('animation-export') + ' Format',
        css: { fontSize: '14px', fontWeight: 'bold' },
    });

    const formatSelect = new Select<TAnimationExportFormat>({
        optionArr: [
            ['gif', LANG('animation-export-gif')],
            ['spritesheet', LANG('animation-export-spritesheet')],
            ['apng', LANG('animation-export-apng')],
            ['png-zip', LANG('animation-export-png-zip')],
        ],
        onChange: (val) => {
            selectedFormat = val;
        },
    });

    // Scale selector
    const scaleLabel = BB.el({
        content: LANG('animation-export-scale'),
        css: { fontSize: '14px' },
    });

    const scaleSelect = new Select<string>({
        optionArr: [
            ['1', '1x'],
            ['0.5', '0.5x'],
            ['0.25', '0.25x'],
        ],
        onChange: (val) => {
            selectedScale = parseFloat(val);
        },
    });

    // FPS display
    const fpsInfo = BB.el({
        content: LANG('animation-fps') + ': ' + p.fps,
        css: { fontSize: '13px', color: '#666' },
    });

    // Status
    const statusEl = BB.el({
        css: { fontSize: '13px', color: '#666' },
    });

    contentDiv.append(
        formatLabel,
        formatSelect.getElement(),
        scaleLabel,
        scaleSelect.getElement(),
        fpsInfo,
        statusEl,
    );

    showModal({
        target: p.target,
        message: LANG('animation-export'),
        div: contentDiv,
        buttons: ['Ok', 'Cancel'],
        clickOnEnter: 'Ok',
        callback: async (result) => {
            if (result !== 'Ok') {
                return;
            }

            try {
                let blob: Blob;
                let filename: string;

                if (selectedFormat === 'gif') {
                    blob = await exportGif(p.klCanvas, p.fps, selectedScale);
                    filename = 'animation.gif';
                } else if (selectedFormat === 'spritesheet') {
                    blob = await exportSpriteSheet(p.klCanvas, selectedScale);
                    filename = 'spritesheet.png';
                } else if (selectedFormat === 'png-zip') {
                    blob = await exportPngZip(p.klCanvas, selectedScale);
                    filename = 'animation-frames.zip';
                } else {
                    blob = await exportApng(p.klCanvas, p.fps, selectedScale);
                    filename = 'animation.png';
                }

                await saveAs(blob, filename, false);
            } catch (e) {
                console.error('Animation export failed:', e);
                alert('Animation export failed: ' + (e instanceof Error ? e.message : e));
            }
        },
    });
}
