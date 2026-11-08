// Site adapters — เพิ่มเว็บใหม่ = เพิ่ม object ใน SITES (pattern เดียวกันหมด)
import type { Page } from './cdp-page.ts';

export type Chapter = {
  bookId: string;
  bookTitle: string;
  chapterId: string;
  title: string;
  paragraphs: string[];
  nextUrl: string | null;
};

export type Site = {
  name: string;
  match: (url: string) => boolean;
  contentSelector: string; // รอ selector นี้ = หน้าโหลดเสร็จ / ผ่าน Cloudflare แล้ว
  extract: (page: Page) => Promise<Chapter>;
  firstChapter?: (page: Page, bookId: string) => Promise<string | null>; // เรื่องใหม่: หาลิงก์บทแรกจากสารบัญ
  // prefetch.ts: เรื่องนี้เป็นของเว็บไหน (จากรหัสเรื่องใน library) + สารบัญทั้งเรื่องเรียงตามลำดับบท
  ownsBook?: (bookId: string) => boolean;
  toc?: (page: Page, bookId: string) => Promise<TocEntry[]>;
};
export type TocEntry = { cid: string; title: string; url: string };

// หา link "บทถัดไป" จากข้อความปุ่ม — ใช้ได้กับเว็บจีนส่วนใหญ่
async function findNext(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /下一[章页]/.test(x.textContent ?? ''));
    const href = a?.href ?? null;
    return href && !/\/book\/|\.htm$|javascript/.test(href) ? href : null;
  });
}

