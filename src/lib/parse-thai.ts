/**
 * แปลงข้อความไทย (จากเสียงหรือการพิมพ์) เป็นรายการรับจ่าย ไม่มี dependency
 * แก้ไฟล์นี้ทุกครั้งต้องเพิ่มเคสใน parse-thai.test.ts และรันให้ผ่านครบ
 */
export type Owner = 'papa' | 'mama';
export interface ParsedItem {
  /** ยอดเงินที่น่าจะถูกที่สุด */
  amount: number;
  /** อีกยอดที่เป็นไปได้ ถ้าไม่เป็น null ต้องถามผู้ใช้ เช่น "สองร้อยห้า" = 205 หรือ 250 */
  alt: number | null;
  type: 'income' | 'expense';
  category: string;
  note: string;
  /** เงินของใคร ค่าเริ่มต้นคือคนที่พูด */
  owner: Owner;
  /** 0 = วันนี้, -1 = เมื่อวาน, -2 = เมื่อวานซืน */
  dayOffset: number;
}
export interface ParseResult {
  raw: string;
  /** พ่อกับแม่โอนกันเอง ไม่ต้องบันทึก */
  transfer: boolean;
  items: ParsedItem[];
  /** ข้อความที่เหลือ ใช้ตอนไม่ได้ยินยอดเงิน */
  rest: string;
}

const D: Record<string, number> = {
  ศูนย์: 0,
  หนึ่ง: 1,
  เอ็ด: 1,
  สอง: 2,
  ยี่: 2,
  สาม: 3,
  สี่: 4,
  ห้า: 5,
  หก: 6,
  เจ็ด: 7,
  แปด: 8,
  เก้า: 9,
};
const M: Record<string, number> = { สิบ: 10, ร้อย: 100, พัน: 1e3, หมื่น: 1e4, แสน: 1e5, ล้าน: 1e6 };
// negative lookahead กันคำที่มีเลขซ่อนอยู่ เช่น ห้าง ห้าม สามี เก้าอี้ พันธุ์
const T =
  '(?:\\d[\\d,]*(?:\\.\\d+)?|ศูนย์|หนึ่ง|นึง|เอ็ด|สอง(?!แถว)|ยี่(?=\\s*สิบ)|สาม(?!ี|ล้อ|ชั้น|ย่าน|แยก)|สี่(?!แยก)|ห้า(?!ง|ม)|หก(?!ล้ม)|เจ็ด|แปด(?!ริ้ว)|เก้า(?!อี้)|สิบ|ร้อย(?!ไหม)|(?<!สัม)พัน(?!ธ)|หมื่น|แสน(?!สิริ|สุข)|ล้าน(?!นา)|ครึ่ง)';
const PH = new RegExp(T + '(?:\\s*' + T + ')*', 'g'),
  TK = new RegExp(T, 'g');
const UNIT =
  /^\s*(แก้ว|ชาม|จาน|กล่อง|ชิ้น|คน(?!ละ)|ถุง|ขวด|ใบ|ตัว|วัน|เดือน|ปี|ครั้ง|รอบ|กิโล|โล(?!ตัส)|ลิตร|ห่อ|อัน|คู่|แพ็ค|แพค|ลูก|ผืน|เล่ม|ที่|โมง|ทุ่ม|นาที|ชั่วโมง|สตางค์|กระป๋อง|ไม้|ฟอง)/;
