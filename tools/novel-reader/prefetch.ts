// ดึงต้นฉบับทั้งเรื่องล่วงหน้า (ยังไม่แปล) → library/<เรื่อง>/raw/<รหัสบท>.json + raw/index.json (ลำดับบท)
// แยกการดึงออกจากการแปล: ดึงหลายบทพร้อมกันได้, เก็บคำศัพท์ทั้งเรื่องก่อนแปลได้, แปลหลายช่วงพร้อมกันได้
//
//   node prefetch.ts --book 45305 [--from <รหัสบท>] [--workers 3]
//   --from: เริ่มหลังรหัสบทนี้ (ไม่ใส่ = ต่อจากบทสุดท้ายใน progress.json)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HttpPage } from './http-page.ts';
import { siteFor, siteForBook } from './sites.ts';

const argv = process.argv.slice(2);
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const book = opt('--book') ?? process.exit(console.error('ต้องใส่ --book') ?? 1);
const WORKERS = Number(opt('--workers') ?? 3);
const DIR = join(import.meta.dirname, 'library', book);
const RAW = join(DIR, 'raw');
mkdirSync(RAW, { recursive: true });

// สารบัญจาก adapter ของเว็บเจ้าของเรื่อง (เลขล้วน = 69shuba, k38-… = 38看书) — เรียงตามลำดับบทแล้ว
const site = siteForBook(book) ?? process.exit(console.error(`ไม่รู้ว่าเรื่อง ${book} เป็นของเว็บไหน`) ?? 1);
const links = await site.toc!(new HttpPage(), book);

const prog = existsSync(join(DIR, 'progress.json')) ? JSON.parse(readFileSync(join(DIR, 'progress.json'), 'utf8')) : { order: [] };
// --chapters a-b: ดึงบทที่แปลไปแล้วซ้ำ (เลขบทตาม progress.order) เพื่อแปลใหม่ — ไม่แตะ index.json
const range = opt('--chapters')?.split('-').map(Number);
const after = opt('--from') ?? prog.order.at(-1);
const start = after ? links.findIndex((l) => l.cid === after) + 1 : 0;
const todo = range
  ? (prog.order as string[]).flatMap((cid) => links.filter((l) => l.cid === cid)).slice(range[0] - 1, range[1])
  : after && start === 0 ? [] : links.slice(start);
if (!range) writeFileSync(join(RAW, 'index.json'), JSON.stringify({ at: Date.now(), after, chapters: todo }, null, 1));
console.log(`สารบัญ ${links.length} บท · ต้องดึง ${todo.length} บท (หลังรหัส ${after ?? '-'})`);

let done = 0, failed = 0;
const queue = todo.filter((l) => !existsSync(join(RAW, `${l.cid}.json`)));
async function worker() {
  const page = new HttpPage();
  for (let l = queue.shift(); l; l = queue.shift()) {
    const url = l.url;
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        const ch = await siteFor(url)!.extract(page);
        if (!ch.paragraphs.length) throw new Error('ว่าง');
        writeFileSync(join(RAW, `${l.cid}.json`), JSON.stringify({ url, cid: l.cid, title: ch.title, paragraphs: ch.paragraphs }));
        ok = true;
      } catch (e) {
        if (attempt === 3) { failed++; console.error(`✗ ${l.cid} ${l.title}: ${(e as Error).message}`); }
        else await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
    }
    if (ok && ++done % 50 === 0) console.log(`ดึงแล้ว ${done}/${queue.length + done}`);
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
console.log(`เสร็จ: ดึงใหม่ ${done} บท · ล้มเหลว ${failed} · รวมใน raw ${todo.filter((l) => existsSync(join(RAW, `${l.cid}.json`))).length}/${todo.length}`);
