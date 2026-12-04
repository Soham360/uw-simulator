import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applySurfaceFinish } from "./campus-art.js";

const palette = {
    maryBrick: [0x9b705a, "Brick"],
    gugBrick: [0x9a7962, "Brick"],
    limestone: [0xc4b09a, "Stone"],
    cutStone: [0xd1bfaa, "Stone"],
    slate: [0x535a5a, "RoofSlate"],
    mullion: [0xa69e8b, "Stone"],
    glass: [0x42545a, "Glass"],
    oak: [0x644835, "Wood"],
    recess: [0x58483e, "Stone"]
};

function builder(name, x, z, heading, reverse = false) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, 0, z);
    group.rotation.y = heading;
    if (reverse) group.scale.z = -1;
    const batches = new Map();

    function add(key, geometry, x = 0, y = 0, z = 0, roll = 0) {
        geometry.rotateZ(roll).translate(x, y, z);
        const piece = geometry.index ? geometry.toNonIndexed() : geometry;
        if (piece !== geometry) geometry.dispose();
        if (!batches.has(key)) batches.set(key, []);
        batches.get(key).push(piece);
    }

    function box(key, width, height, depth, x, y, z, roll = 0) {
        add(key, new THREE.BoxGeometry(width, height, depth), x, y, z, roll);
    }

    function profile(key, points, depth, z, holes = []) {
        const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
        for (const hole of holes) outline.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
        add(key, new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 4 }), 0, 0, z - depth);
    }

    function band(key, ax, ay, bx, by, thickness, depth, z) {
        box(key, Math.hypot(bx - ax, by - ay), thickness, depth, (ax + bx) / 2,
            (ay + by) / 2, z, Math.atan2(by - ay, bx - ax));
    }

    function panel(key, a, b, c, d) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
        geometry.computeVertexNormals();
        add(key, geometry);
    }

    function finish(scene) {
        for (const [key, pieces] of batches) {
            const geometry = mergeGeometries(pieces);
            const [color, surface] = palette[key];
            const material = new THREE.MeshStandardMaterial({
                color,
                roughness: key === "glass" ? 0.37 : 0.86,
                metalness: key === "glass" ? 0.11 : 0,
                side: key === "slate" ? THREE.DoubleSide : THREE.FrontSide
            });
            applySurfaceFinish(material, surface);
            const mesh = new THREE.Mesh(geometry, material);
            mesh.castShadow = key !== "glass" && key !== "recess";
            mesh.receiveShadow = true;
            group.add(mesh);
            for (const piece of pieces) piece.dispose();
        }
        scene.add(group);
    }

    return { box, band, panel, profile, finish };
}

function rectangle(left, bottom, right, top) {
    return [[left, bottom], [right, bottom], [right, top], [left, top]];
}

function shapeWindow(part, [x, bottom, width, height, lights = 2], depth) {
    const y = bottom + height / 2;
    const head = bottom + height;
    const pane = width / lights;

    part.box("glass", width, height, 0.05, x, y, depth - 0.09);
    for (const sign of [-1, 1]) {
        part.box("limestone", 0.145, height + 0.23, 0.25, x + sign * (width / 2 + 0.058), y, depth + 0.022);
    }
    part.box("cutStone", width + 0.37, 0.14, 0.36, x, bottom - 0.058, depth + 0.077);
    part.box("limestone", width + 0.25, 0.13, 0.23, x, head + 0.052, depth + 0.022);
    for (let i = 0; i < lights; i++) {
        const center = x - width / 2 + (i + 0.5) * pane;
        part.box("mullion", 0.033, height, 0.05, center, y, depth - 0.05);
        if (i > 0) part.box("limestone", 0.082, height, 0.12, center - pane / 2, y, depth + 0.004);
    }
    for (let i = 1; i < 5; i++) {
        part.box(i === 2 ? "limestone" : "mullion", width, i === 2 ? 0.074 : 0.035,
            i === 2 ? 0.1 : 0.047, x, bottom + i * height / 5, depth - 0.026);
    }
}

function windowHole([x, bottom, width, height]) {
    return rectangle(x - width / 2, bottom, x + width / 2, bottom + height);
}

