// เกลาสรรพนามบุรุษที่ 3 ตามเพศ ในบทที่แปลแล้ว — ให้ Codex ชี้ "เขา" ที่หมายถึงผู้หญิง แล้วเปลี่ยนเป็น เธอ/นาง
// ต้นเหตุ (45305): ต้นฉบับเรียกเทพ/ผู้ทรงพลังด้วย 祂 (ไม่บอกเพศ) ~2.8 หมื่นครั้ง → แปลเป็น "เขา" หมด แม้เป็นเทพธิดา/ราชินี
// โมเดลแก้ได้อย่างเดียว: เขา→เธอ/นาง (ตรวจด้วยโค้ด: เปลี่ยนกลับแล้วต้องได้ข้อความเดิมเป๊ะ) ไม่งั้นทิ้ง
//
//   node gender-fix.ts --lib <โฟลเดอร์ที่มี chapters/ + glossary.json> --range 1-1779 [--workers 6] [--only 5,9] [--model gpt-5.6-luna]
//   ผล: แก้ไฟล์ chapters/chapterN.md ในที่ + log ที่ <lib>/gender-fix/chN.json (บทที่ทำแล้วข้าม — ลบ log เพื่อทำซ้ำ)
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const LIB = opt('--lib') ?? join(import.meta.dirname, 'library', '45305');
const [FROM, TO] = (opt('--range') ?? '1-99999').split('-').map(Number);
const ONLY = opt('--only')?.split(',').map(Number);
const WORKERS = Number(opt('--workers') ?? 6);
const MODEL = opt('--model') ?? 'gpt-5.6-luna';
const LOGDIR = join(LIB, 'gender-fix');
mkdirSync(LOGDIR, { recursive: true });

type Char = { th?: string; gender?: string; called?: string; role?: string };
const glossary: { characters: Record<string, Char> } = JSON.parse(readFileSync(join(LIB, 'glossary.json'), 'utf8'));

const CODEX_DIR = join(tmpdir(), 'nr-codex');
let seq = 0;
async function codex(prompt: string): Promise<string> {
  mkdirSync(CODEX_DIR, { recursive: true });
  const out = join(CODEX_DIR, `gf-${process.pid}-${++seq}.txt`);
  const args = ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules', '-s', 'read-only', '-m', MODEL, '-o', out, '-'];
  const { code, err } = await new Promise<{ code: number; err: string }>((res) => {
    const c = spawn(process.platform === 'win32' ? 'codex.cmd' : 'codex', args, { cwd: CODEX_DIR, shell: process.platform === 'win32', windowsHide: true });
    let err = '';
    c.stdout.on('data', (d) => (err += d));
    c.stderr.on('data', (d) => (err += d));
    const kill = setTimeout(() => c.kill(), 8 * 60_000);
    c.on('close', (code) => { clearTimeout(kill); res({ code: code ?? 1, err }); });
    c.stdin.end(prompt);
  });
  const text = existsSync(out) ? readFileSync(out, 'utf8') : '';
  try { if (existsSync(out)) writeFileSync(out, ''); } catch {}
  if (!text.trim()) {
    if (/usage limit|rate limit|429|try again/i.test(err)) throw new Error(`CODEX_LIMIT ${err.slice(-300)}`);
    throw new Error(`codex exit ${code}: ${err.slice(-300)}`);
  }
  return text;
}

const SYSTEM = `คุณคือบรรณาธิการนิยายแปลจีน→ไทย งานเดียวของคุณ: หา "เขา" ในคำแปลที่จริงๆ หมายถึงตัวละคร "หญิง" แล้วเปลี่ยนเป็นสรรพนามหญิง
- ต้นฉบับใช้ 祂 (สรรพนามของเทพ/ผู้ทรงพลัง ไม่บอกเพศ) — ผู้แปลมักแปล 祂 เป็น "เขา" แม้หมายถึงเทพธิดา ราชินี มารดา ผู้หญิง
- ผู้เขียนต้นฉบับเองก็ใช้ 他 กับตัวละครหญิงผิดบ่อย — ยึดเพศจริงของตัวละคร (ตามรายชื่อด้านล่าง) ไม่ใช่ตัวอักษร 他/她/祂
- ตัดสินเพศจาก: รายชื่อตัวละครด้านล่าง, คำในต้นฉบับ (女神 神女 女王 母亲 母神 公主 圣女 女儿 她 少女 夫人 娘娘 ฯลฯ), ชื่อตำแหน่งไทย (เทพธิดา ราชินี องค์หญิง มารดา) และบริบท
- "เขา" ในบทพูด/ความคิด (ในเครื่องหมายคำพูด) หมายถึงคนที่ถูกพูดถึง ไม่ใช่ผู้พูด — ผู้หญิงพูดถึงผู้ชายว่า "เขา" ถูกแล้ว ห้ามเปลี่ยน ; ดูต้นฉบับทุกครั้งว่า 祂/他 ตัวนั้นชี้ถึงใคร
- เปลี่ยนเฉพาะเมื่อมั่นใจว่าผู้ถูกกล่าวถึงเป็นหญิง ถ้าไม่แน่ใจ ไม่ต้องแก้ ; "เขา" ที่หมายถึงตัวเอกโจวโจวหรือผู้ชาย ห้ามแตะ ; "พวกเขา" ห้ามแตะ
- ใช้ "เธอ" เป็นค่าเริ่มต้น ยกเว้นตัวละครที่ระบุว่า บรรยายใช้ นาง ให้ใช้ "นาง"
- รวม ตัวเขา/ของเขา/เขาเอง → ตัวเธอ/ของเธอ/เธอเอง ตามกันไป
ตอบเป็น JSON อย่างเดียว ไม่มีคำอธิบาย:
{"edits":[{"p":เลขย่อหน้า,"from":"ข้อความสั้นๆ ที่มีอยู่จริงในย่อหน้านั้น (5-30 ตัวอักษร ครอบ เขา ที่จะเปลี่ยน)","to":"ข้อความเดียวกันที่เปลี่ยน เขา เป็น เธอ/นาง แล้ว"}],"female":{"ชื่อจีน":"ชื่อไทย"}}
female = ตัวละครหญิงที่คุณตัดสินว่าเป็นผู้ถูกเรียกด้วย 祂/她 ในบทนี้ ; ไม่มีอะไรต้องแก้ ตอบ {"edits":[],"female":{}}`;

