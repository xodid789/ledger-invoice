import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { parseReport, parseExpenseReport, toRecentPast } from '../lib/parseReport'
import type { ImportEntry } from '../types'

function hm(ms: number) {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function hmToMs(s: string, fallback: number) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return fallback
  return toRecentPast(Number(m[1]), Number(m[2]))
}
const CIRCLES = '①②③④⑤⑥⑦⑧⑨'
const circleOf = (n: number) => CIRCLES[n - 1] ?? `(${n})`

type Mode = 'order' | 'expense'

interface PDrink {
  abbr: string
  qty: number
  menuId: string
}
interface PGirl {
  name: string
  startAt: number
  memberId: string | null
  extended: boolean
  amountMan?: number // 끝난 금액(만원)
}
interface PRoom {
  key: string
  roomLabel: string
  spaceId: string
  customer: string
  headcount: number
  drinks: PDrink[]
  girls: PGirl[]
}
interface PExp {
  key: string
  roomLabel: string
  spaceId: string
  customer: string
  man: number // 만원
  memo: string
  kind: 'normal' | 'direct' | 'service'
}

export default function Import() {
  const navigate = useNavigate()
  const { spaces, menu, members, applyImport } = useStore()

  const [mode, setMode] = useState<Mode>('order')
  const [text, setText] = useState('')
  const [rooms, setRooms] = useState<PRoom[]>([])
  const [exps, setExps] = useState<PExp[]>([])
  const [parsed, setParsed] = useState(false)
  const [ocrBusy, setOcrBusy] = useState(false)

  const matchSpace = (room: string) =>
    spaces.find((s) => s.label.trim() === room.trim())?.id ?? ''
  const matchMenu = (abbr: string) => {
    const a = abbr.trim()
    const byAbbr = menu.find((m) => (m.abbr || '').trim() === a)
    if (byAbbr) return byAbbr.id
    const byName = menu.find((m) => m.name.replace(/\s/g, '').includes(a.replace(/\s/g, '')))
    return byName?.id ?? ''
  }

  const switchMode = (m: Mode) => {
    setMode(m)
    setParsed(false)
    setRooms([])
    setExps([])
  }

  const analyze = () => {
    if (mode === 'order') {
      // 같은 방이 여러 번 나오면 각각 다른 팀(턴오버)으로 봄.
      // 먼저 나온 게 끝난 팀, 마지막 게 현재 팀.
      const next: PRoom[] = parseReport(text).map((r, i) => ({
        key: `${r.room}-${i}`,
        roomLabel: r.room,
        spaceId: matchSpace(r.room),
        customer: r.customer,
        headcount: r.headcount,
        drinks: r.drinks.map((d) => ({ abbr: d.abbr, qty: d.qty, menuId: matchMenu(d.abbr) })),
        girls: r.girls.map((g) => ({
          name: g.name,
          startAt: toRecentPast(g.h, g.m),
          memberId: null,
          extended: g.extended,
          amountMan: g.amountMan,
        })),
      }))
      setRooms(next)
    } else {
      // 같은 방이 여러 번 나오면 금액이 가장 높은 것만 남김 (복사 중복 대비)
      const byRoom = new Map<string, { customer: string; amount: number; memo: string }>()
      parseExpenseReport(text).forEach((r) => {
        const ex = byRoom.get(r.room)
        if (!ex || r.amount > ex.amount)
          byRoom.set(r.room, { customer: r.customer, amount: r.amount, memo: r.memo })
      })
      const next: PExp[] = [...byRoom.entries()].map(([room, v], i) => ({
        key: `${room}-${i}`,
        roomLabel: room,
        spaceId: matchSpace(room),
        customer: v.customer,
        man: v.amount,
        memo: v.memo,
        kind: 'normal',
      }))
      setExps(next)
    }
    setParsed(true)
  }

  const runOcr = async (file: File) => {
    setOcrBusy(true)
    try {
      const Tesseract = (await import('tesseract.js')).default
      const { data } = await Tesseract.recognize(file, 'kor')
      const t = (data.text || '').trim()
      setText((prev) => (prev ? prev + '\n' + t : t))
    } catch (e) {
      console.error('OCR 실패', e)
      alert('사진 글자 인식에 실패했어요. 텍스트 붙여넣기를 써보세요.')
    } finally {
      setOcrBusy(false)
    }
  }

  // 편집 헬퍼
  const patchRoom = (key: string, patch: Partial<PRoom>) =>
    setRooms((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const patchDrink = (key: string, i: number, patch: Partial<PDrink>) =>
    setRooms((p) =>
      p.map((r) =>
        r.key === key ? { ...r, drinks: r.drinks.map((d, j) => (j === i ? { ...d, ...patch } : d)) } : r,
      ),
    )
  const patchGirl = (key: string, i: number, patch: Partial<PGirl>) =>
    setRooms((p) =>
      p.map((r) =>
        r.key === key ? { ...r, girls: r.girls.map((g, j) => (j === i ? { ...g, ...patch } : g)) } : r,
      ),
    )
  const patchExp = (key: string, patch: Partial<PExp>) =>
    setExps((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const readyRooms = rooms.filter((r) => r.spaceId).length
  const readyExps = exps.filter((r) => r.spaceId).length
  const unmatchedDrinks = rooms.reduce((s, r) => s + r.drinks.filter((d) => !d.menuId).length, 0)

  // 같은 방(roomLabel)이 여러 번이면: 마지막이 '현재', 그 앞은 '끝난 팀'
  const lastIdxByRoom: Record<string, number> = {}
  rooms.forEach((r, i) => {
    lastIdxByRoom[r.roomLabel] = i
  })
  const isEnded = (i: number) => rooms[i] && lastIdxByRoom[rooms[i].roomLabel] !== i
  const isRepeat = (label: string) => rooms.filter((r) => r.roomLabel === label).length > 1
  // 각 카드가 그 방의 몇 번째 팀인지(1,2,3…)
  const seqByIndex: number[] = []
  {
    const seen: Record<string, number> = {}
    rooms.forEach((r, i) => {
      seen[r.roomLabel] = (seen[r.roomLabel] || 0) + 1
      seqByIndex[i] = seen[r.roomLabel]
    })
  }

  const buildOrderEntry = (r: PRoom, tag = ''): ImportEntry => ({
    spaceId: r.spaceId,
    customer: tag ? `${r.customer} ${tag}`.trim() : r.customer,
    headcount: r.headcount,
    orders: r.drinks
      .filter((d) => d.menuId)
      .map((d) => {
        const m = menu.find((x) => x.id === d.menuId)!
        return { menuId: m.id, name: m.name, price: m.price, qty: d.qty }
      }),
    girls: r.girls.map((g) => ({
      name: g.name,
      memberId: g.memberId,
      startAt: g.startAt,
      extended: g.extended,
      amountOverride: g.amountMan != null ? g.amountMan * 10000 : null,
      ended: g.amountMan != null,
    })),
  })

  // 카드 한 개만 방에 넣기 (끝난 팀 개별 처리용)
  const applyOne = (r: PRoom, i: number, ended: boolean) => {
    if (!r.spaceId) return alert('방 번호를 먼저 선택해주세요.')
    const tag = isRepeat(r.roomLabel) ? circleOf(seqByIndex[i]) : ''
    applyImport([buildOrderEntry(r, tag)])
    if (ended) {
      navigate(`/room/${r.spaceId}`) // 끝난 팀 → 그 방으로 가서 계산 완료
    } else {
      alert(`${r.roomLabel}${tag} 넣었어요.`)
    }
  }

  // 현재 팀(겹치지 않는 방 + 마지막 턴)만 한꺼번에
  const applyOrderBatch = () => {
    const entries = rooms
      .map((r, i) => ({ r, i }))
      .filter(({ r, i }) => r.spaceId && !isEnded(i))
      .map(({ r, i }) => buildOrderEntry(r, isRepeat(r.roomLabel) ? circleOf(seqByIndex[i]) : ''))
    if (entries.length === 0) return alert('넣을 방이 없어요. 방 번호 매칭을 확인해주세요.')
    applyImport(entries)
    alert(`${entries.length}개 방에 넣었어요.`)
    navigate('/')
  }

  const applyExpense = () => {
    const entries: ImportEntry[] = exps
      .filter((r) => r.spaceId && r.man > 0)
      .map((r) => ({
        spaceId: r.spaceId,
        customer: r.customer,
        expenses: [{ name: r.memo || '지출', amount: r.man * 10000, kind: r.kind }],
      }))
    if (entries.length === 0) return alert('넣을 지출이 없어요. 방 번호·금액을 확인해주세요.')
    applyImport(entries)
    alert(`${entries.length}개 방에 지출을 넣었어요.`)
    navigate('/')
  }

  return (
    <div>
      <div className="page-head no-print">
        <button className="btn btn-secondary" onClick={() => navigate('/')}>
          ← 현황판
        </button>
        <div className="spacer" />
        <h1 style={{ fontSize: 18, margin: 0 }}>자동입력</h1>
      </div>

      <div className="imp-mode">
        <button className={`imp-mode__b${mode === 'order' ? ' is-on' : ''}`} onClick={() => switchMode('order')}>
          주문 (술·아가씨)
        </button>
        <button className={`imp-mode__b${mode === 'expense' ? ' is-on' : ''}`} onClick={() => switchMode('expense')}>
          지출
        </button>
      </div>

      <p className="muted" style={{ fontSize: 13 }}>
        {mode === 'order'
          ? '카톡 주문 글을 붙여넣거나 캡쳐를 올리면 방·손님·술·아가씨를 채워요.'
          : '지출 글을 붙여넣거나 캡쳐를 올리면 방·손님·지출금액을 채워요. (금액은 만원 단위)'}
      </p>

      <textarea
        className="import-ta"
        value={text}
        placeholder={
          mode === 'order'
            ? '예)\n402 동건 2명 골12 3병\n소라 09 40 연\n\n501 다영 3명 골17 1병\n지수 10 40'
            : '예)\n502 동건-6 꿀녹 숙취 담배 카프리 커피\n401 시영-2 꿀녹 아몬드\n503다영-2새콤 체인지'
        }
        onChange={(e) => setText(e.target.value)}
        rows={8}
      />

      <div className="import-btns">
        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
          {ocrBusy ? '사진 읽는 중…' : '📷 사진에서 읽기'}
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={ocrBusy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) runOcr(f)
              e.target.value = ''
            }}
          />
        </label>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={analyze} disabled={!text.trim()}>
          분석
        </button>
      </div>

      {/* === 주문 미리보기 === */}
      {mode === 'order' && parsed && rooms.length === 0 && (
        <p className="muted" style={{ marginTop: 16 }}>인식된 방이 없어요. 양식을 확인해주세요.</p>
      )}
      {mode === 'order' && rooms.length > 0 && (
        <>
          <div className="import-summary">
            매칭된 방 <b>{readyRooms}</b>/{rooms.length}개
            {unmatchedDrinks > 0 && <span className="warn"> · 미지정 술 {unmatchedDrinks}개</span>}
          </div>
          {rooms.map((r, ri) => {
            const ended = isEnded(ri)
            const repeat = isRepeat(r.roomLabel)
            return (
            <div className={`import-card${r.spaceId ? '' : ' is-bad'}${ended ? ' is-ended' : ''}`} key={r.key}>
              {repeat && (
                <div className={`imp-badge${ended ? ' is-ended' : ' is-current'}`}>
                  {r.roomLabel}
                  {circleOf(seqByIndex[ri])}{' '}
                  {ended ? '끝난 팀 — 넣고 방에서 계산완료 하세요' : '현재 팀'}
                </div>
              )}
              <div className="import-card__head">
                <select value={r.spaceId} onChange={(e) => patchRoom(r.key, { spaceId: e.target.value })}>
                  <option value="">⚠ 방 선택 ({r.roomLabel})</option>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
                <input
                  className="imp-cust"
                  value={r.customer}
                  placeholder="손님"
                  onChange={(e) => patchRoom(r.key, { customer: e.target.value })}
                />
                <span className="imp-hc">
                  <input
                    type="number"
                    value={r.headcount || 0}
                    onChange={(e) => patchRoom(r.key, { headcount: Number(e.target.value) || 0 })}
                  />
                  명
                </span>
              </div>
              {r.drinks.length > 0 && (
                <div className="import-sub">
                  {r.drinks.map((d, i) => (
                    <div className="imp-line" key={i}>
                      <select
                        className={d.menuId ? '' : 'is-bad'}
                        value={d.menuId}
                        onChange={(e) => patchDrink(r.key, i, { menuId: e.target.value })}
                      >
                        <option value="">⚠ 술 선택 ({d.abbr})</option>
                        {menu.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <span className="imp-qty">×{d.qty}병</span>
                    </div>
                  ))}
                </div>
              )}
              {r.girls.length > 0 && (
                <div className="import-sub">
                  {r.girls.map((g, i) => (
                    <div className="imp-line" key={i}>
                      <span className="imp-girl-name">{g.name}</span>
                      <input
                        className="imp-time"
                        value={hm(g.startAt)}
                        onChange={(e) => patchGirl(r.key, i, { startAt: hmToMs(e.target.value, g.startAt) })}
                      />
                      <select value={g.memberId ?? ''} onChange={(e) => patchGirl(r.key, i, { memberId: e.target.value || null })}>
                        <option value="">멤버-</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <button className={`imp-ext${g.extended ? ' is-on' : ''}`} onClick={() => patchGirl(r.key, i, { extended: !g.extended })}>
                        연장
                      </button>
                      <span className="imp-hc">
                        <input
                          className="imp-time"
                          style={{ width: 52 }}
                          value={g.amountMan ?? ''}
                          placeholder="금액"
                          onChange={(e) =>
                            patchGirl(r.key, i, {
                              amountMan: e.target.value === '' ? undefined : Number(e.target.value) || 0,
                            })
                          }
                        />
                        만
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {ended && (
                <div className="pay-actions" style={{ margin: '10px 0 0' }}>
                  <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => applyOne(r, ri, true)}>
                    끝난 팀{circleOf(seqByIndex[ri])} 이 방에 넣기 →
                  </button>
                </div>
              )}
            </div>
            )
          })}
          <div className="pay-actions">
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={applyOrderBatch}>
              현재 팀 {rooms.filter((r, i) => r.spaceId && !isEnded(i)).length}개 방에 넣기
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            ※ 방 내용을 입력값으로 <b>교체</b>해요(중복 안 생김). 같은 방이 두 번이면
            <b> 먼저 게 끝난 팀</b> — 위 버튼으로 넣고 그 방에서 <b>계산 완료</b>한 뒤, 현재 팀을 넣으세요.
          </p>
        </>
      )}

      {/* === 지출 미리보기 === */}
      {mode === 'expense' && parsed && exps.length === 0 && (
        <p className="muted" style={{ marginTop: 16 }}>인식된 지출이 없어요. 양식(방 손님-금액 품목)을 확인해주세요.</p>
      )}
      {mode === 'expense' && exps.length > 0 && (
        <>
          <div className="import-summary">매칭된 방 <b>{readyExps}</b>/{exps.length}개</div>
          {exps.map((r) => (
            <div className={`import-card${r.spaceId ? '' : ' is-bad'}`} key={r.key}>
              <div className="import-card__head">
                <select value={r.spaceId} onChange={(e) => patchExp(r.key, { spaceId: e.target.value })}>
                  <option value="">⚠ 방 선택 ({r.roomLabel})</option>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
                <input
                  className="imp-cust"
                  value={r.customer}
                  placeholder="손님"
                  onChange={(e) => patchExp(r.key, { customer: e.target.value })}
                />
                <span className="imp-hc">
                  <input
                    type="number"
                    value={r.man || 0}
                    onChange={(e) => patchExp(r.key, { man: Number(e.target.value) || 0 })}
                  />
                  만
                </span>
              </div>
              <div className="import-sub">
                <div className="imp-line">
                  <input
                    className="imp-cust"
                    style={{ flex: 1 }}
                    value={r.memo}
                    placeholder="품목 메모"
                    onChange={(e) => patchExp(r.key, { memo: e.target.value })}
                  />
                  <select value={r.kind} onChange={(e) => patchExp(r.key, { kind: e.target.value as PExp['kind'] })}>
                    <option value="normal">일반</option>
                    <option value="direct">직결</option>
                    <option value="service">서비스</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
          <div className="pay-actions">
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={applyExpense}>
              {readyExps}개 방에 지출 넣기
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            ※ 금액은 만원 단위. 이 방의 지출을 입력값으로 <b>교체</b>해요(중복 방지).
          </p>
        </>
      )}
    </div>
  )
}
