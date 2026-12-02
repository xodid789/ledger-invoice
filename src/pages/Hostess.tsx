import { useStore } from '../store'

export default function Hostess() {
  const { spaces, settings, girlsIn, girlAmount } = useStore()

  const members = settings.members ?? []
  // 회사를 맨 앞으로 (나머지는 등록 순서 유지)
  const ordered = [...members].sort((a, b) => (a.name === '회사' ? 0 : 1) - (b.name === '회사' ? 0 : 1))
  // 멤버 미지정/모르는 멤버 → 회사(없으면 첫 멤버)로 귀속
  const defaultId = members.find((m) => m.name === '회사')?.id ?? members[0]?.id ?? null
  const effId = (mid: string | null) => (mid && members.some((m) => m.id === mid) ? mid : defaultId)

  // 1개 = 블록금액 × 2 (예: 6만 × 2 = 12만). 6만 = 0.5개.
  const perTC = 2 * (settings.tcBlockAmount || 60000)
  const gae = (amount: number): string => {
    const c = amount / perTC
    const s = Number.isInteger(c) ? String(c) : String(Math.round(c * 10) / 10)
    return `${s}개`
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

  // 멤버별 → 같은 이름끼리 합침
  type Row = { name: string; amount: number; rooms: Set<string> }
  const groupByName = (list: typeof allGirls) => {
    const map = new Map<string, Row>()
    for (const g of list) {
      const r = map.get(g.name)
      if (r) {
        r.amount += g.amount
        r.rooms.add(g.room)
      } else {
        map.set(g.name, { name: g.name, amount: g.amount, rooms: new Set([g.room]) })
      }
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount)
  }

  const nameRows = groupByName(allGirls)

  return (
    <div>
      <div className="page-head">
        <h1>아가씨 집계</h1>
      </div>
      <p className="muted summary">개점 후 현재까지 · 6만원 = 0.5개 기준</p>

      <div className="summary-card">
        <div className="summary-card__label">전체 TC 합계</div>
        <div className="summary-card__big">{gae(grand)}</div>
      </div>

      <h2 className="section-title">멤버별</h2>
      {members.length === 0 ? (
        <p className="muted">‘설정 › 멤버’에서 멤버를 먼저 등록하세요.</p>
      ) : (
        ordered.map((m) => {
          const rows = groupByName(allGirls.filter((g) => g.eff === m.id))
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

      {nameRows.length > 0 && (
        <>
          <h2 className="section-title">아가씨별 합계</h2>
          <div className="name-list">
            {nameRows.map((r) => (
              <div className="name-row" key={r.name}>
                <span className="name-row__name">{r.name}</span>
                <span className="name-row__amt">{gae(r.amount)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
