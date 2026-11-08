// รวม pokeapi-names.json (zh/en/ja) + pokemon-th-portal.json (ไทยทางการ) → ref/pokemon.json
// จับคู่ชื่อไทยของ "ประเภท" และ "คุณสมบัติพิเศษ" ตามลำดับช่อง (slot) ของร่างปกติ
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
const dir = import.meta.dir;
const api = JSON.parse(readFileSync(join(dir, 'pokeapi-names.json'), 'utf8'));
const th: Record<string, any> = JSON.parse(readFileSync(join(dir, 'pokemon-th-portal.json'), 'utf8'));
const vote = (m: Map<string, Map<string, number>>, k: string, v: string) => { if (!k || !v) return; const c = m.get(k) ?? new Map(); c.set(v, (c.get(v) ?? 0) + 1); m.set(k, c); };
const best = (m: Map<string, Map<string, number>>) => new Map([...m].map(([k, c]) => [k, [...c].sort((a, b) => b[1] - a[1])[0][0]]));
const tv = new Map(), av = new Map();
const def = new Map(api.defaults.map((d: any) => [d.no, d]));
for (const s of api.species) {
  const t = th[String(s.no).padStart(4, '0')], d: any = def.get(s.no); if (!t || !d) continue;
  if (t.types.length === d.types.length) d.types.forEach((x: string, i: number) => vote(tv, x, t.types[i]));
  if (t.abilities.length === d.abilities.length) d.abilities.forEach((x: string, i: number) => vote(av, x, t.abilities[i]));
}
const typeTh = best(tv), abilTh = best(av);
const byAbil = new Map(api.abilities.map((a: any) => [a.slug, a]));
const out = {
  _about: 'คลังอ้างอิงโปเกมอนสำหรับแปลแฟนฟิคจีน→ไทย. th = ชื่อไทยทางการจาก th.portal-pokemon.com; zhs/zht/en/ja จาก PokeAPI. ท่าและไอเท็มไม่มีชื่อไทยทางการ → ใช้ชื่ออังกฤษ (ผู้ใช้เลือก: ชื่อไทยแปลเองสับสน เช่น 十万伏特 = Thunderbolt ไม่ใช่ "สิบแสนโวลต์").',
  built: new Date().toISOString().slice(0, 10),
  types: api.types.filter((t: any) => typeTh.has(t.slug)).map((t: any) => ({ slug: t.slug, th: typeTh.get(t.slug), zhs: t.zhs, en: t.en })),
  pokemon: api.species.map((s: any) => {
    const t = th[String(s.no).padStart(4, '0')] ?? {}, d: any = def.get(s.no) ?? {};
    return { no: s.no, th: t.th ?? '', zhs: s.zhs, zht: s.zht !== s.zhs ? s.zht : undefined, en: s.en, ja: s.ja, gen: s.gen,
      legendary: s.legendary, mythical: s.mythical,
      types: t.types ?? [], genus_th: t.genus, genus_zhs: s.genus_zhs,
      abilities: (d.abilities ?? []).map((a: string) => ({ th: abilTh.get(a), zhs: (byAbil.get(a) as any)?.zhs, en: (byAbil.get(a) as any)?.en })),
      hidden: (d.hidden ?? []).map((a: string) => ({ th: abilTh.get(a), zhs: (byAbil.get(a) as any)?.zhs, en: (byAbil.get(a) as any)?.en })),
      forms_th: t.forms?.map((f: any) => f.name).filter((n: string) => n && n !== t.th),
      img: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${s.no}.png` };
  }),
  moves: api.moves.filter((m: any) => m.zhs || m.en).map((m: any) => ({ zhs: m.zhs, zht: m.zht !== m.zhs ? m.zht : undefined, en: m.en, ja: m.ja, th: m.en, type: typeTh.get(m.type) ?? m.type, class: m.class, power: m.power, acc: m.acc, pp: m.pp })),
  abilities: api.abilities.map((a: any) => ({ zhs: a.zhs, en: a.en, ja: a.ja, th: abilTh.get(a.slug) ?? '' })),
  items: api.items.filter((i: any) => i.zhs || i.en).map((i: any) => ({ zhs: i.zhs, en: i.en, ja: i.ja, th: i.en, cat: i.cat })),
};
writeFileSync(join(dir, 'pokemon.json'), JSON.stringify(out, null, 1));
console.log({ pokemon: out.pokemon.length, withTh: out.pokemon.filter((p: any) => p.th).length, types: out.types.length, abilitiesTh: out.abilities.filter((a: any) => a.th).length + '/' + out.abilities.length, moves: out.moves.length, items: out.items.length });