function num(ph: string): { v: number; alt: number | null } | null {
  const tk: string[] = ph.match(TK) || [];
  let tot = 0,
    p: number | null = null,
    last = 0,
    alt: number | null = null,
    any = false,
    one = false;
  for (const t of tk) {
    if (t in M) {
      any = true;
      const m = M[t];
      if (m === 1e6) {
        tot = (tot + (p ?? 0) || 1) * 1e6;
      } else tot += (p ?? 1) * m;
      p = null;
      last = m;
    } else if (t === 'นึง') {
      if (!last) p = 1;
    } // พันนึง = 1,000
    else if (t === 'ครึ่ง') {
      if (last) {
        tot += last / 2;
        last = 0;
      }
    } else {
      any = true;
      const w = t in D,
        v = w ? D[t] : +t.replace(/,/g, '');
      if (t === 'เอ็ด') {
        tot += 1;
        last = 0;
      } else if (!w && v >= 10 && last) {
        tot += v;
        last = 0;
      } else {
        one = t === 'หนึ่ง' && p == null;
        p = p == null ? v : p * 10 + v;
      }
    }
  }
  if (p != null) {
    if (one && last >= 100) {
      alt = tot + last / 10;
    } // พันหนึ่ง = 1,000 หรือ 1,100
    else if (last >= 1e3)
      tot += (p * last) / 10; // พันสอง = 1,200
    else if (last === 100 && p) {
      alt = tot + p * 10;
      tot += p;
    } // สองร้อยห้า = 205 หรือ 250
    else tot += p;
  }
  return any && tot > 0 ? { v: Math.round(tot * 100) / 100, alt } : null;
}
const CAT: [string, RegExp][] = [
  ['ลูก', /ลูก(?!ค้า|ชิ้น|อม)|ค่าเทอม|โรงเรียน|ผ้าอ้อม|นมผง|ค่าขนม|ของเล่น|เรียนพิเศษ/],
  [
    'เดินทาง',
    /น้ำมัน(?!พืช|หอย|มะกอก)|แท็กซี่|รถไฟ|บีทีเอส|bts|mrt|ค่าวิน|วินมอเตอร์ไซค์|ทางด่วน|ที่จอด|ค่ารถ|ผ่อนรถ|ซ่อมรถ|ล้างรถ|สองแถว|รถเมล์|ตั๋ว|แกร็บ|grab/i,
  ],
  ['บ้าน', /ค่าไฟ|ค่าน้ำ(?!มัน|แข็ง|ดื่ม)|ค่าเน็ต|อินเทอร์เน็ต|ค่าโทรศัพท์|ค่าเช่า|ผ่อนบ้าน|ส่วนกลาง|แก๊ส|ซ่อมบ้าน/],
  ['สุขภาพ', /หมอ(?!น)|โรงพยาบาล|คลินิก|ทำฟัน|ประกัน|ค่ายา|ซื้อยา(?!สี|สระ)|ร้านยา|วิตามิน/],
  [
    'อาหาร',
    /ข้าว|กาแฟ|ก๋วยเตี๋ยว|ขนม|อาหาร|ผลไม้|ตลาด|หมู|ไก่|ไข่|ปลา|ผัก|ส้มตำ|ชาบู|บุฟเฟ่|ชานม|ชาเย็น|น้ำดื่ม|น้ำแข็ง|นม|กิน|พิซซ่า|ลูกชิ้น/,
  ],
  ['ของใช้', /เซเว่น|โลตัส|บิ๊กซี|แม็คโคร|ของใช้|ช้อปปี้|ลาซาด้า|ผงซักฟอก|ยาสีฟัน|ยาสระ|แชมพู|สบู่|เสื้อ|รองเท้า|ห้าง|ทิชชู่/],
];
const INC = /เงินเดือน|โบนัส|รายรับ|ได้เงิน|ได้รับ|รับเงิน|เงินเข้า|ขาย\S*ได้|ได้ค่า|คืนภาษี|ถูกหวย|ปันผล/;
const OWN = /^(พ่อ|แม่)(?!ค้า|บ้าน|น้ำ|ครัว|ลูก)/;
const cat = (s: string, inc: boolean): string => {
  if (inc) return 'รายรับ';
  const c = CAT.find((c) => c[1].test(s));
  return c ? c[0] : 'อื่น ๆ';
};
const trim = (s: string): string => {
  let o: string;
  s = s
    .replace(/บาท|฿|ครับ|ค่ะ|คะ(?!แนน)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  do {
    o = s;
    s = s.replace(/^(และ|แล้วก็|แล้ว|ก็|อีก|กับ(?!ข้าว)|วันนี้|เมื่อวานซืน|เมื่อวาน|ราคา)\s*/, '').trim();
  } while (o !== s);
  return s;
};
export function parseThai(raw: string, me: Owner): ParseResult {
  let s = raw
    .replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 3664))
    .replace(/7\s*-?\s*(?:11|eleven|อีเลฟเว่น)/gi, 'เซเว่น')
    .replace(/เซเว่น\s*(?:อีเลฟเว่น|11)/g, 'เซเว่น');
  if (/โอน.*ให้\s*(พ่อ|แม่)(?!ค้า)/.test(s)) return { raw, transfer: true, items: [], rest: '' };
  const day = /เมื่อวานซืน/.test(s) ? -2 : /เมื่อวาน/.test(s) ? -1 : 0,
    hits: { v: number; alt: number | null; a: number; b: number }[] = [];
  for (const m of s.matchAll(PH)) {
    // ตัวเลขอารบิกที่ตามหลังเลขอีกตัวคือคนละก้อน เช่น "แก้วหนึ่ง 60" ใช้ก้อนท้าย
    let at = 0,
      pr = '';
    for (const k of m[0].matchAll(TK)) {
      if (/^\d/.test(k[0]) && /^\d|^(ศูนย์|หนึ่ง|นึง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า)$/.test(pr)) at = k.index;
      pr = k[0];
    }
    const n = num(m[0].slice(at));
    if (!n) continue;
    const end = m.index + m[0].length;
    if (UNIT.test(s.slice(end))) continue;
    hits.push({ ...n, a: m.index + at, b: end });
  }
  let own: Owner = me,
    pos = 0;
  const items = hits.map((h, i): ParsedItem => {
    let t = trim(s.slice(pos, h.a));
    pos = h.b;
    if (i === hits.length - 1) {
      const r = trim(s.slice(pos));
      if (r && (!t || hits.length === 1)) t = (t + ' ' + r).trim();
    }
    const o = t.match(OWN);
    if (o) {
      own = o[1] === 'พ่อ' ? 'papa' : 'mama';
      t = trim(t.slice(o[0].length));
    }
    const inc = INC.test(t),
      c = cat(t, inc);
    const note = trim(t.replace(/^(ไป)?(ซื้อ|จ่าย|เสีย|หมด)\s*(?=\S)/, '').replace(/\s*(ไป|หมด)$/, '')) || c;
    return {
      amount: h.v,
      alt: h.alt,
      type: inc ? 'income' : 'expense',
      category: c,
      note,
      owner: own,
      dayOffset: day,
    };
  });
  return { raw, transfer: false, items, rest: trim(s) };
}
export const DEFAULT_CATEGORIES = [...CAT.map((c) => c[0]), 'อื่น ๆ', 'รายรับ'];
