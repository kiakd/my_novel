// ทำชื่อเมือง/ยิม/หัวหน้ายิมในเรื่องที่แปลแล้วให้ตรงกับ canon.json ของนักแปล (ไม่เรียกโมเดล)
//   node unify-names.ts collect <library> [<library2> …]   เก็บชื่อเดิมจากคลังทุกเรื่อง → translators/<ชื่อ>/name-variants.json
//   node unify-names.ts apply <library> [--dry] [--book 1,2] [--report ไฟล์.json]
// เทียบต้นฉบับจีนทีละย่อหน้า: แก้เฉพาะย่อหน้าที่ต้นฉบับมีชื่อนั้น จึงไม่ไปโดนชื่ออื่นที่บังเอิญสะกดเหมือนกัน
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TR = 'เทรนเนอร์นักแปล';
const DIR = join(ROOT, 'translators', TR);
const VAR = join(DIR, 'name-variants.json');
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const canon = json(join(DIR, 'canon.json'));
const PLACE = /(市|镇|道馆|红莲岛)$/;
const KEEP = new Set(['小智', '小霞', '小刚', '小茂', '大木博士', '武藏', '小次郎', '坂木', '君莎', '乔伊']); // ล็อกไว้ตั้งแต่แรก ไม่ต้องไล่แก้
const places: string[] = Object.keys(canon.terms).filter((z) => PLACE.test(z) && z !== '道馆');
const people: string[] = Object.keys(canon.characters).filter((z) => !KEEP.has(z));
// ชื่อจีนเดียวกันแต่เป็นคนละคนในเรื่องนั้น (from = เริ่มใช้ชื่อกลางตั้งแต่ตอนที่…)
const SKIP: Record<string, Record<string, number>> = {
  '28913': { 小椿: Infinity }, // โคออร์ดิเนเตอร์จากไซยู ไม่ใช่หัวหน้ายิมฟุสึเบะ
  '79689': { 小南: Infinity }, // โคนัน แสงอุษา
  '53923': { 艾莉丝: 1300 }, // ช่วงแรก = อลิซ (ภาคมูฟวี่เมืองวารี) ช่วงหลัง = ไอริส
};
// ชื่อเพี้ยนที่ไม่เคยลงคลัง (เจอจากการไล่ดูย่อหน้าที่ยังไม่ตรง)
const EXTRA: Vars = existsSync(join(DIR, 'name-extra.json')) ? json(join(DIR, 'name-extra.json')) : {};
// ไม่ใช่ชื่อ / เป็นชื่อคน-ภูมิภาคอื่น → ห้ามแทนแบบเปล่า
const NOT_NAME = new Set(['เธอ', 'ปู่', 'แชมเปี้ยน', 'พี่', 'ฉัน', 'ท่าน', 'อาจารย์', 'หัวหน้ายิม', 'พ่อ', 'พลังจิต', 'สาวพลังจิต', 'พี่สาว', 'พี่ชาย', 'หนู', 'ครู']);
const NOT_PLACE = new Set(['ไอริส', 'ชินโอ', 'หิมะ', 'อิบุกิ', 'เหล็ก', 'คาสึมิ', 'คาสึมิเระ', 'สายรุ้ง', 'น้ำหอม', 'ม่านหมอก', 'ทะเลทราย', 'มังกรคู่', 'ต่อสู้', 'โบราณ', 'ลิลี', 'เซนริว', 'ท่ามาร์เก็ต', 'มาซาระ', 'มุ่งสู่ชัยชนะ', 'หิมะสะท้อนแสง', 'ก้านไม้', 'ทับทิม', 'คอยล์', 'น้ำวารี', 'เรด', 'ชาดำ']);
type Vars = Record<string, Record<string, string[]>>;
const PRE = 'เมือง', SUF = ['ซิตี้', 'ซิตี', 'ซิติ', 'ทาวน์'];
const stemOf = (s: string) => {
  let t = s.replace(/^(โรงยิม|ยิม)/, '').replace(/^(เมืองเกาะ|เมือง|เกาะ)/, '').replace(/ยิม$/, '');
  for (const x of SUF) if (t.endsWith(x) && t.length > x.length + 1) t = t.slice(0, -x.length);
  return t.trim();
};
const personStem = (s: string) => s.replace(/^(คุณปู่|คุณหนู|คุณครู|คุณ|ศาสตราจารย์|อาจารย์|หัวหน้า)(?=.{3})/, '').trim();
const books = (lib: string) => readdirSync(lib).filter((b) => { try { return json(join(lib, b, 'progress.json')).translator === TR; } catch { return false; } });

