// ดึงโปเกเด็กซ์ไทยทางการ (th.portal-pokemon.com) No.1–1025 → ref/pokemon-th-portal.json
// ได้: ชื่อไทย, ประเภท, ชนิด(genus), คุณสมบัติพิเศษ, ร่างอื่น (เมก้า/อโลลา/…) — เว็บไม่มีข้อมูลท่า
// ใช้: bun ref/fetch-portal-th.ts [from] [to]   (ต่อจากของเดิมได้ ข้ามที่มีแล้ว)
import { Impit } from 'impit';
import { DOMParser } from 'linkedom';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
const OUT = join(import.meta.dir, 'pokemon-th-portal.json');
const imp = new Impit({ browser: 'chrome', timeout: 30_000 });
const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 1025);
const data: Record<string, any> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const txt = (e: any) => (e?.textContent ?? '').trim();
for (let n = from; n <= to; n++) {
  const no = String(n).padStart(4, '0');
  if (data[no]) continue;
  let html = '';
  for (let tries = 0; tries < 3 && !html; tries++) {
    try { const r = await imp.fetch(`https://th.portal-pokemon.com/play/pokedex/${no}/`); if (r.ok) html = await r.text(); else console.error(no, r.status); }
    catch (e: any) { console.error(no, e.message); }
    if (!html) await new Promise((s) => setTimeout(s, 5000));
  }
  if (!html) continue;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const labelVal = (label: string) => [...doc.querySelectorAll('[class*="_label"]')].find((p: any) => txt(p) === label)?.nextElementSibling;
  const rowAfter = (label: string) => [...doc.querySelectorAll('[class*="_rowLabel"]')].find((p: any) => txt(p) === label)?.nextElementSibling;
  const formsSec = [...doc.querySelectorAll('section')].find((s: any) => txt(s.querySelector('p')) === 'ร่าง');
  const forms = formsSec ? [...formsSec.querySelectorAll('a[href*="/play/pokedex/"]')].map((a: any) => ({
    id: a.getAttribute('href').match(/pokedex\/([\d_]+)/)?.[1], name: txt(a.querySelector('[class*="_name"]')) || a.getAttribute('aria-label') || '',
  })).filter((f) => f.id && f.id !== no) : [];
  data[no] = {
    th: (doc.querySelector('title')?.textContent ?? '').split('|')[0].trim(),
    types: [...(rowAfter('ประเภท')?.querySelectorAll('[class*="_typeName"]') ?? [])].map(txt),
    genus: txt(labelVal('ชนิด')),
    abilities: [...(rowAfter('คุณสมบัติพิเศษ')?.querySelectorAll('[class*="_name"]') ?? [])].map(txt),
    ...(forms.length ? { forms } : {}),
  };
  console.log(no, JSON.stringify(data[no]));
  if (n % 10 === 0) writeFileSync(OUT, JSON.stringify(data, null, 1));
  await new Promise((s) => setTimeout(s, 1200));
}
writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(data).sort()), null, 1));
