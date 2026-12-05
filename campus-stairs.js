import * as THREE from "three";

const concrete = new THREE.MeshStandardMaterial({ color: 0xbeb7a9, roughness: 0.94, side: THREE.DoubleSide });
const brickLanding = new THREE.MeshStandardMaterial({ color: 0xa87866, roughness: 0.96, side: THREE.DoubleSide });
const handrail = new THREE.MeshStandardMaterial({ color: 0x4c4740, roughness: 0.68 });

function flightFrom(spec, groundAt) {
    const { name, start, end, width, sections, approach = [1, 1.5], sample = [0.25, 0.25], rails = [] } = spec;
    const run = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const dx = (end[0] - start[0]) / run, dz = (end[1] - start[1]) / run;
    const widths = Array.isArray(width) ? width : [width, width];
    const lateralCount = Math.max(2, Math.ceil(Math.max(...widths) / 4));
    const steps = sections.reduce((sum, [count]) => sum + count, 0);
    const intervals = [];
    const point = (d, lateral) => [start[0] + d * dx - lateral * dz, start[1] + d * dz + lateral * dx];
    const widthAt = d => THREE.MathUtils.lerp(widths[0], widths[1], d / run);
    const low = [], high = [];
    for (let i = 0; i <= lateralCount; i++) {
        const u = i / lateralCount - 0.5;
        low.push(spec.levels?.[0] ?? groundAt(...point(-sample[0], u * widths[0])));
        high.push(spec.levels?.[1] ?? groundAt(...point(run + sample[1], u * widths[1])));
    }

    let distance = 0, step = 0;
    for (const [count, distanceFraction] of sections) {
        const treads = Math.max(1, count);
        const length = run * distanceFraction / treads;
        for (let i = 0; i < treads; i++) {
            if (count) step++;
            intervals.push({ from: distance, to: distance + length, level: step / steps });
            distance += length;
        }
    }
    intervals.at(-1).to = run;

    function edgeHeight(level, u) {
        const col = THREE.MathUtils.clamp((u + 0.5) * lateralCount, 0, lateralCount);
        const i = Math.min(lateralCount - 1, Math.floor(col));
        return THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(low[i], high[i], level),
            THREE.MathUtils.lerp(low[i + 1], high[i + 1], level), col - i
        );
    }

    const padding = Math.max(...widths) / 2 + Math.max(...approach);
    const bounds = [Math.min(start[0], end[0]) - padding, Math.max(start[0], end[0]) + padding,
        Math.min(start[1], end[1]) - padding, Math.max(start[1], end[1]) + padding];

    function surfaceAt(x, z, ground, walking) {
        if (x < bounds[0] || x > bounds[1] || z < bounds[2] || z > bounds[3]) return ground;
        const sx = x - start[0], sz = z - start[1];
        const d = sx * dx + sz * dz;
        if (d < -approach[0] || d > run + approach[1]) return ground;
        const w = widthAt(THREE.MathUtils.clamp(d, 0, run));
        const lateral = (-sx * dz + sz * dx) / w;
        if (Math.abs(lateral) > 0.5) return ground;
        if (d >= 0 && d <= run) {
            const tread = intervals.find(info => d < info.to) ?? intervals.at(-1);
            if (walking) return edgeHeight(tread.level, lateral);
            return Math.min(ground, edgeHeight(d / run, lateral) - 0.23);
        }
        const entering = d < 0;
        const remaining = entering ? -d : d - run;
        const blend = 1 - THREE.MathUtils.smoothstep(remaining, 0, approach[entering ? 0 : 1]);
        // Leave neighboring ramps and lawns at their surveyed height away from the doors.
        const sides = 1 - THREE.MathUtils.smoothstep(Math.abs(lateral), 0.43, 0.5) * (1 - blend);
        return THREE.MathUtils.lerp(ground, edgeHeight(entering ? 0 : 1, lateral), blend * sides);
    }

    function railAt(x, z, radius) {
        if (!rails.length || x < bounds[0] || x > bounds[1] || z < bounds[2] || z > bounds[3]) return false;
        const sx = x - start[0], sz = z - start[1];
        const d = sx * dx + sz * dz;
        if (d < -radius || d > run + radius) return false;
        const across = -sx * dz + sz * dx;
        return rails.some(offset => Math.abs(across - offset) < radius + 0.04);
    }

    const polygon = [point(-approach[0], -widths[0] / 2), point(-approach[0], widths[0] / 2),
        point(0, widths[0] / 2), point(run, widths[1] / 2),
        point(run + approach[1], widths[1] / 2), point(run + approach[1], -widths[1] / 2),
        point(run, -widths[1] / 2), point(0, -widths[0] / 2)];

    function mesh() {
        const positions = [];
        function vertex(d, u, level) {
            const [x, z] = point(d, u * widthAt(d));
            positions.push(x, edgeHeight(level, u), z);
        }
        function face(a, b, c, d) {
            for (const p of [a, b, c, a, c, d]) vertex(...p);
        }
        for (const [i, { from, to, level }] of intervals.entries()) {
            const previous = intervals[i - 1]?.level ?? 0;
            for (let j = 0; j < lateralCount; j++) {
                const l = j / lateralCount - 0.5, r = (j + 1) / lateralCount - 0.5;
                face([from, r, level], [to, r, level], [to, l, level], [from, l, level]);
                if (previous !== level) face([from, l, previous], [from, r, previous], [from, r, level], [from, l, level]);
            }
            for (const u of [-0.5, 0.5]) {
                const [ax, az] = point(from, u * widthAt(from)), [bx, bz] = point(to, u * widthAt(to));
                const a = [ax, edgeHeight(level, u), az], b = [bx, edgeHeight(level, u), bz];
                const c = [bx, Math.min(b[1], groundAt(bx, bz)) - 0.14, bz];
                const d = [ax, Math.min(a[1], groundAt(ax, az)) - 0.14, az];
                positions.push(...a, ...b, ...c, ...a, ...c, ...d);
            }
        }
        const apronStart = positions.length / 3;
        for (const [from, to, edge, w] of [[-approach[0], 0, 0, widths[0]], [run, run + approach[1], 1, widths[1]]]) {
            const apronVertex = (d, u) => {
                const [x, z] = point(d, u * w);
                const atEdge = d === (edge === 0 ? 0 : run);
                positions.push(x, atEdge ? edgeHeight(edge, u) : surfaceAt(x, z, groundAt(x, z), true), z);
            };
            const knots = [...new Set([0, 1, ...Array.from({ length: lateralCount - 1 }, (_, i) => (i + 1) / lateralCount), 0.05, 0.95])].sort((a, b) => a - b);
            const rows = Math.ceil((to - from) / 0.24);
            for (let row = 0; row < rows; row++) {
                const a = THREE.MathUtils.lerp(from, to, row / rows);
                const b = THREE.MathUtils.lerp(from, to, (row + 1) / rows);
                for (let j = 1; j < knots.length; j++) {
                    const l = knots[j - 1] - 0.5, r = knots[j] - 0.5;
                    for (const [d, u] of [[a, r], [b, r], [b, l], [a, r], [b, l], [a, l]]) apronVertex(d, u);
                }
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.computeVertexNormals();
        geometry.addGroup(0, apronStart, 0);
        geometry.addGroup(apronStart, positions.length / 3 - apronStart, spec.brickApproach ? 1 : 0);
        const object = new THREE.Mesh(geometry, [concrete, brickLanding]);
        object.name = name;
        object.userData.solid = false; // The treads and side walls use the shared height profile.
        object.receiveShadow = true;
        object.castShadow = true;
        if (spec.buildRails) {
            const up = new THREE.Vector3(0, 1, 0);
            const member = (from, to, radius) => {
                const path = to.clone().sub(from), length = path.length();
                const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 6), handrail);
                pipe.position.copy(from).lerp(to, 0.5);
                pipe.quaternion.setFromUnitVectors(up, path.normalize());
                pipe.castShadow = true;
                object.add(pipe);
            };
            for (const lateral of rails) {
                let d = 0, level = 0;
                const railPoint = (distance, height) => {
                    const [x, z] = point(distance, lateral);
                    return new THREE.Vector3(x, edgeHeight(height, lateral / widthAt(distance)) + 0.91, z);
                };
                for (const [count, fraction] of sections) {
                    const length = run * fraction;
                    const next = level + count / steps;
                    const top0 = railPoint(d, level), top1 = railPoint(d + length, next);
                    member(top0, top1, 0.033);
                    const posts = Math.ceil(length / 1.65);
                    for (let post = 0; post < posts; post++) {
                        const top = top0.clone().lerp(top1, (post + 0.25) / posts);
                        const floor = surfaceAt(top.x, top.z, groundAt(top.x, top.z), true);
                        member(new THREE.Vector3(top.x, floor - 0.045, top.z), top, 0.028);
                    }
                    d += length;
                    level = next;
                }
            }
        }
        return object;
    }

    return { mesh, surfaceAt, polygon, railAt };
}

