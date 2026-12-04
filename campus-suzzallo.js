import * as THREE from "three";
import { applySurfaceFinish } from "./campus-art.js";
import { librarySteps } from "./campus-stairs.js";

// West wing, measured in the original GLB's local campus meters. The 1925
// elevation faces Red Square. The 1935 wing along Grant Lane is separate.
const center = new THREE.Vector3(47.732, 0, -7.416);
const across = new THREE.Vector3(-0.181, 0, 0.983).normalize();
const front = new THREE.Vector3(-across.z, 0, across.x);
const bayPitch = 4.694;
const firstBay = -28.18;
const sill = 60.37;
const windowTop = sill + 35 * 0.3048;
const roofEave = 73.7;
const roofRidge = 78.92;
const lowerStone = new Set(["Foundation", "SuzzalloStone", "LightStone", "DarkGlass", "Glass", "Metal", "Purple", "Gold"]);

function position(t, y, depth) {
    return [center.x + t * across.x + depth * front.x, y, center.z + t * across.z + depth * front.z];
}

function wingElevation(y) {
    if (y < sill) return entryElevation(y);
    const profile = [
        [sill, sill], [74.38, windowTop], [78.39, roofEave], [82.74, roofRidge]
    ];
    for (let i = 1; i < profile.length; i++) {
        const [low, bottom] = profile[i - 1], [high, top] = profile[i];
        if (y > high && i < profile.length - 1) continue;
        return THREE.MathUtils.lerp(bottom, top, (y - low) / (high - low));
    }
    return y;
}

function entryElevation(y) {
    if (y < 48.74 || y > 59.05) return y;
    if (y < 50.27) return y - (y - 48.74) / 1.53 * 0.77;
    return y - (1 - THREE.MathUtils.smoothstep(y, 52, 59.05)) * 0.77;
}

const material = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...options });

function slateMaterial() {
    const slate = material(0x526456, { flatShading: true });
    slate.customProgramCacheKey = () => "suzzallo-slate";
    slate.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nvarying vec3 slatePosition;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nslatePosition = (modelMatrix * vec4(position, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying vec3 slatePosition;")
            .replace("#include <color_fragment>", `#include <color_fragment>
                vec2 roof = vec2(dot(slatePosition.xz, vec2(-0.181, 0.983)), slatePosition.y);
                vec2 tile = roof / vec2(0.46, 0.17);
                tile.x += mod(floor(tile.y), 2.0) * 0.5;
                vec2 cell = floor(tile);
                float grain = fract(sin(dot(cell, vec2(28.48, 97.71))) * 8921.17);
                float lod = 1.0 - smoothstep(0.40, 1.0, max(fwidth(tile.x), fwidth(tile.y)));
                vec2 edge = abs(fract(tile) - 0.5);
                float seam = smoothstep(0.44, 0.50, max(edge.x, edge.y));
                diffuseColor.rgb *= 1.0 + ((grain - 0.48) * 0.28 - seam * 0.17) * lod;
            `);
    };
    return slate;
}

function reshapeWestWing(campus) {
    campus.updateMatrixWorld(true);
    const meshes = [];
    campus.traverse(object => { if (object.isMesh && object.geometry.index) meshes.push(object); });
    const materials = {
        BrickRed: applySurfaceFinish(material(0xa6775b, { flatShading: true }), "BrickRed"),
        SuzzalloStone: applySurfaceFinish(material(0xb8a38a, { flatShading: true }), "Stone"),
        RoofPatina: slateMaterial()
    };
    const sample = new THREE.Vector3();
    for (const mesh of meshes) {
        const geometry = mesh.geometry;
        const vertices = geometry.attributes.position;
        const index = geometry.index;
        const newMaterial = materials[mesh.userData.mat];
        geometry.computeBoundingBox();
        const worldBounds = geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
        if (worldBounds.max.y < 49.5 || worldBounds.max.x < 34 || worldBounds.min.x > 77 ||
            worldBounds.max.z < -52 || worldBounds.min.z > 40) continue;
        const member = new Uint8Array(vertices.count);
        const inverse = mesh.matrixWorld.clone().invert();
        const normals = geometry.attributes.normal;
        const mayLowerEntry = lowerStone.has(mesh.userData.mat);
        let moved = false;
        for (let i = 0; i < vertices.count; i++) {
            sample.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld).sub(center);
            if (sample.y < 48.74 || sample.y > 83.5) continue;
            const t = sample.dot(across), depth = sample.dot(front);
            const terrace = sample.y < 50.6 && mayLowerEntry && Math.abs(t) < 29.5;
            if (t < -35.9 || t > 39.25 || depth < -18.35 || depth > (terrace ? 4.8 : 1.0)) continue;
            member[i] = 1;
            if (sample.y < sill && !mayLowerEntry) continue;
            const previous = sample.y;
            sample.y = wingElevation(previous);
            if (previous === sample.y) continue;
            sample.add(center).applyMatrix4(inverse);
            vertices.setXYZ(i, sample.x, sample.y, sample.z);
            moved = true;
            if (normals) {
                const scale = (wingElevation(previous + 0.01) - wingElevation(previous - 0.01)) / 0.02;
                sample.fromBufferAttribute(normals, i);
                sample.y /= Math.max(0.15, scale);
                sample.normalize();
                normals.setXYZ(i, sample.x, sample.y, sample.z);
            }
        }

        if (moved) {
            vertices.needsUpdate = true;
            if (normals) normals.needsUpdate = true;
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
        }
        if (!newMaterial) continue;

        const keep = [], west = [];
        const westBounds = new THREE.Box3();
        for (let i = 0; i < index.count; i += 3) {
            const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
            if (member[a] && member[b] && member[c]) {
                west.push(a, b, c);
                for (const id of [a, b, c]) westBounds.expandByPoint(sample.fromBufferAttribute(vertices, id));
            } else keep.push(a, b, c);
        }
        if (!west.length) continue;
        const finish = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) finish.setAttribute(name, attribute);
        finish.setIndex(west);
        finish.boundingBox = westBounds;
        finish.boundingSphere = westBounds.getBoundingSphere(new THREE.Sphere());
        geometry.setIndex(keep);
        const exterior = new THREE.Mesh(finish, newMaterial);
        exterior.position.copy(mesh.position);
        exterior.quaternion.copy(mesh.quaternion);
        exterior.scale.copy(mesh.scale);
        exterior.castShadow = exterior.receiveShadow = true;
        mesh.parent.add(exterior);
    }
}