if (process.argv[2] === 'collect') {
  const out: Vars = existsSync(VAR) ? json(VAR) : {};
  for (const lib of process.argv.slice(3)) for (const b of readdirSync(lib)) {
    const gp = join(lib, b, 'glossary.json');
    if (!existsSync(gp) || !(books(process.argv[3]).includes(b))) continue;
    const g = json(gp);
    const add = (z: string, t?: string) => { if (t && t !== (canon.characters[z]?.th ?? canon.terms[z])) { const a = ((out[b] ??= {})[z] ??= []); if (!a.includes(t)) a.push(t); } };
    for (const z of places) add(z, g.terms[z]);
    for (const z of people) { const c = g.characters[z]; add(z, c?.th && personStem(c.th)); add(z, g.terms[z]); if (c?.called && !/[,·/ ]/.test(c.called)) add(z, personStem(c.called)); }
  }
  writeFileSync(VAR, JSON.stringify(out, null, 1) + '\n');
  console.log(Object.values(out).reduce((n, o) => n + Object.values(o).flat().length, 0), 'ชื่อเดิม →', VAR);
  process.exit(0);
}

const [lib, dry] = [process.argv[3], process.argv.includes('--dry')];
const arg = (k: string) => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv[i + 1]; };
const vars: Vars = json(VAR);
for (const [b, o] of Object.entries(EXTRA)) for (const [z, a] of Object.entries(o)) ((vars[b] ??= {})[z] ??= []).push(...a);
const only = arg('--book').split(',').filter(Boolean);
const COMB = '\\u0E30\\u0E31\\u0E33-\\u0E3A\\u0E47-\\u0E4E'; // สระ/วรรณยุกต์เกาะ: ตามหลังชื่อ = ชื่อยังไม่จบ
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pokeNames: string[] = (() => { const r = json(join(ROOT, 'ref', 'pokemon.json')); return [...new Set(r.pokemon.map((p: any) => p.th))].filter((x: any) => x) as string[]; })();
const cityOf = (z: string) => { const b = z.replace(PLACE, ''); return ['市', '镇'].map((s) => canon.terms[b + s]).find(Boolean) ?? canon.terms[z]; };
const gymOf = (z: string) => canon.terms[z.replace(PLACE, '') + '道馆'] ?? 'ยิม' + stemOf(cityOf(z));
const nonblank = (t: string) => t.split('\n').map((l, i) => [i, l] as [number, string]).filter(([, l]) => l.trim());
const count = (s: string, x: string) => s.split(x).length - 1;
const allVars: Record<string, Set<string>> = {};
for (const o of Object.values(vars)) for (const [z, a] of Object.entries(o)) for (const t of a) (allVars[z] ??= new Set()).add(t);

