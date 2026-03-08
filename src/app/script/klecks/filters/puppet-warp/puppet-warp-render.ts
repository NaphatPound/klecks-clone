/**
 * Puppet Warp Renderer
 *
 * Renders a warped image by drawing each mesh triangle individually,
 * mapping source triangles to deformed triangles via affine transforms.
 */
import { TMesh } from './puppet-warp-mesh';

/**
 * Render the full warped image by iterating over all mesh triangles.
 * For each triangle, we compute the affine transform from source → destination,
 * clip to the destination triangle, apply the transform, and draw the source image.
 */
export function renderWarpedImage(
    outputCanvas: HTMLCanvasElement,
    sourceImage: HTMLCanvasElement | HTMLImageElement,
    mesh: TMesh,
): void {
    const ctx = outputCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, outputCanvas.width, outputCanvas.height);

    const { vertices, triangles } = mesh;

    for (let i = 0; i < triangles.length; i += 3) {
        const i0 = triangles[i];
        const i1 = triangles[i + 1];
        const i2 = triangles[i + 2];

        const v0 = vertices[i0];
        const v1 = vertices[i1];
        const v2 = vertices[i2];

        // Source triangle (original positions in image space)
        const sx0 = v0.ox, sy0 = v0.oy;
        const sx1 = v1.ox, sy1 = v1.oy;
        const sx2 = v2.ox, sy2 = v2.oy;

        // Destination triangle (deformed positions)
        const dx0 = v0.x, dy0 = v0.y;
        const dx1 = v1.x, dy1 = v1.y;
        const dx2 = v2.x, dy2 = v2.y;

        // Check for degenerate source triangle
        const srcDenom = (sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1));
        if (Math.abs(srcDenom) < 0.001) continue;

        ctx.save();

        // Clip to destination triangle, slightly expanded to prevent seam artifacts.
        // Expand each vertex outward from the centroid by a small epsilon.
        const EPS = 0.5;
        const cx = (dx0 + dx1 + dx2) / 3;
        const cy = (dy0 + dy1 + dy2) / 3;

        const ex0 = dx0 + Math.sign(dx0 - cx) * EPS;
        const ey0 = dy0 + Math.sign(dy0 - cy) * EPS;
        const ex1 = dx1 + Math.sign(dx1 - cx) * EPS;
        const ey1 = dy1 + Math.sign(dy1 - cy) * EPS;
        const ex2 = dx2 + Math.sign(dx2 - cx) * EPS;
        const ey2 = dy2 + Math.sign(dy2 - cy) * EPS;

        ctx.beginPath();
        ctx.moveTo(ex0, ey0);
        ctx.lineTo(ex1, ey1);
        ctx.lineTo(ex2, ey2);
        ctx.closePath();
        ctx.clip();

        // Compute affine transform: source → destination
        // We need M such that:
        //   M * [sx0, sy0, 1]^T = [dx0, dy0]^T
        //   M * [sx1, sy1, 1]^T = [dx1, dy1]^T
        //   M * [sx2, sy2, 1]^T = [dx2, dy2]^T
        const invDenom = 1 / srcDenom;

        const a = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) * invDenom;
        const b = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) * invDenom;
        const c = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) * invDenom;
        const d = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) * invDenom;
        const e = (dx0 * (sx1 * sy2 - sx2 * sy1) + dx1 * (sx2 * sy0 - sx0 * sy2) + dx2 * (sx0 * sy1 - sx1 * sy0)) * invDenom;
        const f = (dy0 * (sx1 * sy2 - sx2 * sy1) + dy1 * (sx2 * sy0 - sx0 * sy2) + dy2 * (sx0 * sy1 - sx1 * sy0)) * invDenom;

        ctx.setTransform(a, b, c, d, e, f);
        ctx.drawImage(sourceImage, 0, 0);

        ctx.restore();
    }
}

/**
 * Draw the mesh wireframe (for visualization/debug).
 */
export function drawMeshWireframe(
    ctx: CanvasRenderingContext2D,
    mesh: TMesh,
    color: string = 'rgba(0, 150, 255, 0.3)',
    lineWidth: number = 0.5,
): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;

    const { vertices, triangles } = mesh;

    for (let i = 0; i < triangles.length; i += 3) {
        const v0 = vertices[triangles[i]];
        const v1 = vertices[triangles[i + 1]];
        const v2 = vertices[triangles[i + 2]];

        ctx.beginPath();
        ctx.moveTo(v0.x, v0.y);
        ctx.lineTo(v1.x, v1.y);
        ctx.lineTo(v2.x, v2.y);
        ctx.closePath();
        ctx.stroke();
    }

    ctx.restore();
}