const shuba69: Site = {
  name: '69shuba',
  match: (u) => /69shu(ba)?\.(com|cx|pro)/.test(u),
  contentSelector: '.txtnav',
  async extract(page) {
    const url = page.url();
    const [, bookId = 'unknown', chapterId = String(Date.now())] = url.match(/\/txt\/(\d+)\/(\d+)/) ?? [];
    const data = await page.evaluate(() => {
      const nav = document.querySelector('.txtnav')!.cloneNode(true) as HTMLElement;
      nav.querySelectorAll('h1, .txtinfo, #txtright, .contentadv, .bottom-ad, .txtcenter, script, style').forEach((e) => e.remove());
      const crumbs = [...document.querySelectorAll('a[href*="/book/"]')].map((a) => a.textContent?.trim() ?? '');
      return {
        title: document.querySelector('.txtnav h1, h1')?.textContent?.trim() ?? '',
        bookTitle: crumbs.find((t) => t.length > 1) ?? '',
        text: nav.innerText,
      };
    });
    const paragraphs = data.text
      .split(/\n+/)
      .map((s) => s.replace(/^[\s　]+|\s+$/g, ''))
      .filter((s) => s && s !== data.title && !/^(\(本章完\)|本章未完)/.test(s));
    return { bookId, chapterId, bookTitle: data.bookTitle, title: data.title, paragraphs, nextUrl: await findNext(page) };
  },
  async firstChapter(page, bookId) {
    await page.goto(`https://www.69shuba.com/book/${bookId}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`a[href*="/txt/${bookId}/"]`, { timeout: 60_000 }).catch(() => null);
    // สารบัญเว็บนี้เรียงตอนล่าสุดขึ้นก่อน (ตอน 448 → 1) — ห้ามหยิบลิงก์แรก (เคยได้ตอนท้ายสุด/ตอนพิเศษ)
    // เลือกลิงก์ที่เลขตอน "第N章" น้อยสุด ; ไม่มีเลขตอน → รหัสบทน้อยสุด (รหัสเรียงตามลำดับที่ลง)
    return page.evaluate((id) => {
      const links = [...document.querySelectorAll<HTMLAnchorElement>(`a[href*="/txt/${id}/"]`)].map((a) => ({
        href: a.href,
        no: Number(a.textContent?.match(/第\s*(\d+)\s*章/)?.[1] ?? NaN),
        cid: Number(a.href.match(/\/txt\/\d+\/(\d+)/)?.[1] ?? NaN),
      }));
      const numbered = links.filter((l) => l.no > 0).sort((a, b) => a.no - b.no || a.cid - b.cid);
      return (numbered[0] ?? links.filter((l) => l.cid > 0).sort((a, b) => a.cid - b.cid)[0])?.href ?? null;
    }, bookId);
  },
  ownsBook: (id) => /^\d+$/.test(id),
  // สารบัญ: ลิงก์ /txt/<เรื่อง>/<รหัสบท> ทุกบท — รหัสบทเรียงตามลำดับที่ลง (สารบัญแสดงล่าสุดก่อน จึงต้องเรียงเอง)
  async toc(page, bookId) {
    await page.goto(`https://www.69shuba.com/book/${bookId}/`, { waitUntil: 'domcontentloaded' });
    const links: TocEntry[] = await page.evaluate((id: string) => {
      const seen = new Set<string>();
      return [...document.querySelectorAll<HTMLAnchorElement>(`a[href*="/txt/${id}/"]`)].flatMap((a) => {
        const cid = a.getAttribute('href')?.match(/\/txt\/\d+\/(\d+)/)?.[1];
        if (!cid || seen.has(cid)) return [];
        seen.add(cid);
        return [{ cid, title: a.textContent?.trim() ?? '', url: `https://www.69shuba.com/txt/${id}/${cid}` }];
      });
    }, bookId);
    links.sort((a, b) => Number(a.cid) - Number(b.cid));
    // บางเรื่องลงซ้ำทั้งเรื่องสองชุด (30187: ชุดแรก "1.第1章 方缘"… ชุดหลังรหัสใหม่ "第1章 方缘"… เลขตอนเหลื่อม)
    // → เจอตอนแรกซ้ำกลางสารบัญ และส่วนที่เหลือซ้ำชื่อกับชุดแรก ≥80% = ตัดชุดหลังทิ้ง
    const norm = (t: string) => t.replace(/^\d+[.、]\s*/, '').replace(/^第\s*\d+\s*章\s*/, '').trim();
    const first = norm(links[0]?.title ?? '');
    const restart = first.length >= 2 ? links.findIndex((l, i) => i > 10 && norm(l.title) === first) : -1;
    if (restart > 0) {
      const before = new Set(links.slice(0, restart).map((l) => norm(l.title)));
      const rest = links.slice(restart);
      if (rest.filter((l) => before.has(norm(l.title))).length >= rest.length * 0.8) return links.slice(0, restart);
    }
    return links;
  },
};

// 38看书 (เว็บลงซ้ำ ใช้กับเรื่องที่ 69shuba ไม่มี) — รหัสเรื่องใน library = "k38-<เลขเรื่อง>"
// 1 บทแบ่งหลายหน้า (xxx.html → xxx_2.html …) ตาม "下一页" จนเจอ "下一章"
// เว็บแทรกข้อความขยะกันดึงท้ายประโยค เช่น "￠萝-拉?晓-说! +追·罪,欣?章-踕," / "*a\i′t^i~n/g+x^i^a`o^s·h￠u~o^.^c\o!m*"
// = ตัวอักษรเดี่ยวสลับเครื่องหมายครึ่งตัว ≥3 คู่ (เนื้อเรื่องจริงใช้เครื่องหมายเต็มตัว ，。！？ จึงไม่โดน)
// ขยะสั้นท้ายประโยค "。¨6+1~" "。-二`8/" "。,2?0￠2!3!" และเครื่องหมายแปลกเดี่ยวๆ (` ~ ′ ^ ¨ ￠ ไม่มีในเนื้อเรื่องจริง)
// และสลับตัวอักษรหน้าตาคล้าย: 四→西, 已→己, 直→首 — แก้เฉพาะตำแหน่งที่ตัวเดิมเป็นไปไม่ได้ (自己/知己/东西/首先/颔首 ไม่โดน)
const K38_JUNK = /[*¨￠]?(?:[一-鿿A-Za-z0-9][￠¨!·\\/.^~*′`+?,\-_ ]+){3,}[一-鿿A-Za-z0-9]?[￠¨!·\\/.^~*′`+?,\-_ ]*/g;
const K38_TAIL = /([。！？”…）」』\]】])[^。！？”…）」』\]】]{0,15}$/;
const K38_GLYPH: [RegExp, string][] = [
  [/己经/g, '已经'],
  [/(?<![自知克异利舍一律恕推守由为正修])己(?![方任身见出])/g, '已'],
  [/(?<!东)西(?=[位个人名只件道座级阶层品次成十百千万种句条颗枚把块株处周肢溅散起下]|面八方)/g, '四'],
  [/首(?=接|到|播|冲|勾勾|线|视|奔|言|白|觉|至|达|升|挺)|(?<=[简径笔竖率一])首(?![先领次脑长座席都级批府页尾部位诗歌曲词])/g, '直'],
];
export const cleanK38 = (s: string) => {
  let t = s.replace(K38_JUNK, '');
  // ท้ายประโยคเหลือเศษสั้นที่มีเครื่องหมายแปลก → ตัดทิ้ง
  t = t.replace(K38_TAIL, (m, end: string) => {
    const tail = m.slice(end.length);
    const junk = /[`~′^¨￠*+\/\\]/.test(tail) || /^[\x20-\x7e·]+$/.test(tail)
      || (tail.length <= 8 && (tail.match(/[一-鿿]/g) ?? []).length <= 1 && /[!?,.\-0-9]/.test(tail)); // "。?武.4"
    return junk ? end : m;
  });
  t = t.replace(/([。！？…])(?:[!?,.·\-\\+_/]+|[0-9]*[!?,.·\-\\+_/]+[0-9]*)/g, '$1'); // "。!”" "。.知你是哪位" "。0?0”" "。28/”"
  t = t.replace(/[`~′^¨￠]/g, '');
  return K38_GLYPH.reduce((x, [re, to]) => x.replace(re, to), t).trim();
};

const ksw38: Site = {
  name: '38ksw',
  match: (u) => /38ksw\.com/.test(u),
  contentSelector: '#chaptercontent',
  async extract(page) {
    const url = page.url();
    const [, book = 'unknown', chapterId = String(Date.now())] = url.match(/\/(\d+)\/(\d+)(?:_\d+)?\.html/) ?? [];
    const data = await page.evaluate(async () => {
      const grab = (d: Document) => ({
        info: d.querySelector('#chaptercontent .chapter-page-info')?.textContent?.trim() ?? '',
        paras: [...d.querySelectorAll('#chaptercontent > p:not(.chapter-page-info)')].map((p) => p.textContent ?? ''),
        next: d.querySelector<HTMLAnchorElement>('#pt_next'),
      });
      let cur = grab(document);
      const title = cur.info.replace(/（\d+\s*\/\s*\d+）$/, '').trim();
      const paras = [...cur.paras];
      for (let i = 0; i < 20 && cur.next?.textContent?.includes('下一页'); i++) {
        const href = new URL(cur.next.getAttribute('href')!, location.href).href;
        const doc = new DOMParser().parseFromString(await (await fetch(href)).text(), 'text/html');
        cur = grab(doc);
        paras.push(...cur.paras);
      }
      const nx = cur.next?.textContent?.includes('下一章') ? new URL(cur.next.getAttribute('href')!, location.href).href : null;
      return { title, paras, next: nx, bookTitle: document.querySelector('header .title')?.textContent?.trim() ?? '' };
    });
    return {
      bookId: `k38-${book}`, chapterId, bookTitle: data.bookTitle, title: data.title,
      paragraphs: data.paras.map(cleanK38).filter((s) => s && s !== data.title),
      nextUrl: data.next,
    };
  },
  ownsBook: (id) => id.startsWith('k38-'),
  // สารบัญแบ่งหน้าละ 50 บท (/<เรื่อง>/, /<เรื่อง>/2/ …) ; ส่วนหัวหน้าแรกมี "最新章节" ซ้ำ → เก็บตามเลข 第N章
  // กับดัก: ทุกบทที่ 5,10,15… ลิงก์ในสารบัญชี้ไปบทก่อนหน้า (บท 5 → รหัสบท 4) — รหัสจริงอยู่ที่ปุ่ม "下一章" หน้าสุดท้ายของบทก่อน
  async toc(page, bookId) {
    const id = bookId.replace(/^k38-/, '');
    const byNo = new Map<number, { cid: string; title: string }>();
    for (let p = 1; p < 200; p++) {
      await page.goto(`https://www.38ksw.com/${id}/${p > 1 ? `${p}/` : ''}`, { waitUntil: 'domcontentloaded' });
      const links: { cid: string; title: string }[] = await page.evaluate((bid: string) =>
        [...document.querySelectorAll<HTMLAnchorElement>(`a[href^="/${bid}/"]`)].flatMap((a) => {
          const cid = a.getAttribute('href')!.match(/\/(\d+)\.html$/)?.[1];
          return cid ? [{ cid, title: a.textContent?.trim() ?? '' }] : [];
        }), id);
      const before = byNo.size;
      for (const l of links) {
        const no = Number(l.title.match(/第\s*(\d+)\s*章/)?.[1] ?? NaN);
        if (no > 0 && !byNo.has(no)) byNo.set(no, l);
      }
      if (byNo.size === before) break; // หน้าเกินสุดท้าย → เว็บส่งหน้าเดิม/ว่าง
    }
    const nos = [...byNo.keys()].sort((a, b) => a - b);
    for (const no of nos) {
      const prev = byNo.get(no - 1);
      if (!prev || prev.cid !== byNo.get(no)!.cid) continue;
      // ไล่หน้าของบทก่อนจนถึงหน้าสุดท้าย แล้วอ่านรหัสจากปุ่ม 下一章
      let url = `https://www.38ksw.com/${id}/${prev.cid}.html`;
      for (let i = 0; i < 20; i++) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        const nx = await page.evaluate(() => {
          const a = document.querySelector<HTMLAnchorElement>('#pt_next');
          return { text: a?.textContent ?? '', href: a?.getAttribute('href') ?? '' };
        });
        if (nx.text.includes('下一页')) { url = new URL(nx.href, url).href; continue; }
        const cid = nx.text.includes('下一章') ? nx.href.match(/\/(\d+)\.html$/)?.[1] : undefined;
        if (cid) byNo.get(no)!.cid = cid;
        break;
      }
    }
    return nos.map((no) => { const { cid, title } = byNo.get(no)!; return { cid, title, url: `https://www.38ksw.com/${id}/${cid}.html` }; });
  },
};

