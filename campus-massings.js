import * as THREE from "three";
import { measuredBuildingHeights } from "./assets/measured-building-heights.js";

// These are the building-shell materials in the bundled campus GLB. Ground,
// doorway steps, landscaping, trees, and unrelated overlays keep their own grade.
const shellMaterial = /^(Roof(?!Paving)|LightStone|DarkGlass|Precast|Slate|Glass|WeatheredWood|Brick(Red|Buff|Umber)?$|Housing|Cedar|Purple|Gold|Solar|WhitePanel|FinGlass|Corten|Metal|Concrete)/;
const binSize = 80;

function ringContains(ring, x, z) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[j];
        const [c, d] = ring[i];
        if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside;
    }
    return inside;
}

function includes(record, x, z) {
    const { west, east, north, south, outline, holes } = record;
    return x >= west && x <= east && z >= north && z <= south
        && ringContains(outline, x, z) && !holes.some(ring => ringContains(ring, x, z));
}

function correctedY(record, y) {
    return record.anchor + (y - record.anchor) * record.scale;
}

export function applyMeasuredBuildingHeights(campus, grid) {
    const bins = new Map();
    campus.updateMatrixWorld(true);
    for (const building of measuredBuildingHeights) {
        const [outline, ...holes] = building.rings;
        const xs = outline.map(point => point[0]);
        const zs = outline.map(point => point[1]);
        const record = {
            ...building, outline, holes,
            west: Math.min(...xs), east: Math.max(...xs),
            north: Math.min(...zs), south: Math.max(...zs),
            scale: (building.roof - building.anchor) / (building.builtRoof - building.anchor)
        };
        for (let x = Math.floor(record.west / binSize); x <= Math.floor(record.east / binSize); x++) {
            for (let z = Math.floor(record.north / binSize); z <= Math.floor(record.south / binSize); z++) {
                const key = `${x}:${z}`;
                if (!bins.has(key)) bins.set(key, []);
                bins.get(key).push(record);
            }
        }

        // Keep the existing ground-relative byte encoding for the camera's
        // collision surface. Its reference is the legacy grid datum.
        const x0 = Math.max(0, Math.floor(record.west - grid.x0));
        const x1 = Math.min(grid.w - 1, Math.floor(record.east - grid.x0));
        const z0 = Math.max(0, Math.floor(record.north - grid.z0));
        const z1 = Math.min(grid.h - 1, Math.floor(record.south - grid.z0));
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                const i = z * grid.w + x;
                if (!(grid.flags[i] & 1) || !grid.roof[i] || !includes(record, grid.x0 + x + 0.5, grid.z0 + z + 0.5)) continue;
                const base = grid.hi[i] / 10;
                const current = base + grid.roof[i];
                if (current <= record.anchor || current > record.builtRoof + 2) continue;
                grid.roof[i] = THREE.MathUtils.clamp(Math.round(correctedY(record, current) - base), 1, 255);
            }
        }
    }

    const point = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const inverse = new THREE.Matrix4();
    campus.traverse(mesh => {
        if (!mesh.isMesh || !shellMaterial.test(mesh.material?.name)) return;
        const geometry = mesh.geometry;
        const positions = geometry.getAttribute("position");
        const normals = geometry.getAttribute("normal");
        inverse.copy(mesh.matrixWorld).invert();
        let changed = false;
        for (let i = 0; i < positions.count; i++) {
            point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
            const records = bins.get(`${Math.floor(point.x / binSize)}:${Math.floor(point.z / binSize)}`);
            const record = records?.find(candidate => point.y > candidate.anchor
                && point.y <= candidate.builtRoof + 2 && includes(candidate, point.x, point.z));
            if (!record) continue;
            point.y = correctedY(record, point.y);
            point.applyMatrix4(inverse);
            positions.setXYZ(i, point.x, point.y, point.z);
            if (normals) {
                normal.fromBufferAttribute(normals, i);
                normal.y /= record.scale;
                normal.normalize();
                normals.setXYZ(i, normal.x, normal.y, normal.z);
            }
            changed = true;
        }
        if (!changed) return;
        positions.needsUpdate = true;
        if (normals) normals.needsUpdate = true;
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
    });
}
