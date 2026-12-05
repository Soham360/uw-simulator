import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import furniture from './assets/campus-furniture-data.js';

const iron = 0x3e4844;
const lightStone = 0xb9ac97;
const tileSize = 190;

function paintPart(geometry, color, x, y, z) {
    const { r, g, b } = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
        colors[i] = r;
        colors[i + 1] = g;
        colors[i + 2] = b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry.translate(x, y, z);
}

function box(w, h, d, color, x, y, z) {
    return paintPart(new THREE.BoxGeometry(w, h, d), color, x, y, z);
}

function post(top, bottom, height, sides, color, x, y, z) {
    return paintPart(new THREE.CylinderGeometry(top, bottom, height, sides), color, x, y, z);
}

function benchParts(stone) {
    if (stone) {
        return [
            box(1.65, 0.115, 0.46, lightStone, 0, 0.45, 0),
            box(0.16, 0.58, 0.33, 0x9e9585, -0.60, 0.16, 0),
            box(0.16, 0.58, 0.33, 0x9e9585, 0.60, 0.16, 0),
        ];
    }
    const parts = [];
    for (const x of [-0.63, 0.63]) {
        for (const z of [-0.16, 0.14]) {
            parts.push(box(0.065, 0.60, 0.06, iron, x, 0.15, z));
        }
        parts.push(box(0.065, 0.46, 0.055, iron, x, 0.66, -0.19));
    }
    for (const z of [-0.16, -0.05, 0.06, 0.17]) {
        parts.push(box(1.74, 0.05, 0.095, 0x88674d, 0, 0.45, z));
    }
    for (const y of [0.65, 0.78, 0.89]) {
        parts.push(box(1.74, 0.09, 0.043, 0x987655, 0, y, -0.20));
    }
    return parts;
}

function bollardParts(stone) {
    if (stone) {
        return [post(0.11, 0.13, 0.68, 6, lightStone, 0, 0.28, 0)];
    }
    return [
        post(0.059, 0.065, 0.82, 6, iron, 0, 0.34, 0),
        post(0.046, 0.060, 0.04, 6, 0x646e66, 0, 0.77, 0),
    ];
}

function lampParts() {
    return [
        post(0.11, 0.16, 0.32, 8, iron, 0, 0.10, 0),
        post(0.051, 0.078, 2.65, 8, iron, 0, 1.54, 0),
        post(0.136, 0.048, 0.15, 6, iron, 0, 2.92, 0),
        post(0.19, 0.125, 0.37, 6, 0xe3d8b8, 0, 3.13, 0),
        post(0.105, 0.217, 0.14, 6, iron, 0, 3.38, 0),
        post(0.019, 0.056, 0.095, 6, iron, 0, 3.49, 0),
    ];
}

function addInstances(group, name, parts, placements, material, heightAt, isBlocked) {
    const geometry = mergeGeometries(parts);
    parts.forEach(part => part.dispose());
    const tiles = new Map();
    const instance = new THREE.Object3D();
    const isBench = name.includes('bench');
    for (const [x, z, yaw = 0] of placements) {
        if (isBlocked?.(x, z)) continue;
        const y = heightAt(x, z);
        const angle = THREE.MathUtils.degToRad(yaw);
        if (!Number.isFinite(y)) continue;
        if (isBench) {
            // Make room for the whole bench even where GIS puts an asset against a wall.
            const dx = 0.70 * Math.cos(angle);
            const dz = -0.70 * Math.sin(angle);
            if (isBlocked?.(x - dx, z - dz) || isBlocked?.(x + dx, z + dz)) continue;
            const endSlope = Math.abs(heightAt(x - dx, z - dz) - heightAt(x + dx, z + dz));
            if (endSlope > 0.29) continue;
        }
        const key = `${Math.floor(x / tileSize)},${Math.floor(z / tileSize)}`;
        if (!tiles.has(key)) tiles.set(key, []);
        tiles.get(key).push([x, y, z, angle]);
    }
    for (const points of tiles.values()) {
        const mesh = new THREE.InstancedMesh(geometry, material, points.length);
        mesh.name = name;
        mesh.userData.solid = true;
        mesh.receiveShadow = true;
        for (const [index, [x, y, z, angle]] of points.entries()) {
            instance.position.set(x, y, z);
            instance.rotation.y = angle;
            instance.updateMatrix();
            mesh.setMatrixAt(index, instance.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        group.add(mesh);
    }
    if (!tiles.size) geometry.dispose();
}

export function buildCampusFurniture(scene, heightAt, isBlocked) {
    const group = new THREE.Group();
    group.name = 'Campus benches, bollards and pedestrian lamps';
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
    const benches = furniture.benches;
    const bollards = furniture.bollards;
    addInstances(group, 'Slatted bench', benchParts(false), benches.filter(p => !p[3]), material, heightAt, isBlocked);
    addInstances(group, 'Stone bench', benchParts(true), benches.filter(p => p[3]), material, heightAt, isBlocked);
    addInstances(group, 'Metal bollard', bollardParts(false), bollards.filter(p => !p[2]).map(([x, z]) => [x, z]), material, heightAt, isBlocked);
    addInstances(group, 'Masonry bollard', bollardParts(true), bollards.filter(p => p[2]).map(([x, z]) => [x, z]), material, heightAt, isBlocked);
    addInstances(group, 'Pedestrian lantern', lampParts(), furniture.lamps, material, heightAt, isBlocked);
    scene.add(group);
    return group;
}
