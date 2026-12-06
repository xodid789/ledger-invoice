import { forwardRef } from 'react'
import { formatDate, won } from '../lib/format'
import { sideUnitPrice, splitPayment } from '../lib/payment'
import type { BillGirl, Expense, OrderItem, SideItem } from '../types'

interface Props {
  venueName: string
  label: string
  customer: string
  day: string
  orders: OrderItem[]
  sides: SideItem[]
  expenses: Expense[]
  loan: number
  md?: number
  rt: number
  girls: BillGirl[]
  total: number
  cardRatio: number
}

const LuxBill = forwardRef<HTMLDivElement, Props>(function LuxBill(
  { venueName, label, customer, day, orders, sides, expenses, loan, md = 0, rt, girls, total, cardRatio },
  ref,
) {
  const isSiyoung = (customer || '').includes('시영')
  const svName = isSiyoung ? '시영 ' : ''
  const split = splitPayment(total, cardRatio, customer)
  const sideUnit = sideUnitPrice(customer)
  const sideNormalQty = sides.filter((s) => !s.service).reduce((a, s) => a + s.qty, 0)
  const sideServiceQty = sides.filter((s) => s.service).reduce((a, s) => a + s.qty, 0)

  // TC: 이름+멤버 기준으로 합침 (멤버 다르면 동명도 분리)
  const tcMap = new Map<string, { name: string; color: string; amount: number }>()
  girls.forEach((g) => {
    const key = `${g.name}|${g.memberId ?? ''}`
    const e = tcMap.get(key)
    if (e) e.amount += g.amount
    else tcMap.set(key, { name: g.name, color: g.color, amount: g.amount })
  })
  const tcGirls = [...tcMap.values()].sort((a, b) => b.amount - a.amount)
  const tcTotal = girls.reduce((s, g) => s + g.amount, 0)

  const expenseNormalTotal = expenses
    .filter((e) => (e.kind || 'normal') === 'normal')
    .reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const serviceExpenses = expenses.filter((e) => e.kind === 'service')

  return (
    <div className="lux-wrap">
      <div className="lux-bill" ref={ref}>
        <div className="lux-frame">
          <div className="lux-head">
            {venueName && <div className="lux-venue">{venueName}</div>}
            <div className="lux-title">BILL</div>
            <div className="lux-meta">
              <span className="lux-room">{label}</span>
              {customer && <span className="lux-cust">{customer}</span>}
              <span className="lux-date">{formatDate(day)}</span>
            </div>
          </div>

          <div className="lux-rule" />

          <div className="lux-lines">
            {orders.length === 0 &&
              tcGirls.length === 0 &&
              expenses.length === 0 &&
              sides.length === 0 && <div className="lux-empty">주문 내역이 없습니다</div>}
            {orders.map((o) => {
              const svc = Math.min(o.service || 0, o.qty)
              return (
                <div className="lux-line" key={o.id}>
                  <span className="lux-item">
                    {o.name}
                    <span className="lux-qty">
                      ×{o.qty}
                      {svc > 0 && <em>({svName}S.V {svc}병)</em>}
                    </span>
                  </span>
                  <span className="lux-lead" />
                  <span className="lux-amt">{won(o.price * (o.qty - svc))}</span>
                </div>
              )
            })}
            {/* 순서: 주대 → MD → RT → 지출 → 안주 → 차용 */}
            {md > 0 && (
              <div className="lux-line">
                <span className="lux-item">MD{md > 1 ? ` ×${md}` : ''}</span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(md * 100000)}</span>
              </div>
            )}
            {rt > 0 && (
              <div className="lux-line">
                <span className="lux-item">RT</span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(rt)}</span>
              </div>
            )}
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
                    <em>({svName}S.V)</em>
                  </span>
                </span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(ex.amount)}</span>
              </div>
            ))}
            {sideNormalQty > 0 && (
              <div className="lux-line">
                <span className="lux-item">
                  안주
                  <span className="lux-qty">×{sideNormalQty}</span>
                </span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(sideNormalQty * sideUnit)}</span>
              </div>
            )}
            {sideServiceQty > 0 && (
              <div className="lux-line lux-sv">
                <span className="lux-item">
                  안주
                  <span className="lux-qty">×{sideServiceQty}</span>
                </span>
                <span className="lux-lead" />
                <span className="lux-amt">S.V</span>
              </div>
            )}
            {loan > 0 && (
              <div className="lux-line">
                <span className="lux-item">차용</span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(loan)}</span>
              </div>
            )}
          </div>

          {tcGirls.length > 0 && (
            <>
              <div className="lux-rule" />
              <div className="lux-line lux-tc-head">
                <span className="lux-item">T&nbsp;·&nbsp;C</span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(tcTotal)}</span>
              </div>
              <div className="lux-girls">
                {tcGirls.map((g, i) => (
                  <div className="lux-girl" key={`${g.name}|${i}`}>
                    <div className="lux-girl-amt">{won(g.amount)}</div>
                    <div className="lux-girl-name">
                      {g.color && (
                        <span
                          className="dot"
                          style={{ background: g.color, marginRight: 4, verticalAlign: 'middle' }}
                        />
                      )}
                      {g.name}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="lux-rule lux-rule--bold" />

          <div className="lux-total">
            <span className="lux-total-label">합계</span>
            <span className="lux-total-amt">₩ {won(total)}</span>
          </div>

          {cardRatio > 0 && (
            <div className="lux-split">
              {split.cashAmount > 0 && (
                <div className="lux-split-row">
                  <span className="lux-split-label">₩</span>
                  <span className="lux-lead" />
                  <span className="lux-amt">{won(split.cashAmount)}</span>
                </div>
              )}
              <div className="lux-split-row lux-split-row--card">
                <span className="lux-split-label">카</span>
                <span className="lux-lead" />
                <span className="lux-amt">{won(split.cardAmount)}</span>
              </div>
            </div>
          )}

          <div className="lux-thanks">THANK YOU</div>
        </div>
      </div>
    </div>
  )
})

export default LuxBill
