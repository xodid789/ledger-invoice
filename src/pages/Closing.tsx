import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { businessDayStr, formatDate, won } from '../lib/format'
import type { PayoutRecord } from '../types'

const WAITERS = ['종범', '건호', '재봉', '민호']
const DOW = ['일', '월', '화', '수', '목', '금', '토']

const payoutId = (day: string) => `p-${day}`
const ymd = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
// 25만 / 25.3만 식 간단표시
function manLabel(n: number): string {
  if (!n || n <= 0) return ''
  const m = n / 10000
  return (Number.isInteger(m) ? m : Math.round(m * 10) / 10) + '만'
}

export default function Closing() {
  const navigate = useNavigate()
  const { settings, payouts, savePayout, deletePayout } = useStore()

  const roomCharge = settings.roomCharge || 80000
  const rtHigh = settings.rtHighCharge || 100000

  const [day, setDay] = useState(businessDayStr())
  const [workers, setWorkers] = useState<string[]>(WAITERS.slice())
  const [rooms, setRooms] = useState('')
  const [highRooms, setHighRooms] = useState('')
  const [tips, setTips] = useState<Record<string, string>>({})

  // 날짜가 바뀌거나 데이터가 로드되면 그 날 기록을 폼에 채움
  useEffect(() => {
    const ex = payouts.find((p) => p.day === day)
    if (ex) {
      setWorkers(ex.workers)
      setRooms(String(ex.rooms || ''))
      setHighRooms(String(ex.highRooms || ''))
      const t: Record<string, string> = {}
      ex.tips.forEach((x) => {
        t[x.name] = x.amount ? String(x.amount / 10000) : ''
      })
      setTips(t)
    } else {
      setWorkers(WAITERS.slice())
      setRooms('')
      setHighRooms('')
      setTips({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, payouts.length])

  const toggleWorker = (w: string) =>
    setWorkers((prev) => (prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]))

  const roomsN = Math.max(0, Math.floor(Number(rooms) || 0))
  const highN = Math.min(Math.max(0, Math.floor(Number(highRooms) || 0)), roomsN)
  const normalN = Math.max(0, roomsN - highN)
  const rtTotal = normalN * roomCharge + highN * rtHigh
  const tipTotal = workers.reduce((s, w) => s + (Number(tips[w]) || 0) * 10000, 0)
  const pool = rtTotal + tipTotal
  const N = workers.length
  const perPerson = N > 0 ? Math.round(pool / N) : 0

  const handleSave = () => {
    if (N === 0) {
      alert('근무한 웨이터를 1명 이상 선택해주세요.')
      return
    }
    const rec: PayoutRecord = {
      id: payoutId(day),
      day,
      closedAt: Date.now(),
      workers,
      rooms: roomsN,
      highRooms: highN,
      roomCharge,
      rtHighCharge: rtHigh,
      rtTotal,
      tips: workers.map((w) => ({ name: w, amount: (Number(tips[w]) || 0) * 10000 })),
      tipTotal,
      pool,
      perPerson,
    }
    savePayout(rec)
    alert(`${formatDate(day)} 마감 저장 완료 · 1인당 ${won(perPerson)}원`)
  }

  const handleDelete = () => {
    if (confirm(`${formatDate(day)} 마감 기록을 삭제할까요?`)) {
      deletePayout(payoutId(day))
    }
  }

  const saved = payouts.find((p) => p.day === day)

  // ---- 달력 ----
  const [cur, setCur] = useState(() => {
    const d = new Date(day)
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  const byDay = useMemo(() => {
    const map = new Map<string, PayoutRecord>()
    payouts.forEach((p) => map.set(p.day, p))
    return map
  }, [payouts])

  const first = new Date(cur.y, cur.m, 1)
  const startPad = first.getDay()
  const daysInMonth = new Date(cur.y, cur.m + 1, 0).getDate()
  const cells: (number | null)[] = []
  for (let i = 0; i < startPad; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  const monthTotal = useMemo(() => {
    let sum = 0
    payouts.forEach((p) => {
      const d = new Date(p.day)
      if (d.getFullYear() === cur.y && d.getMonth() === cur.m) sum += p.perPerson
    })
    return sum
  }, [payouts, cur])

  const shiftMonth = (delta: number) => {
    setCur((c) => {
      const d = new Date(c.y, c.m + delta, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  }

  return (
    <div>
      <div className="page-head no-print">
        <button className="btn btn-secondary" onClick={() => navigate('/')}>
          ← 현황판
        </button>
        <div className="spacer" />
        <h1 style={{ fontSize: 18, margin: 0 }}>마감장</h1>
      </div>

      {/* 날짜 */}
      <div className="pay-date">
        <span className="lbl">마감 날짜</span>
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <span className="muted">{formatDate(day)}</span>
      </div>

      {/* 근무자 선택 */}
      <h2 className="section-title">웨이터 근무자</h2>
      <div className="worker-chips">
        {WAITERS.map((w) => (
          <button
            key={w}
            className={`worker-chip${workers.includes(w) ? ' is-on' : ''}`}
            onClick={() => toggleWorker(w)}
          >
            {w}
          </button>
        ))}
      </div>

      {/* 룸 / RT */}
      <h2 className="section-title">룸 · RT</h2>
      <div className="pay-rows">
        <div className="pay-row">
          <span className="lbl">총 룸 수</span>
          <input
            type="number"
            inputMode="numeric"
            value={rooms}
            placeholder="0"
            onChange={(e) => setRooms(e.target.value)}
          />
          <span className="unit">개</span>
        </div>
        <div className="pay-row">
          <span className="lbl">5인 이상 방</span>
          <input
            type="number"
            inputMode="numeric"
            value={highRooms}
            placeholder="0"
            onChange={(e) => setHighRooms(e.target.value)}
          />
          <span className="unit">개</span>
        </div>
      </div>
      <p className="muted" style={{ marginTop: 6, fontSize: 12 }}>
        RT 단가(설정값): 일반 {won(roomCharge)}원 · 5인이상 {won(rtHigh)}원 →{' '}
        일반 {normalN}개 + 5인이상 {highN}개 = <b>RT합계 {won(rtTotal)}원</b>
      </p>

      {/* 각자 팁 */}
      <h2 className="section-title">각자 팁 (만원)</h2>
      <div className="tip-rows">
        {workers.length === 0 ? (
          <p className="muted">위에서 근무자를 먼저 선택하세요.</p>
        ) : (
          workers.map((w) => (
            <div className="pay-row" key={w}>
              <span className="lbl">{w}</span>
              <input
                type="number"
                inputMode="decimal"
                value={tips[w] ?? ''}
                placeholder="0"
                onChange={(e) => setTips((p) => ({ ...p, [w]: e.target.value }))}
              />
              <span className="unit">만</span>
            </div>
          ))
        )}
      </div>

      {/* 결과 */}
      <div className="pay-result">
        <div className="pay-result__line">
          <span>RT 합계</span>
          <b>{won(rtTotal)}원</b>
        </div>
        <div className="pay-result__line">
          <span>팁 합계</span>
          <b>{won(tipTotal)}원</b>
        </div>
        <div className="pay-result__line">
          <span>총 금액 (RT + 팁)</span>
          <b>{won(pool)}원</b>
        </div>
        <div className="pay-result__line">
          <span>÷ 근무 {N}명</span>
          <b></b>
        </div>
        <div className="pay-result__big">
          <span>1인당</span>
          <b>{won(perPerson)}원</b>
        </div>
      </div>

      <div className="pay-actions">
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
          {saved ? '수정 저장' : '마감 저장'}
        </button>
        {saved && (
          <button className="btn btn-danger" onClick={handleDelete}>
            삭제
          </button>
        )}
      </div>

      {/* 달력 */}
      <div className="cal-head">
        <button className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="이전 달">
          ‹
        </button>
        <div className="cal-title">
          {cur.y}년 {cur.m + 1}월
          <span className="muted"> · 1인당 합계 {won(monthTotal)}원</span>
        </div>
        <button className="icon-btn" onClick={() => shiftMonth(1)} aria-label="다음 달">
          ›
        </button>
      </div>
      <div className="cal-dow">
        {DOW.map((d) => (
          <div key={d} className="cal-dow__c">
            {d}
          </div>
        ))}
      </div>
      <div className="cal-grid">
        {cells.map((d, i) => {
          if (d === null) return <div key={i} className="cal-cell is-empty" />
          const ds = ymd(cur.y, cur.m, d)
          const rec = byDay.get(ds)
          const isToday = ds === businessDayStr()
          const isSel = ds === day
          return (
            <button
              key={i}
              className={`cal-cell${isSel ? ' is-sel' : ''}${isToday ? ' is-today' : ''}`}
              onClick={() => setDay(ds)}
            >
              <span className="cal-cell__d">{d}</span>
              {rec && <span className="cal-cell__amt">{manLabel(rec.perPerson)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
