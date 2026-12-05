import * as THREE from "three";
import { applySurfaceFinish } from "./campus-art.js";

function decodeBytes(encoded) {
    return Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
}

function bitAt(bytes, i) {
    return (bytes[i >>> 3] & (1 << (i & 7))) !== 0;
}

function sampleContextTerrain(data, heightAt) {
    const [minX, minZ, step, width, height, encoded] = data.terrain;
    const bytes = decodeBytes(encoded);
    const overlap = decodeBytes(data.terrainOverlap);
    const elevations = new DataView(bytes.buffer);
    const heightSamples = new Float32Array(width * height);
    const positions = [];
    const uv = [];
    for (let row = 0; row < height; row++) {
        for (let col = 0; col < width; col++) {
            const x = minX + col * step;
            const z = minZ + row * step;
            const i = row * width + col;
            let y = elevations.getInt16(i * 2, true) * 0.1;
            if (bitAt(overlap, i)) {
                // Undercut existing ground at the seam and keep the measured DEM
                // heights wherever the original mesh has no surface.
                const campusGround = heightAt(x, z);
                if (campusGround > 4) y = Math.min(y, campusGround - 0.85);
            }
            heightSamples[i] = y;
            positions.push(x, y, z);
            uv.push(col / (width - 1), 1 - row / (height - 1));
        }
    }

    const coverage = decodeBytes(data.terrainCoverage);
    const indices = [];
    for (let row = 0; row < height - 1; row++) {
        for (let col = 0; col < width - 1; col++) {
            // Coverage bakes the detailed GLB's land silhouette,
            // including the missing blocks within its rectangular limits.
            const cell = row * (width - 1) + col;
            if (!bitAt(coverage, cell)) continue;
            const a = row * width + col;
            indices.push(a, a + width, a + 1, a + 1, a + width, a + width + 1);
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    function groundAt(x, z) {
        const fx = THREE.MathUtils.clamp((x - minX) / step, 0, width - 1.001);
        const fz = THREE.MathUtils.clamp((z - minZ) / step, 0, height - 1.001);
        const col = Math.floor(fx);
        const row = Math.floor(fz);
        const a = row * width + col;
        const tx = fx - col;
        const tz = fz - row;
        const nw = heightSamples[a];
        const ne = heightSamples[a + 1];
        const sw = heightSamples[a + width];
        const se = heightSamples[a + width + 1];
        // Interpolate the same triangle used by the visible ground mesh.
        return tx + tz <= 1
            ? nw + tx * (ne - nw) + tz * (sw - nw)
            : se + (1 - tx) * (sw - se) + (1 - tz) * (ne - se);
    }

    return { geometry, groundAt };
}

function contextTexture(data) {
    const [minX, minZ, step, width, height] = data.terrain;
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = Math.round(canvas.width * (height - 1) / (width - 1));
    const ctx = canvas.getContext("2d");
    const scale = canvas.width / ((width - 1) * step);
    ctx.scale(scale, scale);
    ctx.translate(-minX, -minZ);
    ctx.fillStyle = "#77845f";
    ctx.fillRect(minX, minZ, (width - 1) * step, (height - 1) * step);

    function trace(points) {
        ctx.moveTo(...points[0]);
        for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    }

    for (const [kind, rings] of data.surfaces) {
        ctx.beginPath();
        for (const ring of rings) {
            trace(ring);
            ctx.closePath();
        }
        ctx.fillStyle = kind === 2 ? "#4e7d92" : "#5e784e";
        ctx.fill("evenodd");
    }

    function stroke(points, width, color) {
        ctx.beginPath();
        trace(points);
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
    }

    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const [kind, width, points] of data.roads) {
        if (kind === 2 || kind === 3) stroke(points, width + 3.1, "#bcb6a4");
    }
    for (const [kind, width, points] of data.roads) {
        if (kind < 4) stroke(points, width, kind === 1 ? "#797b76" : "#626a6d");
    }
    ctx.lineCap = "butt";
    ctx.setLineDash([4.0, 6.0]);
    for (const [kind, width, points] of data.roads) {
        if (kind === 3 && width >= 8) stroke(points, 0.7, "#aaa17e");
    }
    ctx.setLineDash([0.7, 0.75]);
    for (const [kind, width, points] of data.roads) {
        if (kind === 4) stroke(points, width, "#d3cebe");
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function footprintGround(ring, groundAt) {
    return ring.reduce((sum, [x, z]) => sum + groundAt(x, z), 0) / ring.length;
}

function buildContextBuildings(data, groundAt, heightAt, collisionAt) {
    const tileSize = 190;
    const tiles = new Map();
    const walls = [0x967a6b, 0xa49583, 0x958d7c, 0x9a8777, 0x8f9591];
    const roofs = [0x65706c, 0x777a73, 0x75736c, 0x8b8176, 0x687477];

    [...data.buildings, ...data.gapBuildings].forEach(([y, h, boundaries], i) => {
        const outer = boundaries[0];
        const inGap = i >= data.buildings.length;
        // The detailed mesh already supplies the campus-owned buildings at the seam.
        if (!inGap && outer.some(([x, z]) => {
            const flag = collisionAt(x, z);
            return flag !== 3 && flag !== 0;
        })) return;

        const [x, z] = outer[0];
        const key = `${Math.floor(x / tileSize)}:${Math.floor(z / tileSize)}`;
        if (!tiles.has(key)) tiles.set(key, { positions: [], colors: [], uv: [] });
        const { positions, colors, uv } = tiles.get(key);
        const rings = boundaries.map(ring => ring.map(([x, z]) => new THREE.Vector2(x, z)));
        const triangles = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
        const corners = rings.flat();
        if (inGap) y = footprintGround(outer, groundAt);
        const top = y + h;
        const wall = new THREE.Color(walls[i % walls.length]);
        const roof = new THREE.Color(roofs[i % roofs.length]);

        function vertex(point, height, color, along = 0, up = -1) {
            positions.push(point.x, height, point.y);
            colors.push(color.r, color.g, color.b);
            uv.push(along, up);
        }

        for (const [a, b, c] of triangles) {
            vertex(corners[a], top, roof);
            vertex(corners[c], top, roof);
            vertex(corners[b], top, roof);
        }
        for (const ring of rings) {
            for (let j = 0; j < ring.length; j++) {
                const a = ring[j], b = ring[(j + 1) % ring.length];
                const baseAt = (point) => {
                    const terrainY = groundAt(point.x, point.y);
                    if (inGap || collisionAt(point.x, point.y) === 3) return Math.min(y, terrainY) - 0.4;
                    return Math.min(y, terrainY, heightAt(point.x, point.y)) - 0.4;
                };
                const baseA = baseAt(a), baseB = baseAt(b);
                const bays = Math.max(1, Math.round(a.distanceTo(b) / 2.9));
                const floors = Math.max(1, Math.round(h / 3.2));

                vertex(a, baseA, wall, 0, (baseA - y) * floors / h);
                vertex(a, top, wall, 0, floors);
                vertex(b, top, wall, bays, floors);
                vertex(a, baseA, wall, 0, (baseA - y) * floors / h);
                vertex(b, top, wall, bays, floors);
                vertex(b, baseB, wall, bays, (baseB - y) * floors / h);
            }
        }
    });

    const material = new THREE.MeshStandardMaterial({
        vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.94
    });
    material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nvarying vec2 facadeUv;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nfacadeUv = uv;");
        shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying vec2 facadeUv;")
            .replace("#include <color_fragment>", `#include <color_fragment>
                vec2 pane = abs(fract(facadeUv) - 0.5);
                float detail = 1.0 - smoothstep(0.35, 0.85, max(fwidth(facadeUv.x), fwidth(facadeUv.y)));
                float windowMask = (1.0 - smoothstep(0.29, 0.39, pane.x))
                    * (1.0 - smoothstep(0.19, 0.31, abs(fract(facadeUv.y) - 0.56)))
                    * smoothstep(0.3, 0.7, facadeUv.y) * detail;
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.141, 0.154), windowMask * 0.62);
            `);
    };

    const context = new THREE.Group();
    context.name = "University District · background building footprints";
    for (const { positions, colors, uv } of tiles.values()) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        context.add(new THREE.Mesh(geometry, material));
    }
    return context;
}

function buildContextTrees(data, groundAt) {
    const palette = [0x46654a, 0x526c49, 0x5b764c, 0x617a53, 0x47695a];
    const trees = new THREE.Group();
    trees.name = "University District · Seattle street trees";
    const canopies = new Map();
    const trunkSize = new THREE.CylinderGeometry(0.1, 0.17, 1, 5);
    const leafGeometry = new THREE.IcosahedronGeometry(1, 0);
    const evergreenGeometry = new THREE.ConeGeometry(1, 2, 7);
    const bark = new THREE.MeshStandardMaterial({ color: 0x605544, roughness: 0.96 });
    const foliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkSize, bark, data.trees.length);
    trunks.userData.solid = true;
    const dummy = new THREE.Object3D();

    data.trees.forEach(([x, z, height, kind], i) => {
        const ground = groundAt(x, z);
        const trunkHeight = height * 0.53;
        dummy.position.set(x, ground + trunkHeight * 0.5, z);
        dummy.rotation.y = i * 0.71;
        dummy.scale.setScalar(1);
        dummy.scale.y = trunkHeight;
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        if (!canopies.has(kind)) canopies.set(kind, []);
        const radius = height * (kind === 2 ? 0.24 : 0.32 + (i % 7) * 0.009);
        dummy.position.y = ground + height - radius * (kind === 2 ? 1.65 : 0.95);
        dummy.scale.set(radius, radius * (kind === 2 ? 1.65 : 1.05), radius * 0.9);
        dummy.updateMatrix();
        const color = new THREE.Color(palette[i % palette.length]);
        canopies.get(kind).push([dummy.matrix.clone(), color]);
    });

    trees.add(trunks);
    for (const [kind, records] of canopies) {
        const crowns = new THREE.InstancedMesh(kind === 2 ? evergreenGeometry : leafGeometry, foliage, records.length);
        records.forEach(([matrix, color], i) => {
            crowns.setMatrixAt(i, matrix);
            crowns.setColorAt(i, color);
        });
        trees.add(crowns);
    }
    return trees;
}

