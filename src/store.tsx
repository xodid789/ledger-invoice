import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ClosureRecord, Girl, Member, MenuItem, Settings, Space } from './types'
import { defaultSettings, newId, storage } from './storage'

interface Store {
  now: number // 1초마다 갱신되는 현재 시각(진행 중 TC 계산용)
  spaces: Space[]
  menu: MenuItem[]
  members: Member[]
  settings: Settings
  loading: boolean
  // 파생 값
  bottleCount: (space: Space) => number
  drinkTotal: (space: Space) => number // 주대(술)
  girlAmount: (g: Girl) => number // 아가씨 1명 TC (수정금액 우선, 아니면 자동)
  girlElapsed: (g: Girl) => string // "1시간 20분"
  girlsIn: (space: Space) => Girl[]
  tcTotal: (space: Space) => number // 방 TC 합
  roomFee: (space: Space) => number // 룸티 (사용 중이면 부과)
  spaceTotal: (space: Space) => number // 주대 + TC + 룸티
  isOccupied: (space: Space) => boolean
  memberName: (memberId: string | null) => string
  memberColor: (memberId: string | null) => string
  // 공간(방) 동작
  setCustomer: (spaceId: string, name: string) => void
  setHeadcount: (spaceId: string, n: number) => void
  addOrder: (spaceId: string, menu: MenuItem) => void
  changeQty: (spaceId: string, orderId: string, delta: number) => void
  clearSpace: (spaceId: string) => void
  // 아가씨 동작
  addGirl: (spaceId: string, g: { name: string; memberId: string | null; startAt: number }) => void
  updateGirl: (spaceId: string, girlId: string, patch: Partial<Girl>) => void
  removeGirl: (spaceId: string, girlId: string) => void
  // 멤버 / 메뉴 / 설정
  addMember: (name: string, color: string) => void
  removeMember: (id: string) => void
  updateMenu: (id: string, patch: Partial<MenuItem>) => void
  addMenu: (name: string, abbr: string, price: number) => void
  removeMenu: (id: string) => void
  saveSettings: (s: Settings) => void
  openVenue: () => void
  closeVenue: () => void
  closures: ClosureRecord[]
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const v = useContext(Ctx)
  if (!v) throw new Error('useStore must be used within StoreProvider')
  return v
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(() => Date.now())
  const [spaces, setSpaces] = useState<Space[]>([])
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [closures, setClosures] = useState<ClosureRecord[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    Promise.all([
      storage.fetchSpaces().then(setSpaces),
      storage.fetchMenu().then(setMenu),
      storage.fetchMembers().then(setMembers),
      storage.fetchSettings().then(setSettings),
      storage.fetchClosures().then(setClosures),
    ])
      .catch((e) => console.error('초기 로드 실패', e))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const unsub = storage.subscribeSpaces((row, kind) =>
      setSpaces((prev) =>
        kind === 'delete'
          ? prev.filter((s) => s.id !== row.id)
          : prev.some((s) => s.id === row.id)
            ? prev.map((s) => (s.id === row.id ? row : s))
            : [...prev, row],
      ),
    )
    return unsub
  }, [])

  useEffect(() => {
    const unsub = storage.subscribeMenu((row, kind) =>
      setMenu((prev) =>
        kind === 'delete'
          ? prev.filter((m) => m.id !== row.id)
          : prev.some((m) => m.id === row.id)
            ? prev.map((m) => (m.id === row.id ? row : m))
            : [...prev, row],
      ),
    )
    return unsub
  }, [])

  useEffect(() => storage.subscribeSettings(setSettings), [])

  useEffect(() => {
    const unsub = storage.subscribeMembers((row, kind) =>
      setMembers((prev) =>
        kind === 'delete'
          ? prev.filter((m) => m.id !== row.id)
          : prev.some((m) => m.id === row.id)
            ? prev.map((m) => (m.id === row.id ? row : m))
            : [...prev, row],
      ),
    )
    return unsub
  }, [])

  const blockMin = settings.tcBlockMinutes || 30
  const blockAmt = settings.tcBlockAmount || 60000

  // 시작시간부터 blockMin 분마다 blockAmt 원씩. 시작(0분)에 이미 1블록.
  const girlAmount = (g: Girl): number => {
    if (g.amountOverride != null) return g.amountOverride
    const end = g.endAt ?? now
    const mins = Math.max(0, (end - g.startAt) / 60000)
    const blocks = Math.floor(mins / blockMin) + 1
    return blocks * blockAmt
  }
  const girlElapsed = (g: Girl): string => {
    const end = g.endAt ?? now
    const mins = Math.max(0, Math.floor((end - g.startAt) / 60000))
    if (mins < 60) return `${mins}분`
    return `${Math.floor(mins / 60)}시간 ${mins % 60}분`
  }

  const girlsIn = (space: Space) => space.girls ?? []
  const bottleCount = (space: Space) => space.orders.reduce((s, o) => s + o.qty, 0)
  const drinkTotal = (space: Space) => space.orders.reduce((s, o) => s + o.price * o.qty, 0)
  const tcTotal = (space: Space) => girlsIn(space).reduce((s, g) => s + girlAmount(g), 0)
  const isOccupied = (space: Space) =>
    space.customer.trim() !== '' || space.orders.length > 0 || girlsIn(space).length > 0
  const roomFee = (space: Space) => {
    if (!isOccupied(space)) return 0
    const from = settings.rtHighFrom || 5
    return (space.headcount || 0) >= from
      ? settings.rtHighCharge || 100000
      : settings.roomCharge
  }
  const spaceTotal = (space: Space) => drinkTotal(space) + tcTotal(space) + roomFee(space)

  const memberName = (memberId: string | null) =>
    members.find((m) => m.id === memberId)?.name ?? '무소속'
  const memberColor = (memberId: string | null) =>
    members.find((m) => m.id === memberId)?.color ?? ''

  const setCustomer = (spaceId: string, name: string) => {
    setSpaces((prev) => prev.map((s) => (s.id === spaceId ? { ...s, customer: name } : s)))
    void storage.updateSpace(spaceId, { customer: name })
  }

  const setHeadcount = (spaceId: string, n: number) => {
    const v = Math.max(0, n || 0)
    setSpaces((prev) => prev.map((s) => (s.id === spaceId ? { ...s, headcount: v } : s)))
    void storage.updateSpace(spaceId, { headcount: v })
  }

  const addOrder = (spaceId: string, m: MenuItem) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const existing = s.orders.find((o) => o.menuId === m.id)
    const orders = existing
      ? s.orders.map((o) => (o.menuId === m.id ? { ...o, qty: o.qty + 1 } : o))
      : [...s.orders, { id: newId(), menuId: m.id, name: m.name, price: m.price, qty: 1 }]
    const openedAt = s.openedAt ?? Date.now()
    const drinkLog = [
      ...(s.drinkLog ?? []),
      { id: newId(), menuId: m.id, name: m.name, time: Date.now() },
    ]
    setSpaces((prev) =>
      prev.map((x) => (x.id === spaceId ? { ...x, orders, openedAt, drinkLog } : x)),
    )
    void storage.updateSpace(spaceId, { orders, openedAt })
    void storage.updateSpace(spaceId, { drinkLog })
  }

  const changeQty = (spaceId: string, orderId: string, delta: number) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const target = s.orders.find((o) => o.id === orderId)
    const orders = s.orders
      .map((o) => (o.id === orderId ? { ...o, qty: o.qty + delta } : o))
      .filter((o) => o.qty > 0)
    let drinkLog = s.drinkLog ?? []
    if (target) {
      if (delta > 0) {
        drinkLog = [
          ...drinkLog,
          { id: newId(), menuId: target.menuId, name: target.name, time: Date.now() },
        ]
      } else if (delta < 0) {
        let removed = false
        drinkLog = [...drinkLog]
          .reverse()
          .filter((e) => {
            if (!removed && e.menuId === target.menuId) {
              removed = true
              return false
            }
            return true
          })
          .reverse()
      }
    }
    setSpaces((prev) => prev.map((x) => (x.id === spaceId ? { ...x, orders, drinkLog } : x)))
    void storage.updateSpace(spaceId, { orders })
    void storage.updateSpace(spaceId, { drinkLog })
  }

  const clearSpace = (spaceId: string) => {
    setSpaces((prev) =>
      prev.map((s) =>
        s.id === spaceId
          ? { ...s, customer: '', orders: [], tcLog: [], drinkLog: [], girls: [], headcount: 0, openedAt: null }
          : s,
      ),
    )
    void storage.updateSpace(spaceId, { customer: '', orders: [], tcLog: [], openedAt: null })
    void storage.updateSpace(spaceId, { drinkLog: [] })
    void storage.updateSpace(spaceId, { girls: [] })
    void storage.updateSpace(spaceId, { headcount: 0 })
  }

  // --- 아가씨 ---
  const writeGirls = (spaceId: string, girls: Girl[], openedAt?: number | null) => {
    setSpaces((prev) =>
      prev.map((x) =>
        x.id === spaceId
          ? { ...x, girls, ...(openedAt !== undefined ? { openedAt } : {}) }
          : x,
      ),
    )
    void storage.updateSpace(spaceId, { girls })
    if (openedAt !== undefined) void storage.updateSpace(spaceId, { openedAt })
  }

  const addGirl = (
    spaceId: string,
    g: { name: string; memberId: string | null; startAt: number },
  ) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const girl: Girl = {
      id: newId(),
      name: g.name.trim(),
      memberId: g.memberId,
      startAt: g.startAt || Date.now(),
      endAt: null,
      amountOverride: null,
    }
    const girls = [...(s.girls ?? []), girl]
    writeGirls(spaceId, girls, s.openedAt ?? Date.now())
  }

  const updateGirl = (spaceId: string, girlId: string, patch: Partial<Girl>) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const girls = (s.girls ?? []).map((g) => (g.id === girlId ? { ...g, ...patch } : g))
    writeGirls(spaceId, girls)
  }

  const removeGirl = (spaceId: string, girlId: string) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const girls = (s.girls ?? []).filter((g) => g.id !== girlId)
    writeGirls(spaceId, girls)
  }

  // --- 멤버 (별도 테이블) ---
  const addMember = (name: string, color: string) => {
    const m: Member = { id: newId(), name: name.trim(), color }
    setMembers((prev) => [...prev, m])
    void storage.insertMember(m)
  }
  const removeMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id))
    void storage.deleteMember(id)
  }

  const updateMenu = (id: string, patch: Partial<MenuItem>) => {
    setMenu((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)))
    void storage.updateMenuItem(id, patch)
  }
  const addMenu = (name: string, abbr: string, price: number) => {
    const m: MenuItem = { id: newId(), name, abbr, price }
    setMenu((prev) => [...prev, m])
    void storage.insertMenuItem(m)
  }
  const removeMenu = (id: string) => {
    setMenu((prev) => prev.filter((m) => m.id !== id))
    void storage.deleteMenuItem(id)
  }

  const saveSettings = (s: Settings) => {
    setSettings(s)
    void storage.updateSettings(s)
  }

  const openVenue = () => {
    const s = { ...settings, venueOpenedAt: Date.now() }
    setSettings(s)
    void storage.updateSettings(s)
  }

  const closeVenue = () => {
    const record: ClosureRecord = {
      id: newId(),
      closedAt: Date.now(),
      venueOpenedAt: settings.venueOpenedAt,
      rooms: spaces
        .filter((s) => spaceTotal(s) > 0 || isOccupied(s))
        .map((s) => ({
          label: s.label,
          customer: s.customer,
          drink: drinkTotal(s),
          tc: tcTotal(s),
          rt: roomFee(s),
          total: spaceTotal(s),
        })),
    }
    void storage.insertClosure(record)
    setClosures((prev) => [record, ...prev])

    setSpaces((prev) =>
      prev.map((s) => ({
        ...s,
        customer: '',
        orders: [],
        tcLog: [],
        drinkLog: [],
        girls: [],
        headcount: 0,
        openedAt: null,
      })),
    )
    spaces.forEach((s) => {
      void storage.updateSpace(s.id, { customer: '', orders: [], tcLog: [], openedAt: null })
      void storage.updateSpace(s.id, { drinkLog: [] })
      void storage.updateSpace(s.id, { girls: [] })
      void storage.updateSpace(s.id, { headcount: 0 })
    })
    const s = { ...settings, venueOpenedAt: null }
    setSettings(s)
    void storage.updateSettings(s)
  }

  const value: Store = {
    now,
    spaces,
    menu,
    members,
    settings,
    loading,
    bottleCount,
    drinkTotal,
    girlAmount,
    girlElapsed,
    girlsIn,
    tcTotal,
    roomFee,
    spaceTotal,
    isOccupied,
    memberName,
    memberColor,
    setCustomer,
    setHeadcount,
    addOrder,
    changeQty,
    clearSpace,
    addGirl,
    updateGirl,
    removeGirl,
    addMember,
    removeMember,
    updateMenu,
    addMenu,
    removeMenu,
    saveSettings,
    openVenue,
    closeVenue,
    closures,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
