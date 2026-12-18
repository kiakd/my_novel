#!/usr/bin/env bash
# คิวแปลแฟนฟิคที่ "จบแล้ว" จาก fanfic-list.md ทีละเรื่อง (Codex/Luna) — อัปขึ้นเว็บทุก 100 ตอนผ่าน codex-batch.sh
#   bash fanfic-queue.sh            (รันแบบแยกโปรเซส: ดู logs/fanfic-queue.log + logs/fanfic-queue.status)
# เรื่องที่ทำเสร็จแล้ว (ครบทุกบทที่มีต้นฉบับ) จดใน logs/fanfic-queue.done → รันซ้ำได้ ข้ามเรื่องที่เสร็จ
set -u
cd "$(dirname "$0")"
SSH=${NR_SSH:-novel}; DIR=/opt/novel-reader; W=${NR_WORKERS:-5}
mkdir -p logs; touch logs/fanfic-queue.done
log() { echo "[$(date '+%m-%d %H:%M')] $*" | tee -a logs/fanfic-queue.log; }
status() { echo "$(date '+%m-%d %H:%M')|$*" > logs/fanfic-queue.status; }

# id|นักแปล|หมวด — ลำดับ: 30187 → Pokémon 8 เรื่องแรก → สลับ HP/Pokémon ทีละเรื่อง
P=เทรนเนอร์นักแปล; U=มาแล้วแปลจีนตัวเทพ; GU=ชีวิตเมือง; X=เทพใดในต้าหล้าข้าคือใคร; H=แฮรี่ตัวน้อยนักแปล; GP=แฟนฟิคโปเกมอน; GH="แฟนฟิคแฮรี่ พอตเตอร์"
QUEUE=(
 "30187|$P|$GP"
 # แนวอื่น ตัวเอกชาย (ผู้ใช้เลือก 2026-12-18 จาก other-genre-list.md) — ทำก่อน (51783 ค้างไว้ที่บท ~914 ค่อยกลับมาต่อ)
 "49986|$U|$GU" "28238|$U|เกม ไซไฟ" "29530|$X|ย้อนยุค"
 # แนวเมืองปัจจุบัน (ผู้ใช้ขอ 2026-12-07) — แทรกก่อนเรื่องที่ค้าง
 "30186|$U|$GU" "85308|$U|$GU"
 39997 33201 53923 28913 38300 35075 32180 58960
 # จากนี้สลับ HP ↔ Pokémon ทีละเรื่อง (ผู้ใช้ขอ 2026-11-28)
 # ตัดออก: H:29646 (ตัวเอกหญิง — ผู้ใช้สั่งข้าม 2026-12-14, แปลค้างไว้ ~175/1323 บท)
 H:25259 50054 H:30737 52868 H:48472 52879 50286 H:51783
 57636 H:51029 79689 H:43009 39633 H:73752 89733 H:35316 46088 H:51089 53657 H:51082 87596 H:41294 77651 H:37085 32647 H:73785 54514 H:41295 34134 H:45090 32674 H:36264 86347 H:88089 37899 H:52882 81930 H:47177 32021 H:46346 33771 H:37874 H:49358 H:87107 H:35710 H:87537 H:47130 H:44342 H:49843 H:58632 H:38825 H:41267 H:86007
)

missing_count() {
  node -e '
    const fs=require("fs"); const lib="library/"+process.argv[1];
    const o=JSON.parse(fs.readFileSync(lib+"/progress.json","utf8")).order; let m=0,t=0;
    o.forEach((c,i)=>{ if(fs.existsSync(`${lib}/raw/${c}.json`)){t++; if(!fs.existsSync(`${lib}/chapters/chapter${i+1}.md`)) m++;} });
    console.log(m+" "+t+" "+o.length);' "$1"
}

