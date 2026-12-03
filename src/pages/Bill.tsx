import { useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { formatDate, todayStr, won } from '../lib/format'

export default function Bill() {
  const { id } = useParams()
  const navigate = useNavigate()
  const billRef = useRef<HTMLDivElement>(null)
  const { spaces, settings, girlsIn, girlAmount, memberColor, tcTotal, roomFee, spaceTotal } =
    useStore()
  const space = spaces.find((s) => s.id === id)
  if (!space) return <p className="muted">공간을 찾을 수 없습니다.</p>

  const girls = girlsIn(space)
  // 멤버가 다르면 같은 이름이라도 따로 (이름+멤버 기준)
  const tcMap = new Map<string, { name: string; memberId: string | null; amount: number }>()
  girls.forEach((g) => {
    const key = `${g.name}|${g.memberId ?? ''}`
    const e = tcMap.get(key)
    if (e) e.amount += girlAmount(g)
    else tcMap.set(key, { name: g.name, memberId: g.memberId, amount: girlAmount(g) })
  })
  const tcGirls = [...tcMap.values()].sort((a, b) => b.amount - a.amount)
  const rt = roomFee(space)
  const expensesArr = space.expenses ?? []
  // 일반 지출은 '지출' 한 줄로 합산, 서비스는 S.V로 따로, 직결은 제외
  const expenseNormalTotal = expensesArr
    .filter((e) => (e.kind || 'normal') === 'normal')
    .reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const serviceExpenses = expensesArr.filter((e) => e.kind === 'service')

  async function saveImage() {
    const el = billRef.current
    if (!el) return
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready
      const { default: html2canvas } = await import('html2canvas')
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: '#fcfaf5',
        useCORS: true,
      })
      const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/png'))
      if (!blob) return
      const fileName = `계산서_${space!.label}_${todayStr()}.png`
      const file = new File([blob], fileName, { type: 'image/png' })
      const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
      if (nav.canShare && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: '계산서' } as ShareData)
          return
        } catch {
          /* 공유 취소 시 다운로드로 */
        }
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (e) {
      console.error('이미지 저장 실패', e)
      alert('이미지 저장에 실패했어요. 다시 시도해 주세요.')
    }
  }

  return (
    <div>
      <div className="page-head no-print">
        <button className="btn btn-secondary" onClick={() => navigate(`/room/${space.id}`)}>
          ← 돌아가기
        </button>
        <div className="spacer" />
        <button className="btn btn-secondary" onClick={saveImage}>
          갤러리 저장
        </button>
        <button className="btn btn-primary" onClick={() => window.print()}>
          인쇄
        </button>
      </div>

      <div className="lux-wrap">
        <div className="lux-bill" ref={billRef}>
          <div className="lux-frame">
            <div className="lux-head">
              {settings.venueName && <div className="lux-venue">{settings.venueName}</div>}
              <div className="lux-title">BILL</div>
              <div className="lux-meta">
                <span className="lux-room">{space.label}</span>
                {space.customer && <span className="lux-cust">{space.customer}</span>}
                <span className="lux-date">{formatDate(todayStr())}</span>
              </div>
            </div>

            <div className="lux-rule" />

            <div className="lux-lines">
              {space.orders.length === 0 && tcGirls.length === 0 && (
                <div className="lux-empty">주문 내역이 없습니다</div>
              )}
              {space.orders.map((o) => {
                const svc = Math.min(o.service || 0, o.qty)
                return (
                  <div className="lux-line" key={o.id}>
                    <span className="lux-item">
                      {o.name}
                      <span className="lux-qty">
                        ×{o.qty}
                        {svc > 0 && (
                          <em>({(space.customer || '').includes('시영') ? '시영 ' : ''}S.V {svc}병)</em>
                        )}
                      </span>
                    </span>
                    <span className="lux-lead" />
                    <span className="lux-amt">{won(o.price * (o.qty - svc))}</span>
                  </div>
                )
              })}
              {expenseNormalTotal > 0 && (
                <div className="lux-line">
                  <span className="lux-item">지출</span>
                  <span className="lux-lead" />
                  <span className="lux-amt">{won(expenseNormalTotal)}</span>
                </div>
              )}
              {serviceExpenses.map((ex) => (
                <div className="lux-line lux-sv" key={ex.id}>
                  <span className="lux-item">
                    {ex.name}
                    <span className="lux-qty">
                      <em>({(space.customer || '').includes('시영') ? '시영 ' : ''}S.V)</em>
                    </span>
                  </span>
                  <span className="lux-lead" />
                  <span className="lux-amt">{won(ex.amount)}</span>
                </div>
              ))}
              {rt > 0 && (
                <div className="lux-line">
                  <span className="lux-item">RT</span>
                  <span className="lux-lead" />
                  <span className="lux-amt">{won(rt)}</span>
                </div>
              )}
            </div>

            {tcGirls.length > 0 && (
              <>
                <div className="lux-rule" />
                <div className="lux-line lux-tc-head">
                  <span className="lux-item">T&nbsp;·&nbsp;C</span>
                  <span className="lux-lead" />
                  <span className="lux-amt">{won(tcTotal(space))}</span>
                </div>
                <div className="lux-girls">
                  {tcGirls.map((g, i) => {
                    const color = memberColor(g.memberId)
                    return (
                      <div className="lux-girl" key={`${g.name}|${g.memberId ?? ''}|${i}`}>
                        <div className="lux-girl-amt">{won(g.amount)}</div>
                        <div className="lux-girl-name">
                          {color && (
                            <span
                              className="dot"
                              style={{ background: color, marginRight: 4, verticalAlign: 'middle' }}
                            />
                          )}
                          {g.name}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            <div className="lux-rule lux-rule--bold" />

            <div className="lux-total">
              <span className="lux-total-label">합계</span>
              <span className="lux-total-amt">₩ {won(spaceTotal(space))}</span>
            </div>

            <div className="lux-thanks">THANK YOU</div>
          </div>
        </div>
      </div>
    </div>
  )
}