export function buildCampusContext(scene, data, heightAt, collisionAt) {
    const { geometry, groundAt } = sampleContextTerrain(data, heightAt);
    const material = applySurfaceFinish(new THREE.MeshStandardMaterial({
        map: contextTexture(data), roughness: 1
    }), "Ground");
    const finish = material.onBeforeCompile;
    material.customProgramCacheKey = () => "uw-context-ground";
    material.onBeforeCompile = shader => {
        finish(shader);
        shader.fragmentShader = shader.fragmentShader.replace("#include <fog_fragment>", `
            #include <fog_fragment>
            #ifdef USE_FOG
                vec2 edge = min(vMapUv, 1.0 - vMapUv);
                gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, smoothstep(0.0, 0.095, min(edge.x, edge.y)));
            #endif
        `);
    };
    const land = new THREE.Mesh(geometry, material);
    land.name = "University District · 3DEP terrain";
    land.receiveShadow = true;
    scene.add(land, buildContextBuildings(data, groundAt, heightAt, collisionAt), buildContextTrees(data, groundAt));

    const [minX, minZ, step, width, height, encoded] = data.walkableGap;
    const walkableGap = decodeBytes(encoded);
    function gapGroundAt(x, z) {
        const col = Math.floor((x - minX) / step);
        const row = Math.floor((z - minZ) / step);
        if (col < 0 || col >= width || row < 0 || row >= height || !bitAt(walkableGap, row * width + col)) {
            return undefined;
        }
        return groundAt(x, z);
    }

    const footprints = data.gapBuildings.map(([, height, [outer, ...holes]]) => {
        const xs = outer.map(point => point[0]);
        const zs = outer.map(point => point[1]);
        return {
            outer, holes, top: footprintGround(outer, groundAt) + height,
            west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs)
        };
    });
    const west = Math.min(...footprints.map(footprint => footprint.west));
    const east = Math.max(...footprints.map(footprint => footprint.east));
    const north = Math.min(...footprints.map(footprint => footprint.north));
    const south = Math.max(...footprints.map(footprint => footprint.south));

    function contains(ring, x, z) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [ax, az] = ring[j], [bx, bz] = ring[i];
            if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
        }
        return inside;
    }

    function buildingAt(x, z, y = -Infinity) {
        if (x < west || x > east || z < north || z > south) return false;
        return footprints.some(footprint =>
            y <= footprint.top && x >= footprint.west && x <= footprint.east &&
            z >= footprint.north && z <= footprint.south &&
            contains(footprint.outer, x, z) && !footprint.holes.some(ring => contains(ring, x, z))
        );
    }

    return { groundAt: gapGroundAt, buildingAt };
}
