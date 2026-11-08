// ดึงชื่อหลายภาษา (zh-Hans/zh-Hant/en/ja) จาก PokeAPI GraphQL → ref/pokeapi-names.json
// species / move (+type, damage class, power) / ability / item / type — ไม่มีภาษาไทย (ไทยมาจาก fetch-portal-th.ts)
import { writeFileSync } from 'fs';
import { join } from 'path';
const L: Record<number, string> = { 12: 'zhs', 4: 'zht', 9: 'en', 11: 'ja' };
const q = async (query: string) => {
  const r = await fetch('https://graphql.pokeapi.co/v1beta2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
  const j: any = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors)); return j.data;
};
const names = (arr: any[], extra?: string) => Object.fromEntries(arr.filter((x) => L[x.language_id]).map((x) => [L[x.language_id], x.name]));
const LANG = '{language_id:{_in:[4,9,11,12]}}';
const d = await q(`{
  species: pokemonspecies(order_by:{id:asc}) { id name generation_id is_legendary is_mythical pokemonspeciesnames(where:${LANG}) { name language_id genus } }
  move(order_by:{id:asc}) { id name power accuracy pp type { name } movedamageclass { name } movenames(where:${LANG}) { name language_id } }
  ability(order_by:{id:asc}, where:{is_main_series:{_eq:true}}) { id name abilitynames(where:${LANG}) { name language_id } }
  item(order_by:{id:asc}) { id name itemcategory { name } itemnames(where:${LANG}) { name language_id } }
  pokemon(where:{is_default:{_eq:true}}, order_by:{pokemon_species_id:asc}) { pokemon_species_id pokemonabilities(order_by:{slot:asc}) { slot is_hidden ability { name } } pokemontypes(order_by:{slot:asc}) { type { name } } }
  type(order_by:{id:asc}) { id name typenames(where:${LANG}) { name language_id } }
}`);
const out = {
  source: 'PokeAPI (graphql.pokeapi.co/v1beta2), fetched ' + new Date().toISOString().slice(0, 10),
  species: d.species.map((s: any) => ({ no: s.id, slug: s.name, gen: s.generation_id, ...(s.is_legendary ? { legendary: true } : {}), ...(s.is_mythical ? { mythical: true } : {}),
    ...names(s.pokemonspeciesnames), genus_zhs: s.pokemonspeciesnames.find((x: any) => x.language_id === 12)?.genus })),
  moves: d.move.map((m: any) => ({ id: m.id, slug: m.name, type: m.type?.name, class: m.movedamageclass?.name, power: m.power, acc: m.accuracy, pp: m.pp, ...names(m.movenames) })),
  abilities: d.ability.map((a: any) => ({ id: a.id, slug: a.name, ...names(a.abilitynames) })),
  items: d.item.map((i: any) => ({ id: i.id, slug: i.name, cat: i.itemcategory?.name, ...names(i.itemnames) })),
  defaults: d.pokemon.map((p: any) => ({ no: p.pokemon_species_id, types: p.pokemontypes.map((t: any) => t.type.name), abilities: p.pokemonabilities.filter((a: any) => !a.is_hidden).map((a: any) => a.ability.name), hidden: p.pokemonabilities.filter((a: any) => a.is_hidden).map((a: any) => a.ability.name) })),
  types: d.type.map((t: any) => ({ id: t.id, slug: t.name, ...names(t.typenames) })),
};
writeFileSync(join(import.meta.dir, 'pokeapi-names.json'), JSON.stringify(out, null, 1));
console.log(Object.fromEntries(Object.entries(out).filter(([k]) => k !== 'source').map(([k, v]: any) => [k, v.length])));