function kaneTerrace(x, z, width) {
    const xAlong = 0.979, zAlong = 0.204;
    const cx = x - width * xAlong / 2, cz = z - width * zAlong / 2;
    return {
        name: "Red Square · Kane Hall terrace stairs",
        start: [cx - zAlong * 2.2, cz + xAlong * 2.2],
        end: [cx + zAlong * 2.2, cz - xAlong * 2.2],
        width, sections: [[7, 1]], approach: [1.3, 3.8], sample: [0.47, 2.4], brickApproach: true
    };
}

export const librarySteps = {
    name: "Suzzallo Library · lower and upper entry stairs",
    start: [34.98, -8.58], end: [42.77, -7.26], width: [18.6, 15.6],
    sections: [[5, 2.30 / 7.90], [0, 1.30 / 7.90], [9, 4.30 / 7.90]],
    levels: [47.83, 49.51], approach: [1.6, 1.28], rails: [-2.34, 2.34]
};

const mappedFlights = [
    kaneTerrace(15.5, -32.7, 52.5), kaneTerrace(-45.6, -45.4, 7.7), librarySteps,
    { name: "Kane and Odegaard · north stair", start: [-34.88, -113.24], end: [-34.61, -124.81], width: 9.4,
        sections: [[10, 4.00 / 11.57], [0, 1.52 / 11.57], [15, 6.05 / 11.57]], levels: [49.14, 52.52], approach: [1.1, 1.4],
        rails: [0], buildRails: true },
    { name: "Pierce Lane · lower three steps", start: [74.67, -86.13], end: [76.80, -88.24], width: 3.4,
        sections: [[3, 1]], levels: [50.57, 50.81], approach: [0.85, 1.05], brickApproach: true },
    { name: "Pierce Lane · upper three steps", start: [88.47, -99.78], end: [89.76, -101.07], width: 3.2,
        sections: [[3, 1]], levels: [50.94, 51.11], approach: [0.85, 0.85], brickApproach: true },
    { name: "Pierce Lane · Quad northeast stairs", start: [217.19, -227.12], end: [227.65, -237.31], width: 2.65,
        sections: [[10, 4.66 / 14.61], [0, 3.31 / 14.61], [16, 6.64 / 14.61]],
        levels: [52.34, 55.05], approach: [1.25, 1.35], rails: [-1.27, 1.27], buildRails: true },
    { name: "Odegaard · west steps to Red Square", start: [-75.81, -28.93], end: [-65.79, -28.65], width: 15,
        sections: [[10, 0.45], [0, 0.1], [10, 0.45]], approach: [1.2, 2.45], rails: [-1.45, 1.45], buildRails: true },
    { name: "Odegaard · brick terrace steps", start: [-52.92, -41.62], end: [-52.89, -50.31], width: 3.08,
        sections: [[6, 1]], approach: [1, 1.2], rails: [-1.38, 1.38], buildRails: true },
    { name: "Gerberding · Red Square steps", start: [28.29, 36.84], end: [26.67, 33.54], width: 3.02,
        sections: [[5, 1]], approach: [0.95, 0.9], rails: [-1.35, 1.35], buildRails: true },
    { name: "Meany · north service court stairs", start: [-67.24, 14.30], end: [-67.32, -1.35], width: 2.45,
        sections: [[16, 0.28], [0, 0.07], [15, 0.25], [0, 0.08], [16, 0.32]],
        approach: [1.25, 1.80], rails: [-1.15, 1.15], buildRails: true },
    { name: "Meany · George Washington Lane steps", start: [-53.33, 57.24], end: [-53.28, 35.86], width: 3.25,
        sections: [[14, 0.46], [0, 0.08], [14, 0.46]], approach: [1.25, 1.25] }
];

