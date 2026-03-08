/**
 * Puppet Warp Mesh
 *
 * Generates a triangulated mesh over an image and deforms it based on pin positions.
 * Uses Delaunay triangulation (via delaunator) for the mesh.
 */
import Delaunator from 'delaunator';

export type TPin = {
    id: number;
    ox: number; // original x
    oy: number; // original y
    x: number; // current x
    y: number; // current y
};

export type TMeshVertex = {
    ox: number; // original x
    oy: number; // original y
    x: number; // deformed x
    y: number; // deformed y
};

export type TMesh = {
    vertices: TMeshVertex[];
    triangles: number[]; // flat array of triangle vertex indices (groups of 3)
};

/**
 * Generate a grid of points covering the image exactly (no margin).
 */
export function generateGridPoints(
    width: number,
    height: number,
    density: number,
): { x: number; y: number }[] {
    const points: { x: number; y: number }[] = [];

    for (let iy = 0; iy <= density; iy++) {
        for (let ix = 0; ix <= density; ix++) {
            const x = (ix / density) * width;
            const y = (iy / density) * height;
            points.push({ x, y });
        }
    }

    return points;
}

/**
 * Create a triangulated mesh from grid points.
 */
export function createMesh(
    width: number,
    height: number,
    density: number,
): TMesh {
    const gridPoints = generateGridPoints(width, height, density);

    // Delaunay triangulation
    const coords = new Float64Array(gridPoints.length * 2);
    for (let i = 0; i < gridPoints.length; i++) {
        coords[i * 2] = gridPoints[i].x;
        coords[i * 2 + 1] = gridPoints[i].y;
    }

    const delaunay = new Delaunator(coords);

    const vertices: TMeshVertex[] = gridPoints.map((p) => ({
        ox: p.x,
        oy: p.y,
        x: p.x,
        y: p.y,
    }));

    return {
        vertices,
        triangles: Array.from(delaunay.triangles),
    };
}

/**
 * Deform mesh vertices based on pin positions using weighted interpolation.
 * Uses inverse-distance weighting — closer pins have more influence.
 */
export function deformMesh(mesh: TMesh, pins: TPin[]): void {
    if (pins.length === 0) {
        // Reset to original positions
        for (const v of mesh.vertices) {
            v.x = v.ox;
            v.y = v.oy;
        }
        return;
    }

    // Rigidity exponent — higher = more local deformation
    const rigidity = 2.0;

    for (const v of mesh.vertices) {
        let totalWeight = 0;
        let offsetX = 0;
        let offsetY = 0;
        let isOnPin = false;

        for (const pin of pins) {
            const dx = v.ox - pin.ox;
            const dy = v.oy - pin.oy;
            const distSq = dx * dx + dy * dy;

            if (distSq < 0.01) {
                // Vertex is at pin — move exactly with pin
                v.x = pin.x;
                v.y = pin.y;
                isOnPin = true;
                break;
            }

            // Inverse distance weight
            const weight = 1.0 / Math.pow(distSq, rigidity / 2);
            totalWeight += weight;
            offsetX += weight * (pin.x - pin.ox);
            offsetY += weight * (pin.y - pin.oy);
        }

        if (!isOnPin && totalWeight > 0) {
            v.x = v.ox + offsetX / totalWeight;
            v.y = v.oy + offsetY / totalWeight;
        }
    }
}
