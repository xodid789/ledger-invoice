import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { BillGirl, BillRecord, ClosureRecord, Expense, Girl, ImportEntry, Member, MenuItem, OrderItem, PayoutRecord, Settings, SideItem, Space } from './types'
import { defaultSettings, newId, storage } from './storage'
import { businessDayStr } from './lib/format'
import { sideUnitPrice } from './lib/payment'

// 3+1: 싼 술부터 freeCount 병을 서비스(무료)로 표시
function autoFreeOrders(orders: OrderItem[], freeCount: number): OrderItem[] {
  const bottles: { id: string; price: number }[] = []
  orders.forEach((o) => {
    for (let i = 0; i < o.qty; i++) bottles.push({ id: o.id, price: o.price })
  })
  bottles.sort((a, b) => a.price - b.price)
  const take: Record<string, number> = {}
  bottles.slice(0, Math.max(0, freeCount)).forEach((b) => {
    take[b.id] = (take[b.id] || 0) + 1
  })
  return orders.map((o) => ({ ...o, service: take[o.id] || 0 }))
}

const MD_UNIT = 100000 // MD 1개당 금액(원)

// 술 1병당 할당값 (사장들 와리 제외 후 회사 입금분)
function allocPerBottle(tier: string, customer: string, custom = 0): number {
  const si = (customer || '').includes('시영')
  if (tier === '12') return si ? 80000 : 100000
  if (tier === '17') return si ? 100000 : 140000
  if (tier === 'custom') return Math.max(0, Math.round(custom) || 0)
  return 0
}

interface Store {
  now: number // 1초마다 갱신되는 현재 시각(진행 중 TC 계산용)
  spaces: Space[]
  menu: MenuItem[]
  members: Member[]
  settings: Settings
  loading: boolean
  // 파생 값
  bottleCount: (space: Space) => number
  serviceCount: (space: Space) => number // 서비스(무료) 병 수
  freeAllowed: (space: Space) => number // 3+1 기준 무료 가능 병 수
  drinkTotal: (space: Space) => number // 주대(술, 서비스 제외)
  sidesIn: (space: Space) => SideItem[]
  sideUnit: (space: Space) => number // 안주 1개 단가
  sideTotal: (space: Space) => number // 안주 합(서비스 제외)
  expenseTotal: (space: Space) => number // 지출 합
  girlAmount: (g: Girl) => number // 아가씨 1명 TC (수정금액 우선, 아니면 자동)
  girlElapsed: (g: Girl) => string // "1시간 20분"
  girlsIn: (space: Space) => Girl[]
  tcTotal: (space: Space) => number // 방 TC 합
  allocTotal: (space: Space) => number // 할당값 (TC + 술 할당)
  roomFee: (space: Space) => number // 룸티 (사용 중이면 부과)
  spaceTotal: (space: Space) => number // 주대 + TC + 룸티
  isOccupied: (space: Space) => boolean
  memberName: (memberId: string | null) => string
  memberColor: (memberId: string | null) => string
  // 공간(방) 동작
  setCustomer: (spaceId: string, name: string) => void
  setHeadcount: (spaceId: string, n: number) => void
  setCardRatio: (spaceId: string, n: number) => void
  setLoan: (spaceId: string, amount: number) => void
  setMd: (spaceId: string, n: number) => void
  addOrder: (spaceId: string, menu: MenuItem) => void
  addCustomOrder: (spaceId: string, name: string, price: number) => void
  changeQty: (spaceId: string, orderId: string, delta: number) => void
  toggleService: (spaceId: string, on: boolean) => void
  applyAutoService: (spaceId: string) => void
  setItemService: (spaceId: string, orderId: string, n: number) => void
  clearSpace: (spaceId: string) => void
  // 아가씨 동작
  addGirl: (spaceId: string, g: { name: string; memberId: string | null; startAt: number }) => void
  applyImport: (entries: ImportEntry[]) => void
  updateGirl: (spaceId: string, girlId: string, patch: Partial<Girl>) => void
  removeGirl: (spaceId: string, girlId: string) => void
  addSide: (spaceId: string, name: string) => void
  changeSideQty: (spaceId: string, sideId: string, delta: number) => void
  toggleSideService: (spaceId: string, sideId: string) => void
  removeSide: (spaceId: string, sideId: string) => void
  addExpense: (
    spaceId: string,
    name: string,
    amount: number,
    kind?: 'normal' | 'direct' | 'service',
  ) => void
  removeExpense: (spaceId: string, expenseId: string) => void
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
  bills: BillRecord[]
  saveBill: (space: Space) => void
  deleteBill: (id: string) => void
  updateBill: (b: BillRecord) => void
  payouts: PayoutRecord[]
  savePayout: (rec: PayoutRecord) => void
  deletePayout: (id: string) => void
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
  const [bills, setBills] = useState<BillRecord[]>([])
  const [payouts, setPayouts] = useState<PayoutRecord[]>([])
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
      storage.fetchBills().then(setBills),
      storage.fetchPayouts().then(setPayouts),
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