export function createCampusStairs(groundAt) {
    const flights = mappedFlights.map(spec => flightFrom(spec, groundAt));
    const sample = (x, z, ground, walking) => flights.reduce((y, f) => f.surfaceAt(x, z, y, walking), ground);
    return {
        heightAt: (x, z, ground) => sample(x, z, ground, true),
        terrainAt: (x, z, ground) => sample(x, z, ground, false),
        railAt: (x, z, radius) => flights.some(flight => flight.railAt(x, z, radius)),
        footprints: flights.map(f => f.polygon),
        addTo(scene) {
            for (const f of flights) scene.add(f.mesh());
        }
    };
}

// These simplified GLB pieces sit where the measured stair flights replace
// them. Other StepStone and Concrete geometry belongs to building entries.
const replacedComponents = {
    StepStone: [[75.74, -87.18], [89.10, -100.45], [-70.78, -28.76], [-52.89, -46.00], [-45.89, -82.26], [27.45, 35.19], [-70.21, 9.38]],
    Concrete: [[41.03, -7.90]]
};

// Centerlines from the surveyed campus paths. Paint them directly into the
// ground cover so stair aprons never lead into a stripe of lawn.
export const mappedWalkways = [
    { name: "Walk", width: 3.4, points: [[72.1, -83.58], [76.80, -88.24], [83.91, -95.28], [89.76, -101.07], [94.71, -105.96]] },
    { name: "Walk", width: 2.25, points: [[65.49, -85.9], [73.81, -94.04], [79.50, -99.65], [90.15, -110.11]] },
    { name: "Walk", width: 2.1, points: [[79.5, -99.65], [83.91, -95.28]] },
    { name: "Walk", width: 2.25, points: [[90.15, -110.11], [94.71, -105.96]] },
    { name: "Walk", width: 2.65, points: [[213.73, -223.76], [217.19, -227.12], [227.65, -237.31], [231.24, -241.09]] }
];

export function isReplacedStair(material, bounds) {
    const x = (bounds.x0 + bounds.x1) / 2, z = (bounds.z0 + bounds.z1) / 2;
    if (material === "Metal") {
        // Handrails attached to the retired west plaza and Gerberding steps.
        return (x > -76 && x < -65.7 && z > -30.5 && z < -27.1 && bounds.y0 > 45 && bounds.y1 < 48.1)
            || (x > -54.5 && x < -51.4 && z > -50.5 && z < -41.5 && bounds.y0 > 47.9 && bounds.y1 < 49.8)
            || (x > 25.3 && x < 29.7 && z > 32.7 && z < 37.6 && bounds.y0 > 46.9 && bounds.y1 < 48.5);
    }
    return replacedComponents[material]?.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 0.36) ?? false;
}
