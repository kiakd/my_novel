// แก้ข้อความคำแปลแบบกลไก (ไม่เรียกโมเดล) — ใช้ทั้งตอนเขียนบท (translate.ts) และไล่ล้างคลังเดิม (fix-library.ts)

// เลขย่อหน้าหลุดมาในคำแปลเป็น "12. …" (โมเดลเขียนเลข ⟦12⟧ เป็นเลขรายการ) — พบ ~1,000 บรรทัดใน 18 เรื่อง (2026-12-22)
// ตัดเฉพาะเลขที่ต้นฉบับไม่มีบรรทัดขึ้นต้นด้วยเลขนั้น (รายการจริงอย่าง 1.魔界 / 2、学会… ต้องคงไว้)
const ZH_DIGIT = '零一二三四五六七八九十';
export function stripLeakedNums(th: string, zh: string): { body: string; n: number } {
  let n = 0;
  const has = (k: number) => {
    const fw = String(k).replace(/\d/g, (c) => String.fromCharCode(0xff10 + Number(c)));
    const cn = k <= 10 ? ZH_DIGIT[k] : k < 20 ? '十' + ZH_DIGIT[k - 10] : '@@';
    return new RegExp(`(^|\\n)\\s*(${k}|${fw}|${cn}${k === 1 ? "|l" : ""})\\s*[.、:：)）．]`).test(zh) || new RegExp(`(^|\\n)\\s*[（(](${k}|${cn})[)）]`).test(zh);
  };
  const body = th.split('\n').map((l) => {
    const m = l.match(/^(\d+)[.):|] ?(?=\D)/);
    if (!m || has(Number(m[1]))) return l;
    n++;
    return l.slice(m[0].length);
  }).join('\n');
  return { body, n };
}

// หัวบท "ตอนที่ N" → "บทที่ N" เมื่อต้นฉบับเป็น 第N章 (ให้ทั้งเรื่องใช้คำเดียวกัน)
export const normalizeHeading = (titleTh: string, titleZh: string) =>
  /第\s*[\d零一二三四五六七八九十百千]+\s*章/.test(titleZh) ? titleTh.replace(/^ตอนที่(\s*\d)/, 'บทที่$1') : titleTh;
