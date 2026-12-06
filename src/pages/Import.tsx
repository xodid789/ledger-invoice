import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { parseReport, toRecentPast } from '../lib/parseReport'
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

interface PDrink {
  abbr: string
  qty: number
  menuId: string // '' = 미지정
}
interface PGirl {
  name: string
  startAt: number
  memberId: string | null
  extended: boolean
}
interface PRoom {
  key: string
  roomLabel: string
  spaceId: string // '' = 매칭 안됨
  customer: string
  headcount: number
  drinks: PDrink[]
  girls: PGirl[]
}

export default function Import() {
  const navigate = useNavigate()
  const { spaces, menu, members, applyImport } = useStore()

  const [text, setText] = useState('')
  const [rooms, setRooms] = useState<PRoom[]>([])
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

  const analyze = () => {
    const parsedRooms = parseReport(text)
    const next: PRoom[] = parsedRooms.map((r, i) => ({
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
      })),
    }))
    setRooms(next)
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
    setRooms((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const patchDrink = (key: string, i: number, patch: Partial<PDrink>) =>
    setRooms((prev) =>
      prev.map((r) =>
        r.key === key
          ? { ...r, drinks: r.drinks.map((d, j) => (j === i ? { ...d, ...patch } : d)) }
          : r,
      ),
    )
  const patchGirl = (key: string, i: number, patch: Partial<PGirl>) =>
    setRooms((prev) =>
      prev.map((r) =>
        r.key === key
          ? { ...r, girls: r.girls.map((g, j) => (j === i ? { ...g, ...patch } : g)) }
          : r,
      ),
    )

  const readyCount = rooms.filter((r) => r.spaceId).length
  const unmatchedDrinks = rooms.reduce(
    (s, r) => s + r.drinks.filter((d) => !d.menuId).length,
    0,
  )

  const apply = () => {
    const entries: ImportEntry[] = rooms
      .filter((r) => r.spaceId)
      .map((r) => ({
        spaceId: r.spaceId,
        customer: r.customer,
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
        })),
      }))
    if (entries.length === 0) {
      alert('넣을 방이 없어요. 방 번호가 매칭됐는지 확인해주세요.')
      return
    }
    applyImport(entries)
    alert(`${entries.length}개 방에 자동입력했어요.`)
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

      <p className="muted" style={{ fontSize: 13 }}>
        카톡 글을 복사해 붙여넣거나, 캡쳐 사진을 올리면 방·손님·술·아가씨를 자동으로 채워요.
        넣기 전에 아래에서 확인·수정할 수 있어요.
      </p>

      <textarea
        className="import-ta"
        value={text}
        placeholder={'예)\n402 동건 2명 골12 3병\n소라 09 40 연\n다은 09 40 연\n\n501 다영 3명 골17 1병\n지수 10 40'}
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

      {parsed && rooms.length === 0 && (
        <p className="muted" style={{ marginTop: 16 }}>
          인식된 방이 없어요. 양식(방번호 손님 N명 술약칭 N병)을 확인해주세요.
        </p>
      )}

      {rooms.length > 0 && (
        <>
          <div className="import-summary">
            매칭된 방 <b>{readyCount}</b>/{rooms.length}개
            {unmatchedDrinks > 0 && <span className="warn"> · 미지정 술 {unmatchedDrinks}개</span>}
          </div>

          {rooms.map((r) => (
            <div className={`import-card${r.spaceId ? '' : ' is-bad'}`} key={r.key}>
              <div className="import-card__head">
                <select
                  value={r.spaceId}
                  onChange={(e) => patchRoom(r.key, { spaceId: e.target.value })}
                >
                  <option value="">⚠ 방 선택 ({r.roomLabel})</option>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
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
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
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
                      <select
                        value={g.memberId ?? ''}
                        onChange={(e) =>
                          patchGirl(r.key, i, { memberId: e.target.value || null })
                        }
                      >
                        <option value="">멤버-</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <button
                        className={`imp-ext${g.extended ? ' is-on' : ''}`}
                        onClick={() => patchGirl(r.key, i, { extended: !g.extended })}
                      >
                        연장
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          <div className="pay-actions">
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={apply}>
              {readyCount}개 방에 넣기
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            ※ 기존 방 내용에 <b>추가</b>로 들어가요(덮어쓰지 않음). 손님·인원은 값이 있으면 갱신.
          </p>
        </>
      )}
    </div>
  )
}