const report: any[] = [];
let total = 0;
for (const b of books(lib)) {
  if (only.length && !only.includes(b)) continue;
  const d = join(lib, b, 'chapters');
  const gp = join(lib, b, 'glossary.json');
  const g = json(gp);
  const files = readdirSync(d).filter((f) => /^chapter\d+\.md$/.test(f)).sort((x, y) => parseInt(x.slice(7)) - parseInt(y.slice(7)));
  const texts = files.map((f) => { const p = join(d, f); const zf = p.replace(/\.md$/, '.zh.md'); return { f, n: parseInt(f.slice(7)), p, th: readFileSync(p, 'utf8'), zh: existsSync(zf) ? readFileSync(zf, 'utf8') : '' }; });
  // ชื่ออื่นที่มีชื่อเดิมเป็นส่วนหนึ่ง (เช่น คิวคอน ↔ คิว) → กันไว้ ยกเว้นคำผสมของชื่อนั้นเอง (ถ้วยมิคุริ)
  const ownNames: [string, string][] = [...Object.entries(g.characters).map(([z, c]: any) => [c.th, z]), ...Object.entries(g.terms).map(([z, t]) => [t, z]), ...pokeNames.map((t) => [t, ''])].filter(([t]: any) => t && t.length > 2) as [string, string][];
  // ชื่อจีนยาวกว่าที่มีชื่อหัวหน้ายิมซ่อนอยู่ (吉伯特 ↔ 伯特) → ไม่ใช่คนเดียวกัน
  const longer = Object.keys(g.characters).filter((k) => people.some((z) => k.length > z.length && k.endsWith(z) && k.length <= z.length + 2));

  // รูปที่จะหาในคำแปลของแต่ละชื่อ: own = ชื่อเดิมของเรื่องนี้, far = ชื่อเดิมจากเรื่องอื่น (ใช้เมื่อหาแบบแรกไม่เจอ)
  const forms = new Map<string, { own: Map<string, string>; far: Map<string, string> }>();
  const build = (z: string, list: Iterable<string>) => {
    const m = new Map<string, string>();
    if (canon.characters[z]) { for (const t of list) if (t.length > 1 && !NOT_NAME.has(t) && !/^(ยิม|เมือง)/.test(t)) m.set(t, canon.characters[z].th); m.set(canon.characters[z].th, canon.characters[z].th); return m; }
    const city = z === '红莲岛' ? canon.terms[z] : cityOf(z), gym = gymOf(z), stem = stemOf(city);
    for (const t of [stem, ...[...list].map(stemOf)]) {
      if (t.length < 3) continue;
      for (const s of ['', ...SUF]) { m.set(PRE + t + s, city); m.set('เกาะ' + t + s, z === '红莲岛' ? city : city); if (s) m.set(t + s, city); m.set('ยิม' + PRE + t + s, gym); m.set('ยิม' + t + s, gym); m.set(t + s + 'ยิม', gym); m.set('ยิมเกาะ' + t + s, gym); }
      if (t === stem || !NOT_PLACE.has(t)) m.set(t, stem);
      if (z.startsWith('红莲')) for (const s of ['', ...SUF]) { m.set(PRE + t + s, 'กุเรนทาวน์'); m.set('เมืองเกาะ' + t + s, 'กุเรนทาวน์'); m.set('เกาะ' + t + s, 'เกาะกุเรน'); }
    }
    if (!z.startsWith('红莲')) for (const k of [...m.keys()]) if (k.startsWith('เกาะ') || k.startsWith('ยิมเกาะ')) m.delete(k);
    return m;
  };
  const sib = (z: string) => PLACE.test(z) ? [...places].filter((x) => x.replace(PLACE, '') === z.replace(PLACE, '')) : [z];
  const F = (z: string) => {
    let f = forms.get(z);
    if (!f) {
      const own = sib(z).flatMap((x) => vars[b]?.[x] ?? []), far = sib(z).flatMap((x) => [...(allVars[x] ?? [])]);
      f = { own: build(z, own), far: build(z, far.filter((t) => !t.startsWith('เสี่ยว') && (canon.characters[z] ? t.length : stemOf(t).length) >= 5)) };
      forms.set(z, f);
    }
    return f;
  };
  // คำเปล่าที่จริงๆ เป็นคำไทยทั่วไป/ชื่ออื่น (โผล่ในย่อหน้าที่ต้นฉบับไม่มีชื่อนี้บ่อย) → ไม่แทนแบบเปล่า
  const allTh = texts.map((t) => t.th).join('\n'), allZh = texts.map((t) => t.zh).join('\n');
  const bareOk = new Map<string, boolean>();
  const okBare = (z: string, s: string) => {
    const k = z + '|' + s;
    if (!bareOk.has(k)) bareOk.set(k, count(allTh, s) <= 3 * sib(z).reduce((n, x) => n + count(allZh, x.replace(PLACE, '')), 0) + 2);
    return bareOk.get(k)!;
  };
  const res = { b, bab: 0, n: 0, left: {} as Record<string, [number, string, string][]>, done: {} as Record<string, number>, ex: {} as Record<string, [number, string, string][]> };

  for (const t of texts) {
    if (!t.zh) continue;
    const NI = t.th.search(/\n(?=(<!-- *notes|\[\^\d+\]:))/);
    const body = NI < 0 ? t.th : t.th.slice(0, NI), tail = NI < 0 ? '' : t.th.slice(NI);
    const lines = body.split('\n');
    const P = nonblank(body), Z = nonblank(t.zh);
    const off = Math.abs(P.length - Z.length);
    const act = [...places, ...people].filter((z) => t.zh.includes(z) && !(SKIP[b]?.[z] > t.n));
    if (!act.length) continue;
    const zhOf = (i: number) => off === 0 ? Z[i][1] : Z.slice(Math.max(0, i - off), i + off + 1).map((x) => x[1]).join('\n');
    P.forEach(([li, line], i) => {
      let zh = zhOf(i).replace(/紫罗兰色|亚当斯|[\u4e00-\u9fff](?<=[吉尔罗艾兰赫胡库阿])伯特/g, '□');
      for (const k of longer) if (zh.includes(k)) zh = zh.split(k).join('□');
      let hit = act.filter((z) => zh.includes(z)).sort((x, y) => y.length - x.length);
      if (!hit.length) return;
      let cur = line;
      const pass = (tier: 'own' | 'far', terms: string[]) => {
        // รูป → ชื่อจีนที่เป็นไปได้
        const cand = new Map<string, string[]>();
        const rival = new Map<string, string[]>();
        const risky = new Set<string>(); // รูปที่ไปพ้องกับคำอื่นบ่อย → แทนเมื่อจำนวนในคำแปลไม่เกินต้นฉบับเท่านั้น
        for (const z of terms) for (const [k] of F(z)[tier]) {
          const bare = PLACE.test(z) && k === stemOf(k) && !k.startsWith(PRE);
          if ((bare || (!PLACE.test(z) && k !== canon.characters[z].th)) && !okBare(z, k)) risky.add(k);
          (cand.get(k) ?? cand.set(k, []).get(k)!).push(z);
        }
        if (!cand.size) return;
        const present = [...cand.keys()].filter((k) => cur.includes(k));
        if (!present.length) return;
        // ชื่อไทยเดียวกันแต่เป็นอีกคน/อีกที่ที่อยู่ในย่อหน้านี้ด้วย → นับเป็นคู่แข่ง ให้ไล่ตามลำดับ
        for (const [x, z2] of ownNames) if (z2 && present.includes(x) && zh.includes(z2) && !terms.some((t) => t === z2 || z2.includes(t.replace(PLACE, '')) || t.includes(z2))) (rival.get(x) ?? rival.set(x, []).get(x)!).push(z2);
        const guard = present.length ? ownNames.filter(([x, z]) => cur.includes(x) && !cand.has(x) && !terms.some((t) => z.includes(t.replace(PLACE, ''))) && present.some((k) => x.length > k.length && x.includes(k))).map(([x]) => x) : [];
        const keys = [...present, ...guard].sort((x, y) => y.length - x.length);
        const rx = new RegExp(`(${keys.map(esc).join('|')})(?![${COMB}])`, 'g');
        const seen = new Map<string, number>();
        const totalOf = new Map<string, number>();
        for (const m of cur.matchAll(rx)) totalOf.set(m[1], (totalOf.get(m[1]) ?? 0) + 1);
        cur = cur.replace(rx, (m0, k: string) => {
          const zs = cand.get(k);
          if (!zs) return m0;
          const rv = rival.get(k) ?? [];
          const outs = [...new Set([...zs.map((z) => F(z)[tier].get(k)!), ...rv.map(() => k)])];
          const idx = seen.get(k) ?? 0; seen.set(k, idx + 1);
          let out = outs[0], z = zs[0];
          if (outs.length > 1) {
            // ชื่อไทยเดิมชนกัน → ไล่ตามลำดับที่ปรากฏในต้นฉบับ ถ้าจำนวนเท่ากัน
            const order: string[] = [];
            const zr = new RegExp([...zs, ...rv].map(esc).join('|'), 'g');
            for (const m of zh.matchAll(zr)) order.push(m[0]);
            if (order.length !== totalOf.get(k)) { (res.left['ชน'] ??= []).push([t.n, k + '=' + zs.join('/'), line.slice(0, 120)]); return m0; }
            z = order[idx]; if (rv.includes(z)) return m0; out = F(z)[tier].get(k)!;
          }
          // ชื่อสั้นมาก: จำนวนในคำแปลต้องไม่เกินต้นฉบับ ไม่งั้นอาจเป็นส่วนของคำอื่น
          if ((k.length <= 3 || risky.has(k)) && k !== out && totalOf.get(k)! > zs.reduce((n, x) => n + count(zh, x.replace(PLACE, '')), 0)) { (res.left['สั้น'] ??= []).push([t.n, k + '=' + z, line.slice(0, 120)]); return m0; }
          if (k !== out) { res.n++; const kk = `${tier === 'far' ? '*' : ''}${z}:${k}→${out}`; res.done[kk] = (res.done[kk] ?? 0) + 1; if (dry && (res.done[kk] <= 2)) (res.ex[kk] ??= []).push([t.n, zh.slice(0, 160), line.slice(0, 220)]); }
          return out;
        });
      };
      if (/爷/.test(zh)) hit = hit.filter((z) => z !== '夏伯' || !cur.includes('คุณปู่'));
      const lacking = () => hit.filter((z) => !cur.includes(canon.characters[z] ? canon.characters[z].th : stemOf(cityOf(z))));
      pass('own', hit);
      const l1 = lacking();
      if (l1.length) pass('far', l1);
      if (off === 0) for (const z of lacking()) (res.left[z] ??= []).push([t.n, zh.slice(Math.max(0, zh.indexOf(z) - 20), zh.indexOf(z) + 30), cur.slice(0, 400)]);
      lines[li] = cur;
    });
    const out = lines.join('\n') + tail;
    if (out !== t.th.slice(0, 0) + body + tail) { res.bab++; if (!dry) writeFileSync(t.p, out); }
  }

  // คลังคำของเรื่อง
  if (!dry) {
    const cur = json(gp);
    const swap: [string, string][] = [];
    for (const z of places) if (cur.terms[z] && !(SKIP[b]?.[z])) { if (cur.terms[z] !== canon.terms[z]) { swap.push([cur.terms[z], canon.terms[z]]); cur.terms[z] = canon.terms[z]; } }
    for (const z of people) {
      if (SKIP[b]?.[z]) continue;
      const c = cur.characters[z];
      if (c) { const o = c.th, nw = canon.characters[z].th; if (o !== nw) { if (o.length >= 5) swap.push([o, nw]); if (c.called) c.called = c.called.includes(o) ? c.called.split(o).join(nw) : nw; c.th = nw; } c.gender = canon.characters[z].gender; c.locked = true; }
      if (cur.terms[z]) cur.terms[z] = canon.characters[z].th;
    }
    // คำผสม เช่น 卡那兹宇宙中心: แก้ถ้าคีย์จีนมีชื่อนั้น
    for (const z of [...places, ...people]) { if (SKIP[b]?.[z]) continue; const base = z.replace(PLACE, ''); for (const [k, v] of Object.entries(cur.terms) as [string, string][]) if (k !== z && !places.includes(k) && k.includes(base) && base.length > 1) { let nv = v; for (const [f, to] of [...F(z).own].sort((x, y) => y[0].length - x[0].length)) if (f.length >= 4 && nv.includes(f)) { nv = nv.split(f).join(to); break; } if (nv !== v) cur.terms[k] = nv; } }
    swap.sort((x, y) => y[0].length - x[0].length);
    for (const c of Object.values(cur.characters) as any[]) for (const f of ['role', 'relations']) if (typeof c[f] === 'string') for (const [o, nw] of swap) if (c[f].includes(o)) { c[f] = c[f].split(o).join(nw); break; }
    writeFileSync(gp, JSON.stringify(cur, null, 2));
  }
  const leftN = Object.entries(res.left).map(([z, a]) => `${z}${a.length}`).join(' ');
  console.log(`${b}: แก้ ${res.n} จุดใน ${res.bab} บท · ยังไม่ตรง: ${leftN || '-'}`);
  total += res.n; report.push(res);
}
if (arg('--report')) writeFileSync(arg('--report'), JSON.stringify(report));
console.log(`รวม ${total} จุด${dry ? ' (ลองเฉยๆ ไม่ได้เขียน)' : ''}`);
