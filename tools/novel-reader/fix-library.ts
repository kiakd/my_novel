// ล้างคลังคำแปลเดิมแบบกลไก: หัวบท ตอนที่→บทที่ (ต้นฉบับ 第N章) + ตัดเลขย่อหน้าที่หลุดมา ("12. …")
//   node fix-library.ts <library-dir> [--dry]      (รันได้ทั้งเครื่องนี้และ VPS)
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeHeading, stripLeakedNums } from './text-fix.ts';

const [lib, dry] = [process.argv[2], process.argv.includes('--dry')];
if (!lib) { console.log('usage: node fix-library.ts <library-dir> [--dry]'); process.exit(1); }
const NOTES = /\n(?=\[\^\d+\]:)/; // หมายเหตุท้ายบทไม่แตะ
for (const b of readdirSync(lib)) {
  const d = join(lib, b, 'chapters');
  if (!existsSync(d)) continue;
  let files = 0, heads = 0, nums = 0;
  for (const f of readdirSync(d)) {
    if (!/^chapter\d+\.md$/.test(f)) continue;
    const zf = join(d, f.replace(/\.md$/, '.zh.md'));
    if (!existsSync(zf)) continue;
    const t = readFileSync(join(d, f), 'utf8');
    const zh = readFileSync(zf, 'utf8');
    const i = t.search(NOTES);
    const [body, tail] = i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i)];
    const [head, ...rest] = body.split('\n');
    const h2 = '# ' + normalizeHeading(head.replace(/^#\s*/, ''), zh.split('\n')[0]);
    const r = stripLeakedNums(rest.join('\n'), zh.split('\n').slice(1).join('\n'));
    const out = [h2, r.body].join('\n') + tail;
    if (out === t) continue;
    files++; heads += +(h2 !== head); nums += r.n;
    if (!dry) writeFileSync(join(d, f), out);
  }
  if (files) console.log(`${b}: ${files} บท · หัวบท ${heads} · เลขหลุด ${nums} บรรทัด`);
}