function westFrontGeometry() {
    const surfaces = new Map();
    const gather = mat => {
        if (!surfaces.has(mat)) surfaces.set(mat, []);
        return surfaces.get(mat);
    };
    const emit = (mat, ...points) => {
        const target = gather(mat);
        for (const p of points) target.push(...position(...p));
    };
    const quad = (mat, a, b, c, d) => emit(mat, a, b, c, a, c, d);
    const box = (mat, t, y, depth, width, height, thickness) => {
        const w = width / 2, h = height / 2, d = thickness / 2;
        const a = [t - w, y - h, depth + d], b = [t + w, y - h, depth + d];
        const c = [t + w, y + h, depth + d], e = [t - w, y + h, depth + d];
        const f = [t - w, y - h, depth - d], g = [t + w, y - h, depth - d];
        const j = [t + w, y + h, depth - d], k = [t - w, y + h, depth - d];
        quad(mat, a, b, c, e);
        quad(mat, g, f, k, j);
        quad(mat, e, c, j, k);
        quad(mat, f, g, b, a);
        quad(mat, b, g, j, c);
        quad(mat, f, a, e, k);
    };
    const ornament = (mat, t, y0, y1, d, r0, r1, sides = 4) => {
        for (let i = 0; i < sides; i++) {
            const a = (i + 0.5) * 2 * Math.PI / sides, b = (i + 1.5) * 2 * Math.PI / sides;
            const p = (angle, y, r) => [t + Math.cos(angle) * r, y, d + Math.sin(angle) * r];
            quad(mat, p(b, y0, r0), p(a, y0, r0), p(a, y1, r1), p(b, y1, r1));
        }
    };
    const fill = (mat, outline, depth) => {
        const contour = outline.map(([x, y]) => new THREE.Vector2(x, y));
        for (const indices of THREE.ShapeUtils.triangulateShape(contour, [])) {
            emit(mat, ...indices.map(i => [...outline[i], depth]));
        }
    };
    const band = (mat, line, depth, width, relief = 0.08) => {
        const edges = line.map(([x, y], i) => {
            const prev = line[Math.max(0, i - 1)], next = line[Math.min(line.length - 1, i + 1)];
            const dx = next[0] - prev[0], dy = next[1] - prev[1];
            const r = width / (2 * Math.hypot(dx, dy));
            return [[x + dy * r, y - dx * r], [x - dy * r, y + dx * r]];
        });
        for (let i = 0; i < edges.length - 1; i++) {
            const [a, b] = edges[i], [c, d] = edges[i + 1];
            const pa = [...a, depth], pb = [...b, depth], pc = [...c, depth], pd = [...d, depth];
            quad(mat, pb, pa, pc, pd);
            quad(mat, pa, [...a, depth - relief], [...c, depth - relief], pc);
            quad(mat, [...b, depth - relief], pb, pd, [...d, depth - relief]);
        }
    };
    return { surfaces, box, ornament, band, fill };
}

