import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, meshopt, prune, textureCompress, simplify } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs';
import sharp from 'sharp';
const [S, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(out, { recursive: true });
for (const [src, name, drop] of [[`${S}/ph/src/service_pistol/service_pistol.gltf`, 'pistol', /_b$|empty|bullet/], [`${S}/ph/src/sledgehammer_01/sledgehammer_01.gltf`, 'hammer'], [`${S}/ph/src/stick_grenade/stick_grenade.gltf`, 'grenade'], [`${S}/hand/right.glb`, 'hand']]) {
  const doc = await io.read(src);
  if (drop) for (const n of doc.getRoot().listNodes()) if (drop.test(n.getName())) n.dispose();
  await doc.transform(prune(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [name === 'grenade' ? 1024 : 2048, 2048], quality: 86 }));
  if (name !== 'hand') await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14 }));
  await io.write(`${out}/${name}.glb`, doc); console.log(name, Math.round(fs.statSync(`${out}/${name}.glb`).size / 1e3), 'kB', doc.getRoot().listNodes().map((n) => n.getName()).slice(0, 6).join());
}
