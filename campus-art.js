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

export function buildQuadCanopy(scene, heightAt) {
    const grove = new THREE.Group();
    grove.name = "The Quad · Yoshino cherries";
    const branches = [], blooms = [];
    const palette = [0xe49dae, 0xf2b6c7, 0xf2cad5, 0xf9d8df, 0xd890a7];
    const canopy = new THREE.IcosahedronGeometry(1, 1);
    for (const [i, [x, z, h]] of cherryTrees.entries()) {
        const y = heightAt(x, z);
        const fork = [x + Math.sin(i) * 0.36, y + h * 0.37, z + Math.cos(i) * 0.28];
        branch(branches, [x, y - 0.12, z], fork, h * 0.044);

        for (let lobe = 0; lobe < 5; lobe++) {
            const angle = (lobe * 2.4 + i * 1.71) % (2 * Math.PI);
            const distance = h * (lobe === 4 ? 0.12 : 0.26);
            const cx = fork[0] + Math.cos(angle) * distance;
            const cz = fork[2] + Math.sin(angle) * distance;
            const cy = y + h * (0.69 + 0.045 * (lobe % 3) + (lobe === 4 ? 0.10 : 0));
            branch(branches, fork, [cx, cy, cz], h * (0.022 - lobe * 0.002));
            blooms.push({
                position: [cx, cy, cz],
                rotation: new THREE.Quaternion().setFromAxisAngle(normal, angle),
                scale: [h * 0.31, h * 0.19, h * (0.24 + 0.018 * (lobe % 3))],
                tint: palette[(i * 3 + lobe * 2) % palette.length]
            });
        }
    }
    instances(grove, unitBranch, 0x625046, branches);
    instances(grove, canopy, 0xffffff, blooms);
    scene.add(grove);
}

