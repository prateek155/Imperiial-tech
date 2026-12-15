import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const destination = fileURLToPath(new URL("../public/models/imperiial-city-landmark.glb", import.meta.url));
const materials = [
  { name: "Blue titanium", pbrMetallicRoughness: { baseColorFactor: [0.11, 0.23, 0.34, 1], metallicFactor: 0.78, roughnessFactor: 0.29 } },
  { name: "Glass blue", pbrMetallicRoughness: { baseColorFactor: [0.12, 0.42, 0.56, 1], metallicFactor: 0.52, roughnessFactor: 0.2 } },
  { name: "Cyan light band", pbrMetallicRoughness: { baseColorFactor: [0.08, 0.6, 0.75, 1], metallicFactor: 0.3, roughnessFactor: 0.24 }, emissiveFactor: [0.05, 0.42, 0.65] },
];

const solids = [
  { width: 15, depth: 15, height: 0.7, y: 0.35, material: 0 },
  { width: 9, depth: 9, height: 12, y: 6.7, material: 0 },
  { width: 9.1, depth: 0.13, height: 0.22, y: 9.3, material: 2 },
  { width: 6.2, depth: 6.2, height: 8.4, y: 16.9, material: 1 },
  { width: 6.3, depth: 0.13, height: 0.22, y: 19, material: 2 },
  { width: 2.1, depth: 2.1, height: 8, y: 25.1, material: 0 },
];

const views = [];
const accessors = [];
const primitives = [];
const binaryChunks = [];
let byteOffset = 0;

function appendBytes(bytes, target, componentType, type, count, min, max) {
  const padding = (4 - (byteOffset % 4)) % 4;
  if (padding) {
    binaryChunks.push(Buffer.alloc(padding));
    byteOffset += padding;
  }
  const index = views.length;
  views.push({ buffer: 0, byteOffset, byteLength: bytes.byteLength, target });
  binaryChunks.push(bytes);
  byteOffset += bytes.byteLength;
  const accessor = accessors.length;
  accessors.push({ bufferView: index, componentType, count, type, ...(min ? { min, max } : {}) });
  return accessor;
}

for (const solid of solids) {
  const hx = solid.width / 2;
  const hz = solid.depth / 2;
  const y0 = solid.y - solid.height / 2;
  const y1 = solid.y + solid.height / 2;
  const faces = [
    { normal: [0, 0, 1], corners: [[-hx, y0, hz], [hx, y0, hz], [hx, y1, hz], [-hx, y1, hz]] },
    { normal: [0, 0, -1], corners: [[hx, y0, -hz], [-hx, y0, -hz], [-hx, y1, -hz], [hx, y1, -hz]] },
    { normal: [1, 0, 0], corners: [[hx, y0, hz], [hx, y0, -hz], [hx, y1, -hz], [hx, y1, hz]] },
    { normal: [-1, 0, 0], corners: [[-hx, y0, -hz], [-hx, y0, hz], [-hx, y1, hz], [-hx, y1, -hz]] },
    { normal: [0, 1, 0], corners: [[-hx, y1, hz], [hx, y1, hz], [hx, y1, -hz], [-hx, y1, -hz]] },
    { normal: [0, -1, 0], corners: [[-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz]] },
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  for (const face of faces) {
    const start = positions.length / 3;
    for (const corner of face.corners) {
      positions.push(...corner);
      normals.push(...face.normal);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const positionValues = new Float32Array(positions);
  const normalValues = new Float32Array(normals);
  const indexValues = new Uint16Array(indices);
  const min = [0, 1, 2].map((axis) => Math.min(...positions.filter((_, index) => index % 3 === axis)));
  const max = [0, 1, 2].map((axis) => Math.max(...positions.filter((_, index) => index % 3 === axis)));
  const positionAccessor = appendBytes(Buffer.from(positionValues.buffer), 34962, 5126, "VEC3", positions.length / 3, min, max);
  const normalAccessor = appendBytes(Buffer.from(normalValues.buffer), 34962, 5126, "VEC3", normals.length / 3);
  const indexAccessor = appendBytes(Buffer.from(indexValues.buffer), 34963, 5123, "SCALAR", indices.length, [0], [positions.length / 3 - 1]);
  primitives.push({ attributes: { POSITION: positionAccessor, NORMAL: normalAccessor }, indices: indexAccessor, material: solid.material });
}

const binary = Buffer.concat(binaryChunks);
const document = {
  asset: { version: "2.0", generator: "Imperiial.tech City Asset Kit" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: "Imperiial City Landmark", mesh: 0 }],
  meshes: [{ name: "District Landmark Tower", primitives }],
  materials,
  buffers: [{ byteLength: binary.byteLength }],
  bufferViews: views,
  accessors,
};
const json = Buffer.from(JSON.stringify(document));
const jsonPadding = (4 - (json.byteLength % 4)) % 4;
const binaryPadding = (4 - (binary.byteLength % 4)) % 4;
const jsonChunk = Buffer.concat([json, Buffer.alloc(jsonPadding, 0x20)]);
const binaryChunk = Buffer.concat([binary, Buffer.alloc(binaryPadding)]);
const totalLength = 12 + 8 + jsonChunk.byteLength + 8 + binaryChunk.byteLength;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonChunk.byteLength, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4);
const binaryHeader = Buffer.alloc(8);
binaryHeader.writeUInt32LE(binaryChunk.byteLength, 0);
binaryHeader.writeUInt32LE(0x004e4942, 4);

await mkdir(new URL("../public/models/", import.meta.url), { recursive: true });
await writeFile(destination, Buffer.concat([header, jsonHeader, jsonChunk, binaryHeader, binaryChunk]));
console.log(`Wrote ${destination} (${totalLength} bytes)`);