function windowsInFront(part, masonry, left, right, bottom, top, front, windows, extraHoles = []) {
    part.profile(masonry, rectangle(left, bottom, right, top), 0.72, front,
        [...windows.map(windowHole), ...extraHoles]);
    for (const opening of windows) shapeWindow(part, opening, front);
}

function pointedOpening(x, foot, width, height, archHeight) {
    const half = width / 2, archSpring = foot + height - archHeight;
    const points = [[x - half, foot], [x - half, archSpring]];
    for (let i = 1; i <= 14; i++) {
        const t = i / 14;
        const outward = 2 * t - 1;
        points.push([x + half * outward, archSpring + archHeight * (2 * (1 - Math.abs(outward)) - 0.80 * (1 - Math.abs(outward)) ** 2) / 1.2]);
    }
    points.push([x + half, foot]);
    return points;
}

function portal(part, x, foot, front, { bayWidth, width, height, header, courses }) {
    const crown = foot + height;
    const opening = pointedOpening(x, foot + 0.025, width, height, height * 0.43);
    part.profile("limestone", rectangle(x - bayWidth / 2, foot - 0.02, x + bayWidth / 2, crown + header),
        0.57, front, [opening]);
    for (let course = 0; course < courses; course++) {
        const radius = 0.09 + 0.11 * course;
        const outer = pointedOpening(x, foot + 0.006, width + radius * 2, height + radius, height * 0.43 + radius);
        part.profile(course % 2 ? "cutStone" : "limestone", outer, 0.1,
            front + 0.14 + (courses - course) * 0.043, [opening]);
    }
    part.profile("recess", opening, 0.08, front - 0.53);
    const doorWidth = width * 0.70;
    const doorHeight = height * 0.73;
    part.profile("oak", pointedOpening(x, foot + 0.035, doorWidth, doorHeight, doorHeight * 0.22),
        0.08, front - 0.47);
    part.box("oak", 0.09, doorHeight * 0.87, 0.10, x, foot + doorHeight * 0.44, front - 0.39);
    for (const side of [-1, 1]) {
        const glazingX = x + side * doorWidth * 0.24;
        part.box("glass", doorWidth * 0.43, doorHeight * 0.51, 0.04, glazingX,
            foot + doorHeight * 0.53, front - 0.40);
        for (const column of [-1, 0, 1]) {
            part.box("oak", 0.055, doorHeight * 0.51, 0.04, glazingX + column * doorWidth * 0.105,
                foot + doorHeight * 0.53, front - 0.366);
        }
        for (const row of [0.33, 0.44, 0.55, 0.66, 0.77]) {
            part.box("oak", doorWidth * 0.43, 0.053, 0.04, glazingX, foot + row * doorHeight, front - 0.366);
        }
    }
    return opening;
}

function buttress(part, x, foot, top, front, width, depth) {
    const middle = (foot + top) / 2;
    part.box("limestone", width, top - foot, depth, x, middle, front + depth * 0.3);
    for (const height of [foot + 0.32, middle, top - 0.17]) {
        part.box("cutStone", width * 1.19, 0.15, depth * 1.15, x, height, front + depth * 0.35);
    }
    part.profile("cutStone", [[x - width * 0.60, top], [x + width * 0.60, top], [x, top + width * 1.3]],
        depth * 0.86, front + depth * 0.81);
}

function gable(part, masonry, { x, width, eaves, ridge, front, back, window }) {
    const half = width / 2;
    const l = x - half, r = x + half;
    part.profile(masonry, [[l, eaves], [r, eaves], [x, ridge]], 0.48, front,
        window ? [windowHole(window)] : []);
    if (window) shapeWindow(part, window, front);
    part.band("cutStone", l, eaves + 0.043, x, ridge + 0.045, 0.16, 0.31, front + 0.047);
    part.band("cutStone", x, ridge + 0.045, r, eaves + 0.043, 0.16, 0.31, front + 0.047);
    part.panel("slate", [l - 0.055, eaves + 0.056, front + 0.065], [x, ridge + 0.09, front + 0.065],
        [x, ridge + 0.09, back], [l - 0.055, eaves + 0.056, back]);
    part.panel("slate", [x, ridge + 0.09, front + 0.065], [r + 0.055, eaves + 0.056, front + 0.065],
        [r + 0.055, eaves + 0.056, back], [x, ridge + 0.09, back]);
}

