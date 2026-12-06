import { useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { businessDayStr } from '../lib/format'
import { saveNodeAsImage } from '../lib/saveImage'
import LuxBill from '../components/LuxBill'

export default function Bill() {
  const { id } = useParams()
  const navigate = useNavigate()
  const billRef = useRef<HTMLDivElement>(null)
  const { spaces, settings, girlsIn, girlAmount, memberColor, roomFee, spaceTotal } = useStore()
  const space = spaces.find((s) => s.id === id)
  if (!space) return <p className="muted">공간을 찾을 수 없습니다.</p>

  const girls = girlsIn(space).map((g) => ({
    name: g.name,
    memberId: g.memberId,
    color: memberColor(g.memberId),
    amount: girlAmount(g),
  }))

  return (
    <div>
      <div className="page-head no-print">
        <button className="btn btn-secondary" onClick={() => navigate(`/room/${space.id}`)}>
          ← 돌아가기
        </button>
        <div className="spacer" />
        <button
          className="btn btn-secondary"
          onClick={() => saveNodeAsImage(billRef.current, `계산서_${space.label}_${businessDayStr()}.png`)}
        >
          갤러리 저장
        </button>
        <button className="btn btn-primary" onClick={() => window.print()}>
          인쇄
        </button>
      </div>

      <LuxBill
        ref={billRef}
        venueName={settings.venueName}
        label={space.label}
        customer={space.customer}
        day={businessDayStr()}
        orders={space.orders}
        sides={space.sides ?? []}
        expenses={space.expenses ?? []}
        loan={space.loan || 0}
        md={space.md || 0}
        rt={roomFee(space)}
        girls={girls}
        total={spaceTotal(space)}
        cardRatio={space.cardRatio || 0}
      />
    </div>
  )
}