const paras = (s: string) => s.split('\n');
// ย้อนการแก้: เธอ/นาง → เขา ต้องได้ข้อความเดิมเป๊ะ (กันโมเดลแอบแก้คำอื่น) — นาง ที่เป็นส่วนของคำอื่น (นางฟ้า) จะไม่ผ่านเพราะต้นทางไม่มี "เขาฟ้า"
const revert = (s: string) => s.replace(/เธอ|นาง/g, 'เขา');

async function fixChapter(n: number): Promise<string> {
  const thPath = join(LIB, 'chapters', `chapter${n}.md`);
  const zhPath = join(LIB, 'chapters', `chapter${n}.zh.md`);
  const logPath = join(LOGDIR, `ch${n}.json`);
  if (!existsSync(thPath) || !existsSync(zhPath) || existsSync(logPath)) return 'skip';
  const zh = readFileSync(zhPath, 'utf8');
  const th = readFileSync(thPath, 'utf8');
  // บทที่ไม่มี 祂/她 และไม่มีตัวละครหญิงในคลัง → ไม่มีอะไรให้แก้
  const hasFemale = Object.entries(glossary.characters).some(([z, c]) => c.gender === 'หญิง' && z.length > 1 && zh.includes(z));
  if (!/[祂她]/.test(zh) && !hasFemale) { writeFileSync(logPath, JSON.stringify({ n, edits: [], note: 'no 祂/她/female' })); return 'none'; }
  const lines = paras(th);
  const chars = Object.entries(glossary.characters)
    .filter(([z, c]) => c.th && (zh.includes(z) || th.includes(c.th)) && z.length > 1)
    .map(([z, c]) => `${z} = ${c.th} · เพศ:${c.gender || '?'}${c.called ? ' · ' + c.called : ''}${c.role ? ' · ' + c.role.slice(0, 60) : ''}`);
  const numbered = lines.map((l, i) => (l.includes('เขา') ? `[${i}] ${l}` : '')).filter(Boolean).join('\n');
  const prompt = `ทำงานนี้โดยตอบเป็นข้อความเท่านั้น ห้ามเรียกเครื่องมือ ห้ามรันคำสั่ง ห้ามอ่านหรือแก้ไฟล์\n\n===== SYSTEM =====\n${SYSTEM}\n\n===== USER =====\nตัวละครในบท:\n${chars.join('\n') || '(ไม่มี)'}\n\nต้นฉบับจีน (ทั้งบท):\n${zh}\n\nคำแปลไทย (เฉพาะย่อหน้าที่มี "เขา" — เลขในวงเล็บคือ p):\n${numbered}`;
  let raw = '';
  for (let attempt = 1; ; attempt++) {
    try { raw = await codex(prompt); break; } catch (e: any) {
      if (String(e.message).startsWith('CODEX_LIMIT')) { console.log(`ch${n}: โควตา codex หมด รอ 10 นาที`); await new Promise((r) => setTimeout(r, 600_000)); continue; }
      if (attempt >= 3) throw e;
    }
  }
  const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  const applied: any[] = [], rejected: any[] = [];
  for (const e of json.edits ?? []) {
    const l = lines[e.p];
    const ok = typeof l === 'string' && e.from && e.to && e.from !== e.to && revert(e.to) === e.from && l.includes(e.from);
    if (!ok) { rejected.push(e); continue; }
    // "พวกเขา" ในช่วงที่เลือก ต้องไม่ถูกเปลี่ยนเป็น "พวกเธอ"
    if ((e.from.match(/พวกเขา/g) ?? []).length !== (e.to.match(/พวกเขา/g) ?? []).length) { rejected.push(e); continue; }
    lines[e.p] = l.replace(e.from, e.to);
    applied.push(e);
  }
  if (applied.length) writeFileSync(thPath, lines.join('\n'));
  writeFileSync(logPath, JSON.stringify({ n, applied, rejected, female: json.female ?? {} }, null, 1));
  return `แก้ ${applied.length}${rejected.length ? ` ทิ้ง ${rejected.length}` : ''}`;
}

const queue: number[] = [];
for (let n = FROM; n <= TO; n++) if (!ONLY || ONLY.includes(n)) queue.push(n);
let done = 0;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (let n; (n = queue.shift()) !== undefined; ) {
    try { const r = await fixChapter(n); if (r !== 'skip' && r !== 'none') console.log(`ch${n}: ${r}`); }
    catch (e: any) { console.log(`ch${n}: ล้มเหลว ${String(e.message).slice(0, 200)}`); }
    if (++done % 50 === 0) console.log(`-- ${done} บท`);
  }
}));
console.log('จบ');
