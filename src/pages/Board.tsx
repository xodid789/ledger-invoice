import { Link } from 'react-router-dom'
import { useStore } from '../store'
import { won } from '../lib/format'
import type { Space } from '../types'

export default function Board() {
  const { spaces, menu, spaceTotal, isOccupied, girlsIn, memberColor, loading } = useStore()

  const groups = spaces.reduce<string[]>(
    (acc, s) => (acc.includes(s.group) ? acc : [...acc, s.group]),
    [],
  )
  const abbrOf = (menuId: string, fallback: string) =>
    menu.find((m) => m.id === menuId)?.abbr || fallback

  const renderTile = (space: Space) => {
    const occupied = isOccupied(space)
    const girls = girlsIn(space)
    const startTime = space.openedAt
      ? new Date(space.openedAt).toLocaleTimeString('ko-KR', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      : null
    const drinks = space.orders.map((o) => `${abbrOf(o.menuId, o.name)} ${o.qty}`).join(' · ')
    return (
      <Link
        key={space.id}
        to={`/room/${space.id}`}
        className={`tile ${occupied ? 'tile--on' : 'tile--off'}`}
      >
        <div className="tile__top">
          <span className="tile__label">{space.label}</span>
          {occupied && (
            <div className="tile__top-right">
              <span className="tile__live">영업중</span>
              {startTime && <span className="tile__since">{startTime}~</span>}
            </div>
          )}
        </div>
        <div className="tile__customer">
          {space.customer ? `${space.customer} 손님` : <span className="tile__empty">비어있음</span>}
        </div>
        <div className="tile__drinks">{drinks ? `🍾 ${drinks}` : ' '}</div>
        <div className="tile__girls">
          {girls.length > 0 ? (
            girls.map((g) => {
              const color = memberColor(g.memberId)
              return (
                <div key={g.id} className="tile__girl-row">
                  <span
                    className="dot"
                    style={{
                      background: color || 'transparent',
                      border: color ? 'none' : '1.5px solid var(--border)',
                    }}
                  />
                  <span>{g.name}</span>
                </div>
              )
            })
          ) : (
            <span> </span>
          )}
        </div>
        <div className="tile__foot">
          <span className="muted">아가씨 {girls.length}명</span>
          <span className="tile__amount">{won(spaceTotal(space))}원</span>
        </div>
      </Link>
    )
  }

  if (loading) return <p className="muted">불러오는 중...</p>

  return (
    <div>
      {groups.map((g) => {
        const items = spaces.filter((s) => s.group === g)
        return (
          <section className="board-group" key={g}>
            <h2 className="group-title">
              {g} <span className="muted">({items.length})</span>
            </h2>
            <div className="grid">{items.map(renderTile)}</div>
          </section>
        )
      })}
    </div>
  )
}