total=${#QUEUE[@]}; i=0
for q in "${QUEUE[@]}"; do
  i=$((i+1))
  case $q in
    *\|*) IFS='|' read -r B T G <<< "$q" ;;
    H:*) B=${q#H:}; T=$H; G=$GH ;;
    *) B=$q; T=$P; G=$GP ;;
  esac
  grep -qx "$B" logs/fanfic-queue.done && continue
  # สั่งพักหลังจบเรื่องปัจจุบัน: สร้างไฟล์ logs/fanfic-queue.stop (เจอแล้วลบทิ้ง รันครั้งหน้าไปต่อตามปกติ)
  if [ -f logs/fanfic-queue.stop ]; then
    rm -f logs/fanfic-queue.stop
    log "พักคิวตามที่สั่ง (เรื่องถัดไป: $B)"; status "PAUSED|$B|พักคิวแล้ว — เรื่องถัดไป $B"; exit 0
  fi
  log "== เรื่อง $i/$total: $B ($T)"
  if [ ! -f "library/$B/raw/index.json" ]; then
    status "$i/$total|$B|ดึงต้นฉบับ"
    node prefetch.ts --book "$B" --workers 3 >> logs/fanfic-queue.log 2>&1
    PREFETCHED=1
  fi
  [ -f "library/$B/raw/index.json" ] || { log "ดึงสารบัญ $B ไม่ได้ ข้าม"; continue; }
  # ผูกนักแปล + หมวด + เติม order แล้ววางโครงเรื่องบน VPS (ครั้งแรก)
  node translate.ts --translator "$T" --book "$B" >> logs/fanfic-queue.log 2>&1
  node translate.ts --raw --book "$B" --range 1-0 >> logs/fanfic-queue.log 2>&1
  # บทที่ดึงพลาดรอบแรก → ดึงซ้ำตามเลขบท (ต้องมี order ก่อน)
  [ -n "${PREFETCHED:-}" ] && { node prefetch.ts --book "$B" --workers 2 --chapters 1-99999 >> logs/fanfic-queue.log 2>&1; unset PREFETCHED; }
  node -e 'const fs=require("fs");const f="library/"+process.argv[1]+"/progress.json";const p=JSON.parse(fs.readFileSync(f,"utf8"));p.genre||=process.argv[2];fs.writeFileSync(f,JSON.stringify(p,null,2))' "$B" "$G"
  if ! ssh "$SSH" "test -f $DIR/library/$B/progress.json"; then
    tar cf - -C library "$B/progress.json" "$B/glossary.json" "$B/raw" 2>/dev/null | ssh "$SSH" "mkdir -p $DIR/library/$B/chapters && tar xf - -C $DIR/library" && log "วางเรื่อง $B บน VPS แล้ว"
  fi
  read -r m t n <<< "$(missing_count "$B")"
  # โควตาหมด/codex ล้ม → พัก 30 นาทีแล้วลองใหม่ สูงสุด 6 รอบ
  for round in 1 2 3 4 5 6 7; do
    [ "$m" -eq 0 ] && break
    [ $round -gt 1 ] && { log "เรื่อง $B ยังขาด $m บท — พัก 30 นาที (รอบ $round)"; status "$i/$total|$B|พักรอโควตา ขาด $m/$t"; sleep 1800; }
    status "$i/$total|$B|กำลังแปล เหลือ $m จาก $t ตอน"
    # อัปเดตไฟล์สถานะทุก 1 นาทีระหว่างแปล
    ( while sleep 60; do read -r mm tt _ <<< "$(missing_count "$B")"; status "$i/$total|$B|กำลังแปล เหลือ $mm จาก $tt ตอน"; done ) &
    TICK=$!
    bash codex-batch.sh 1 "$n" "$W" "$B" 100
    kill "$TICK" 2>/dev/null
    read -r m t n <<< "$(missing_count "$B")"
  done
  if [ "$m" -eq 0 ]; then echo "$B" >> logs/fanfic-queue.done; log "✓ เรื่อง $B ครบ $t บท"; else log "✗ เรื่อง $B ยังขาด $m บท ข้ามไปก่อน"; fi
done
status "ALL|done|ครบทุกเรื่องในคิว (ดู logs/fanfic-queue.log)"
log "จบคิว"
