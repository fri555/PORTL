// Task 12 helper: parse real font files with opentype.js to extract the family
// name (字族名) and weight, then emit public/fonts/manifest.json.
// Run: node scripts/parse-fonts.mjs
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';

const FONTS_DIR = path.resolve('public/fonts');

// Folder-level metadata (category + package naming). family/weight/style/size
// are filled in from the actual parsed font tables below.
const FOLDERS = [
  { folder: 'smileysans', id: 'smileysans', categoryTop: '中文字体', categorySub: '黑体', fallbackFamily: '得意黑' },
  { folder: 'zcoolxiaowei', id: 'zcoolxiaowei', categoryTop: '中文字体', categorySub: '宋体', fallbackFamily: '站酷小薇' },
  { folder: 'mashanzheng', id: 'mashanzheng', categoryTop: '中文字体', categorySub: '手写体', fallbackFamily: '马善政楷书' },
  { folder: 'zcoolkuaile', id: 'zcoolkuaile', categoryTop: '中文字体', categorySub: '创意体', fallbackFamily: '站酷快乐体' },
  { folder: 'zcoolqingkehuangyou', id: 'zcoolqingkehuangyou', categoryTop: '中文字体', categorySub: '创意体', fallbackFamily: '站酷庆科黄油体' },
  { folder: 'inter', id: 'inter', categoryTop: '英文字体', categorySub: '无衬线', fallbackFamily: 'Inter' },
];

const WEIGHT_BY_CLASS = (w) => {
  if (!w) return 'Regular';
  if (w <= 150) return 'Thin';
  if (w <= 250) return 'ExtraLight';
  if (w <= 350) return 'Light';
  if (w <= 450) return 'Regular';
  if (w <= 550) return 'Medium';
  if (w <= 650) return 'SemiBold';
  if (w <= 750) return 'Bold';
  if (w <= 850) return 'ExtraBold';
  return 'Black';
};

function pickName(font, key) {
  const n = font.names?.[key];
  if (!n) return undefined;
  // Prefer Chinese, then English.
  return n.zh || n['zh-Hans'] || n.en || Object.values(n)[0];
}

function sizeStr(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const manifest = { generatedAt: new Date().toISOString().slice(0, 10), fonts: [] };

for (const meta of FOLDERS) {
  const dir = path.join(FONTS_DIR, meta.folder);
  const files = fs.readdirSync(dir).filter((f) => /\.(ttf|otf|woff2?|woff)$/i.test(f));
  const variants = [];
  let family = meta.fallbackFamily;
  let subfamily = 'Regular';
  let style = 'Normal';

  for (const fileName of files) {
    const full = path.join(dir, fileName);
    const ext = path.extname(fileName).slice(1).toLowerCase();
    const buf = fs.readFileSync(full);
    let weight = 'Regular';
    if (ext === 'ttf' || ext === 'otf') {
      try {
        const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
        family = pickName(font, 'fontFamily') || family;
        subfamily = pickName(font, 'subfamily') || 'Regular';
        weight = WEIGHT_BY_CLASS(font.tables?.os2?.usWeightClass) || subfamily;
        const italic = (font.tables?.head?.macStyle & 0x02) === 0x02;
        style = italic ? 'Italic' : 'Normal';
      } catch (e) {
        console.warn(`  ! opentype parse failed for ${meta.folder}/${fileName}: ${e.message}`);
      }
    } else {
      // woff/woff2: opentype.js cannot parse directly; infer weight from filename.
      weight = /-?(bold|black)/i.test(fileName) ? 'Bold'
        : /-?(light)/i.test(fileName) ? 'Light'
        : /-?(medium)/i.test(fileName) ? 'Medium'
        : subfamily || 'Regular';
    }
    variants.push({ format: ext, weight, style, fileName, size: sizeStr(buf.length) });
  }

  const totalBytes = files.reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
  const pkgFamily = family.replace(/\s+/g, '');
  manifest.fonts.push({
    id: meta.id,
    family,
    folder: meta.folder,
    categoryTop: meta.categoryTop,
    categorySub: meta.categorySub,
    variants,
    totalSize: sizeStr(totalBytes),
    fontPackage: `${pkgFamily}.zip`,
  });
  console.log(`✓ ${meta.folder.padEnd(22)} family="${family}" weight=${variants[0]?.weight} variants=${variants.length} total=${sizeStr(totalBytes)}`);
}

fs.writeFileSync(path.join(FONTS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('\nmanifest.json written:', manifest.fonts.length, 'fonts');
