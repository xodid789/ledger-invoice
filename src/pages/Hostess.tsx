import { useStore } from '../store'
import { won } from '../lib/format'

export default function Hostess() {
  const { spaces, settings, girlsIn, girlAmount } = useStore()

  const allGirls = spaces.flatMap((s) =>
    girlsIn(s).map((g) => ({ ...g, spaceLabel: s.label, amount: girlAmount(g) })),
  )
  const grand = allGirls.reduce((s, g) => s + g.amount, 0)

  const members = settings.members ?? []
  const known = new Set(members.map((m) => m.id))
  const groups = members.map((m) => ({
    id: m.id,
    name: m.name,
    color: m.color,
    girls: allGirls.filter((g) => g.memberId === m.id),
  }))
  const unassigned = allGirls.filter((g) => g.memberId == null || !known.has(g.memberId))
  if (unassigned.length) groups.push({ id: '', name: '무소속', color: '', girls: unassigned })

  const nameMap = new Map<string, number>()
  allGirls.forEach((g) => nameMap.set(g.name, (nameMap.get(g.name) || 0) + g.amount))
  const nameRows = [...nameMap.entries()].sort((a, b) => b[1] - a[1])

  return (
    <div>
      <div className="page-head">
        <h1>아가씨 집계</h1>
      </div>
      <p className="muted summary">개점 후 현재까지 · 아가씨 {allGirls.length}명</p>

      <div className="summary-card">
        <div className="summary-card__label">전체 TC 합계</div>
        <div className="summary-card__big">{won(grand)}원</div>
      </div>

      <h2 className="section-title">멤버별</h2>
      {groups.length === 0 || allGirls.length === 0 ? (
        <p className="muted">아직 아가씨가 없어요. 방에서 추가하세요.</p>
      ) : (
        groups.map((grp) => {
          const total = grp.girls.reduce((s, g) => s + g.amount, 0)
          return (
            <div className="member-block" key={grp.id || 'none'}>
              <div className="member-head">
                <span
                  className="dot"
                  style={{
                    background: grp.color || 'transparent',
                    border: grp.color ? 'none' : '1.5px solid var(--border)',
                  }}
                />
                <span className="member-name">{grp.name}</span>
                <span className="muted">({grp.girls.length}명)</span>
                <span className="member-total">{won(total)}원</span>
              </div>
              {grp.girls.length > 0 && (
                <div className="member-girls">
                  {grp.girls.map((g) => (
                    <div className="member-girl" key={g.id}>
                      <span>{g.name}</span>
                      <span className="muted">{g.spaceLabel}</span>
                      <span className="member-girl__amt">{won(g.amount)}원</span>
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
            {nameRows.map(([name, amt]) => (
              <div className="name-row" key={name}>
                <span className="name-row__name">{name}</span>
                <span className="name-row__amt">{won(amt)}원</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