function roof(part, masonry, left, right, profile) {
    for (let i = 1; i < profile.length; i++) {
        const [front, low] = profile[i - 1], [back, high] = profile[i];
        part.panel("slate", [left, low, front], [right, low, front], [right, high, back], [left, high, back]);
        const base = Math.min(profile[0][1], profile.at(-1)[1]) - 0.015;
        part.panel(masonry, [left, base, back], [left, base, front], [left, low, front], [left, high, back]);
        part.panel(masonry, [right, base, front], [right, base, back], [right, high, back], [right, low, front]);
    }
}

function cornice(part, left, right, height, front, ornaments = false) {
    part.box("limestone", right - left, 0.22, 0.28, (left + right) / 2, height, front + 0.072);
    if (ornaments) {
        for (let x = left + 0.45; x < right - 0.17; x += 0.89) {
            part.box("cutStone", 0.19, 0.16, 0.28, x, height - 0.15, front + 0.055);
        }
    }
}

function buildGuggenheim(scene) {
    const part = builder("Guggenheim Hall · Drumheller elevation", 224, 171, Math.atan2(-0.900, 0.434));
    const bottom = 38.70, eaves = 52.39, stoneBase = 39.23;
    const entryX = -2.96, wingDepth = 17.82, recessed = 15.03, portalFace = 18.1;
    const openings = (centers, width) => centers.flatMap(x => [
        [x, 40.24, width, 2.31, 2], [x, 44.07, width, 2.63, 2], [x, 48.46, width, 2.73, 2]
    ]);
    const portalOpening = portal(part, entryX, stoneBase, portalFace, {
        bayWidth: 6.55, width: 4.82, height: 7.08, header: 0.73, courses: 3
    });
    windowsInFront(part, "gugBrick", -28.18, -17.37, bottom, eaves, wingDepth, openings([-24.40, -20.55], 2.30));
    windowsInFront(part, "gugBrick", -17.37, -6.89, bottom, eaves, recessed, openings([-14.15, -10.21], 2.52));
    const centerWindows = [[entryX, 48.94, 4.25, 3.04, 3]];
    windowsInFront(part, "gugBrick", -6.89, 1.02, bottom, eaves, wingDepth, centerWindows, [
        portalOpening.map(([x, y]) => [x, y + 0.02])
    ]);
    windowsInFront(part, "gugBrick", 1.02, 10.47, bottom, eaves, recessed, openings([3.48, 7.58], 2.53));
    windowsInFront(part, "gugBrick", 10.47, 23.10, bottom, eaves, wingDepth, openings([13.21, 17.33, 21.11], 2.23));
    for (const x of [-17.37, -6.89, 1.02, 10.47]) {
        part.box("gugBrick", 0.40, eaves - bottom, wingDepth - recessed, x, (bottom + eaves) / 2, (wingDepth + recessed) / 2);
    }
    for (const [left, right, front] of [
        [-28.18, -17.37, wingDepth], [-17.37, -6.89, recessed], [-6.89, 1.02, wingDepth],
        [1.02, 10.47, recessed], [10.47, 23.10, wingDepth]
    ]) {
        cornice(part, left, right, 43.08, front);
        cornice(part, left, right, 47.59, front);
        cornice(part, left, right, 52.11, front, true);
        part.box("limestone", right - left, 0.37, 0.26, (left + right) / 2, 39.62, front + 0.04);
    }
    for (const x of [entryX - 3.11, entryX + 3.11]) {
        buttress(part, x, stoneBase, 47.6, portalFace - 0.02, 0.73, 0.70);
    }
    for (const x of [-17.52, 10.66]) buttress(part, x, 39.17, 51.74, wingDepth - 0.04, 0.60, 0.52);
    for (let i = 0; i < 4; i++) {
        const step = 0.106;
        part.box("cutStone", 6.05 - i * 0.07, step + 0.09, 0.36,
            entryX, stoneBase - (i + 0.5) * step + 0.055, portalFace + i * 0.32);
    }
    // Eaves, paired ridges and gable apexes fit the 2021 King County LiDAR returns.
    roof(part, "gugBrick", -28.06, 23.13, [[14.96, 52.37], [7.23, 58.42], [0.93, 58.29], [-7.61, 52.16]]);
    gable(part, "gugBrick", {
        x: -20.92, width: 10.84, eaves: 52.28, ridge: 58.46, front: wingDepth + 0.07, back: 2.91,
        window: [-20.92, 53.12, 1.97, 1.87, 2]
    });
    gable(part, "gugBrick", {
        x: entryX, width: 7.88, eaves: 52.33, ridge: 57.12, front: wingDepth + 0.08, back: 3.35,
        window: [entryX, 53.38, 2.17, 1.29, 2]
    });
    gable(part, "gugBrick", {
        x: 16.67, width: 12.20, eaves: 52.25, ridge: 58.49, front: wingDepth + 0.07, back: 2.91,
        window: [16.67, 53.10, 1.98, 1.92, 2]
    });
    part.finish(scene);
}

