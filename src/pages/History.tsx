import { useRef, useState } from 'react'
import { useStore } from '../store'
import { businessDayStr, won } from '../lib/format'
import { saveNodeAsImage } from '../lib/saveImage'
import LuxBill from '../components/LuxBill'
import type { BillRecord } from '../types'

function hm(ms: number) {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// 안주 합계: 저장된 side가 있으면 그걸, 없으면 나머지로 역산
function sideOf(b: BillRecord) {
  if (b.side != null) return b.side
  const rest = b.drink + b.expense + b.tc + b.rt + (b.loan || 0) + (b.md || 0) * 100000
  return Math.max(0, b.total - rest)
}

interface EditForm {
  customer: string
  cardRatio: number
  drink: number
  side: number
  expense: number
  tc: number
  rt: number
  loanMan: number
  md: number
}

export default function History() {
  const { bills, settings, deleteBill, updateBill } = useStore()
  const [openId, setOpenId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<EditForm | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const today = businessDayStr()
  const todays = bills.filter((b) => b.day === today).sort((a, b) => b.closedAt - a.closedAt)
  const total = todays.reduce((s, b) => s + b.total, 0)
  const allocSum = todays.reduce((s, b) => s + (b.alloc || 0), 0)
  const byCust = new Map<string, number>()
  todays.forEach((b) => {
    const c = b.customer || '(이름없음)'
    byCust.set(c, (byCust.get(c) || 0) + (b.alloc || 0))
  })
  const custRows = [...byCust.entries()].sort((a, b) => b[1] - a[1])
  const open = bills.find((b) => b.id === openId) || null

  const startEdit = (b: BillRecord) => {
    setForm({
      customer: b.customer,
      cardRatio: b.cardRatio || 0,
      drink: b.drink || 0,
      side: sideOf(b),
      expense: b.expense || 0,
      tc: b.tc || 0,
      rt: b.rt || 0,
      loanMan: (b.loan || 0) / 10000,
      md: b.md || 0,
    })
    setEditId(b.id)
  }
  const editTotal = form
    ? form.drink + form.side + form.expense + form.tc + form.rt + form.loanMan * 10000 + form.md * 100000
    : 0
  const saveEdit = () => {
    if (!open || !form) return
    const updated: BillRecord = {
      ...open,
      customer: form.customer,
      cardRatio: form.cardRatio,
      drink: form.drink,
      side: form.side,
      expense: form.expense,
      tc: form.tc,
      rt: form.rt,
      loan: Math.round(form.loanMan * 10000),
      md: form.md,
      total: editTotal,
    }
    updateBill(updated)
    setEditId(null)
    setForm(null)
  }

  const num = (k: keyof EditForm, label: string, unit = '원') => (
    <div className="pay-row">
      <span className="lbl">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        value={(form as EditForm)[k] as number}
        onChange={(e) => setForm((f) => (f ? { ...f, [k]: Number(e.target.value) || 0 } : f))}
      />
      <span className="unit">{unit}</span>
    </div>
  )

  return (
    <div>
      <div className="page-head">
        <h1>계산 내역</h1>
      </div>
      <div className="summary-card">
        <div className="summary-card__label">오늘 계산 {todays.length}건 · 합계</div>
        <div className="summary-card__big">{won(total)}원</div>
        <div className="summary-card__label" style={{ marginTop: 6 }}>
          할당값 합계 {won(allocSum)}원
        </div>
      </div>

      {custRows.length > 0 && (
        <>
          <h2 className="section-title">사장별 할당값</h2>
          <div className="name-list">
            {custRows.map(([c, a]) => (
              <div className="name-row" key={c}>
                <span className="name-row__name">{c}</span>
                <span className="name-row__amt">{won(a)}원</span>
              </div>
            ))}
          </div>
          <h2 className="section-title">계산서</h2>
        </>
      )}

      {todays.length === 0 ? (
        <p className="muted">
          아직 저장된 계산서가 없어요. 방에서 ‘계산 완료’를 누르면 여기 쌓여요.
        </p>
      ) : (
        <div className="slist">
          {todays.map((b) => (
            <button
              className="srow"
              key={b.id}
              onClick={() => {
                setOpenId(b.id)
                setEditId(null)
              }}
              style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
            >
              <div>
                <div className="sname">
                  {b.label}
                  {b.customer && <span className="muted"> · {b.customer}</span>}
                </div>
                <div className="stime">{hm(b.closedAt)}</div>
              </div>
              <div className="sr">
                {won(b.total)}원<div className="scnt">할당 {won(b.alloc || 0)}원</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {open && (
        <div
          className="overlay"
          style={{ alignItems: 'center', padding: 16 }}
          onClick={() => {
            setOpenId(null)
            setEditId(null)
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 420, width: '100%', maxHeight: '92vh', overflow: 'auto' }}
          >
            <div className="page-head no-print" style={{ padding: '2px 4px 8px' }}>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setOpenId(null)
                  setEditId(null)
                }}
              >
                닫기
              </button>
              <div className="spacer" />
              {editId === open.id ? (
                <button className="btn btn-secondary" onClick={() => { setEditId(null); setForm(null) }}>
                  편집취소
                </button>
              ) : (
                <button className="btn btn-secondary" onClick={() => startEdit(open)}>
                  편집
                </button>
              )}
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (confirm('이 계산서를 삭제할까요?')) {
                    deleteBill(open.id)
                    setOpenId(null)
                    setEditId(null)
                  }
                }}
              >
                삭제
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => saveNodeAsImage(ref.current, `계산서_${open.label}_${open.day}.png`)}
              >
                갤러리 저장
              </button>
            </div>

            {editId === open.id && form ? (
              <div className="bill-edit">
                <div className="pay-row">
                  <span className="lbl">손님</span>
                  <input
                    style={{ flex: 1, textAlign: 'left' }}
                    value={form.customer}
                    onChange={(e) => setForm((f) => (f ? { ...f, customer: e.target.value } : f))}
                  />
                </div>
                {num('drink', '주대(술)')}
                {num('side', '안주')}
                {num('expense', '지출')}
                {num('tc', 'TC(아가씨)')}
                {num('rt', 'RT')}
                {num('loanMan', '차용', '만원')}
                {num('md', 'MD', '개')}
                <div className="pay-row">
                  <span className="lbl">카드 비율</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={form.cardRatio}
                    onChange={(e) =>
                      setForm((f) =>
                        f ? { ...f, cardRatio: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : f,
                      )
                    }
                  />
                  <span className="unit">%</span>
                </div>
                <div className="pay-result__big" style={{ marginTop: 10 }}>
                  <span>합계</span>
                  <b>{won(editTotal)}원</b>
                </div>
                <div className="pay-actions">
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={saveEdit}>
                    저장
                  </button>
                </div>
                <p className="muted" style={{ fontSize: 12 }}>
                  ※ 금액·합계는 저장되지만, 계산서 이미지의 항목 줄(술/아가씨 목록)은 원본 그대로예요.
                </p>
              </div>
            ) : (
              <LuxBill
                ref={ref}
                venueName={settings.venueName}
                label={open.label}
                customer={open.customer}
                day={open.day}
                orders={open.orders}
                sides={open.sides ?? []}
                expenses={open.expenses}
                loan={open.loan || 0}
                md={open.md || 0}
                rt={open.rt}
                girls={open.girls}
                total={open.total}
                cardRatio={open.cardRatio || 0}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