// fallback: เว็บที่ยังไม่มี adapter — เอา block ข้อความที่ยาวที่สุด
const generic: Site = {
  name: 'generic',
  match: () => true,
  contentSelector: 'body',
  async extract(page) {
    const url = new URL(page.url());
    const data = await page.evaluate(() => {
      let best: HTMLElement = document.body;
      let bestLen = 0;
      document.querySelectorAll<HTMLElement>('div, article, section').forEach((el) => {
        const direct = [...el.childNodes].filter((n) => n.nodeType === 3 || (n as HTMLElement).tagName === 'P' || (n as HTMLElement).tagName === 'BR');
        const len = direct.reduce((s, n) => s + (n.textContent?.length ?? 0), 0);
        if (len > bestLen) { bestLen = len; best = el; }
      });
      return { title: document.querySelector('h1')?.textContent?.trim() ?? document.title, text: best.innerText };
    });
    return {
      bookId: url.hostname + url.pathname.split('/').slice(0, -1).join('_'),
      bookTitle: '',
      chapterId: url.pathname.split('/').pop()?.replace(/\.\w+$/, '') || String(Date.now()),
      title: data.title,
      paragraphs: data.text.split(/\n+/).map((s) => s.trim()).filter(Boolean),
      nextUrl: await findNext(page),
    };
  },
};

export const SITES: Site[] = [shuba69, ksw38, generic];
export const siteForBook = (bookId: string) => SITES.find((s) => s.ownsBook?.(bookId));
export const siteFor = (url: string) => SITES.find((s) => s.match(url))!;
