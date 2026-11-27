// Avatar bằng thép không gỉ SS316 đánh bóng:  npm run steel  (chạy sau npm run models mỗi khi xuất lại avatar từ Blender)
// Đọc public/models/avatars/*.glb (bản gốc, giữ nguyên), ghi public/models/avatars-steel/*.glb (bản game dùng).
// Màu gốc của texture → độ sáng (luminance) → tông thép SS316 đậm/nhạt; vùng tối hơi mờ (satin), vùng sáng bóng gương.
// Game nạp avatars-steel/ và gắn env map cho vật liệu avatar (render3d/avatar-preview.ts): kim loại bóng cần thứ để phản chiếu.
import { globSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';
import { NodeIO, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const SS316: [number, number, number] = [0.80, 0.79, 0.765]; // sRGB, xám bạc hơi ấm của inox 316
const DARK = 0.32, LIGHT = 1.0;                              // dải đậm → nhạt (nhân vào SS316)
const ROUGH_MIN = 0.1, ROUGH_MAX = 0.38;                     // sáng: bóng gương, tối: satin
const OUT = 'public/models/avatars-steel';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync(OUT, { recursive: true });

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

for (const file of globSync('public/models/avatars/*.glb')) {
  const doc = await io.read(file);
  const done = new Map<Texture, { color: Texture; mr: Texture }>();
  const steelOf = async (tex: Texture) => {
    if (done.has(tex)) return done.get(tex)!;
    const { data, info } = await sharp(Buffer.from(tex.getImage()!)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const n = info.width * info.height, col = Buffer.alloc(n * 4), mr = Buffer.alloc(n * 4);
    // dãn tương phản theo phân vị 2–98% của texture, để avatar nào cũng có đủ dải đậm nhạt
    const Ls = new Float32Array(n);
    for (let i = 0; i < n; i++) Ls[i] = 0.2126 * lin(data[i * 4] / 255) + 0.7152 * lin(data[i * 4 + 1] / 255) + 0.0722 * lin(data[i * 4 + 2] / 255);
    const sorted = Float32Array.from(Ls).sort(), lo = sorted[Math.floor(n * 0.02)], hi = sorted[Math.floor(n * 0.98)];
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, Math.max(0, (Ls[i] - lo) / (hi - lo || 1))) ** 0.75;
      const k = DARK + (LIGHT - DARK) * t;
      for (let c = 0; c < 3; c++) col[i * 4 + c] = Math.round(255 * SS316[c] * k);
      col[i * 4 + 3] = data[i * 4 + 3];
      mr[i * 4] = 255; mr[i * 4 + 1] = Math.round(255 * (ROUGH_MAX - (ROUGH_MAX - ROUGH_MIN) * t)); mr[i * 4 + 2] = 255; mr[i * 4 + 3] = 255; // G = roughness, B = metallic
    }
    let opaque = true;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) { opaque = false; break; }
    // texture đục: JPEG nhẹ hơn PNG nhiều lần; có trong suốt thì giữ PNG để không mất alpha
    const enc = async (b: Buffer, keepAlpha: boolean) => {
      const img = sharp(b, { raw: { width: info.width, height: info.height, channels: 4 } });
      return keepAlpha
        ? { bytes: await img.png({ compressionLevel: 9 }).toBuffer(), mime: 'image/png' }
        : { bytes: await img.removeAlpha().jpeg({ quality: 90 }).toBuffer(), mime: 'image/jpeg' };
    };
    const name = tex.getName() || 'tex';
    const [c, m] = await Promise.all([enc(col, !opaque), enc(mr, false)]);
    const out = {
      color: doc.createTexture(`${name}_ss316`).setImage(new Uint8Array(c.bytes)).setMimeType(c.mime),
      mr: doc.createTexture(`${name}_ss316_mr`).setImage(new Uint8Array(m.bytes)).setMimeType(m.mime),
    };
    done.set(tex, out);
    return out;
  };

  const steel = doc.createMaterial('av_steel').setBaseColorFactor([...SS316.map(lin), 1] as any).setMetallicFactor(1).setRoughnessFactor(0.18);
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    let mat = prim.getMaterial();
    if (!mat) { prim.setMaterial(steel); continue; } // queen: không có vật liệu
    const tex = mat.getBaseColorTexture();
    mat.setMetallicFactor(1).setRoughnessFactor(1).setEmissiveFactor([0, 0, 0]);
    if (tex) {
      const s = await steelOf(tex);
      mat.setBaseColorTexture(s.color).setBaseColorFactor([1, 1, 1, 1]).setMetallicRoughnessTexture(s.mr);
      mat.getMetallicRoughnessTextureInfo()!.setTexCoord(mat.getBaseColorTextureInfo()!.getTexCoord());
    } else mat.setBaseColorFactor([...SS316.map(lin), 1] as any).setRoughnessFactor(0.18);
  }
  for (const t of done.keys()) if (t.listParents().length <= 1) t.dispose(); // texture gốc không còn dùng
  if (!steel.listParents().some(p => p.propertyType !== 'Root')) steel.dispose();
  const outFile = `${OUT}/${basename(file)}`;
  await io.write(outFile, doc);
  console.log(outFile);
}
