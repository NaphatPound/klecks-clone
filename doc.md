# Klecks - Project Documentation

## Overview

**Klecks** is an open-source, browser-based painting application created by **bitbof**. It is the community-funded release of the [Kleki](https://kleki.com/) online painting app. Klecks supports desktop, tablet, and mobile devices with features comparable to desktop painting software.

- **License**: MIT
- **Language**: TypeScript (strict mode)
- **Bundler**: Parcel 2.16.4
- **Browser Support**: Chrome 61+, Firefox 60+, iOS Safari 9+ (~99.8% coverage)

---

## Key Features

- **Brushes**: Pen, Blend, Sketchy, Pixel, Chemy, Smudge, Eraser (7 types with pressure sensitivity and alpha textures)
- **Tools**: Selection, Paint Bucket, Text, Shapes (rect/ellipse/line), Gradient, Eyedropper, Hand/Zoom
- **Layers**: Up to 16 layers with 16 blend modes (normal, multiply, screen, overlay, etc.)
- **Filters**: 20+ WebGL/CPU filters — blur, curves, distort, noise, tilt-shift, unsharp mask, perspective, etc.
- **Editing**: Transform, crop/expand, resize, flip, rotate
- **File Formats**: PSD import/export (via `ag-psd`), PNG export, IndexedDB project storage
- **Pen Support**: Pressure sensitivity (size, opacity, scatter), stroke stabilizer
- **Touch Gestures**: Pinch zoom, double tap, multi-finger taps
- **Internationalization**: 21 languages
- **Themes**: Dark and light mode
- **Deployment**: Standalone app, embeddable widget, Docker container

---

## Directory Structure

```
klecks/
├── .github/                        # CI/CD workflows
├── examples/embed/                 # Embed usage examples
├── src/
│   ├── index.html                  # Standalone entry point
│   ├── embed.ts                    # Embed mode entry point
│   ├── help.html                   # Help page
│   ├── languages/                  # Translation source files (JSON5)
│   │   ├── _base-en.json5          #   English (master)
│   │   ├── de.json5, es.json5 ...  #   20+ language files
│   │   └── generate.js             #   Language build script
│   └── app/
│       ├── fonts/                  # Custom font files
│       ├── img/ui/                 # UI icons and images
│       ├── style/                  # SCSS stylesheets
│       │   ├── style.scss          #   Main styles
│       │   ├── embed.scss          #   Embed styles
│       │   ├── dark.scss           #   Dark theme
│       │   └── vars.scss           #   Variables/mixins
│       ├── languages/              # Generated language files (built)
│       └── script/                 # Main application code (~332 TS files)
│           ├── main-standalone.ts  #   Standalone entry
│           ├── main-embed.ts       #   Embed entry
│           ├── app/                #   App controller (KlApp)
│           ├── klecks/             #   Core painting engine
│           ├── bb/                 #   Base utility library
│           ├── fx-canvas/          #   WebGL effects engine
│           ├── embed/              #   Embed-specific code
│           ├── language/           #   Language system
│           ├── theme/              #   Theme switching
│           └── polyfills/          #   Browser compatibility
├── package.json
├── tsconfig.json
├── Dockerfile
└── docker-compose.yml
```

---

## Architecture

### Entry Points

| Entry | File | Purpose |
|-------|------|---------|
| Standalone | `src/index.html` → `main-standalone.ts` | Full app with IndexedDB storage, crash recovery |
| Embed | `src/embed.ts` → `main-embed.ts` | Lightweight widget for third-party sites, lazy-loads full bundle |
| Help | `src/help.html` | Help/documentation page |

### Core Modules

#### `app/` — Application Controller

- **`kl-app.ts`** (~2,300 lines): Main orchestrator. Manages project state, UI initialization, tool switching, layer management, import/export.
- **`kl-app-import-handler.ts`**: Handles file imports (PSD, PNG, JPG).
- **`kl-app-select.ts`**: Selection tool integration.
- **`console-api.ts`**: Debug/development console interface.

#### `klecks/` — Core Painting Engine

The heart of the application, organized into sub-modules:

| Sub-module | Purpose |
|------------|---------|
| `brushes/` | 7 brush implementations (PenBrush, BlendBrush, SketchyBrush, PixelBrush, ChemyBrush, SmudgeBrush, EraserBrush) with alpha textures and pressure support |
| `brushes-ui/` | Brush setting UIs and `BrushSettingService` |
| `canvas/` | `KlCanvas` — canvas controller with layer management, compositing, eyedropper |
| `filters/` | 25+ filters (WebGL and CPU), lazy-loaded. Includes curves editor, distort, blur, noise, perspective, etc. |
| `history/` | `KlHistory` — undo/redo with tile-based storage (256px tiles), max 20 steps, 1GB memory cap |
| `image-operations/` | High-level tools: shape drawing, gradient, flood fill, text rendering, grid |
| `select-tool/` | Multi-polygon selection with masking and path rendering |
| `storage/` | IndexedDB persistence, PSD read/write, PNG export, crash recovery, project format conversion |
| `ui/` | Full UI component library (see UI section below) |
| `events/` | `LineSmoothing`, `LineSanitizer` — input event processing pipeline |
| `utils/` | Shared utility functions |

#### `bb/` — Base Utility Library (bitbof)

Low-level utilities used throughout the app:

| Sub-module | Purpose |
|------------|---------|
| `base/` | DOM helpers, canvas utilities, browser detection, IndexedDB wrapper, localStorage |
| `color/` | RGB/HSV/CMYK color conversion |
| `input/` | `PointerListener`, `KeyListener`, event chain pipeline (pinch zoom, double tap, coalesced events) |
| `math/` | Vec2, Matrix, Line/Bezier/spline math, clamp/mix utilities |
| `multi-polygon/` | Polygon clipping operations (via `polygon-clipping` library) |
| `transform/` | 2D transformation utilities |

#### `fx-canvas/` — WebGL Effects Engine

GPU-accelerated image processing:

- `fx-canvas.ts`: Main WebGL API
- `filters/`: GLSL fragment shaders (blur, curves, distort, tilt-shift, etc.)
- `shaders/`: Shader utilities and programs
- Graceful fallback when WebGL is unavailable

---

## UI Organization

### Desktop Layout

- **Toolspace** (271px, left or right): Tool options, layer panel, settings
- **Easel** (center): Main canvas viewport with tool interaction

### Mobile Layout

- Adaptive layout for screens < 820px
- Collapsible toolspace via `ToolspaceCollapser`
- Touch-optimized brush and color UIs

### Tool Tabs (`klecks/ui/tool-tabs/`)

| Tab | File | Content |
|-----|------|---------|
| Layers | `layers-ui/` | Layer list with thumbnails, opacity, blend mode |
| Edit | `edit-ui.ts` | Filters and image operations |
| File | `file-ui.ts` | Import, export, new, save |
| Brush | `brush-ui/` | Brush type and settings |
| Fill | `fill-ui.ts` | Paint bucket options |
| Gradient | `gradient-ui.ts` | Gradient tool options |
| Text | `text-ui.ts` | Text tool options |
| Shape | `shape-ui.ts` | Shape tool options |
| Hand | `hand-ui.ts` | Pan/zoom settings |
| Settings | `settings-ui.ts` | General preferences |

### Component Library (`klecks/ui/components/`, 45+ files)

Key components: `KlSlider`, `KlColorSlider`, `LayerPreview`, `Cropper`, `FreeTransform`, `DropdownMenu`, `Checkbox`, `Select`, `Input`, `StatusOverlay`, `BrowserStorageUI`.

---

## Key Design Patterns

| Pattern | Usage |
|---------|-------|
| **Observer/Listener** | History, language, storage changes broadcast via subscriber lists |
| **Strategy** | Pluggable brush, filter, and tool implementations |
| **Event Chain** | Input processing pipeline: `CoalescedExploder` → `PinchZoomer` → `DoubleTapper` → `OnePointerLimiter` |
| **Tile-based Storage** | History uses 256px tiles for memory-efficient undo/redo |
| **Lazy Loading** | Filters and embed bundles loaded on demand |
| **Factory** | Canvas, brush, and UI component creation |

---

## Layer System

- Max 16 layers per project
- Each layer: id, name, canvas, context, opacity, visibility, blend mode
- 16 blend modes: normal, darken, multiply, color-burn, lighten, screen, color-dodge, overlay, soft-light, hard-light, difference, exclusion, hue, saturation, color, luminosity
- Composited via `drawProject()` respecting visibility, opacity, and blending

---

## Storage & File I/O

| Format | Read | Write | Notes |
|--------|------|-------|-------|
| Klecks (IndexedDB) | Yes | Yes | Native project format with PNG blobs per layer, auto-thumbnails (240px) |
| PSD | Yes | Yes | Via `ag-psd`. Preserves layers, blend modes, opacity. Warns on unsupported features (masks, groups, effects, smart objects) |
| PNG | — | Yes | Flattened composite export |

**Crash Recovery**: `KlRecoveryManager` auto-saves state to IndexedDB and shows recovery UI on restart if previous session crashed.

---

## Internationalization

- 21 languages supported (English base + 20 translations)
- Source files: `src/languages/*.json5` (JSON5 format)
- Runtime: `LANG()` getter with strongly-typed `TTranslationCode` keys
- Fallback: Missing translations fall back to English
- Browser language auto-detection; persisted in localStorage (`klecks-language`)
- Languages: EN, DE, ES, FR, JA, KO, ZH-CN, ZH-TW, RU, PT-BR, HU, FI, NL, SV, ID, JV, SU, LV, VI, and more

---

## Dependencies

| Package | Purpose |
|---------|---------|
| `ag-psd` | PSD file reading/writing |
| `polygon-clipping` | Multi-polygon geometry operations |
| `transformation-matrix` | 2D matrix math |
| `js-beautify` | Code formatting |
| `json5` | JSON5 parsing (language files) |
| `buffer` | Node.js Buffer polyfill |
| `mdn-polyfills` | Legacy browser support |

Dev: `parcel`, `@parcel/transformer-sass`, `@parcel/transformer-glsl`, `typescript`

---

## Development

```bash
# Install dependencies
npm ci

# Build language files (required before first run)
npm run lang:build

# Start dev server
npm run start

# Production build (standalone)
npm run build

# Production build (embed widget)
npm run build:embed

# Build help page
npm run build:help

# Add a new translation
npm run lang:add
```

**Docker**:
```bash
docker-compose up
```

---

## Testing

No formal test suite is present in the codebase. Testing is done manually through the application UI.

---

## Summary

Klecks is a professionally-architected, feature-rich web painting application. Its modular TypeScript codebase cleanly separates concerns across the painting engine, UI components, WebGL effects, input handling, and storage. The tile-based history system and configurable memory limits ensure it runs well on low-end devices, while WebGL acceleration enables advanced filters on capable hardware. With 21 languages, PSD interop, and both standalone and embeddable deployment modes, it serves a broad range of use cases.
