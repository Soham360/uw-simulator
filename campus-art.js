import * as THREE from "three";

// Yoshino locations from UW Facilities' public tree inventory, projected into
// the campus model's local UTM meters. Height estimates are used only for art.
export const cherryTrees = [
    [120.21, -127.4, 7.1], [127.85, -119.83, 5.4], [134.77, -112.67, 5.9],
    [143.10, -121.19, 10.5], [151.13, -128.97, 8.0], [157.00, -134.38, 9.1],
    [164.80, -143.44, 10.5], [174.07, -152.27, 10.4], [181.29, -159.89, 9.1],
    [188.42, -167.30, 10.0], [196.34, -174.73, 7.8], [203.60, -182.49, 8.5],
    [210.47, -188.55, 5.6], [181.73, -229.97, 10.5], [176.47, -224.18, 10.5],
    [169.10, -216.74, 10.5], [161.90, -209.16, 10.5], [153.58, -201.70, 10.5],
    [147.40, -195.13, 10.5], [140.50, -186.54, 10.2], [131.41, -178.32, 10.5],
    [121.91, -141.52, 9.7], [121.62, -167.47, 10.5], [116.13, -162.87, 10.5],
    [108.58, -155.16, 10.5], [113.46, -149.00, 10.5], [101.11, -147.58, 10.5],
    [105.99, -141.33, 9.3], [114.02, -133.43, 7.6]
];

// UW Facilities tree inventory: Kwanzan by Mary Gates, Shirofugen by
// Johnson, and the smaller Akebono Yoshinos south of Drumheller.
const rainierGrove = [
    [44.90, 94.97, 5.49], [41.50, 87.81, 5.49], [33.81, 91.69, 5.49],
    [64.14, 76.87, 7.86], [57.23, 80.49, 7.62],
    [63.89, 146.29, 5.61], [66.54, 140.74, 5.82], [58.80, 134.40, 5.43],
    [60.73, 128.80, 4.63], [53.01, 123.26, 4.57], [54.46, 118.54, 4.85],
    [72.06, 109.11, 4.42], [76.87, 110.92, 4.33], [82.98, 123.50, 5.58],
    [81.55, 134.20, 5.33], [87.36, 135.62, 5.52], [75.21, 120.43, 3.96]
];
const fountainGrove = [
    [159.24, 253.91, 3.51], [161.09, 258.51, 3.35], [171.10, 275.68, 4.27],
    [114.98, 277.44, 4.57], [115.13, 285.56, 4.57], [124.14, 298.98, 4.27]
];
export const rainierCherries = [...rainierGrove, ...fountainGrove];

const terrainPalette = {
    Ground: 0x687f52, Grass: 0x718950, ShoreGround: 0x7e8869,
    ShoreGrass: 0x687e53, Wetland: 0x647b5e, ShoreSand: 0xb2a082,
    Walk: 0xc8bba6, Paving: 0xb5a994, Road: 0x64696a, Track: 0xa86759,
    Court: 0x857f70, StoneEdge: 0xb3a593, StoneJoint: 0xbfb1a0,
    BrickPath: 0x965a49, BrickWarm: 0x965543, BrickPale: 0xa7745e,
    BrickBand: 0x875545, Tile: 0xa37562
};
const masonryPalette = {
    BrickRed: 0x8b5342, BrickBuff: 0xa7805f, BrickUmber: 0x795447,
    HousingBrick: 0x8c5d4d, AlderBrick: 0x935f4d, SuzzalloStone: 0xc2af8f,
    DennySandstone: 0xa89070, Precast: 0xaba597, Foundation: 0xaba391,
    LightStone: 0xc4b69c, StepStone: 0xada394, RoofPatina: 0x47625e,
    RoofSlate: 0x51575e, RoofMembrane: 0x777971, RoofMetal: 0x737976,
    DarkGlass: 0x304b53, Glass: 0x527077, FinGlass: 0x648388,
    Leaves: 0x355841, Trunk: 0x655747
};

export function surfaceColor(name, fallback) {
    const color = terrainPalette[name] ?? masonryPalette[name];
    return color === undefined ? fallback.clone() : new THREE.Color(color);
}

const noise = `
float terrainHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float terrainNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(terrainHash(i), terrainHash(i+vec2(1.,0.)), f.x),
        mix(terrainHash(i+vec2(0.,1.)), terrainHash(i+1.), f.x), f.y);
}
`;

