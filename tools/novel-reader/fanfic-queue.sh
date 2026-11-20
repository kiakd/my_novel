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

# id|นักแปล|หมวด — ลำดับ: เก็บ 30187 ให้จบ → Pokémon จบแล้ว → HP จบแล้ว
P=เทรนเนอร์นักแปล; H=แฮรี่ตัวน้อยนักแปล; GP=แฟนฟิคโปเกมอน; GH="แฟนฟิคแฮรี่ พอตเตอร์"
QUEUE=(
 "30187|$P|$GP"
 39997 33201 53923 28913 38300 35075 32180 58960 50054 52868 52879 50286 57636 79689 39633 89733 46088 53657 87596 77651 32647 54514 34134 32674 86347 37899 81930 32021 33771
 H:25259 H:30737 H:48472 H:29646 H:51783 H:51029 H:43009 H:73752 H:35316 H:51089 H:51082 H:41294 H:37085 H:73785 H:41295 H:45090 H:36264 H:88089 H:52882 H:47177 H:46346 H:37874 H:49358 H:87107 H:35710 H:87537 H:47130 H:44342 H:49843 H:58632 H:38825 H:41267 H:86007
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
    status "$i/$total|$B|กำลังแปล ขาด $m/$t"
    NR_STATUS="$i/$total|$B" bash codex-batch.sh 1 "$n" "$W" "$B" 100
    read -r m t n <<< "$(missing_count "$B")"
  done
  if [ "$m" -eq 0 ]; then echo "$B" >> logs/fanfic-queue.done; log "✓ เรื่อง $B ครบ $t บท"; else log "✗ เรื่อง $B ยังขาด $m บท ข้ามไปก่อน"; fi
done
status "ALL|done|ครบทุกเรื่องในคิว (ดู logs/fanfic-queue.log)"
log "จบคิว"
