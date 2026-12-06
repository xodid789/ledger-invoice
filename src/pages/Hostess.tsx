import { useState } from 'react'
import { useStore } from '../store'
import { won } from '../lib/format'

export default function Hostess() {
  const { spaces, members, settings, girlsIn, girlAmount } = useStore()
  const [openPersons, setOpenPersons] = useState(false)
  // 표시 순서: 회사 → 청락 → 승수 → 성일 → 그 외
  const MEMBER_ORDER = ['회사', '청락', '승수', '성일', '기타']
  const rank = (name: string) => {
    const i = MEMBER_ORDER.indexOf(name)
    return i < 0 ? MEMBER_ORDER.length : i
  }
  const ordered = [...members].sort((a, b) => rank(a.name) - rank(b.name))
  // 멤버 미지정/모르는 멤버 → 회사(없으면 첫 멤버)로 귀속
  const defaultId = members.find((m) => m.name === '회사')?.id ?? members[0]?.id ?? null
  const effId = (mid: string | null) => (mid && members.some((m) => m.id === mid) ? mid : defaultId)
  const colorOf = (mid: string | null) => members.find((m) => m.id === mid)?.color ?? ''

  // 1개 = 블록금액 × 2 (예: 6만 × 2 = 12만). 6만 = 0.5개.
  const perTC = 2 * (settings.tcBlockAmount || 60000)
  const gae = (amount: number): string => {
    const c = amount / perTC
    const s = Number.isInteger(c) ? String(c) : String(Math.round(c * 10) / 10)
    return `${won(amount)}원-${s}개`
  }

  const allGirls = spaces.flatMap((s) =>
    girlsIn(s).map((g) => ({
      name: g.name,
      amount: girlAmount(g),
      eff: effId(g.memberId),
      room: s.label,
    })),
  )
  const grand = allGirls.reduce((s, g) => s + g.amount, 0)

  // 아가씨별: 이름+멤버(색) 기준 — 동명이라도 색이 다르면 분리, 같은 색이면 합산
  const byPerson = new Map<string, { name: string; eff: string | null; amount: number; rooms: Set<string> }>()
  for (const g of allGirls) {
    const key = `${g.name}|${g.eff ?? ''}`
    const r = byPerson.get(key)
    if (r) {
      r.amount += g.amount
      r.rooms.add(g.room)
    } else {
      byPerson.set(key, { name: g.name, eff: g.eff, amount: g.amount, rooms: new Set([g.room]) })
    }
  }
  const personRows = [...byPerson.values()].sort((a, b) => b.amount - a.amount)

  return (
    <div>
      <div className="page-head">
        <h1>아가씨 집계</h1>
      </div>
      <p className="muted summary">개점 후 현재까지 · 6만원 = 0.5개 기준</p>

      <button
        type="button"
        className="summary-card"
        onClick={() => setOpenPersons((v) => !v)}
        style={{ width: '100%', border: 'none', textAlign: 'left', cursor: 'pointer' }}
      >
        <div className="summary-card__label">전체 TC 합계</div>
        <div className="summary-card__big">{won(grand)}원</div>
        <div className="summary-card__label" style={{ marginTop: 6 }}>
          {openPersons ? '▴ 아가씨별 닫기' : '▾ 눌러서 아가씨별 보기'}
        </div>
      </button>

      {members.length > 0 && (
        <div className="color-sum">
          {ordered.map((m) => {
            const rows = personRows.filter((r) => r.eff === m.id)
            const total = rows.reduce((s, r) => s + r.amount, 0)
            return (
              <div
                className="color-card"
                key={m.id}
                style={{ borderTopColor: m.color || 'var(--border)' }}
              >
                <div className="color-card__head">
                  <span
                    className="dot"
                    style={{
                      background: m.color || 'transparent',
                      border: m.color ? 'none' : '1.5px solid var(--border)',
                    }}
                  />
                  {m.name}
                  <span className="muted">({rows.length})</span>
                </div>
                <div className="color-card__big">{gae(total)}</div>
              </div>
            )
          })}
        </div>
      )}

      {openPersons && (
        <>
          <h2 className="section-title">아가씨별</h2>
          {personRows.length === 0 ? (
            <p className="muted">아직 아가씨가 없어요. 방에서 추가하세요.</p>
          ) : (
            <div className="name-list">
              {personRows.map((r) => {
                const color = colorOf(r.eff)
                return (
                  <div className="name-row" key={`${r.name}|${r.eff ?? ''}`}>
                    <span className="name-row__name" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="dot"
                        style={{
                          background: color || 'transparent',
                          border: color ? 'none' : '1.5px solid var(--border)',
                        }}
                      />
                      {r.name}
                      <span className="muted" style={{ fontWeight: 500, fontSize: 12 }}>
                        {[...r.rooms].join(', ')}
                      </span>
                    </span>
                    <span className="name-row__amt">{gae(r.amount)}</span>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      <h2 className="section-title">멤버별</h2>
      {members.length === 0 ? (
        <p className="muted">‘설정 › 멤버’에서 멤버를 먼저 등록하세요.</p>
      ) : (
        ordered.map((m) => {
          const rows = personRows.filter((r) => r.eff === m.id)
          const total = rows.reduce((s, r) => s + r.amount, 0)
          return (
            <div className="member-block" key={m.id}>
              <div className="member-head">
                <span
                  className="dot"
                  style={{
                    background: m.color || 'transparent',
                    border: m.color ? 'none' : '1.5px solid var(--border)',
                  }}
                />
                <span className="member-name">{m.name}</span>
                <span className="muted">({rows.length}명)</span>
                <span className="member-total">{gae(total)}</span>
              </div>
              {rows.length > 0 && (
                <div className="member-girls">
                  {rows.map((r) => (
                    <div className="member-girl" key={r.name}>
                      <span>{r.name}</span>
                      <span className="muted">{[...r.rooms].join(', ')}</span>
                      <span className="member-girl__amt">{gae(r.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
