import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { won } from '../lib/format'
import { cardRate, splitPayment } from '../lib/payment'
import type { Girl } from '../types'

function hm(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function hmToToday(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return null
  const d = new Date()
  d.setHours(Number(m[1]), Number(m[2]), 0, 0)
  return d.getTime()
}

export default function Room() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    now,
    spaces,
    menu,
    members,
    settings,
    bottleCount,
    serviceCount,
    freeAllowed,
    drinkTotal,
    sidesIn,
    sideUnit,
    sideTotal,
    expenseTotal,
    tcTotal,
    allocTotal,
    roomFee,
    spaceTotal,
    girlsIn,
    girlAmount,
    girlElapsed,
    memberColor,
    setCustomer,
    setHeadcount,
    setCardRatio,
    setLoan,
    setMd,
    addOrder,
    addCustomOrder,
    changeQty,
    toggleService,
    applyAutoService,
    setItemService,
    saveBill,
    addGirl,
    updateGirl,
    removeGirl,
    addSide,
    changeSideQty,
    toggleSideService,
    removeSide,
    addExpense,
    removeExpense,
    clearSpace,
  } = useStore()

  const SIDE_TYPES = ['돈까스', '치킨너겟', '스팸계란', '후라이', '마른안주', '기타']

  const defaultMemberId = members.find((m) => m.name === '회사')?.id ?? members[0]?.id ?? ''
  const [gName, setGName] = useState('')
  const [gMember, setGMember] = useState('')
  const [gStart, setGStart] = useState(hm(Date.now()))
  const [cName, setCName] = useState('')
  const [cPrice, setCPrice] = useState('')
  const [eName, setEName] = useState('')
  const [eMan, setEMan] = useState('')
  const [eDirect, setEDirect] = useState(false)
  const [eService, setEService] = useState(false)

  // 손님(사장) 이름: 입력 중엔 로컬 값만 쓰고(한글 조합 깨짐·글자 꼬임 방지),
  // 포커스 벗어날 때만 저장. 실시간 반영이 입력 중 덮어쓰지 않도록 함.
  const [custDraft, setCustDraft] = useState('')
  const custFocused = useRef(false)
  const space = spaces.find((s) => s.id === id)
  useEffect(() => {
    if (space && !custFocused.current) setCustDraft(space.customer)
  }, [space?.customer])
  if (!space) return <p className="muted">공간을 찾을 수 없습니다.</p>
  const commitCustomer = () => {
    custFocused.current = false
    if (custDraft !== space.customer) setCustomer(space.id, custDraft)
  }
  const girls = girlsIn(space)

  function handleClose() {
    if (confirm(`${space!.label} 계산 완료하고 내역에 저장할까요?`)) {
      saveBill(space!)
      navigate('/')
    }
  }

  function handleAddGirl() {
    const name = gName.trim()
    if (!name) return
    const startAt = hmToToday(gStart) ?? Date.now()
    addGirl(space!.id, { name, memberId: (gMember || defaultMemberId) || null, startAt })
    setGName('')
    setGStart(hm(Date.now()))
  }

  function handleAddCustom() {
    const name = cName.trim()
    const price = Number(cPrice)
    if (!name || !(price >= 0)) return
    addCustomOrder(space!.id, name, price)
    setCName('')
    setCPrice('')
  }

  function handleAddExpense() {
    const name = eName.trim()
    const man = Number(eMan)
    if (!name || !(man > 0)) return
    const kind = eService ? 'service' : eDirect ? 'direct' : 'normal'
    addExpense(space!.id, name, man * 10000, kind)
    setEName('')
    setEMan('')
    setEDirect(false)
    setEService(false)
  }

  function editStart(g: Girl) {
    const v = prompt('시작 시간 (HH:MM)', hm(g.startAt))
    if (v == null) return
    const t = hmToToday(v)
    if (t != null) updateGirl(space!.id, g.id, { startAt: t })
  }
  function editAmount(g: Girl) {
    const v = prompt('금액(원) — 비우면 자동 계산', String(girlAmount(g)))
    if (v == null) return
    const t = v.trim()
    updateGirl(space!.id, g.id, { amountOverride: t === '' ? null : Number(t) || 0 })
  }
  function toggleEnd(g: Girl) {
    updateGirl(space!.id, g.id, { endAt: g.endAt == null ? Date.now() : null })
  }
  function editEnd(g: Girl) {
    const v = prompt('끝나는 시간 (HH:MM)', hm(g.endAt ?? Date.now()))
    if (v == null) return
    const t = hmToToday(v)
    if (t != null) updateGirl(space!.id, g.id, { endAt: t })
  }

  return (
    <div>
      <div className="page-head no-print">
        <button className="btn btn-secondary" onClick={() => navigate('/')}>
          ← 현황판
        </button>
        <h1>{space.label}</h1>
        <div className="spacer" />
        <button
          className="btn btn-secondary"
          onClick={() => {
            if (confirm(`${space.label} 방을 비울까요? (저장 없이 전부 삭제)`)) clearSpace(space.id)
          }}
        >
          방 비우기
        </button>
        <button className="btn btn-danger" onClick={handleClose}>
          계산 완료
        </button>
      </div>

      <label className="field">
        <span>누구 손님</span>
        <input
          type="text"
          value={custDraft}
          placeholder="예: 김사장"
          onFocus={() => {
            custFocused.current = true
          }}
          onChange={(e) => setCustDraft(e.target.value)}
          onBlur={commitCustomer}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
        />
      </label>

      <label className="field">
        <span>인원수 (RT 기준)</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          value={space.headcount || 0}
          onChange={(e) => setHeadcount(space.id, Number(e.target.value) || 0)}
        />
      </label>

      <label className="field">
        <span>MD (1개당 10만원)</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          value={space.md || 0}
          onChange={(e) => setMd(space.id, Number(e.target.value) || 0)}
        />
      </label>

      <h2 className="section-title">메뉴 (누르면 주문 추가)</h2>
      <div className="menu-grid">
        {menu.map((m) => (
          <button key={m.id} className="menu-btn" onClick={() => addOrder(space.id, m)}>
            <b>{m.name}</b>
            <span>{won(m.price)}원</span>
          </button>
        ))}
      </div>

      <div className="girl-add" style={{ marginTop: 8 }}>
        <input
          type="text"
          placeholder="술 이름 직접 입력"
          value={cName}
          onChange={(e) => setCName(e.target.value)}
        />
        <input
          type="number"
          inputMode="numeric"
          placeholder="가격"
          value={cPrice}
          style={{ maxWidth: 110 }}
          onChange={(e) => setCPrice(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAddCustom()
          }}
        />
        <button className="btn btn-primary" onClick={handleAddCustom}>
          + 추가
        </button>
      </div>

      <h2 className="section-title">주문 내역</h2>
      <label className="svc-check">
        <input
          type="checkbox"
          checked={!!space.service3plus1}
          onChange={(e) => toggleService(space.id, e.target.checked)}
        />
        3+1 서비스 (4병마다 1병 무료)
      </label>
      {space.service3plus1 && (
        <div className="svc-info">
          <span className="muted">
            무료 가능 {freeAllowed(space)}병 · 적용 {serviceCount(space)}병
          </span>
          <button className="btn btn-sm btn-secondary" onClick={() => applyAutoService(space.id)}>
            싼 술부터 자동
          </button>
        </div>
      )}
      {space.orders.length === 0 ? (
        <p className="muted">위 메뉴를 눌러 주문을 추가하세요.</p>
      ) : (
        <div className="orders">
          {space.orders.map((o) => {
            const svc = Math.min(o.service || 0, o.qty)
            return (
              <div className="order" key={o.id}>
                <span className="order__name">
                  {o.name}
                  {svc > 0 && <span className="svc-tag">서비스 {svc}</span>}
                </span>
                <div className="qty">
                  <button onClick={() => changeQty(space.id, o.id, -1)}>−</button>
                  <span className="qty__n">{o.qty}</span>
                  <button onClick={() => changeQty(space.id, o.id, 1)}>＋</button>
                </div>
                {space.service3plus1 && (
                  <div className="qty svc-qty">
                    <button onClick={() => setItemService(space.id, o.id, svc - 1)}>−</button>
                    <span className="qty__n">무{svc}</span>
                    <button onClick={() => setItemService(space.id, o.id, svc + 1)}>＋</button>
                  </div>
                )}
                <span className="order__amt">{won(o.price * (o.qty - svc))}원</span>
              </div>
            )
          })}
        </div>
      )}

      {space.drinkLog && space.drinkLog.length > 0 && (
        <>
          <h2 className="section-title">주류 추가 시간 ({space.drinkLog.length}병)</h2>
          <div className="drink-log" style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '4px 0 8px' }}>
            {space.drinkLog.map((e, i) => (
              <div
                key={e.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  padding: '10px 14px',
                }}
              >
                <span
                  style={{
                    flex: '0 0 auto',
                    minWidth: 24,
                    height: 24,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--muted)',
                    background: 'var(--bg)',
                    borderRadius: 999,
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ flex: '0 0 auto', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: 'var(--primary)', fontSize: 15 }}>
                  {new Date(e.time).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
                </span>
                <span style={{ flex: '1 1 auto', fontWeight: 600 }}>{e.name}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">안주 (1개 {won(sideUnit(space))}원)</h2>
      <div className="menu-grid">
        {SIDE_TYPES.map((t) => (
          <button key={t} className="menu-btn" onClick={() => addSide(space.id, t)}>
            <b>{t}</b>
          </button>
        ))}
      </div>
      {sidesIn(space).length > 0 && (
        <div className="orders">
          {sidesIn(space).map((s) => (
            <div className="order" key={s.id}>
              <span className="order__name">
                {s.name}
                {s.service && <span className="svc-tag">서비스</span>}
              </span>
              <div className="qty">
                <button onClick={() => changeSideQty(space.id, s.id, -1)}>−</button>
                <span className="qty__n">{s.qty}</span>
                <button onClick={() => changeSideQty(space.id, s.id, 1)}>＋</button>
              </div>
              <label className="exp-chk">
                <input
                  type="checkbox"
                  checked={s.service}
                  onChange={() => toggleSideService(space.id, s.id)}
                />
                서비스
              </label>
              <span className="order__amt">
                {s.service ? 'S.V' : `${won(s.qty * sideUnit(space))}원`}
              </span>
              <button
                className="icon-btn"
                onClick={() => removeSide(space.id, s.id)}
                aria-label="삭제"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <h2 className="section-title">차용</h2>
      <div className="girl-add">
        <input
          type="number"
          inputMode="numeric"
          placeholder="차용 (만원)"
          value={space.loan ? space.loan / 10000 : ''}
          style={{ maxWidth: 140 }}
          onChange={(e) => setLoan(space.id, (Number(e.target.value) || 0) * 10000)}
        />
        <span className="muted" style={{ alignSelf: 'center' }}>
          만원 {space.loan ? `· ${won(space.loan)}원` : ''}
        </span>
      </div>

      <h2 className="section-title">지출 (배달·심부름 등)</h2>
      <div className="girl-add">
        <input
          type="text"
          placeholder="항목 (예: 배달)"
          value={eName}
          onChange={(e) => setEName(e.target.value)}
        />
        <input
          type="number"
          inputMode="numeric"
          placeholder="만원"
          value={eMan}
          style={{ maxWidth: 80 }}
          onChange={(e) => setEMan(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAddExpense()
          }}
        />
        <label className="exp-chk">
          <input
            type="checkbox"
            checked={eDirect}
            onChange={(e) => {
              setEDirect(e.target.checked)
              if (e.target.checked) setEService(false)
            }}
          />
          직결
        </label>
        <label className="exp-chk">
          <input
            type="checkbox"
            checked={eService}
            onChange={(e) => {
              setEService(e.target.checked)
              if (e.target.checked) setEDirect(false)
            }}
          />
          서비스
        </label>
        <button className="btn btn-primary" onClick={handleAddExpense}>
          + 추가
        </button>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>
        직결·서비스는 손님 합계에서 빠져요 (서비스는 계산서에 S.V로 표시).
      </p>
      {space.expenses && space.expenses.length > 0 && (
        <div className="orders">
          {space.expenses.map((ex) => (
            <div className="order" key={ex.id}>
              <span className="order__name">
                {ex.name}
                {ex.kind === 'direct' && (
                  <span className="svc-tag" style={{ color: '#4a4f5c', background: '#eef0f3' }}>
                    직결
                  </span>
                )}
                {ex.kind === 'service' && <span className="svc-tag">서비스</span>}
              </span>
              <span className="order__amt">{won(ex.amount)}원</span>
              <button
                className="icon-btn"
                onClick={() => removeExpense(space.id, ex.id)}
                aria-label="삭제"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <h2 className="section-title">아가씨 ({girls.length}) · TC {won(tcTotal(space))}원</h2>

      <div className="girl-add">
        <input
          type="text"
          placeholder="아가씨 이름"
          value={gName}
          onChange={(e) => setGName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAddGirl()
          }}
        />
        <select value={gMember || defaultMemberId} onChange={(e) => setGMember(e.target.value)}>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <input type="time" value={gStart} onChange={(e) => setGStart(e.target.value)} />
        <button className="btn btn-primary" onClick={handleAddGirl}>
          + 추가
        </button>
      </div>
      {members.length === 0 && (
        <p className="muted">※ ‘설정 › 멤버’에서 멤버와 색을 먼저 등록하면 색으로 구분돼요.</p>
      )}

      {girls.length > 0 && (
        <div className="girl-list">
          {girls.map((g) => {
            const color = memberColor(g.memberId)
            const ended = g.endAt != null
            return (
              <div key={g.id} className={`girl-row ${ended ? 'girl-row--ended' : ''}`}>
                <span
                  className="dot"
                  style={{
                    background: color || 'transparent',
                    border: color ? 'none' : '1.5px solid var(--border)',
                  }}
                />
                <span className="girl-name">{g.name}</span>
                <span className="girl-time">
                  {hm(g.startAt)}
                  {ended ? ` ~ ${hm(g.endAt as number)}` : ' ~'}
                  {' · '}
                  {girlElapsed(g)}
                  {g.extended && ' · 연장'}
                  {g.amountOverride != null && ' · 수정'}
                </span>
                <span className="girl-amt">{won(girlAmount(g))}원</span>
                <div className="girl-btns">
                  <button onClick={() => editStart(g)}>시작</button>
                  <button onClick={() => editAmount(g)}>금액</button>
                  {ended ? (
                    <>
                      <button onClick={() => editEnd(g)}>끝시간</button>
                      <button onClick={() => toggleEnd(g)}>재개</button>
                    </>
                  ) : (
                    <button className="girl-end" onClick={() => toggleEnd(g)}>
                      끝내기
                    </button>
                  )}
                  <button
                    className="icon-btn"
                    onClick={() => {
                      if (confirm(`${g.name} 삭제할까요?`)) removeGirl(space.id, g.id)
                    }}
                    aria-label="삭제"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <p className="muted" style={{ fontSize: 12 }}>
        현재 시각 {hm(now)} · 금액은 {settings.tcBlockMinutes || 30}분마다 {won(settings.tcBlockAmount || 60000)}원씩 오릅니다.
      </p>

      <h2 className="section-title">카드 / 현금</h2>
      <div className="pay-split">
        <button
          className={`pay-btn-s ${(space.cardRatio || 0) === 0 ? 'on' : ''}`}
          onClick={() => setCardRatio(space.id, 0)}
        >
          현금 전액
        </button>
        <button
          className={`pay-btn-s ${(space.cardRatio || 0) === 50 ? 'on' : ''}`}
          onClick={() => setCardRatio(space.id, 50)}
        >
          반반
        </button>
        <button
          className={`pay-btn-s ${(space.cardRatio || 0) === 100 ? 'on' : ''}`}
          onClick={() => setCardRatio(space.id, 100)}
        >
          카드 전액
        </button>
        <label className="pay-pct">
          카드{' '}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={space.cardRatio || 0}
            onChange={(e) => setCardRatio(space.id, Number(e.target.value) || 0)}
          />
          %
        </label>
      </div>
      {(space.cardRatio || 0) > 0 &&
        (() => {
          const sp = splitPayment(spaceTotal(space), space.cardRatio || 0, space.customer)
          return (
            <div className="pay-preview">
              {sp.cashAmount > 0 && (
                <div>
                  <span className="muted">₩ 현금</span>
                  <b>{won(sp.cashAmount)}원</b>
                </div>
              )}
              <div>
                <span className="muted">카 카드 (+{Math.round(cardRate(space.customer) * 100)}%)</span>
                <b>{won(sp.cardAmount)}원</b>
              </div>
            </div>
          )
        })()}

      <div className="room-foot">
        <div className="room-sums">
          <div>
            <span className="muted">
              주대 (술 {bottleCount(space)}병{serviceCount(space) > 0 ? ` · 서비스 ${serviceCount(space)}병` : ''})
            </span>
            <b>{won(drinkTotal(space))}원</b>
          </div>
          {sideTotal(space) > 0 && (
            <div>
              <span className="muted">안주</span>
              <b>{won(sideTotal(space))}원</b>
            </div>
          )}
          {expenseTotal(space) > 0 && (
            <div>
              <span className="muted">지출</span>
              <b>{won(expenseTotal(space))}원</b>
            </div>
          )}
          {(space.loan || 0) > 0 && (
            <div>
              <span className="muted">차용</span>
              <b>{won(space.loan)}원</b>
            </div>
          )}
          <div>
            <span className="muted">TC (아가씨)</span>
            <b>{won(tcTotal(space))}원</b>
          </div>
          {roomFee(space) > 0 && (
            <div>
              <span className="muted">RT</span>
              <b>{won(roomFee(space))}원</b>
            </div>
          )}
          {(space.md || 0) > 0 && (
            <div>
              <span className="muted">MD{(space.md || 0) > 1 ? ` ×${space.md}` : ''}</span>
              <b>{won((space.md || 0) * 100000)}원</b>
            </div>
          )}
          <div className="grand">
            <span>합계</span>
            <b>{won(spaceTotal(space))}원</b>
          </div>
          <div className="alloc-line">
            <span>할당값 (회사 입금)</span>
            <b>{won(allocTotal(space))}원</b>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => navigate(`/bill/${space.id}`)}>
          계산서 출력
        </button>
      </div>
    </div>
  )
}
