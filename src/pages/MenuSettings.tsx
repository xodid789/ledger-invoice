import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { won } from '../lib/format'

// 이름으로 색을 고정 지정 (정해준 규칙). 그 외 이름은 순서대로 자동.
const NAME_COLORS: Record<string, string> = {
  회사: '', // 무색
  청락: '#f06595', // 분홍
  승수: '#228be6', // 파랑
  성일: '#40c057', // 초록
  기타: '#fab005', // 노랑
}
const AUTO_COLORS = ['#f06595', '#228be6', '#40c057', '#fab005', '#9775fa', '#ff922b', '#fa5252', '#20c997']
function nextColor(name: string, members: { color: string }[]): string {
  if (name in NAME_COLORS) return NAME_COLORS[name]
  const used = new Set(members.map((m) => m.color).filter(Boolean))
  return AUTO_COLORS.find((c) => !used.has(c)) ?? AUTO_COLORS[members.length % AUTO_COLORS.length]
}

export default function MenuSettings() {
  const navigate = useNavigate()
  const { menu, members, settings, updateMenu, addMenu, removeMenu, saveSettings, addMember, removeMember } =
    useStore()
  const [newName, setNewName] = useState('')
  const [newAbbr, setNewAbbr] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [mName, setMName] = useState('')

  function addMenuItem() {
    const p = Number(newPrice)
    if (newName.trim() && p > 0) {
      addMenu(newName.trim(), newAbbr.trim() || newName.trim().slice(0, 3), p)
      setNewName('')
      setNewAbbr('')
      setNewPrice('')
    }
  }
  function addMemberItem() {
    const name = mName.trim()
    if (!name) return
    addMember(name, nextColor(name, members))
    setMName('')
  }

  return (
    <div>
      <div className="page-head">
        <h1>설정</h1>
      </div>

      <h2 className="section-title">업장명 (계산서 상단)</h2>
      <label className="field">
        <input
          type="text"
          value={settings.venueName}
          placeholder="예: ○○클럽"
          onChange={(e) => saveSettings({ ...settings, venueName: e.target.value })}
        />
      </label>

      <h2 className="section-title">멤버 (아가씨 관리 직원 · 색)</h2>
      <div className="member-edit">
        {members.length === 0 ? (
          <p className="muted">등록된 멤버가 없어요. 아래에서 추가하세요.</p>
        ) : (
          members.map((m) => (
            <div className="member-edit__row" key={m.id}>
              <span
                className="dot"
                style={{
                  background: m.color || 'transparent',
                  border: m.color ? 'none' : '1.5px solid var(--border)',
                }}
              />
              <span className="member-edit__name">{m.name}</span>
              <button className="icon-btn" onClick={() => removeMember(m.id)} aria-label="삭제">
                🗑
              </button>
            </div>
          ))
        )}
      </div>
      <div className="add-row">
        <input
          type="text"
          value={mName}
          placeholder="멤버 이름 (예: 회사, 청락)"
          onChange={(e) => setMName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addMemberItem()
          }}
        />
        <button className="btn btn-primary" onClick={addMemberItem}>
          + 추가
        </button>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>
        색은 이름에 맞춰 자동 지정돼요 (회사=무색, 청락=분홍, 승수=파랑, 성일=초록, 그 외는 순서대로).
      </p>

      <h2 className="section-title">TC 단가 (아가씨 타임)</h2>
      <div className="field--row-2">
        <input
          type="number"
          inputMode="numeric"
          value={settings.tcBlockMinutes}
          onChange={(e) => saveSettings({ ...settings, tcBlockMinutes: Number(e.target.value) || 0 })}
        />
        <span className="won-label">분마다</span>
      </div>
      <div className="field--row-2">
        <input
          type="number"
          inputMode="numeric"
          value={settings.tcBlockAmount}
          onChange={(e) => saveSettings({ ...settings, tcBlockAmount: Number(e.target.value) || 0 })}
        />
        <span className="won-label">원씩 증가 (시작 시 1블록 부과)</span>
      </div>

      <h2 className="section-title">RT (룸티 · 사용 시 자동 부과)</h2>
      <div className="field--row-2">
        <input
          type="number"
          inputMode="numeric"
          value={settings.roomCharge}
          onChange={(e) => saveSettings({ ...settings, roomCharge: Number(e.target.value) })}
        />
        <span className="won-label">원 — 방 기본</span>
      </div>
      <div className="field--row-2">
        <input
          type="number"
          inputMode="numeric"
          value={settings.rtHighFrom}
          onChange={(e) => saveSettings({ ...settings, rtHighFrom: Number(e.target.value) || 0 })}
        />
        <span className="won-label">명 이상이면</span>
      </div>
      <div className="field--row-2">
        <input
          type="number"
          inputMode="numeric"
          value={settings.rtHighCharge}
          onChange={(e) => saveSettings({ ...settings, rtHighCharge: Number(e.target.value) || 0 })}
        />
        <span className="won-label">원 (인원 많을 때)</span>
      </div>

      <h2 className="section-title">메뉴 · 가격 (약칭은 현황판 표시용)</h2>
      <div className="menu-edit">
        {menu.map((m) => (
          <div className="menu-edit__row" key={m.id}>
            <input
              type="text"
              value={m.name}
              onChange={(e) => updateMenu(m.id, { name: e.target.value })}
            />
            <input
              className="abbr-input"
              type="text"
              value={m.abbr}
              placeholder="약칭"
              onChange={(e) => updateMenu(m.id, { abbr: e.target.value })}
            />
            <input
              type="number"
              inputMode="numeric"
              value={m.price}
              onChange={(e) => updateMenu(m.id, { price: Number(e.target.value) })}
            />
            <span className="won-label">원</span>
            <select
              className="alloc-sel"
              value={m.allocTier || ''}
              onChange={(e) =>
                updateMenu(m.id, { allocTier: e.target.value as '' | '12' | '17' | 'custom' })
              }
            >
              <option value="">할당-</option>
              <option value="12">12년산</option>
              <option value="17">17년산</option>
              <option value="custom">직접입력</option>
            </select>
            {m.allocTier === 'custom' && (
              <span className="alloc-amt">
                <input
                  type="number"
                  inputMode="numeric"
                  className="alloc-amt-input"
                  value={m.allocAmount ? m.allocAmount / 10000 : ''}
                  placeholder="할당"
                  onChange={(e) =>
                    updateMenu(m.id, { allocAmount: Math.round(Number(e.target.value) * 10000) || 0 })
                  }
                />
                <span className="won-label">만</span>
              </span>
            )}
            <button className="icon-btn" onClick={() => removeMenu(m.id)} aria-label="삭제">
              🗑
            </button>
          </div>
        ))}
      </div>
      <div className="add-row">
        <input
          type="text"
          value={newName}
          placeholder="새 메뉴명"
          onChange={(e) => setNewName(e.target.value)}
        />
        <input
          className="abbr-input"
          type="text"
          value={newAbbr}
          placeholder="약칭"
          onChange={(e) => setNewAbbr(e.target.value)}
        />
        <input
          type="number"
          inputMode="numeric"
          value={newPrice}
          placeholder="가격"
          onChange={(e) => setNewPrice(e.target.value)}
        />
        <button className="btn btn-primary" onClick={addMenuItem}>
          + 추가
        </button>
      </div>
      <p className="muted price-preview">
        현재 메뉴: {menu.map((m) => `${m.abbr}(${m.name}) ${won(m.price)}원`).join(' · ')}
      </p>

      <div className="form-actions">
        <button className="btn btn-secondary" onClick={() => navigate('/')}>
          현황판으로
        </button>
      </div>
    </div>
  )
}