function buildMaryGates(scene) {
    const part = builder("Mary Gates Hall · Suzzallo elevation", 109, 64, Math.atan2(0.430, 0.903), true);
    const bottom = 40.55, eaves = 58.67;
    const entryX = -8.49, entryFoot = 43.33, entryFace = 1.32;
    const portals = [];
    for (const x of [entryX - 5.04, entryX, entryX + 5.04]) {
        portals.push(portal(part, x, entryFoot, entryFace, {
            bayWidth: 5.045, width: 4.20, height: 5.72, header: 0.76, courses: 3
        }));
    }
    part.box("cutStone", 15.41, 0.20, 1.22, entryX, entryFoot - 0.05, entryFace - 0.08);
    for (const [i, x] of [entryX - 7.56, entryX - 2.52, entryX + 2.52, entryX + 7.56].entries()) {
        buttress(part, x, entryFoot, 50.87 + (i % 3 === 0 ? -0.20 : 0), entryFace + 0.03, 0.71, 0.50);
        part.box("maryBrick", 0.48, 2.04, 0.13, x, entryFoot + 1.48, entryFace + 0.40);
    }
    const portalWindows = [entryX - 5.04, entryX, entryX + 5.04].flatMap(x => [
        [x, 50.65, 3.74, 2.48, 3], [x, 54.53, 3.74, 2.92, 3]
    ]);
    windowsInFront(part, "maryBrick", -16.66, -0.25, bottom, eaves, 0.08, portalWindows, portals);

    const wings = [
        [-40.02, -30.87, 2.23, [-36.67, -32.65], 2.24],
        [-30.87, -24.00, 3.93, [-27.38], 3.75],
        [-24.00, -16.66, 2.37, [-20.67], 3.47],
        [-0.25, 3.67, 2.42, [1.65], 1.95],
        [3.67, 8.80, 4.05, [6.26], 3.56],
        [8.80, 13.04, 2.55, [10.95], 2.16],
    ];
    for (const [left, right, front, centers, width] of wings) {
        const windows = centers.flatMap(x => [[x, 43.84, width, 2.21, 2],
            [x, 48.11, width, 4.06, width > 3 ? 3 : 2], [x, 53.99, width, 3.17, width > 3 ? 3 : 2]]);
        windowsInFront(part, "maryBrick", left, right, bottom, eaves, front, windows);
        cornice(part, left, right, 47.04, front);
        cornice(part, left, right, 58.47, front, true);
    }
    for (const [x, a, b] of [[-30.87, 2.23, 3.93], [-24, 2.37, 3.93], [3.67, 2.42, 4.05], [8.80, 2.55, 4.05],
        [-16.66, 0.08, 2.37], [-0.25, 0.08, 2.42]]) {
        part.box("maryBrick", 0.34, eaves - bottom, b - a, x, (bottom + eaves) / 2, (a + b) / 2);
    }
    for (const [x, depth] of [[-39.55, 2.23], [-30.78, 3.93], [-23.94, 3.93], [3.70, 4.05], [8.74, 4.05], [12.67, 2.55]]) {
        buttress(part, x, 43.45, 57.90, depth, 0.35, 0.37);
    }
    cornice(part, -16.62, -0.29, 58.47, 0.09, true);
    roof(part, "maryBrick", -39.85, -16.65, [[2.21, 58.63], [-6.1, 63.90], [-7.68, 63.80], [-17.8, 58.53]]);
    roof(part, "maryBrick", -16.65, 12.69, [[0.09, 58.64], [-8.83, 62.90], [-11.25, 62.82], [-17.8, 58.56]]);
    gable(part, "maryBrick", { x: -33.92, width: 10.17, eaves: 58.48, ridge: 62.25, front: 2.36, back: -7.17,
        window: [-33.92, 59.30, 1.86, 1.36, 2] });
    gable(part, "maryBrick", { x: -20.23, width: 7.68, eaves: 58.46, ridge: 62.35, front: 2.47, back: -7.17,
        window: [-20.23, 59.31, 1.82, 1.33, 2] });
    gable(part, "maryBrick", { x: 6.20, width: 12.12, eaves: 58.51, ridge: 65.41, front: 4.15, back: -8.92,
        window: [6.20, 59.59, 2.81, 2.02, 3] });
    part.finish(scene);
}