  useEffect(() => {
    const unsub = storage.subscribeBills((rec, kind) =>
      setBills((prev) =>
        kind === 'delete'
          ? prev.filter((b) => b.id !== rec.id)
          : prev.some((b) => b.id === rec.id)
            ? prev.map((b) => (b.id === rec.id ? (rec as BillRecord) : b))
            : [rec as BillRecord, ...prev],
      ),
    )
    return unsub
  }, [])

  useEffect(() => {
    const unsub = storage.subscribePayouts((rec, kind) =>
      setPayouts((prev) =>
        kind === 'delete'
          ? prev.filter((p) => p.id !== rec.id)
          : prev.some((p) => p.id === rec.id)
            ? prev.map((p) => (p.id === rec.id ? (rec as PayoutRecord) : p))
            : [rec as PayoutRecord, ...prev],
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
  const serviceCount = (space: Space) =>
    space.orders.reduce((s, o) => s + Math.min(o.service || 0, o.qty), 0)
  const freeAllowed = (space: Space) => Math.floor(bottleCount(space) / 4)
  const drinkTotal = (space: Space) =>
    space.orders.reduce((s, o) => s + o.price * (o.qty - Math.min(o.service || 0, o.qty)), 0)
  const sidesIn = (space: Space) => space.sides ?? []
  const sideUnit = (space: Space) => sideUnitPrice(space.customer)
  const sideTotal = (space: Space) =>
    sidesIn(space).reduce(
      (s, x) => s + (x.service ? 0 : x.qty * sideUnitPrice(space.customer)),
      0,
    )
  // 합계에는 '일반' 지출만 포함 (직결·서비스는 제외)
  const expenseTotal = (space: Space) =>
    (space.expenses ?? []).reduce(
      (s, e) => s + ((e.kind || 'normal') === 'normal' ? Number(e.amount) || 0 : 0),
      0,
    )
  const tcTotal = (space: Space) => girlsIn(space).reduce((s, g) => s + girlAmount(g), 0)
  // 할당값 = 아가씨 TC + 술 할당(판매 병수 × 병당 할당값)
  const drinkAlloc = (space: Space) =>
    space.orders.reduce((s, o) => {
      const item = menu.find((m) => m.id === o.menuId)
      const sold = o.qty - Math.min(o.service || 0, o.qty)
      return s + sold * allocPerBottle(item?.allocTier || '', space.customer, item?.allocAmount || 0)
    }, 0)
  const allocTotal = (space: Space) => tcTotal(space) + drinkAlloc(space)
  const isOccupied = (space: Space) =>
    space.customer.trim() !== '' ||
    space.orders.length > 0 ||
    girlsIn(space).length > 0 ||
    sidesIn(space).length > 0 ||
    (space.expenses ?? []).length > 0
  const roomFee = (space: Space) => {
    if (!isOccupied(space)) return 0
    const from = settings.rtHighFrom || 5
    return (space.headcount || 0) >= from
      ? settings.rtHighCharge || 100000
      : settings.roomCharge
  }
  const spaceTotal = (space: Space) =>
    drinkTotal(space) +
    sideTotal(space) +
    expenseTotal(space) +
    tcTotal(space) +
    roomFee(space) +
    (space.loan || 0) +
    (space.md || 0) * MD_UNIT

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

  const setCardRatio = (spaceId: string, n: number) => {
    const v = Math.max(0, Math.min(100, Math.round(n || 0)))
    setSpaces((prev) => prev.map((s) => (s.id === spaceId ? { ...s, cardRatio: v } : s)))
    void storage.updateSpace(spaceId, { cardRatio: v })
  }

  const setMd = (spaceId: string, n: number) => {
    const v = Math.max(0, Math.floor(n || 0))
    setSpaces((prev) => prev.map((s) => (s.id === spaceId ? { ...s, md: v } : s)))
    void storage.updateSpace(spaceId, { md: v })
  }

  const setLoan = (spaceId: string, amount: number) => {
    const v = Math.max(0, Math.round(amount || 0))
    setSpaces((prev) => prev.map((s) => (s.id === spaceId ? { ...s, loan: v } : s)))
    void storage.updateSpace(spaceId, { loan: v })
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
      .map((o) => ({ ...o, service: Math.min(o.service || 0, o.qty) }))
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

  // 메뉴에 없는 술을 이름·가격 직접 입력해 추가 (사람마다 가격 다른 경우)
  const addCustomOrder = (spaceId: string, name: string, price: number) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const nm = name.trim()
    if (!nm) return
    const order: OrderItem = {
      id: newId(),
      menuId: '',
      name: nm,
      price: Math.max(0, Math.round(price) || 0),
      qty: 1,
      service: 0,
    }
    const orders = [...s.orders, order]
    const openedAt = s.openedAt ?? Date.now()
    const drinkLog = [...(s.drinkLog ?? []), { id: newId(), menuId: '', name: nm, time: Date.now() }]
    setSpaces((prev) => prev.map((x) => (x.id === spaceId ? { ...x, orders, openedAt, drinkLog } : x)))
    void storage.updateSpace(spaceId, { orders, openedAt })
    void storage.updateSpace(spaceId, { drinkLog })
  }

  const toggleService = (spaceId: string, on: boolean) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const orders = on
      ? autoFreeOrders(s.orders, Math.floor(bottleCount(s) / 4))
      : s.orders.map((o) => ({ ...o, service: 0 }))
    setSpaces((prev) =>
      prev.map((x) => (x.id === spaceId ? { ...x, service3plus1: on, orders } : x)),
    )
    void storage.updateSpace(spaceId, { service3plus1: on })
    void storage.updateSpace(spaceId, { orders })
  }

  const applyAutoService = (spaceId: string) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const orders = autoFreeOrders(s.orders, Math.floor(bottleCount(s) / 4))
    setSpaces((prev) => prev.map((x) => (x.id === spaceId ? { ...x, orders } : x)))
    void storage.updateSpace(spaceId, { orders })
  }

  const setItemService = (spaceId: string, orderId: string, n: number) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const orders = s.orders.map((o) =>
      o.id === orderId ? { ...o, service: Math.max(0, Math.min(n, o.qty)) } : o,
    )
    setSpaces((prev) => prev.map((x) => (x.id === spaceId ? { ...x, orders } : x)))
    void storage.updateSpace(spaceId, { orders })
  }

  const clearSpace = (spaceId: string) => {
    setSpaces((prev) =>
      prev.map((s) =>
        s.id === spaceId
          ? { ...s, customer: '', orders: [], tcLog: [], drinkLog: [], girls: [], sides: [], expenses: [], headcount: 0, service3plus1: false, cardRatio: 0, loan: 0, md: 0, openedAt: null }
          : s,
      ),
    )
    void storage.updateSpace(spaceId, { customer: '', orders: [], tcLog: [], openedAt: null })
    void storage.updateSpace(spaceId, { drinkLog: [] })
    void storage.updateSpace(spaceId, { girls: [] })
    void storage.updateSpace(spaceId, { sides: [] })
    void storage.updateSpace(spaceId, { expenses: [] })
    void storage.updateSpace(spaceId, { headcount: 0 })
    void storage.updateSpace(spaceId, { service3plus1: false })
    void storage.updateSpace(spaceId, { cardRatio: 0 })
    void storage.updateSpace(spaceId, { loan: 0 })
    void storage.updateSpace(spaceId, { md: 0 })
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

  // --- 안주 ---
  const writeSides = (spaceId: string, sides: SideItem[], openedAt?: number | null) => {
    setSpaces((prev) =>
      prev.map((x) =>
        x.id === spaceId ? { ...x, sides, ...(openedAt !== undefined ? { openedAt } : {}) } : x,
      ),
    )
    void storage.updateSpace(spaceId, { sides })
    if (openedAt !== undefined) void storage.updateSpace(spaceId, { openedAt })
  }
  const addSide = (spaceId: string, name: string) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const sides = s.sides ?? []
    const idx = sides.findIndex((x) => x.name === name && !x.service)
    const next =
      idx >= 0
        ? sides.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x))
        : [...sides, { id: newId(), name, qty: 1, service: false }]
    writeSides(spaceId, next, s.openedAt ?? Date.now())
  }
  const changeSideQty = (spaceId: string, sideId: string, delta: number) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const next = (s.sides ?? [])
      .map((x) => (x.id === sideId ? { ...x, qty: x.qty + delta } : x))
      .filter((x) => x.qty > 0)
    writeSides(spaceId, next)
  }
  const toggleSideService = (spaceId: string, sideId: string) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    writeSides(
      spaceId,
      (s.sides ?? []).map((x) => (x.id === sideId ? { ...x, service: !x.service } : x)),
    )
  }
  const removeSide = (spaceId: string, sideId: string) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    writeSides(spaceId, (s.sides ?? []).filter((x) => x.id !== sideId))
  }

  // --- 지출 ---
  const addExpense = (
    spaceId: string,
    name: string,
    amount: number,
    kind: 'normal' | 'direct' | 'service' = 'normal',
  ) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const nm = name.trim()
    if (!nm || !(amount > 0)) return
    const expense: Expense = { id: newId(), name: nm, amount: Math.round(amount), kind }
    const expenses = [...(s.expenses ?? []), expense]
    const openedAt = s.openedAt ?? Date.now()
    setSpaces((prev) => prev.map((x) => (x.id === spaceId ? { ...x, expenses, openedAt } : x)))
    void storage.updateSpace(spaceId, { expenses })
    void storage.updateSpace(spaceId, { openedAt })
  }
  const removeExpense = (spaceId: string, expenseId: string) => {
    const s = spaces.find((x) => x.id === spaceId)
    if (!s) return
    const expenses = (s.expenses ?? []).filter((e) => e.id !== expenseId)
    setSpaces((prev) => prev.map((x) => (x.id === spaceId ? { ...x, expenses } : x)))
    void storage.updateSpace(spaceId, { expenses })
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
        sides: [],
        expenses: [],
        headcount: 0,
        service3plus1: false,
        cardRatio: 0,
        loan: 0,
        openedAt: null,
      })),
    )
    spaces.forEach((s) => {
      void storage.updateSpace(s.id, { customer: '', orders: [], tcLog: [], openedAt: null })
      void storage.updateSpace(s.id, { drinkLog: [] })
      void storage.updateSpace(s.id, { girls: [] })
      void storage.updateSpace(s.id, { sides: [] })
      void storage.updateSpace(s.id, { expenses: [] })
      void storage.updateSpace(s.id, { headcount: 0 })
      void storage.updateSpace(s.id, { service3plus1: false })
      void storage.updateSpace(s.id, { cardRatio: 0 })
      void storage.updateSpace(s.id, { loan: 0 })
    })
    const s = { ...settings, venueOpenedAt: null }
    setSettings(s)
    void storage.updateSettings(s)
  }

  // 방 마감 시 계산서 스냅샷 저장 후 방 비우기
  const saveBill = (space: Space) => {
    const total = spaceTotal(space)
    if (total > 0 || isOccupied(space)) {
      const girls: BillGirl[] = girlsIn(space).map((g) => ({
        name: g.name,
        memberId: g.memberId,
        color: memberColor(g.memberId),
        amount: girlAmount(g),
      }))
      const rec: BillRecord = {
        id: newId(),
        day: businessDayStr(),
        closedAt: Date.now(),
        label: space.label,
        customer: space.customer,
        orders: space.orders,
        sides: space.sides ?? [],
        expenses: space.expenses ?? [],
        girls,
        rt: roomFee(space),
        drink: drinkTotal(space),
        side: sideTotal(space),
        expense: expenseTotal(space),
        tc: tcTotal(space),
        total,
        cardRatio: space.cardRatio || 0,
        loan: space.loan || 0,
        md: space.md || 0,
        alloc: allocTotal(space),
      }
      setBills((prev) => [rec, ...prev])
      void storage.insertBill(rec)
    }
    clearSpace(space.id)
  }
  const deleteBill = (id: string) => {
    setBills((prev) => prev.filter((b) => b.id !== id))
    void storage.deleteBill(id)
  }
  const updateBill = (b: BillRecord) => {
    setBills((prev) => prev.map((x) => (x.id === b.id ? b : x)))
    void storage.updateBill(b)
  }

  const savePayout = (rec: PayoutRecord) => {
    setPayouts((prev) =>
      prev.some((p) => p.id === rec.id)
        ? prev.map((p) => (p.id === rec.id ? rec : p))
        : [rec, ...prev],
    )
    void storage.upsertPayout(rec)
  }
  const deletePayout = (id: string) => {
    setPayouts((prev) => prev.filter((p) => p.id !== id))
    void storage.deletePayout(id)
  }

  const applyImport = (entries: ImportEntry[]) => {
    const now = Date.now()
    const updated = spaces.map((s) => {
      const e = entries.find((x) => x.spaceId === s.id)
      if (!e) return s

      // orders: 값이 있으면 통째로 교체(덧붙이지 않음) → 다시 넣어도 중복 없음
      let orders = s.orders
      let drinkLog = s.drinkLog ?? []
      if (e.orders && e.orders.length > 0) {
        orders = e.orders.map((o) => ({
          id: newId(),
          menuId: o.menuId,
          name: o.name,
          price: o.price,
          qty: o.qty,
        }))
        drinkLog = []
        e.orders.forEach((o) => {
          for (let i = 0; i < o.qty; i++)
            drinkLog.push({ id: newId(), menuId: o.menuId, name: o.name, time: now })
        })
      }

      // girls: 값이 있으면 통째로 교체
      let girls = s.girls ?? []
      if (e.girls && e.girls.length > 0) {
        girls = e.girls.map((g) => ({
          id: newId(),
          name: g.name.trim(),
          memberId: g.memberId,
          startAt: g.startAt || now,
          endAt: g.ended ? now : null,
          amountOverride: g.amountOverride ?? null,
          extended: !!g.extended,
        }))
      }

      // expenses: 값이 있으면 통째로 교체
      let expenses = s.expenses ?? []
      if (e.expenses && e.expenses.length > 0) {
        expenses = e.expenses
          .filter((x) => x.amount > 0)
          .map((x) => ({
            id: newId(),
            name: x.name.trim() || '지출',
            amount: Math.round(x.amount),
            kind: x.kind,
          }))
      }

      return {
        ...s,
        customer: e.customer ? e.customer : s.customer,
        headcount: e.headcount && e.headcount > 0 ? e.headcount : s.headcount,
        orders,
        girls,
        expenses,
        drinkLog,
        openedAt: s.openedAt ?? now,
      }
    })
    setSpaces(updated)
    entries.forEach((e) => {
      const s = updated.find((x) => x.id === e.spaceId)
      if (!s) return
      void storage.updateSpace(s.id, {
        customer: s.customer,
        headcount: s.headcount,
        orders: s.orders,
        girls: s.girls,
        expenses: s.expenses,
        drinkLog: s.drinkLog,
        openedAt: s.openedAt,
      })
    })
  }

  const value: Store = {
    now,
    spaces,
    menu,
    members,
    settings,
    loading,
    bottleCount,
    serviceCount,
    freeAllowed,
    drinkTotal,
    sidesIn,
    sideUnit,
    sideTotal,
    expenseTotal,
    girlAmount,
    girlElapsed,
    girlsIn,
    tcTotal,
    allocTotal,
    roomFee,
    spaceTotal,
    isOccupied,
    memberName,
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
    clearSpace,
    addGirl,
    updateGirl,
    removeGirl,
    addSide,
    changeSideQty,
    toggleSideService,
    removeSide,
    addExpense,
    removeExpense,
    addMember,
    removeMember,
    updateMenu,
    addMenu,
    removeMenu,
    saveSettings,
    openVenue,
    closeVenue,
    closures,
    bills,
    saveBill,
    deleteBill,
    updateBill,
    payouts,
    savePayout,
    deletePayout,
    applyImport,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