export function applySurfaceFinish(material, name, depthBias = 0) {
    let finish = "plain";
    if (/Ground|Grass|Wetland|Road|Paving|Walk|Track|Court|Sand/.test(name)) finish = "ground";
    else if (/Brick/.test(name)) finish = "brick";
    else if (/Stone|Precast|Foundation|Concrete/.test(name)) finish = "stone";
    else if (name === "Leaves") finish = "foliage";

    material.customProgramCacheKey = () => `uw-surface:${finish}:${depthBias}`;
    material.onBeforeCompile = shader => {
        if (depthBias) {
            shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
                #include <project_vertex>
                mvPosition.xyz *= 1.0 - ${depthBias.toFixed(3)} / max(length(mvPosition.xyz), 1.0);
                gl_Position = projectionMatrix * mvPosition;
            `);
        }
        if (finish === "plain") return;
        shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nvarying vec3 campusPosition;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\ncampusPosition = (modelMatrix * vec4(position, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>",
            "#include <common>\nvarying vec3 campusPosition;\n" + noise);
        const effects = {
            ground: `
                vec2 ground = campusPosition.xz;
                float broad = terrainNoise(ground * 0.033);
                float mid = terrainNoise(ground * 0.24);
                float grain = terrainNoise(ground * 8.0);
                float detail = 1.0 - smoothstep(0.05, 0.18, length(fwidth(ground)));
                diffuseColor.rgb *= 0.78 + broad * 0.27 + mid * 0.11 + (grain - 0.5) * detail * 0.12;
            `,
            stone: `
                float band = terrainNoise(vec2(campusPosition.y * 2.0, (campusPosition.x + campusPosition.z) * 0.55));
                diffuseColor.rgb *= 0.93 + band * 0.13;
            `,
            brick: `
                vec3 dx = dFdx(campusPosition), dy = dFdy(campusPosition);
                vec3 normalAxis = normalize(cross(dx, dy));
                vec2 uv = vec2(dot(campusPosition.xz, normalize(vec2(-normalAxis.z, normalAxis.x) + vec2(0.0001))), campusPosition.y);
                vec2 p = uv / vec2(0.235, 0.075);
                p.x += mod(floor(p.y), 2.0) * 0.5;
                vec2 edge = abs(fract(p) - 0.5);
                float lod = 1.0 - smoothstep(0.15, 0.65, max(fwidth(p.x), fwidth(p.y)));
                float mortar = smoothstep(0.43, 0.5, max(edge.x, edge.y)) * lod;
                float shade = 0.90 + 0.20 * terrainHash(floor(p));
                // The three Red Square ventilation towers use a lighter brown brick.
                if (campusPosition.x > -46.0 && campusPosition.x < -34.5 &&
                    campusPosition.z > -51.5 && campusPosition.z < -41.5) {
                    diffuseColor.rgb = vec3(0.345, 0.215, 0.142);
                }
                diffuseColor.rgb *= mix(1.0, shade, lod);
                diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.4, mortar * 0.47);
            `,
            foliage: `
                float shade = terrainNoise(campusPosition.xz * 0.17);
                diffuseColor.rgb *= 0.79 + shade * 0.42;
            `
        };
        shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
            "#include <color_fragment>\n" + effects[finish]);
    };
    return material;
}

const normal = new THREE.Vector3(0, 1, 0);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitBranch = new THREE.CylinderGeometry(0.62, 1, 1, 6);

function instances(group, geometry, color, records, castShadow = true) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.86, flatShading: true });
    const batch = new THREE.InstancedMesh(geometry, material, records.length);
    const transform = new THREE.Object3D();
    records.forEach(({ position, scale, rotation, tint }, i) => {
        transform.position.fromArray(position);
        transform.scale.fromArray(scale);
        if (rotation) transform.quaternion.copy(rotation);
        else transform.quaternion.identity();
        transform.updateMatrix();
        batch.setMatrixAt(i, transform.matrix);
        if (tint !== undefined) batch.setColorAt(i, new THREE.Color(tint));
    });
    batch.castShadow = castShadow;
    batch.receiveShadow = true;
    batch.computeBoundingSphere();
    group.add(batch);
    return batch;
}

function branch(records, from, to, width) {
    const a = new THREE.Vector3().fromArray(from);
    const b = new THREE.Vector3().fromArray(to);
    const axis = b.clone().sub(a);
    records.push({
        position: a.lerp(b, 0.5).toArray(),
        rotation: new THREE.Quaternion().setFromUnitVectors(normal, axis.clone().normalize()),
        scale: [width, axis.length(), width]
    });
}

function seededRandom(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

const bloomBough = new THREE.IcosahedronGeometry(1, 1);
const bloomTip = new THREE.IcosahedronGeometry(1, 0);
const fallenPetal = new THREE.CircleGeometry(1, 5).rotateX(-Math.PI / 2);

function buildCherryGrove(scene, heightAt, name, trees, palette, seed) {
    const grove = new THREE.Group();
    grove.name = name;
    const random = seededRandom(seed);
    const branches = [], boughs = [], tips = [], petals = [];
    const yaw = angle => new THREE.Quaternion().setFromAxisAngle(normal, angle);
    const tint = () => palette[Math.floor(random() * palette.length)];
    for (const [x, z, h] of trees) {
        const y = heightAt(x, z);
        const facing = random() * Math.PI * 2;
        const trunk = [x + Math.cos(facing) * h * 0.04, y + h * 0.23, z + Math.sin(facing) * h * 0.04];
        const fork = [x + Math.cos(facing) * h * 0.08, y + h * (0.37 + random() * 0.08), z + Math.sin(facing) * h * 0.08];
        branch(branches, [x, y - 0.18, z], trunk, h * 0.055);
        branch(branches, trunk, fork, h * 0.038);
        for (let root = 0; root < 3; root++) {
            const angle = facing + root * Math.PI * 2 / 3;
            const rx = x + Math.cos(angle) * h * 0.12;
            const rz = z + Math.sin(angle) * h * 0.12;
            branch(branches, [rx, heightAt(rx, rz) - 0.025, rz], [x, y + h * 0.09, z], h * 0.027);
        }

        for (let limb = 0; limb < 5; limb++) {
            const angle = facing + limb * Math.PI * 2 / 5 + (random() - 0.5) * 0.58;
            const dx = Math.cos(angle), dz = Math.sin(angle);
            const reach = 0.23 + random() * 0.23;
            const limbY = 0.67 + random() * 0.15;
            const elbow = [fork[0] + dx * h * reach * 0.48, y + h * limbY * 0.82, fork[2] + dz * h * reach * 0.48];
            const crown = [fork[0] + dx * h * reach, y + h * limbY, fork[2] + dz * h * reach];
            branch(branches, fork, elbow, h * (0.023 + random() * 0.007));
            branch(branches, elbow, crown, h * 0.015);
            for (const swing of [-0.73, 0.12, 0.78]) {
                const a = angle + swing;
                const extent = h * (0.10 + random() * 0.10);
                const top = [crown[0] + Math.cos(a) * extent, crown[1] + h * (random() - 0.22) * 0.24, crown[2] + Math.sin(a) * extent];
                branch(branches, elbow, top, h * 0.007);
                boughs.push({
                    position: top, rotation: yaw(a),
                    scale: [h * (0.16 + random() * 0.09), h * (0.084 + random() * 0.048), h * (0.13 + random() * 0.08)],
                    tint: tint()
                });
                for (let tip = 0; tip < 3; tip++) {
                    const radius = h * (0.064 + random() * 0.065);
                    const azimuth = random() * 2 * Math.PI;
                    tips.push({
                        position: [top[0] + Math.cos(azimuth) * radius * 1.25, top[1] + radius * 0.55, top[2] + Math.sin(azimuth) * radius * 1.25],
                        rotation: yaw(azimuth), scale: [radius * 1.2, radius * 0.65, radius],
                        tint: tint()
                    });
                }
            }
        }
        // A few uneven patches of fallen blossom stay tight to the local grade.
        for (let i = 0; i < 96; i++) {
            const angle = random() * Math.PI * 2;
            const radius = h * 0.40 * Math.sqrt(random());
            const px = x + Math.cos(angle) * radius;
            const pz = z + Math.sin(angle) * radius;
            const size = 0.025 + random() * 0.034;
            petals.push({
                position: [px, heightAt(px, pz) + 0.071, pz],
                rotation: yaw(angle), scale: [size, 1, size * 0.66],
                tint: tint()
            });
        }
    }
    instances(grove, unitBranch, 0x574036, branches);
    instances(grove, bloomBough, 0xffffff, boughs);
    instances(grove, bloomTip, 0xffffff, tips, false);
    instances(grove, fallenPetal, 0xffffff, petals, false);
    scene.add(grove);
}

export function buildQuadCanopy(scene, heightAt) {
    buildCherryGrove(scene, heightAt, "The Quad · Yoshino cherries", cherryTrees,
        [0xf3bfcd, 0xf4d2db, 0xf8dce3, 0xfaf0ed, 0xeab0c2], 210729);
}

export function buildRainierCanopy(scene, heightAt) {
    buildCherryGrove(scene, heightAt, "Rainier Vista · Kwanzan cherries", rainierGrove.slice(0, 5),
        [0xea9ab6, 0xefb3c6, 0xf6c2d4, 0xffd9e8], 117330);
    buildCherryGrove(scene, heightAt, "Rainier Vista · Shirofugen cherries", rainierGrove.slice(5),
        [0xeebbc5, 0xf5d3db, 0xf9e3e4, 0xfaf0ed], 174892);
    buildCherryGrove(scene, heightAt, "Rainier Vista · Akebono cherries", fountainGrove,
        [0xedacc4, 0xf2c4d4, 0xf7d5e3, 0xfae5eb], 190637);
}

const evergreenTip = new THREE.CylinderGeometry(0.035, 1, 1, 7);

export function buildCampusTreeBatches(scene, trees) {
    const canopy = new THREE.Group();
    canopy.name = "Campus trees · grounded branches and canopy";
    const tiles = new Map();
    const leafColors = [0x416c43, 0x4c7546, 0x59804c, 0x3e6843, 0x668650];
    const needles = [0x325840, 0x3b664a, 0x426f4e];
    for (const { x, z, ground, bottom, top, width, depth, evergreen, replaceCrown } of trees) {
        const key = `${Math.floor(x / 115)}:${Math.floor(z / 115)}`;
        if (!tiles.has(key)) tiles.set(key, { trunks: [], crowns: [], firs: [] });
        const { trunks, crowns, firs } = tiles.get(key);
        const random = seededRandom(Math.round(x * 1742 + z * 14019));
        const spread = Math.max(width, depth) / 2;
        const height = top - bottom;
        const radius = THREE.MathUtils.clamp(spread * 0.085, 0.17, 0.56);
        const crotch = bottom + height * (evergreen ? 0.11 : 0.26);
        const heading = random() * Math.PI * 2;
        const skew = spread * (evergreen ? 0.028 : 0.10);
        const apex = [x + Math.cos(heading) * skew, crotch, z + Math.sin(heading) * skew];
        branch(trunks, [x, ground - 0.23, z], apex, radius);
        if (!replaceCrown) continue;

        if (evergreen) {
            for (const [base, tip, flare] of [[0.02, 0.66, 1], [0.27, 0.82, 0.75], [0.54, 1, 0.52]]) {
                const angle = heading + base * 5.0;
                firs.push({
                    position: [x + Math.cos(angle) * skew, bottom + height * (base + tip) / 2, z + Math.sin(angle) * skew],
                    rotation: new THREE.Quaternion().setFromAxisAngle(normal, angle),
                    scale: [width * flare * 0.5, height * (tip - base), depth * flare * 0.5],
                    tint: needles[Math.floor(random() * needles.length)]
                });
            }
            continue;
        }

        const colorIndex = Math.floor(random() * leafColors.length);
        const crown = (cx, cy, cz, sx, sy, sz, angle, color) => {
            crowns.push({
                position: [cx, cy, cz],
                rotation: new THREE.Quaternion().setFromAxisAngle(normal, angle),
                scale: [sx, sy, sz],
                tint: leafColors[color % leafColors.length]
            });
        };
        crown(x, bottom + height * 0.64, z, width * 0.32, height * 0.36, depth * 0.34, heading, colorIndex);
        for (let arm = 0; arm < 5; arm++) {
            const angle = heading + arm * Math.PI * 2 / 5 + (random() - 0.5) * 0.47;
            const reach = 0.21 + random() * 0.10;
            const cx = x + Math.cos(angle) * reach * width;
            const cz = z + Math.sin(angle) * reach * depth;
            const cy = bottom + height * (0.36 + random() * 0.27);
            branch(trunks, apex, [cx, cy, cz], radius * (0.36 + random() * 0.19));
            crown(cx, cy, cz, width * 0.24, height * 0.26, depth * 0.23, angle, colorIndex + arm % 2);
        }
    }

    for (const { trunks, crowns, firs } of tiles.values()) {
        instances(canopy, unitBranch, 0x695242, trunks);
        if (crowns.length) instances(canopy, bloomBough, 0xffffff, crowns);
        if (firs.length) instances(canopy, evergreenTip, 0xffffff, firs);
    }
    scene.add(canopy);
}

// Lawrence Halprin's three banks around the central geyser. The radii and
// nozzle counts are approximate. The spray uses these same anchor points.
export const drumhellerJetBanks = [
    { count: 1, radius: 0, rise: 14.8, spread: 0.6, angle: 0, base: 0.18 },
    { count: 8, radius: 2.4, rise: 7.4, spread: 3.2, angle: 0.11, base: 0.12 },
    { count: 12, radius: 4.6, rise: 5.1, spread: 4.3, angle: 0.23, base: 0.10 },
    { count: 16, radius: 7.1, rise: 3.3, spread: 5.5, angle: 0.07, base: 0.10 }
];

export function buildFountainRim(scene, center) {
    const basin = new THREE.Group();
    basin.name = "Drumheller Fountain · coping and basin";
    basin.position.copy(center);
    // The inside lip overlaps the mapped water edge and the outer footing
    // extends into the surrounding grade. Both are visible at walking height.
    const profile = [
        [31.09, -0.35], [31.09, 0.20], [30.86, 0.32], [30.59, 0.34],
        [30.59, 0.43], [30.51, 0.52], [30.36, 0.58], [29.08, 0.58],
        [28.96, 0.52], [28.89, 0.39], [28.89, -0.26]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const coping = new THREE.Mesh(
        new THREE.LatheGeometry(profile, 144),
        applySurfaceFinish(new THREE.MeshStandardMaterial({
            color: 0xbdb5a4, roughness: 0.92
        }), "Stone")
    );
    coping.receiveShadow = true;
    basin.add(coping);
    const joints = [];
    for (let i = 0; i < 112; i++) {
        const angle = i * Math.PI * 2 / 112;
        joints.push({
            position: [Math.cos(angle) * 29.72, 0.579, Math.sin(angle) * 29.72],
            rotation: new THREE.Quaternion().setFromAxisAngle(normal, -angle),
            scale: [1.27, 0.013, 0.028]
        });
    }
    instances(basin, unitBox, 0x938b7c, joints, false);
    const heads = [];
    for (const bank of drumhellerJetBanks) {
        for (let i = 0; i < bank.count; i++) {
            const angle = bank.angle + i * Math.PI * 2 / bank.count;
            const diameter = bank.radius === 0 ? 0.42 : 0.18;
            heads.push({
                position: [Math.cos(angle) * bank.radius, bank.base / 2, Math.sin(angle) * bank.radius],
                scale: [diameter, bank.base, diameter]
            });
        }
    }
    instances(basin, new THREE.CylinderGeometry(0.38, 0.52, 1, 10), 0x615947, heads, false);
    scene.add(basin);
}

// Flowerbeds outside the circular walk, traced from OpenStreetMap ways
// 1491155051–1491155056 and projected to the campus coordinates.
const fountainBeds = [
    [[86.3, 187.1], [87.4, 187.2], [90.1, 192.3], [86.6, 195.8], [83.6, 199.7],
        [81.1, 203.9], [79.2, 208.5], [78.0, 213.2], [77.3, 218.1], [77.4, 223.0],
        [78.1, 227.9], [73.2, 230.3], [60.1, 203.2], [59.9, 201.4], [61.4, 199.1]],
    [[94.1, 273.7], [95.7, 274.8], [111.8, 267.2], [106.5, 256.3], [101.8, 255.1],
        [97.5, 253.2], [93.3, 250.7], [89.6, 247.8], [86.2, 244.4], [81.1, 246.9]],
    [[121.5, 262.9], [117.7, 264.7], [114.0, 256.9], [117.3, 256.9], [120.8, 256.6],
        [122.5, 260.2], [122.5, 261.7]],
    [[144.4, 252.0], [148.3, 250.2], [144.6, 242.4], [142.5, 244.9], [140.0, 247.4],
        [141.7, 251.0], [142.9, 252.0]],
    [[170.0, 237.5], [170.2, 238.5], [169.5, 239.8], [153.9, 247.3], [148.6, 236.4],
        [150.5, 231.9], [151.8, 227.4], [152.5, 222.6], [152.5, 217.9], [151.9, 213.1], [157.0, 210.7]],
    [[106.9, 177.3], [106.3, 178.1], [108.7, 183.4], [113.6, 182.9], [118.5, 183.0],
        [123.4, 183.7], [128.1, 185.1], [132.6, 187.0], [136.8, 189.6], [140.6, 192.7],
        [144.0, 196.3], [148.9, 193.9], [135.9, 166.9], [133.7, 165.2], [131.9, 165.3]]
];

// The 4 m concrete loop follows OpenStreetMap way 4708368 outside the coping.
const fountainWalk = [
    [123.0, 187.8], [118.2, 187.0], [113.3, 186.9], [108.5, 187.5], [103.9, 188.8],
    [99.4, 190.8], [95.2, 193.5], [91.4, 196.9], [88.1, 200.8], [85.5, 205.1],
    [83.6, 209.8], [82.4, 214.7], [82.1, 219.8], [82.4, 224.8], [83.6, 229.8],
    [85.5, 234.5], [88.1, 238.8], [91.4, 242.7], [95.2, 246.1], [99.5, 248.8],
    [104.1, 250.9], [109.1, 252.2], [114.4, 252.8], [119.7, 252.4], [124.9, 251.3],
    [129.9, 249.3], [134.5, 246.5], [138.5, 243.1], [142.0, 239.0], [144.7, 234.5],
    [146.6, 229.8], [147.8, 225.0], [148.2, 220.0], [147.8, 215.0], [146.7, 210.1],
    [144.9, 205.5], [142.5, 201.3], [139.5, 197.5], [135.9, 194.2], [132.0, 191.4],
    [127.6, 189.3]
];

function fountainWalkBoundary(offset) {
    return fountainWalk.map(([x, z], i) => {
        const previous = fountainWalk[(i + fountainWalk.length - 1) % fountainWalk.length];
        const next = fountainWalk[(i + 1) % fountainWalk.length];
        const dx = next[0] - previous[0], dz = next[1] - previous[1];
        const distance = offset / Math.hypot(dx, dz);
        return [x - dz * distance, z + dx * distance];
    });
}

function insideBed(x, z, boundary, clearance) {
    let inside = false;
    for (let i = 0; i < boundary.length; i++) {
        const [ax, az] = boundary[i];
        const [bx, bz] = boundary[(i + 1) % boundary.length];
        const dx = bx - ax, dz = bz - az;
        const at = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        if (Math.hypot(x - ax - at * dx, z - az - at * dz) < clearance) return false;
        if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
    }
    return inside;
}

export function buildFountainGardens(scene, heightAt) {
    const gardens = new THREE.Group();
    gardens.name = "Drumheller Fountain · rose gardens";
    const soil = applySurfaceFinish(new THREE.MeshStandardMaterial({ color: 0x685243, roughness: 1 }), "Ground");
    const walkHeight = (x, z) => {
        const dx = x - 114.21, dz = z - 220.07;
        const radius = Math.hypot(dx, dz);
        const outer = heightAt(114.21 + dx * 36 / radius, 220.07 + dz * 36 / radius);
        // The raster reads the coping around the inner edge of this path.
        // Grade from its base to the surrounding path instead of tracing its top.
        return THREE.MathUtils.lerp(38.30, outer, THREE.MathUtils.smoothstep(radius, 31.2, 34.8)) + 0.065;
    };
    const walk = new THREE.Mesh(
        pavingSurface([fountainWalkBoundary(2), fountainWalkBoundary(-2)], walkHeight, 2),
        applySurfaceFinish(new THREE.MeshStandardMaterial({ color: 0xc2b8a7, roughness: 0.96 }), "Walk")
    );
    walk.receiveShadow = true;
    gardens.add(walk);
    const plantings = [], roses = [];
    const foliage = [0x365136, 0x486440, 0x507345, 0x617747];
    const blooms = [0xce6b86, 0xe6a4ac, 0xefc077, 0xcd525d, 0xf2d9bd];
    const random = seededRandom(8097377);

    for (const boundary of fountainBeds) {
        const bed = new THREE.Mesh(pavingSurface([boundary], (x, z) => heightAt(x, z) + 0.057, 3), soil);
        bed.receiveShadow = true;
        gardens.add(bed);

        const xRange = boundary.map(point => point[0]);
        const zRange = boundary.map(point => point[1]);
        const minX = Math.min(...xRange), maxX = Math.max(...xRange);
        const minZ = Math.min(...zRange), maxZ = Math.max(...zRange);
        const step = 1.64;
        for (let x = minX; x < maxX; x += step) {
            for (let z = minZ; z < maxZ; z += step) {
                const px = x + random() * step * 0.45;
                const pz = z + random() * step * 0.45;
                if (!insideBed(px, pz, boundary, 0.60)) continue;
                const ground = heightAt(px, pz) + 0.08;
                const h = 0.24 + random() * 0.20;
                const bloom = blooms[Math.floor(random() * blooms.length)];
                for (let lobe = 0; lobe < 4; lobe++) {
                    const a = random() * Math.PI * 2;
                    const size = 0.21 + random() * 0.16;
                    const ox = px + Math.cos(a) * size * 0.62;
                    const oz = pz + Math.sin(a) * size * 0.62;
                    const y = ground + h * (0.69 + random() * 0.38);
                    plantings.push({
                        position: [ox, y, oz],
                        rotation: new THREE.Quaternion().setFromAxisAngle(normal, a),
                        scale: [size, h * 0.93, size * 0.82],
                        tint: foliage[Math.floor(random() * foliage.length)]
                    });
                    if (random() < 0.28) continue;
                    roses.push({
                        position: [ox, y + h * 0.85, oz],
                        scale: [0.055 + random() * 0.040, 0.053, 0.071],
                        tint: bloom
                    });
                }
            }
        }
    }
    instances(gardens, bloomTip, 0xffffff, plantings);
    instances(gardens, bloomTip, 0xffffff, roses, false);
    scene.add(gardens);
}

export function buildStadiumField(scene, elevation) {
    const field = new THREE.Group();
    field.name = "Husky Stadium · lined playing field";
    field.position.set(582.96, elevation, 604.81);
    field.rotation.y = -Math.atan2(0.29856, 0.95439);
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 684;
    const paint = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height, end = w / 12, step = (w - 2 * end) / 20;
    paint.fillStyle = "#486f44";
    paint.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) {
        paint.fillStyle = i % 2 === 0 ? "#547b4a" : "#4a7345";
        paint.fillRect(end + step * i, 0, step, h);
    }
    paint.fillStyle = "#3b255d";
    paint.fillRect(0, 0, end, h);
    paint.fillRect(w - end, 0, end, h);
    paint.fillStyle = "#f1ebd6";
    paint.strokeStyle = "#f1ebd6";
    paint.lineWidth = 4;
    paint.strokeRect(3, 3, w - 6, h - 6);
    for (let i = 0; i <= 20; i++) {
        const x = end + i * step;
        paint.fillRect(x - 1.5, 0, 3, h);
        if (i % 2 === 0 && i > 0 && i < 20) {
            const label = String(Math.min(i, 20 - i) * 5);
            paint.font = "bold 34px sans-serif";
            paint.textAlign = "center";
            paint.fillText(label, x, h - 85);
            paint.save();
            paint.translate(x, 85);
            paint.rotate(Math.PI);
            paint.fillText(label, 0, 0);
            paint.restore();
        }
        if (i === 20) continue;
        for (let j = 1; j < 5; j++) {
            const mark = x + j * step / 5;
            for (const y of [12, h * 0.38, h * 0.62, h - 22]) paint.fillRect(mark, y, 2.5, 11);
        }
    }
    paint.fillStyle = "#ddc78e";
    paint.font = "bold 63px sans-serif";
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    for (const [x, angle, label] of [[end / 2, -Math.PI / 2, "WASHINGTON"], [w - end / 2, Math.PI / 2, "HUSKIES"]]) {
        paint.save();
        paint.translate(x, h / 2);
        paint.rotate(angle);
        paint.fillText(label, 0, 0, h - 80);
        paint.restore();
    }
    paint.save();
    paint.translate(w / 2, h / 2);
    paint.scale(1.42, 1.42);
    paint.beginPath();
    const wOutline = [
        [-55,-35], [-20,-35], [-20,-23], [-27,-23], [-14,13], [-3,-22], [-9,-22],
        [-9,-35], [15,-35], [15,-22], [9,-22], [21,14], [34,-23], [29,-23],
        [29,-35], [58,-35], [58,-23], [50,-23], [30,37], [11,37], [2,9],
        [-7,37], [-26,37], [-46,-23], [-55,-23]
    ];
    wOutline.forEach(([x, y], i) => i === 0 ? paint.moveTo(x, y) : paint.lineTo(x, y));
    paint.closePath();
    paint.fillStyle = "#d4c08d";
    paint.strokeStyle = "#f0e3be";
    paint.lineWidth = 2;
    paint.fill();
    paint.stroke();
    paint.restore();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const grass = new THREE.Mesh(
        new THREE.PlaneGeometry(109.728, 48.768),
        new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    field.add(grass);
    scene.add(field);
}

export const librarySteps = {
    x: 38.97, z: -7.90, base: 48.22, run: 4.5,
    rise: 0.155, count: 8, bottomWidth: 18.6, topWidth: 15.6
};
const enter = new THREE.Vector3(0.9859, 0, 0.1673).normalize();
const across = new THREE.Vector3(-enter.z, 0, enter.x);
const stairRotation = new THREE.Quaternion().setFromAxisAngle(normal, Math.atan2(-enter.z, enter.x));

export function libraryStairHeight(x, z, ground) {
    const sx = x - librarySteps.x, sz = z - librarySteps.z;
    const depth = sx * enter.x + sz * enter.z;
    const offset = Math.abs(sx * across.x + sz * across.z);
    if (depth <= 0 || depth >= librarySteps.run) return ground;
    const tread = Math.floor(depth / librarySteps.run * librarySteps.count);
    const width = THREE.MathUtils.lerp(librarySteps.bottomWidth, librarySteps.topWidth, tread / librarySteps.count);
    if (offset > width / 2) return ground;
    return librarySteps.base + (tread + 1) * librarySteps.rise;
}

export function buildLibrarySteps(scene) {
    const stairs = [];
    const { x, z, base, run, rise, count, bottomWidth, topWidth } = librarySteps;
    for (let tread = 0; tread < count; tread++) {
        const u = run / count * (tread + 0.5);
        const thickness = (tread + 1) * rise + 0.25;
        stairs.push({
            position: [x + enter.x * u, base - 0.25 + thickness / 2, z + enter.z * u],
            rotation: stairRotation,
            scale: [run / count + 0.018, thickness, THREE.MathUtils.lerp(bottomWidth, topWidth, tread / count)]
        });
    }
    instances(scene, unitBox, 0xbeb4a2, stairs).name = "Suzzallo Library · entry stair flight";
}

const mapColors = {
    Water: "#5f8388", PoolWater: "#345958", Road: "#8a8b84", Walk: "#e2d6bf",
    Grass: "#789565", ShoreGrass: "#6e8863", Wetland: "#647d65", ShoreSand: "#b2a082",
    Paving: "#ccc1aa", Track: "#a97d68", Court: "#a09683", Tile: "#c5a08c",
    BrickPath: "#ba8d76", BrickWarm: "#af7863", BrickPale: "#be907b",
    BrickBand: "#a5705e", BrickPatch: "#ac8d81", QuadPath: "#ba8d76",
    StoneEdge: "#d1c6af", StoneJoint: "#d8cbb4", Seam: "#d8b5a0"
};

export function drawCampusSurfaces(ctx, surfaces, grid) {
    const point = new THREE.Vector3();
    const layers = [];
    for (const mesh of surfaces) {
        const color = mapColors[mesh.userData.mat];
        if (color && mesh.geometry.index) layers.push({ mesh, color });
    }
    layers.sort((a, b) => a.mesh.renderOrder - b.mesh.renderOrder);
    for (const { mesh, color } of layers) {
        const { geometry, matrixWorld } = mesh;
        const positions = geometry.attributes.position;
        const indices = geometry.index;
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < indices.count; i += 3) {
            for (let j = 0; j < 3; j++) {
                point.fromBufferAttribute(positions, indices.getX(i + j)).applyMatrix4(matrixWorld);
                const x = (point.x - grid.x0) / 2;
                const z = (point.z - grid.z0) / 2;
                if (j === 0) ctx.moveTo(x, z);
                else ctx.lineTo(x, z);
            }
            ctx.closePath();
        }
        ctx.fill();
    }
}

// Red Square pedestrian boundary and monument islands, OSM relation 7779519.
export const plazaRings = [
    [
        [7.92, 40.04], [7.72, 41.24], [-37.96, 33.53], [-53.25, 30.94], [-65.75, 30.26],
        [-65.78, -3.44], [-65.79, -21.32], [-65.79, -28.65], [-65.7, -34.77], [-61.17, -34.81],
        [-54.89, -41.17], [-55.04, -55.66], [-54.96, -68.6], [-54.92, -78.41], [-46.73, -78.38],
        [-46.64, -95.44], [-43.33, -95.43], [-38.14, -95.47], [-35.12, -95.49], [-32.56, -95.51],
        [-27.26, -95.54], [-26.26, -95.54], [-26.28, -84.84], [-21.26, -82.25], [-21.74, -81.32],
        [-25.01, -75.0], [-28.28, -68.69], [-7.96, -58.21], [14.31, -47.12], [17.43, -53.37],
        [20.56, -59.6], [23.66, -59.22], [22.27, -51.42], [29.56, -50.04], [35.8, -56.79],
        [43.74, -50.35], [49.47, -45.71], [45.77, -32.03], [43.89, -21.35], [40.56, -22.14],
        [35.49, -18.3], [33.58, -8.81], [31.35, 1.72], [35.89, 8.18], [41.39, 8.81],
        [38.92, 24.22], [33.96, 24.22], [31.87, 30.73], [30.44, 33.52], [27.48, 35.2],
        [14.41, 41.14],
    ],
    [
        [-43.24, -45.89], [-43.2, -42.3], [-40.58, -42.33], [-40.63, -45.92],
    ],
    [
        [-35.04, -45.07], [-35.06, -47.45], [-39.84, -48.67], [-39.78, -45.0],
    ],
    [
        [-40.63, -50.55], [-45.29, -50.49], [-45.25, -47.32], [-40.58, -47.39],
    ],
];

export function pavingSurface(boundaries, heightAt, subdivisions) {
    const rings = boundaries.map(ring => ring.map(([x, z]) => new THREE.Vector2(x, z)));
    const triangles = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
    const points = rings.flat();
    const vertices = [], indices = [], shared = new Map();

    function vertex(point) {
        const key = `${point.x.toFixed(4)},${point.y.toFixed(4)}`;
        if (shared.has(key)) return shared.get(key);
        const i = vertices.length / 3;
        vertices.push(point.x, heightAt(point.x, point.y) + 0.035, point.y);
        shared.set(key, i);
        return i;
    }

    function subdivide(a, b, c, depth) {
        if (depth === 0) {
            indices.push(vertex(a), vertex(c), vertex(b));
            return;
        }
        const ab = a.clone().lerp(b, 0.5);
        const bc = b.clone().lerp(c, 0.5);
        const ca = c.clone().lerp(a, 0.5);
        subdivide(a, ab, ca, depth - 1);
        subdivide(ab, b, bc, depth - 1);
        subdivide(ca, bc, c, depth - 1);
        subdivide(ab, bc, ca, depth - 1);
    }

    for (const [a, b, c] of triangles) subdivide(points[a], points[b], points[c], subdivisions);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

export function redSquareSurface(heightAt) {
    return pavingSurface(plazaRings, heightAt, 5);
}

export function libraryApronSurface(heightAt) {
    const apron = [[31.8, -30.2], [41.5, -31.7], [42.55, -21.3],
        [38.7, -20.6], [38.7, -10.6], [35.4, 5.8], [46.9, -2.1],
        [50.8, 12.4], [45.9, 26.6], [42.7, 31.5], [32.1, 27.7]];
    return pavingSurface([apron], heightAt, 3);
}
