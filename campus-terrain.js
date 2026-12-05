import * as THREE from "three";
import { applySurfaceFinish } from "./campus-art.js";
import { mappedWalkways } from "./campus-stairs.js";

const tileCells = 40;
const point = new THREE.Vector3();

export async function loadCampusTerrain() {
    const [descriptor, raster] = await Promise.all([
        fetch(new URL("./assets/terrain-lidar.json", import.meta.url)),
        fetch(new URL("./assets/terrain-lidar.bin.gz", import.meta.url))
    ]);
    if (!descriptor.ok || !raster.ok) throw new Error("LiDAR terrain assets could not be loaded");
    const [grid, buffer] = await Promise.all([
        descriptor.json(),
        new Response(raster.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
    ]);
    const { x0, z0, width, height, step, noData } = grid;
    if (buffer.byteLength !== width * height * 2 || !Number.isFinite(x0 + z0) || !(step > 0) || width < 2 || height < 2) {
        throw new Error("LiDAR elevation grid has an invalid layout");
    }
    const data = new DataView(buffer);
    const value = (col, row) => data.getInt16((row * width + col) * 2, true);

    function sample(x, z) {
        const gx = (x - x0) / step, gz = (z - z0) / step;
        if (gx < 0 || gz < 0 || gx > width - 1 || gz > height - 1) return undefined;
        const col = Math.min(width - 2, Math.floor(gx));
        const row = Math.min(height - 2, Math.floor(gz));
        const tx = gx - col, tz = gz - row;
        const ne = value(col + 1, row), sw = value(col, row + 1);
        const upper = tx + tz <= 1;
        const corner = upper ? value(col, row) : value(col + 1, row + 1);
        if (corner === noData || ne === noData || sw === noData) return undefined;
        // The collision sample uses the same diagonal as the visible mesh.
        return (upper
            ? corner + tx * (ne - corner) + tz * (sw - corner)
            : corner + (1 - tx) * (sw - corner) + (1 - tz) * (ne - corner)) / 100;
    }

    return { ...grid, sample };
}

function renderLandCover(grid, layers, colorFor, mobile) {
    const spanX = (grid.width - 1) * grid.step, spanZ = (grid.height - 1) * grid.step;
    const canvas = document.createElement("canvas");
    canvas.width = mobile ? 2048 : 4096;
    canvas.height = Math.round(canvas.width * spanZ / spanX);
    const ctx = canvas.getContext("2d");
    const scaleX = canvas.width / spanX, scaleZ = canvas.height / spanZ;
    ctx.setTransform(scaleX, 0, 0, scaleZ, -grid.x0 * scaleX, -grid.z0 * scaleZ);

    for (const layer of layers) {
        layer.updateWorldMatrix(true, false);
        const positions = layer.geometry.attributes.position;
        const indices = layer.geometry.index;
        const color = colorFor(layer);
        ctx.fillStyle = `#${color.getHexString()}`;
        ctx.beginPath();
        for (let i = 0; i < indices.count; i += 3) {
            point.fromBufferAttribute(positions, indices.getX(i)).applyMatrix4(layer.matrixWorld);
            const ax = point.x, az = point.z;
            point.fromBufferAttribute(positions, indices.getX(i + 1)).applyMatrix4(layer.matrixWorld);
            const bx = point.x, bz = point.z;
            point.fromBufferAttribute(positions, indices.getX(i + 2)).applyMatrix4(layer.matrixWorld);
            const cx = point.x, cz = point.z;
            const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
            if (Math.abs(area) < 0.0001 || point.y < -15) continue;
            ctx.moveTo(ax, az);
            ctx.lineTo(area > 0 ? bx : cx, area > 0 ? bz : cz);
            ctx.lineTo(area > 0 ? cx : bx, area > 0 ? cz : bz);
            ctx.closePath();
        }
        ctx.fill();
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const { name, width, points } of mappedWalkways) {
        ctx.strokeStyle = `#${colorFor({ material: { name } }).getHexString()}`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.stroke();
    }

    // A pooled copy gives a cheap conservative test for empty tile extents.
    const overview = document.createElement("canvas");
    overview.width = overview.height = 128;
    const overviewCtx = overview.getContext("2d", { willReadFrequently: true });
    overviewCtx.drawImage(canvas, 0, 0, overview.width, overview.height);
    const mask = overviewCtx.getImageData(0, 0, overview.width, overview.height).data;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = mobile ? 2 : 4;

    function hasLand(minU, minV, maxU, maxV) {
        const w = overview.width, h = overview.height;
        const startX = Math.max(0, Math.floor(minU * w) - 1), stopX = Math.min(w, Math.ceil(maxU * w) + 1);
        const startZ = Math.max(0, Math.floor(minV * h) - 1), stopZ = Math.min(h, Math.ceil(maxV * h) + 1);
        for (let z = startZ; z < stopZ; z++) {
            for (let x = startX; x < stopX; x++) {
                if (mask[(z * w + x) * 4 + 3] > 0) return true;
            }
        }
        return false;
    }

    // Geese only use the Quad. Read a small patch once and keep it on the CPU.
    const grassX = Math.max(0, Math.floor((50 - grid.x0) * scaleX));
    const grassZ = Math.max(0, Math.floor((-260 - grid.z0) * scaleZ));
    const grassWidth = Math.min(canvas.width - grassX, Math.ceil(220 * scaleX));
    const grassHeight = Math.min(canvas.height - grassZ, Math.ceil(210 * scaleZ));
    const quad = ctx.getImageData(grassX, grassZ, grassWidth, grassHeight).data;
    function isGrass(x, z) {
        const col = Math.floor((x - grid.x0) * scaleX) - grassX;
        const row = Math.floor((z - grid.z0) * scaleZ) - grassZ;
        if (col < 0 || row < 0 || col >= grassWidth || row >= grassHeight) return false;
        const i = (row * grassWidth + col) * 4;
        return quad[i + 3] > 220 && quad[i + 1] > quad[i] + 6 && quad[i + 1] > quad[i + 2] + 12;
    }

    return { texture, hasLand, isGrass };
}

export function buildMeasuredTerrain(scene, grid, layers, colorFor, heightAt, mobile) {
    const { x0, z0, width, height, step } = grid;
    const { texture, hasLand, isGrass } = renderLandCover(grid, layers, colorFor, mobile);
    const material = applySurfaceFinish(new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.98,
        alphaTest: 0.54
    }), "Ground");
    const land = new THREE.Group();
    land.name = "UW Seattle · 2021 USGS LiDAR terrain";

    // Share node positions and normals at tile boundaries. Chunks can be culled
    // without changing the grade players and the camera use at a given point.
    const samples = new Float32Array(width * height);
    for (let row = 0; row < height; row++) {
        for (let col = 0; col < width; col++) {
            samples[row * width + col] = heightAt(x0 + col * step, z0 + row * step);
        }
    }
    for (let z = 0; z < height - 1; z += tileCells) {
        for (let x = 0; x < width - 1; x += tileCells) {
            const w = Math.min(tileCells, width - x - 1), h = Math.min(tileCells, height - z - 1);
            if (!hasLand(x / (width - 1), z / (height - 1), (x + w) / (width - 1), (z + h) / (height - 1))) continue;
            const position = [], normal = [], uv = [], index = [];
            for (let row = z; row <= z + h; row++) {
                for (let col = x; col <= x + w; col++) {
                    const i = row * width + col;
                    const dx = (samples[row * width + Math.min(width - 1, col + 1)] - samples[row * width + Math.max(0, col - 1)]) / (2 * step);
                    const dz = (samples[Math.min(height - 1, row + 1) * width + col] - samples[Math.max(0, row - 1) * width + col]) / (2 * step);
                    const n = Math.hypot(dx, 1, dz);
                    position.push(x0 + col * step, samples[i], z0 + row * step);
                    normal.push(-dx / n, 1 / n, -dz / n);
                    uv.push(col / (width - 1), 1 - row / (height - 1));
                }
            }
            for (let row = 0; row < h; row++) {
                for (let col = 0; col < w; col++) {
                    const a = row * (w + 1) + col;
                    index.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2);
                }
            }
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
            geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
            geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
            geometry.setIndex(index);
            const tile = new THREE.Mesh(geometry, material);
            tile.renderOrder = -100;
            tile.receiveShadow = true;
            land.add(tile);
        }
    }
    scene.add(land);
    return { isGrass, material };
}
