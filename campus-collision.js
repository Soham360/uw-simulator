import * as THREE from "three";

const cellSize = 5;
const cellKey = (x, z) => x * 65536 + z;

// Clip a face to the player's vertical span before projecting to ground.
function clipHeight(input, output, height, above) {
    output.length = 0;
    let previous = input.at(-1);
    for (const current of input) {
        const previousInside = above ? previous.y >= height : previous.y <= height;
        const inside = above ? current.y >= height : current.y <= height;
        if (previousInside !== inside) {
            const t = (height - previous.y) / (current.y - previous.y);
            output.push({ x: previous.x + (current.x - previous.x) * t,
                y: height, z: previous.z + (current.z - previous.z) * t });
        }
        if (inside) output.push(current);
        previous = current;
    }
}

function touchesDisk(face, x, z, radiusSquared) {
    let area = 0, positive = false, negative = false;
    let a = face.at(-1);
    for (const b of face) {
        const dx = b.x - a.x, dz = b.z - a.z;
        const px = x - a.x, pz = z - a.z;
        const cross = dx * pz - dz * px;
        positive ||= cross > 0;
        negative ||= cross < 0;
        area += a.x * b.z - a.z * b.x;
        const length = dx * dx + dz * dz;
        const t = length > 0 ? THREE.MathUtils.clamp((px * dx + pz * dz) / length, 0, 1) : 0;
        if ((px - t * dx) ** 2 + (pz - t * dz) ** 2 < radiusSquared) return true;
        a = b;
    }
    return Math.abs(area) > 1e-7 && !(positive && negative);
}

export function buildCampusCollision(scene, heightAt, includeMesh, ignoreFace) {
    const cells = new Map();
    const stairCells = new Map();
    const floorCells = new Map();
    const instance = new THREE.Matrix4();
    const transform = new THREE.Matrix4();

    function indexMesh(mesh, matrix) {
        const { position } = mesh.geometry.attributes;
        const { index } = mesh.geometry;
        const vertices = [];
        for (let i = 0; i < position.count; i++) {
            const point = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix);
            point.grade = point.y < -60 ? 100 : heightAt(point.x, point.z);
            vertices.push(point);
        }
        const count = index?.count ?? position.count;
        const supportsWalking = mesh.userData.mat === "StepStone";
        for (let i = 0; i < count; i += 3) {
            const a = vertices[index ? index.getX(i) : i];
            const b = vertices[index ? index.getX(i + 1) : i + 1];
            const c = vertices[index ? index.getX(i + 2) : i + 2];
            const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y);
            if (maxY < Math.min(a.grade, b.grade, c.grade) - 0.25 ||
                minY > Math.max(a.grade, b.grade, c.grade) + 4) continue;
            if (ignoreFace?.(mesh, (a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3)) continue;
            const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
            const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
            const face = { points: [a, b, c], minY, maxY, minX, maxX, minZ, maxZ };
            // Stock flights use their original upward-facing treads. Explicitly
            // rebuilt stairs already supply both their surfaces and their grade.
            const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
            const floor = up > 1e-6 && maxY - minY < 0.13;
            const tread = supportsWalking && floor;
            for (let cz = Math.floor(minZ / cellSize); cz <= Math.floor(maxZ / cellSize); cz++) {
                for (let cx = Math.floor(minX / cellSize); cx <= Math.floor(maxX / cellSize); cx++) {
                    const key = cellKey(cx, cz);
                    if (!cells.has(key)) cells.set(key, []);
                    cells.get(key).push(face);
                    if (floor) {
                        if (!floorCells.has(key)) floorCells.set(key, []);
                        floorCells.get(key).push(face);
                    }
                    if (tread) {
                        if (!stairCells.has(key)) stairCells.set(key, []);
                        stairCells.get(key).push(face);
                    }
                }
            }
        }
    }

    scene.updateMatrixWorld(true);
    scene.traverseVisible(mesh => {
        if (!mesh.isMesh || !includeMesh(mesh)) return;
        if (!mesh.isInstancedMesh) {
            indexMesh(mesh, mesh.matrixWorld);
            return;
        }
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, instance);
            indexMesh(mesh, transform.multiplyMatrices(mesh.matrixWorld, instance));
        }
    });

    const lower = [], upper = [];
    function intersects(x, z, feet, radius) {
        const low = feet + 0.17, high = feet + 1.65;
        const checked = new Set();
        for (let cz = Math.floor((z - radius) / cellSize); cz <= Math.floor((z + radius) / cellSize); cz++) {
            for (let cx = Math.floor((x - radius) / cellSize); cx <= Math.floor((x + radius) / cellSize); cx++) {
                for (const face of cells.get(cellKey(cx, cz)) ?? []) {
                    if (face.maxY <= low || face.minY >= high || x + radius <= face.minX ||
                        x - radius >= face.maxX || z + radius <= face.minZ || z - radius >= face.maxZ ||
                        checked.has(face)) continue;
                    checked.add(face);
                    clipHeight(face.points, lower, low, true);
                    clipHeight(lower, upper, high, false);
                    if (touchesDisk(upper, x, z, radius * radius)) return true;
                }
            }
        }
        return false;
    }

    function surfaceAt(buckets, x, z, ground, ceiling) {
        let level = ground;
        const key = cellKey(Math.floor(x / cellSize), Math.floor(z / cellSize));
        for (const face of buckets.get(key) ?? []) {
            if (face.maxY <= level || face.minY > ceiling || x < face.minX || x > face.maxX || z < face.minZ || z > face.maxZ) continue;
            const [a, b, c] = face.points;
            const area = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
            const u = ((x - a.x) * (c.z - a.z) - (z - a.z) * (c.x - a.x)) / area;
            const v = ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / area;
            if (u < 0 || v < 0 || u + v > 1.00001) continue;
            const height = a.y + u * (b.y - a.y) + v * (c.y - a.y);
            if (height <= ceiling) level = Math.max(level, height);
        }
        return level;
    }

    return {
        intersects,
        treadAt: (x, z, ground) => surfaceAt(stairCells, x, z, ground, ground + 2.5),
        landingAt: (x, z, ground, ceiling) => surfaceAt(floorCells, x, z, ground, ceiling)
    };
}