// Lower the approximate source shell beneath the measured elevations. The
// front additions then define the actual ridge silhouette without old walls
// poking through. The Mary Gates adjustment blends out behind the north wing.
function alignLegacyShell(campus) {
    const p = new THREE.Vector3();
    const inverse = new THREE.Matrix4();
    campus.updateMatrixWorld(true);
    campus.traverse(mesh => {
        const name = mesh.userData.mat ?? mesh.material?.name;
        if (!/^(BrickRed|RoofSlate|RoofMembrane|RoofWarm|LightStone|DarkGlass|StepStone)$/.test(name)) return;
        const geometry = mesh.geometry;
        const positions = geometry.attributes.position;
        const removeSteps = name === "StepStone" ? new Uint8Array(positions.count) : null;
        inverse.copy(mesh.matrixWorld).invert();
        let changed = false;
        for (let i = 0; i < positions.count; i++) {
            p.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
            if (p.y < 37.5 || p.y > 75 || p.z < 54 || p.z > 208) continue;
            const gx = p.x - 224, gz = p.z - 171;
            const gu = gx * 0.434 + gz * 0.900, gv = -gx * 0.900 + gz * 0.434;
            const mx = p.x - 109, mz = p.z - 64;
            const mu = mx * 0.903 - mz * 0.430, mv = -mx * 0.430 - mz * 0.903;
            if (gu > -25.8 && gu < 21.7 && gv > -9.6 && gv < 18.0) {
                if (removeSteps && gu > -24.2 && gu < -18.85 && gv > 15.4 && p.y < 39.65) removeSteps[i] = 1;
                p.y = 39.02 + (p.y - 39.02) * 0.818;
            } else if (mu > -40.7 && mu < 15.15 && mv > -30 && mv < 4.9) {
                const blend = THREE.MathUtils.smoothstep(mv, -30, -17);
                p.y -= Math.max(0, p.y - 43.33) * 0.28 * blend;
            } else continue;
            p.applyMatrix4(inverse);
            positions.setXYZ(i, p.x, p.y, p.z);
            changed = true;
        }
        if (removeSteps && geometry.index) {
            const kept = [];
            const index = geometry.index.array;
            for (let i = 0; i < index.length; i += 3) {
                const a = index[i], b = index[i + 1], c = index[i + 2];
                if (!(removeSteps[a] && removeSteps[b] && removeSteps[c])) kept.push(a, b, c);
            }
            geometry.setIndex(kept);
        }
        if (changed) {
            positions.needsUpdate = true;
            geometry.computeVertexNormals();
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
        }
    });
}

export function buildRainierBuildings(scene, campus) {
    if (campus) alignLegacyShell(campus);
    buildGuggenheim(scene);
    buildMaryGates(scene);
}