function arch(t, width, bottom, spring, peak) {
    const w = width / 2;
    const left = [[t - w, bottom]];
    for (let i = 0; i <= 8; i++) {
        const q = i / 8, p = 1 - q;
        left.push([t - w * (p * p + 1.67 * p * q),
            spring + (peak - spring) * (1.42 * p * q + q * q)]);
    }
    return [...left, ...left.slice(0, -1).reverse().map(([x, y]) => [2 * t - x, y])];
}

function club(t, y, radius, petals = 4) {
    const points = [];
    for (let i = 0; i <= 28; i++) {
        const angle = i / 28 * Math.PI * 2;
        const r = radius * (0.76 + Math.cos(angle * petals) * 0.24);
        points.push([t + Math.cos(angle) * r, y + Math.sin(angle) * r]);
    }
    return points;
}

function carveFront() {
    const { surfaces, box, ornament, band, fill } = westFrontGeometry();
    const stone = applySurfaceFinish(material(0xba9e7d), "Stone");
    const edge = applySurfaceFinish(material(0xd4bb96), "Stone");
    const terracotta = applySurfaceFinish(material(0xb09878), "Stone");
    const recess = material(0x605045);
    const lead = material(0x8c8569);
    const glazing = material(0x313d3a, { roughness: 0.38, metalness: 0.08 });
    const glassLights = [0x345257, 0x535643, 0x5f4c34, 0x53656a, 0x363f38]
        .map(color => material(color, { roughness: 0.48, metalness: 0.05 }));
    const bronze = material(0x4d5846, { metalness: 0.45 });
    const patina = material(0x36564b, { metalness: 0.22 });
    const westStart = firstBay - bayPitch / 2, westEnd = westStart + 13 * bayPitch;
    const westCenter = (westStart + westEnd) / 2, width = westEnd - westStart;
    const brick = applySurfaceFinish(material(0xa8785e), "BrickRed");
    box(brick, westCenter, (59.55 + 73.39) / 2, 0.091, width + 0.08, 73.39 - 59.55, 0.17);

    // Two limestone moldings enclose the dark leaded glass in every opening.
    for (let i = 0; i < 13; i++) {
        const t = firstBay + i * bayPitch;
        const pocket = arch(t, 3.54, sill, 68.34, windowTop);
        fill(glazing, pocket, 0.217);
        band(stone, arch(t, 4.07, sill - 0.11, 68.27, windowTop + 0.49), 0.43, 0.27, 0.26);
        band(edge, arch(t, 3.80, sill, 68.32, windowTop + 0.24), 0.49, 0.10, 0.14);
        band(terracotta, pocket, 0.35, 0.11, 0.10);
        box(stone, t, sill - 0.14, 0.33, 4.13, 0.26, 0.78);
        box(edge, t, 64.26, 0.275, 0.16, 7.86, 0.14);

        // Two lights merge into the quatrefoil and branching crown tracery.
        for (const side of [-1, 1]) {
            const pane = t + side * 0.86;
            const loop = arch(pane, 1.42, sill + 0.1, 67.80, 69.55);
            band(edge, loop, 0.285, 0.095, 0.06);
            band(edge, [[pane, 68.93], [pane * 0.55 + t * 0.45, 69.46], [t, 69.66]], 0.284, 0.081);
            for (const j of [-1, 0, 1]) {
                box(lead, pane + j * 0.32, 64.01, 0.251, 0.035, 7.11, 0.036);
                for (let row = 0; row < 12; row++) {
                    const y = sill + 0.29 + row * 0.581;
                    if ((i * 17 + row * 13 + j + side) % 7 === 0) {
                        box(glassLights[(i + row) % glassLights.length], pane + j * 0.317, y + 0.29,
                            0.230, 0.28, 0.52, 0.015);
                    }
                }
            }
            for (let row = 0; row <= 12; row++) {
                box(lead, pane, sill + 0.36 + row * 0.576, 0.247, 1.51, row % 4 === 0 ? 0.072 : 0.027, 0.036);
            }
        }
        band(edge, club(t, 69.90, 0.72), 0.316, 0.10);
        for (const side of [-1, 1]) {
            band(stone, club(t + side * 0.80, 69.28, 0.32, 3), 0.299, 0.067);
        }

        // Below the reading room the three central bays are entry portals.
        const mainEntry = i >= 5 && i <= 7;
        if (mainEntry) {
            band(stone, arch(t, 4.16, 50.34, 55.56, 58.25), 0.566, 0.31, 0.49);
            band(edge, arch(t, 3.83, 50.34, 55.47, 57.99), 0.626, 0.107, 0.13);
            band(stone, [[t - 2.18, 56.54], [t - 1.40, 57.45], [t, 60.14],
                [t + 1.40, 57.45], [t + 2.18, 56.54]], 0.50, 0.19, 0.28);
            const portal = arch(t, 3.47, 50.36, 55.24, 57.58);
            band(terracotta, portal, 0.49, 0.14);
            ornament(stone, t, 50.34, 55.43, 0.50, 0.15, 0.122, 6);
            for (const side of [-1, 1]) {
                band(edge, arch(t + side * 0.82, 1.51, 54.95, 55.15, 56.71), 0.52, 0.10);
                band(stone, club(t + side * 0.78, 56.54, 0.27, 3), 0.516, 0.07);
            }
        } else {
            fill(glazing, arch(t, 2.93, 51.32, 55.65, 57.63), 0.221);
            band(stone, arch(t, 3.72, 50.59, 55.57, 58.25), 0.41, 0.33, 0.34);
            band(edge, arch(t, 3.35, 51.25, 55.66, 57.95), 0.45, 0.105, 0.13);
            box(stone, t, 51.19, 0.29, 3.15, 0.29, 0.58);
            box(edge, t, 53.74, 0.286, 0.13, 4.67, 0.135);
            for (const side of [-1, 1]) {
                band(edge, arch(t + side * 0.72, 1.23, 55.34, 55.65, 56.87), 0.302, 0.083);
                box(lead, t + 0.72 * side, 53.60, 0.250, 0.047, 4.34, 0.041);
                for (const y of [52.38, 53.48, 54.58, 55.60]) box(lead, t + side * 0.72, y, 0.25, 1.25, 0.055, 0.04);
            }
            band(edge, club(t, 56.95, 0.22, 4), 0.308, 0.065);
        }
    }

    // Carved stringcourses divide the tall windows from the stone first story.
    for (const [y, depth, height, lip] of [[58.92, 0.27, 0.30, 0.66], [59.30, 0.36, 0.26, 0.84],
        [60.05, 0.35, 0.27, 0.80], [72.85, 0.25, 0.23, 0.56], [73.28, 0.30, 0.36, 0.72]]) {
        box(stone, westCenter, y, depth, width, height, lip);
    }

    for (let i = 0; i <= 13; i++) {
        const t = westStart + i * bayPitch;
        const corner = i === 0 || i === 13;
        box(stone, t, 54.52, 0.28, 0.78, 8.45, 0.72);
        box(edge, t, 51.10, 0.36, 0.98, 0.23, 0.91);
        box(terracotta, t, 55.50, 0.336, 0.94, 0.20, 0.80);
        box(edge, t, 57.82, 0.38, 0.98, 0.31, 0.9);
        box(stone, t, 60.07, 0.46, 0.85, 1.78, 0.75);
        ornament(terracotta, t, 60.90, 61.86, 0.50, 0.43, 0.045, 4);

        // The west elevation's carved buttress niches sit above the brick
        // wall. The individual sculpted faces are approximated at game scale.
        box(terracotta, t, 68.75, 0.31, corner ? 0.78 : 0.57, 6.65, 0.65);
        box(stone, t, 65.39, 0.43, 0.94, 0.35, 0.88);
        fill(recess, arch(t, 0.51, 65.71, 67.40, 68.33), 0.689);
        band(edge, arch(t, 0.66, 65.58, 67.42, 68.41), 0.723, 0.09);
        ornament(edge, t, 65.68, 66.73, 0.76, 0.18, 0.14, 6);
        ornament(edge, t, 66.72, 67.04, 0.76, 0.18, 0.10, 6);
        ornament(edge, t, 67.03, 67.29, 0.79, 0.12, 0.072, 6);
        box(stone, t, 71.35, 0.38, 0.70, 5.22, 0.72);
        band(edge, arch(t, 0.37, 69.61, 72.81, 73.58), 0.789, 0.08);
        ornament(edge, t, 73.58, corner ? 75.25 : 75.81, 0.46, 0.42, 0.059, 4);

        if (!corner) continue;
        ornament(stone, t, 70.75, 76.04, -0.40, 0.87, 0.64, 8);
        ornament(terracotta, t, 75.96, 77.98, -0.40, 0.72, 0.06, 8);
        for (const dy of [0.26, 0.57, 0.93]) {
            ornament(edge, t, 75.91 + dy, 76.01 + dy, -0.40, 0.68 - dy * 0.22, 0.66 - dy * 0.22, 8);
        }
    }

    // Roof balustrade and dark, oxidized copper ridge cresting.
    box(edge, westCenter, 74.17, 0.16, width, 0.13, 0.29);
    box(stone, westCenter, 73.42, 0.14, width, 0.12, 0.27);
    for (let i = 0; i < 52; i++) {
        const t = westStart + (i + 0.5) * width / 52;
        band(edge, arch(t, 0.94, 73.45, 73.75, 74.14), 0.27, 0.067);
        band(stone, club(t, 73.76, 0.196, 3), 0.27, 0.053);
    }
    const ridgeDepth = t => THREE.MathUtils.lerp(-9.07, -7.77, (t + 35.6) / 73.72);
    for (let i = 0; i < 36; i++) {
        const t = westStart + width * (i + 0.5) / 36;
        box(patina, t, roofRidge + 0.015, ridgeDepth(t), width / 36 + 0.03, 0.14, 0.185);
        box(patina, t, roofRidge + 0.49, ridgeDepth(t), width / 36 + 0.03, 0.046, 0.074);
    }
    for (let i = 0; i < 142; i++) {
        const t = westStart + width * (i + 0.5) / 142;
        box(patina, t, roofRidge + 0.24, ridgeDepth(t), 0.052, 0.46, 0.071);
        if (i % 2 === 0) band(patina, club(t + 0.19, roofRidge + 0.243, 0.15), ridgeDepth(t) + 0.041, 0.03);
    }
    for (const vertices of surfaces.values()) {
        for (let i = 1; i < vertices.length; i += 3) vertices[i] = entryElevation(vertices[i]);
    }

    // Sloped dark handrails divide the approach into the three portal lanes.
    const railA = (x, z, y) => {
        const pt = new THREE.Vector3(x, y, z).sub(center);
        return [pt.dot(across), y, pt.dot(front)];
    };
    const { start, end, sections, levels } = librarySteps;
    const run = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const stepX = (end[0] - start[0]) / run, stepZ = (end[1] - start[1]) / run;
    const railHeight = (depth, distance, rise) => railA(
        start[0] + stepX * depth - stepZ * distance,
        start[1] + stepZ * depth + stepX * distance,
        THREE.MathUtils.lerp(levels[0], levels[1], rise)
    );
    const railRod = (a, b) => {
        const length = Math.hypot(b[2] - a[2], b[1] - a[1]);
        const dy = 0.027 * (b[2] - a[2]) / length, dz = -0.027 * (b[1] - a[1]) / length;
        // A closed, square-section metal railing follows the stair profile.
        const rail = new THREE.BoxGeometry(0.058, 0.058, length).toNonIndexed();
        const attribute = rail.attributes.position;
        if (!surfaces.has(bronze)) surfaces.set(bronze, []);
        const batch = surfaces.get(bronze);
        for (let i = 0; i < attribute.count; i++) {
            const d = attribute.getZ(i) / length + 0.5;
            const up = attribute.getY(i) / 0.027;
            batch.push(...position(THREE.MathUtils.lerp(a[0], b[0], d) + attribute.getX(i),
                THREE.MathUtils.lerp(a[1], b[1], d) + dy * up,
                THREE.MathUtils.lerp(a[2], b[2], d) + dz * up));
        }
        rail.dispose();
    };
    const count = sections.reduce((sum, [steps]) => sum + steps, 0);
    for (const offset of librarySteps.rails) {
        let depth = 0, rise = 0;
        for (const [steps, fraction] of sections) {
            const length = run * fraction;
            const a = railHeight(depth, offset, rise);
            const b = railHeight(depth + length, offset, rise + steps / count);
            railRod([a[0], a[1] + 0.94, a[2]], [b[0], b[1] + 0.94, b[2]]);
            for (const t of [0.12, 0.64]) {
                const [x, y, d] = railHeight(depth + t * length, offset, rise + t * steps / count);
                box(bronze, x, y + 0.47, d, 0.08, 0.94, 0.08);
            }
            depth += length;
            rise += steps / count;
        }
    }
    return surfaces;
}

export function buildSuzzalloExterior(scene, campus) {
    reshapeWestWing(campus);
    const building = new THREE.Group();
    building.name = "Suzzallo Library · 1925 west elevation";
    for (const [material, vertices] of carveFront()) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
        geometry.computeVertexNormals();
        const detail = new THREE.Mesh(geometry, material);
        detail.castShadow = detail.receiveShadow = true;
        building.add(detail);
    }
    scene.add(building);
}