export function buildFountainRim(scene, center) {
    const basin = new THREE.Group();
    basin.name = "Drumheller Fountain · coping and basin";
    basin.position.copy(center);
    // The mapped basin is roughly 59 m across, with a broad segmented coping ring.
    const profile = [
        [28.88, -0.24], [28.88, 0.35], [29.02, 0.53], [29.33, 0.55],
        [29.54, 0.37], [29.54, -0.27]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const coping = new THREE.Mesh(
        new THREE.LatheGeometry(profile, 112),
        new THREE.MeshStandardMaterial({ color: 0xb5ab97, roughness: 0.91, side: THREE.DoubleSide })
    );
    coping.receiveShadow = true;
    coping.castShadow = true;
    basin.add(coping);
    const joints = [];
    for (let i = 0; i < 112; i++) {
        const angle = i / 112 * Math.PI * 2;
        joints.push({
            position: [Math.cos(angle) * 29.19, 0.546, Math.sin(angle) * 29.19],
            rotation: new THREE.Quaternion().setFromAxisAngle(normal, -angle),
            scale: [0.42, 0.014, 0.044]
        });
    }
    instances(basin, unitBox, 0x857e71, joints, false);
    scene.add(basin);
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

// Plaza-facing plane of the thirteen Reading Room windows, measured against
// the existing mesh. The arch silhouette is already in the base model.
export function buildSuzzalloTracery(scene) {
    const facade = new THREE.Group();
    facade.name = "Suzzallo Library · Reading Room tracery";
    const muntins = [];
    const stone = [];
    const along = new THREE.Vector3(-0.181, 0, 0.983).normalize();
    const outward = new THREE.Vector3(-along.z, 0, along.x);
    const rotation = new THREE.Quaternion().setFromAxisAngle(normal, Math.atan2(-along.z, along.x));
    for (let i = 0; i < 13; i++) {
        const center = new THREE.Vector3(52.88 - 0.858 * i, 60.39, -35.13 + 4.619 * i);
        center.addScaledVector(outward, 0.075);
        for (const x of [-0.86, 0, 0.86]) {
            const height = x === 0 ? 13.75 : 11.6;
            const point = center.clone().addScaledVector(along, x);
            point.y += height / 2;
            muntins.push({ position: point.toArray(), rotation, scale: [0.075, height, 0.09] });
        }
        for (const height of [1.48, 4.43, 7.39, 10.35]) {
            const point = center.clone();
            point.y += height;
            muntins.push({ position: point.toArray(), rotation, scale: [3.31, 0.063, 0.07] });
        }
        const sill = center.clone().addScaledVector(outward, 0.28);
        sill.y -= 0.08;
        stone.push({ position: sill.toArray(), rotation, scale: [3.72, 0.18, 0.52] });
    }
    instances(facade, unitBox, 0xada58d, muntins, false);
    instances(facade, unitBox, 0xc5b397, stone);
    scene.add(facade);
}

export const librarySteps = {
    x: 38.97, z: -7.90, base: 48.172, run: 4.5,
    rise: 0.16, count: 14, bottomWidth: 24.4, topWidth: 21.6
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

// The contextual city blocks sit outside the playable boundary. Their OSM
// outlines are triangulated by tile, with simple facade and roof surfaces.
export function buildCampusContext(scene, data, heightAt, collisionAt) {
    const [minX, minZ, step, width, height, encoded] = data.terrain;
    const bytes = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
    const elevations = new DataView(bytes.buffer);
    const terrain = [];
    const offset = (i, j) => (j * width + i) * 2;
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const x = minX + i * step, z = minZ + j * step;
            const nearWestEdge = Math.abs(x + 460);
            const nearNorthEdge = Math.abs(z + 530);
            const seam = 1 - Math.min(1, Math.min(nearWestEdge, nearNorthEdge) / 85);
            let y = elevations.getInt16(offset(i, j), true) / 10;
            if (z >= -565 && x >= -485) y = Math.min(y, heightAt(x, z) - 0.65);
            else if (seam > 0 && (x >= -490 || z >= -590)) y = THREE.MathUtils.lerp(y, heightAt(x, z) - 0.65, seam * 0.66);
            terrain.push(x, y, z);
        }
    }
    const indices = [];
    for (let j = 0; j < height - 1; j++) {
        for (let i = 0; i < width - 1; i++) {
            const x = minX + i * step, z = minZ + j * step;
            // Overlap the ragged edge of the detailed terrain below its surface.
            // A flush join leaves sky-colored slivers where the base mesh tapers.
            if (x > -425 && z > -492) continue;
            const k = j * width + i;
            indices.push(k, k + width, k + 1, k + 1, k + width, k + width + 1);
        }
    }
    const relief = new THREE.BufferGeometry();
    relief.setAttribute("position", new THREE.Float32BufferAttribute(terrain, 3));
    relief.setIndex(indices);
    relief.computeVertexNormals();
    const land = new THREE.Mesh(relief, applySurfaceFinish(
        new THREE.MeshStandardMaterial({ color: 0x7d8a66, roughness: 1 }), "Ground"));
    land.name = "University District · 3DEP terrain";
    scene.add(land);

    const groups = new Map();
    const walls = [0x967a6b, 0xa49583, 0x958d7c, 0x9a8777, 0x8f9591];
    const roofs = [0x65706c, 0x777a73, 0x75736c, 0x8b8176, 0x687477];
    data.buildings.forEach(([y, h, boundaries], i) => {
        const outer = boundaries[0];
        // Some campus-owned buildings are already modeled on the boundary.
        if (outer.some(([x, z]) => {
            const flags = collisionAt(x, z);
            return flags !== 3 && flags !== 0;
        })) return;
        const key = Math.floor(outer[0][0] / 170) + ":" + Math.floor(outer[0][1] / 170);
        if (!groups.has(key)) groups.set(key, { positions: [], colors: [] });
        const { positions, colors } = groups.get(key);
        const rings = boundaries.map(ring => ring.map(([x, z]) => new THREE.Vector2(x, z)));
        const triangles = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
        const points = rings.flat();
        const [sampleX, sampleZ] = outer[0];
        const outsideHeightGrid = sampleX < -450 || sampleZ < -500;
        const base = outsideHeightGrid ? y : Math.min(y, heightAt(sampleX, sampleZ));
        const top = y + h;
        const wall = new THREE.Color(walls[i % walls.length]);
        const roof = new THREE.Color(roofs[i % roofs.length]);
        const vertex = (point, height, color) => {
            positions.push(point.x, height, point.y);
            colors.push(color.r, color.g, color.b);
        };
        for (const [a, b, c] of triangles) {
            vertex(points[a], top, roof);
            vertex(points[c], top, roof);
            vertex(points[b], top, roof);
        }
        for (const ring of rings) {
            for (let j = 0; j < ring.length; j++) {
                const a = ring[j], b = ring[(j + 1) % ring.length];
                vertex(a, base - 4, wall);
                vertex(a, top, wall);
                vertex(b, top, wall);
                vertex(a, base - 4, wall);
                vertex(b, top, wall);
                vertex(b, base - 4, wall);
            }
        }
    });
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.94 });
    const context = new THREE.Group();
    context.name = "University District · background building footprints";
    for (const { positions, colors } of groups.values()) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        const mesh = new THREE.Mesh(geometry, material);
        context.add(mesh);
    }
    scene.add(context);
}

// Red Square pedestrian boundary and monument islands, OSM relation 7779519.
const plazaRings = [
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
    return pavingSurface(plazaRings, heightAt, 4);
}

export function libraryApronSurface(heightAt) {
    const apron = [[31.8, -30.2], [41.5, -31.7], [42.55, -21.3],
        [38.7, -20.6], [38.7, -10.6], [35.4, 5.8], [46.9, -2.1],
        [50.8, 12.4], [45.9, 26.6], [42.7, 31.5], [32.1, 27.7]];
    return pavingSurface([apron], heightAt, 3);
}
