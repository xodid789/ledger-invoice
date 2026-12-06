// 카톡 양식 파서
// 방 줄:   "402 동건 2명 골12 3병"  (여러 술 가능: "... 골12 2병 골17 1병")
// 아가씨 줄: "소라 09 40 연"  (이름 시작시 분 [연=연장])  /  "영지 10 10"
//
// 방 줄은 '명' 또는 '병' 토큰이 있어야 방으로 인정 (예: "501 지수체크"는 무시).

export interface ParsedDrink {
  abbr: string
  qty: number
}
export interface ParsedGirl {
  name: string
  h: number
  m: number
  extended: boolean
  amountMan?: number // 끝난 금액(만원) — "연" 대신 숫자가 오면
}
export interface ParsedRoom {
  room: string
  customer: string
  headcount: number
  drinks: ParsedDrink[]
  girls: ParsedGirl[]
}

const roomHead = /^(\d{2,3})\b/
const qtyTok = /^(\d+)병$/
const hcTok = /^(\d+)명$/

export function parseReport(text: string): ParsedRoom[] {
  const rooms: ParsedRoom[] = []
  let cur: ParsedRoom | null = null

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue

    const rh = roomHead.exec(line)
    if (rh) {
      const toks = line.split(/\s+/)
      const hasHc = toks.some((t) => hcTok.test(t))
      const hasBottle = toks.some((t) => qtyTok.test(t))
      if (!hasHc && !hasBottle) continue // 방 줄 아님 (메모 등)

      const room = rh[1]
      const hcIdx = toks.findIndex((t) => hcTok.test(t))
      const headcount = hcIdx >= 0 ? Number(hcTok.exec(toks[hcIdx])![1]) : 0

      // 손님 이름 = 방번호 다음 ~ (명 토큰 전) 또는 (첫 병 토큰의 약칭 전)
      let nameEnd = hcIdx
      if (nameEnd < 0) {
        const firstQty = toks.findIndex((t) => qtyTok.test(t))
        nameEnd = firstQty > 0 ? firstQty - 1 : toks.length
      }
      const customer = toks.slice(1, Math.max(1, nameEnd)).join(' ')

      // 술: "약칭 N병" 쌍 모으기. "골 12 3병"처럼 약칭이 띄어진 경우 합침.
      const drinks: ParsedDrink[] = []
      for (let i = 1; i < toks.length; i++) {
        const q = qtyTok.exec(toks[i])
        if (!q) continue
        const prev = toks[i - 1]
        if (!prev || hcTok.test(prev)) continue
        let abbr = prev
        if (/^\d+$/.test(prev)) {
          const prev2 = toks[i - 2]
          if (prev2 && !hcTok.test(prev2) && !/^\d+$/.test(prev2)) abbr = prev2 + prev
          else continue // 숫자만 → 약칭 불명
        }
        drinks.push({ abbr, qty: Number(q[1]) })
      }

      cur = { room, customer, headcount, drinks, girls: [] }
      rooms.push(cur)
      continue
    }

    // 아가씨 줄
    if (cur) {
      const toks = line.split(/\s+/)
      const name = toks[0]
      const nums = toks.slice(1).filter((t) => /^\d{1,3}$/.test(t)).map(Number)
      const extended = /연/.test(line)
      if (!name) continue
      // 숫자 3개 이상: 시 분 금액(만) / 2개: 시 분 / 1개: 시
      if (nums.length >= 3)
        cur.girls.push({ name, h: nums[0], m: nums[1], extended, amountMan: nums[2] })
      else if (nums.length === 2) cur.girls.push({ name, h: nums[0], m: nums[1], extended })
      else if (nums.length === 1) cur.girls.push({ name, h: nums[0], m: 0, extended })
      // 숫자 없으면 무시
    }
  }

  return rooms
}

// 지출 양식 파서
// "502 동건-6 꿀녹 숙취 담배 카프리 커피"
//  → 방 502 / 손님 동건 / 금액 6(만원) / 품목메모 "꿀녹 숙취 담배 카프리 커피"
// 붙어있어도 인식: "503다영-2새콤 체인지", "504 시영 -4덤배 커피", "403 -1담배 v"
export interface ParsedExpense {
  room: string
  customer: string
  amount: number // 숫자 그대로(만원 단위로 해석)
  memo: string
}

const expRe = /^(\d{2,3})\s*(.*?)\s*-\s*(\d+)(.*)$/

export function parseExpenseReport(text: string): ParsedExpense[] {
  const out: ParsedExpense[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const m = expRe.exec(line)
    if (!m) continue
    out.push({
      room: m[1],
      customer: m[2].trim(),
      amount: Number(m[3]),
      memo: m[4].trim(),
    })
  }
  return out
}

// 시:분 → 가장 최근 과거 시각(ms). 9/10처럼 오전/오후 헷갈리는 걸
// "지금보다 과거 중 가장 가까운 시각"으로 추정 (밤 영업 대응).
export function toRecentPast(h: number, m: number, now = Date.now()): number {
  const mk = (hour: number, dayOffset: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() + dayOffset)
    d.setHours(((hour % 24) + 24) % 24, m, 0, 0)
    return d.getTime()
  }
  const cands = [mk(h, 0), mk(h + 12, 0), mk(h, -1), mk(h + 12, -1)]
  const past = cands.filter((t) => t <= now + 60000).sort((a, b) => now - a - (now - b))
  return past.length ? past[0] : mk(h, 0)
}
