import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Façade aligned to the glass, porch and tower profiles in the bundled mesh.
// Reference photos: UW Anthropology and the UW accessibility guide for Denny Hall.
const stone = 0xc5b391;
const carvedStone = 0xd2c2a6;
const sash = 0x9e9788;
const glass = 0x32454b;
const clockFace = 0x263d47;
const clockMarks = 0xdad1af;

export function buildDennyDetails(scene) {
    const group = new THREE.Group();
    group.name = 'Denny Hall · stonework, windows and clock';
    const angle = Math.atan2(0.702, 0.712);
    const along = 223.8, behind = 188.05;
    group.rotation.y = angle;
    group.position.set(along * Math.cos(angle) - behind * Math.sin(angle), 0,
        -along * Math.sin(angle) - behind * Math.cos(angle));

    const parts = [];
    const add = (geometry, color, x, y, z, yaw = 0, roll = 0) => {
        geometry.rotateZ(roll).rotateY(yaw).translate(x, y, z);
        const { r, g, b } = new THREE.Color(color);
        const colors = new Float32Array(geometry.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) {
            colors[i] = r;
            colors[i + 1] = g;
            colors[i + 2] = b;
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        parts.push(geometry);
    };
    const box = (w, h, depth, color, x, y, z, yaw = 0, roll = 0) =>
        add(new THREE.BoxGeometry(w, h, depth), color, x, y, z, yaw, roll);

    const window = (x, low, width, height, out) => {
        const center = low + height / 2;
        for (const side of [-1, 1]) {
            box(0.125, height, 0.10, stone, x + side * (width / 2 + 0.02), center, out + 0.10);
        }
        box(width + 0.38, 0.14, 0.31, carvedStone, x, low - 0.05, out + 0.10);
        box(width + 0.20, 0.13, 0.12, carvedStone, x, low + height, out + 0.10);
        box(0.09, height, 0.05, sash, x, center, out + 0.08);
        for (const row of [0.26, 0.51, 0.76]) {
            box(width, 0.062, 0.052, sash, x, low + height * row, out + 0.08);
        }
    };
    for (const [x, out] of [[-23.22, 16.30], [-18.36, 16.32], [-4.91, 18.48],
        [-0.60, 18.48], [3.77, 18.48], [18.64, 16.03], [23.69, 16.00]]) {
        window(x, 61.42, 1.46, 3.18, out);
        window(x, 66.21, 1.46, 3.12, out);
        window(x, 70.91, 1.46, 3.11, out);
    }
    for (const x of [-20.02, 19.97]) {
        box(0.09, 2.47, 0.07, sash, x, 76.48, 16.70);
        box(1.78, 0.075, 0.07, sash, x, 76.25, 16.70);
        box(1.42, 0.075, 0.07, sash, x, 77.04, 16.70);
        box(2.17, 0.14, 0.22, stone, x, 75.20, 16.70);
    }

    // True arches already exist in the base porch mesh; these are the dressed external edges.
    for (const x of [-5.7, 0, 5.7]) {
        add(new THREE.RingGeometry(2.12, 2.35, 20, 1, 0, Math.PI), carvedStone, x, 63.70, 19.68);
        for (const side of [-1, 1]) {
            box(0.22, 2.0, 0.14, stone, x + side * 2.24, 62.70, 19.60);
            box(0.34, 0.13, 0.20, carvedStone, x + side * 2.20, 63.72, 19.60);
        }
        box(0.36, 0.37, 0.15, carvedStone, x, 65.98, 19.67);
    }
    box(18.03, 0.16, 0.30, carvedStone, 0, 66.38, 19.62);

    // The two main entrance turrets have rounded stone walls underneath their slate cones.
    const west = [[-15.25,18.20],[-14.57,19.47],[-13.89,20.14],[-13.02,20.63],[-11.54,20.98],
        [-10.07,20.73],[-9.21,20.23],[-8.48,19.61],[-7.69,18.31]];
    const east = [[8.26,18.38],[9.01,19.61],[9.75,20.22],[10.61,20.70],[11.60,20.94],
        [12.58,20.81],[13.50,20.50],[14.36,20.00],[14.97,19.26],[15.46,18.39]];
    for (const profile of [west, east]) {
        for (let i = 1; i < profile.length; i++) {
            const [ax, az] = profile[i - 1], [bx, bz] = profile[i];
            const yaw = Math.atan2(az - bz, bx - ax);
            const x = (ax + bx) / 2, z = (az + bz) / 2 + 0.11;
            box(Math.hypot(bx - ax, bz - az) + 0.05, 0.18, 0.23, stone, x, 65.86, z, yaw);
            box(Math.hypot(bx - ax, bz - az) + 0.05, 0.17, 0.20, stone, x, 74.68, z, yaw);
        }
    }
    for (const center of [-11.54, 11.60]) {
        for (const side of [-1, 1]) {
            const x = center + 0.61 * side, y = 71.62, z = 20.95;
            const yaw = side * 0.24;
            box(0.69, 2.31, 0.13, stone, x, y, z, yaw);
            box(0.47, 2.03, 0.06, glass, x + side * 0.024, y, z + 0.079, yaw);
            box(0.48, 0.07, 0.05, sash, x + side * 0.037, y, z + 0.115, yaw);
        }
    }

    const clockY = 77.39, clockZ = 17.63;
    add(new THREE.CircleGeometry(1.13, 40), clockFace, 0, clockY, clockZ);
    add(new THREE.RingGeometry(1.13, 1.25, 40), carvedStone, 0, clockY, clockZ + 0.01);
    for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        box(i % 3 === 0 ? 0.095 : 0.060, 0.14, 0.028, clockMarks,
            0.91 * Math.sin(a), clockY + 0.91 * Math.cos(a), clockZ + 0.035, 0, -a);
    }
    for (const [a, length] of [[0.73, 0.80], [5.20, 0.58]]) {
        box(0.075, length, 0.035, clockMarks,
            length * Math.sin(a) / 2, clockY + length * Math.cos(a) / 2, clockZ + 0.05, 0, -a);
    }
    add(new THREE.CircleGeometry(0.085, 12), clockMarks, 0, clockY, clockZ + 0.078);

    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }));
    mesh.receiveShadow = true;
    group.add(mesh);
    scene.add(group);
    return group;
}
