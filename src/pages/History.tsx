import { useRef, useState } from 'react'
import { useStore } from '../store'
import { todayStr, won } from '../lib/format'
import { saveNodeAsImage } from '../lib/saveImage'
import LuxBill from '../components/LuxBill'

function hm(ms: number) {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function History() {
  const { bills, settings, deleteBill } = useStore()
  const [openId, setOpenId] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const today = todayStr()
  const todays = bills.filter((b) => b.day === today).sort((a, b) => b.closedAt - a.closedAt)
  const total = todays.reduce((s, b) => s + b.total, 0)
  const open = bills.find((b) => b.id === openId) || null

  return (
    <div>
      <div className="page-head">
        <h1>계산 내역</h1>
      </div>
      <div className="summary-card">
        <div className="summary-card__label">오늘 계산 {todays.length}건 · 합계</div>
        <div className="summary-card__big">{won(total)}원</div>
      </div>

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
              onClick={() => setOpenId(b.id)}
              style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
            >
              <div>
                <div className="sname">
                  {b.label}
                  {b.customer && <span className="muted"> · {b.customer}</span>}
                </div>
                <div className="stime">{hm(b.closedAt)}</div>
              </div>
              <div className="sr">{won(b.total)}원</div>
            </button>
          ))}
        </div>
      )}

      {open && (
        <div
          className="overlay"
          style={{ alignItems: 'center', padding: 16 }}
          onClick={() => setOpenId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 420, width: '100%', maxHeight: '92vh', overflow: 'auto' }}
          >
            <div className="page-head no-print" style={{ padding: '2px 4px 8px' }}>
              <button className="btn btn-secondary" onClick={() => setOpenId(null)}>
                닫기
              </button>
              <div className="spacer" />
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (confirm('이 계산서를 삭제할까요?')) {
                    deleteBill(open.id)
                    setOpenId(null)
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
            <LuxBill
              ref={ref}
              venueName={settings.venueName}
              label={open.label}
              customer={open.customer}
              day={open.day}
              orders={open.orders}
              sides={open.sides ?? []}
              expenses={open.expenses}
              rt={open.rt}
              girls={open.girls}
              total={open.total}
              cardRatio={open.cardRatio || 0}
            />
          </div>
        </div>
      )}
    </div>
  )
}
