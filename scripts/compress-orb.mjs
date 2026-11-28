// Preserve the portable original for Blender and ship a compact GPU-ready GLB.
import fs from "node:fs/promises";
import meshopt from "meshoptimizer";

const source = await fs.readFile(new URL("../assets/void-artifact.glb", import.meta.url));
const jsonSize = source.readUInt32LE(12);
const doc = JSON.parse(source.toString("utf8", 20, 20 + jsonSize));
const binary = source.subarray(28 + jsonSize);
await meshopt.MeshoptEncoder.ready;
await meshopt.MeshoptDecoder.ready;
const chunks = [];
let cursor = 0;
const ext = "EXT_meshopt_compression";
for (const [i, view] of doc.bufferViews.entries()) {
  const raw = binary.subarray(view.byteOffset, view.byteOffset + view.byteLength);
  const count = doc.accessors[i].count;
  const stride = raw.length / count;
  const mode = view.target === 34963 ? "INDICES" : "ATTRIBUTES";
  const compressed = meshopt.MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode);
  // Verify every compressed stream losslessly before writing the runtime model.
  const verify = new Uint8Array(raw.length);
  meshopt.MeshoptDecoder.decodeGltfBuffer(verify,count,stride,compressed,mode);
  if (!raw.equals(verify)) throw new Error("Mesh stream round-trip failed");
  view.extensions = { [ext]: {buffer:0, byteOffset:cursor, byteLength:compressed.length, byteStride:stride, count, mode} };
  view.buffer = 1;
  chunks.push(compressed);
  cursor += compressed.length;
  const pad = (4 - cursor % 4) % 4;
  chunks.push(Buffer.alloc(pad));
  cursor += pad;
}
doc.buffers = [{byteLength:cursor}, {...doc.buffers[0], extensions:{[ext]:{fallback:true}}}];
doc.extensionsUsed.push(ext);
doc.extensionsRequired.push(ext);
const json = Buffer.from(JSON.stringify(doc));
const padding = Buffer.alloc((4 - json.length % 4) % 4, 32);
const header = Buffer.alloc(20);
header.write("glTF");
header.writeUInt32LE(2,4);
header.writeUInt32LE(28 + json.length + padding.length + cursor,8);
header.writeUInt32LE(json.length + padding.length,12);
header.write("JSON",16);
const binaryHeader = Buffer.alloc(8);
binaryHeader.writeUInt32LE(cursor);
binaryHeader.write("BIN",4);
await fs.writeFile(new URL("../public/models/void-artifact.glb",import.meta.url), Buffer.concat([header,json,padding,binaryHeader,...chunks]));
console.log(`Runtime artifact compressed to ${(cursor / 1024).toFixed(0)} KiB`);
