import { supabase } from './lib/supabase'
import type { BillRecord, ClosureRecord, ClosureRoom, DrinkLog, Expense, Girl, Hostess, Member, MenuItem, OrderItem, PayoutRecord, Settings, SideItem, Space, TcRecord } from './types'

// 2단계: Supabase(Postgres + Realtime)로 데이터를 공유한다.
// 화면 코드(store.tsx)는 storage의 fetch/update/subscribe만 사용한다.

export function newId(): string {
  // crypto.randomUUID()는 보안 컨텍스트(https/localhost)에서만 동작한다.
  // 폰에서 http://LAN-IP 로 열면 undefined라 앱이 죽으므로 폴백을 둔다.
  const c: Crypto | undefined = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  if (c && typeof c.getRandomValues === 'function') {
    const b = c.getRandomValues(new Uint8Array(16))
    b[6] = (b[6] & 0x0f) | 0x40
    b[8] = (b[8] & 0x3f) | 0x80
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0'))
    return `${h[0]}${h[1]}${h[2]}${h[3]}-${h[4]}${h[5]}-${h[6]}${h[7]}-${h[8]}${h[9]}-${h[10]}${h[11]}${h[12]}${h[13]}${h[14]}${h[15]}`
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export const defaultSettings: Settings = {
  venueName: '',
  hourlyRate: 120000,
  roomCharge: 80000,
  hallBarCharge: 50000,
  rtHighCharge: 100000,
  rtHighFrom: 5,
  tcBlockMinutes: 30,
  tcBlockAmount: 60000,
  venueOpenedAt: null,
}

// --- DB row <-> 도메인 타입 매핑 (Postgres 컬럼은 snake_case) ---

interface SpaceRow {
  id: string
  label: string
  group: string
  customer: string
  orders: OrderItem[] | null
  tc_log: TcRecord[] | null
  drink_log: DrinkLog[] | null
  girls: Girl[] | null
  sides: SideItem[] | null
  expenses: Expense[] | null
  headcount: number | null
  service_3plus1: boolean | null
  card_ratio: number | null
  loan: number | null
  md: number | null
  opened_at: number | null
}
const fromSpaceRow = (r: SpaceRow): Space => ({
  id: r.id,
  label: r.label,
  group: r.group,
  customer: r.customer,
  orders: r.orders ?? [],
  tcLog: r.tc_log ?? [],
  drinkLog: r.drink_log ?? [],
  girls: r.girls ?? [],
  sides: r.sides ?? [],
  expenses: r.expenses ?? [],
  headcount: r.headcount ?? 0,
  service3plus1: r.service_3plus1 ?? false,
  cardRatio: r.card_ratio ?? 0,
  loan: r.loan ?? 0,
  md: r.md ?? 0,
  openedAt: r.opened_at,
})
const toSpaceRow = (p: Partial<Space>): Record<string, unknown> => {
  const row: Record<string, unknown> = {}
  if (p.label !== undefined) row.label = p.label
  if (p.group !== undefined) row.group = p.group
  if (p.customer !== undefined) row.customer = p.customer
  if (p.orders !== undefined) row.orders = p.orders
  if (p.tcLog !== undefined) row.tc_log = p.tcLog
  if (p.drinkLog !== undefined) row.drink_log = p.drinkLog
  if (p.girls !== undefined) row.girls = p.girls
  if (p.sides !== undefined) row.sides = p.sides
  if (p.expenses !== undefined) row.expenses = p.expenses
  if (p.headcount !== undefined) row.headcount = p.headcount
  if (p.service3plus1 !== undefined) row.service_3plus1 = p.service3plus1
  if (p.cardRatio !== undefined) row.card_ratio = p.cardRatio
  if (p.loan !== undefined) row.loan = p.loan
  if (p.md !== undefined) row.md = p.md
  if (p.openedAt !== undefined) row.opened_at = p.openedAt
  return row
}

interface HostessRow {
  id: string
  name: string
  working: boolean
  room_id: string | null
  entered_at: number | null
  times: number
}
const fromHostessRow = (r: HostessRow): Hostess => ({
  id: r.id,
  name: r.name,
  working: r.working,
  roomId: r.room_id,
  enteredAt: r.entered_at,
  times: r.times,
})
const toHostessRow = (p: Partial<Hostess>): Record<string, unknown> => {
  const row: Record<string, unknown> = {}
  if (p.id !== undefined) row.id = p.id
  if (p.name !== undefined) row.name = p.name
  if (p.working !== undefined) row.working = p.working
  if (p.roomId !== undefined) row.room_id = p.roomId
  if (p.enteredAt !== undefined) row.entered_at = p.enteredAt
  if (p.times !== undefined) row.times = p.times
  return row
}

interface SettingsRow {
  venue_name: string
  hourly_rate: number
  room_charge: number
  hall_bar_charge: number
  rt_high_charge: number | null
  rt_high_from: number | null
  tc_block_minutes: number | null
  tc_block_amount: number | null
  venue_opened_at: number | null
}
const fromSettingsRow = (r: SettingsRow): Settings => ({
  venueName: r.venue_name,
  hourlyRate: r.hourly_rate,
  roomCharge: r.room_charge,
  hallBarCharge: r.hall_bar_charge,
  rtHighCharge: r.rt_high_charge ?? 100000,
  rtHighFrom: r.rt_high_from ?? 5,
  tcBlockMinutes: r.tc_block_minutes ?? 30,
  tcBlockAmount: r.tc_block_amount ?? 60000,
  venueOpenedAt: r.venue_opened_at ?? null,
})
const toSettingsRow = (s: Settings): Record<string, unknown> => ({
  venue_name: s.venueName,
  hourly_rate: s.hourlyRate,
  room_charge: s.roomCharge,
  hall_bar_charge: s.hallBarCharge,
  rt_high_charge: s.rtHighCharge,
  rt_high_from: s.rtHighFrom,
  tc_block_minutes: s.tcBlockMinutes,
  tc_block_amount: s.tcBlockAmount,
  venue_opened_at: s.venueOpenedAt,
})

// --- 멤버 (별도 테이블) ---
async function fetchMembers(): Promise<Member[]> {
  const { data, error } = await supabase.from('members').select('*').order('name')
  if (error) throw error
  return data as Member[]
}
async function insertMember(m: Member): Promise<void> {
  const { error } = await supabase.from('members').insert(m)
  if (error) console.error('insertMember', error)
}
async function deleteMember(id: string): Promise<void> {
  const { error } = await supabase.from('members').delete().eq('id', id)
  if (error) console.error('deleteMember', error)
}

// --- 불러오기 ---

async function fetchSpaces(): Promise<Space[]> {
  const { data, error } = await supabase.from('spaces').select('*').order('label')
  if (error) throw error
  return (data as SpaceRow[]).map(fromSpaceRow)
}

async function fetchHostesses(): Promise<Hostess[]> {
  const { data, error } = await supabase.from('hostesses').select('*')
  if (error) throw error
  return (data as HostessRow[]).map(fromHostessRow)
}

interface MenuRow {
  id: string
  name: string
  abbr: string
  price: number
  alloc_tier: string | null
  alloc_amount: number | null
}
const fromMenuRow = (r: MenuRow): MenuItem => ({
  id: r.id,
  name: r.name,
  abbr: r.abbr,
  price: r.price,
  allocTier: (r.alloc_tier as MenuItem['allocTier']) || '',
  allocAmount: Number(r.alloc_amount) || 0,
})
const toMenuRow = (p: Partial<MenuItem>): Record<string, unknown> => {
  const row: Record<string, unknown> = {}
  if (p.id !== undefined) row.id = p.id
  if (p.name !== undefined) row.name = p.name
  if (p.abbr !== undefined) row.abbr = p.abbr
  if (p.price !== undefined) row.price = p.price
  if (p.allocTier !== undefined) row.alloc_tier = p.allocTier
  if (p.allocAmount !== undefined) row.alloc_amount = p.allocAmount
  return row
}
async function fetchMenu(): Promise<MenuItem[]> {
  const { data, error } = await supabase.from('menu').select('*').order('price')
  if (error) throw error
  return (data as MenuRow[]).map(fromMenuRow)
}

async function fetchSettings(): Promise<Settings> {
  const { data, error } = await supabase
    .from('settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  return data ? fromSettingsRow(data as SettingsRow) : defaultSettings
}

// --- 쓰기 (실패 시 콘솔에만 기록 — 다른 기기 새로고침/재동기화로 회복됨) ---

async function updateSpace(id: string, patch: Partial<Space>): Promise<void> {
  const { error } = await supabase.from('spaces').update(toSpaceRow(patch)).eq('id', id)
  if (error) console.error('updateSpace', error)
}

async function insertHostess(h: Hostess): Promise<void> {
  const { error } = await supabase.from('hostesses').insert(toHostessRow(h))
  if (error) console.error('insertHostess', error)
}
async function updateHostess(id: string, patch: Partial<Hostess>): Promise<void> {
  const { error } = await supabase.from('hostesses').update(toHostessRow(patch)).eq('id', id)
  if (error) console.error('updateHostess', error)
}
async function deleteHostess(id: string): Promise<void> {
  const { error } = await supabase.from('hostesses').delete().eq('id', id)
  if (error) console.error('deleteHostess', error)
}

async function insertMenuItem(m: MenuItem): Promise<void> {
  const { error } = await supabase.from('menu').insert(toMenuRow(m))
  if (error) console.error('insertMenuItem', error)
}
async function updateMenuItem(id: string, patch: Partial<MenuItem>): Promise<void> {
  const { error } = await supabase.from('menu').update(toMenuRow(patch)).eq('id', id)
  if (error) console.error('updateMenuItem', error)
}
async function deleteMenuItem(id: string): Promise<void> {
  const { error } = await supabase.from('menu').delete().eq('id', id)
  if (error) console.error('deleteMenuItem', error)
}

async function updateSettings(s: Settings): Promise<void> {
  // 행이 없으면 생성, 있으면 갱신 (update만 쓰면 행이 없을 때 조용히 무시되어 초기화됨)
  const { error } = await supabase.from('settings').upsert({ id: 1, ...toSettingsRow(s) })
  if (error) console.error('updateSettings', error)
}

async function insertClosure(record: ClosureRecord): Promise<void> {
  const { error } = await supabase.from('closures').insert({
    id: record.id,
    closed_at: record.closedAt,
    venue_opened_at: record.venueOpenedAt,
    rooms: record.rooms,
  })
  if (error) console.error('insertClosure', error)
}

async function fetchClosures(): Promise<ClosureRecord[]> {
  const { data, error } = await supabase
    .from('closures')
    .select('id, closed_at, venue_opened_at, rooms')
    .order('closed_at', { ascending: false })
    .limit(60)
  if (error) throw error
  return (data ?? []).map((r: { id: string; closed_at: number; venue_opened_at: number | null; rooms: ClosureRoom[] }) => ({
    id: r.id,
    closedAt: r.closed_at,
    venueOpenedAt: r.venue_opened_at ?? null,
    rooms: r.rooms,
  }))
}

// --- 실시간 구독 (다른 기기의 변경을 반영) ---

type Unsubscribe = () => void
type ChangeKind = 'upsert' | 'delete'

function subscribeSpaces(onChange: (row: Space, kind: ChangeKind) => void): Unsubscribe {
  const channel = supabase
    .channel('spaces-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'spaces' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onChange(fromSpaceRow(payload.old as SpaceRow), 'delete')
        } else {
          onChange(fromSpaceRow(payload.new as SpaceRow), 'upsert')
        }
      },
    )
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

function subscribeHostesses(onChange: (row: Hostess, kind: ChangeKind) => void): Unsubscribe {
  const channel = supabase
    .channel('hostesses-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'hostesses' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onChange(fromHostessRow(payload.old as HostessRow), 'delete')
        } else {
          onChange(fromHostessRow(payload.new as HostessRow), 'upsert')
        }
      },
    )
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

function subscribeMenu(onChange: (row: MenuItem, kind: ChangeKind) => void): Unsubscribe {
  const channel = supabase
    .channel('menu-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'menu' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onChange(fromMenuRow(payload.old as MenuRow), 'delete')
        } else {
          onChange(fromMenuRow(payload.new as MenuRow), 'upsert')
        }
      },
    )
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

function subscribeSettings(onChange: (settings: Settings) => void): Unsubscribe {
  const channel = supabase
    .channel('settings-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'settings' },
      (payload) => {
        if (payload.new) onChange(fromSettingsRow(payload.new as SettingsRow))
      },
    )
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

function subscribeMembers(onChange: (row: Member, kind: ChangeKind) => void): Unsubscribe {
  const channel = supabase
    .channel('members-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'members' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onChange(payload.old as Member, 'delete')
        } else {
          onChange(payload.new as Member, 'upsert')
        }
      },
    )
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

// --- 저장된 계산서 (bills) ---
async function fetchBills(): Promise<BillRecord[]> {
  const { data, error } = await supabase
    .from('bills')
    .select('*')
    .order('closed_at', { ascending: false })
    .limit(1000)
  if (error) throw error
  return (data ?? []).map((r: { data: BillRecord }) => r.data)
}
async function insertBill(b: BillRecord): Promise<void> {
  const { error } = await supabase
    .from('bills')
    .insert({ id: b.id, day: b.day, closed_at: b.closedAt, data: b })
  if (error) console.error('insertBill', error)
}
async function deleteBill(id: string): Promise<void> {
  const { error } = await supabase.from('bills').delete().eq('id', id)
  if (error) console.error('deleteBill', error)
}
async function updateBill(b: BillRecord): Promise<void> {
  const { error } = await supabase
    .from('bills')
    .update({ data: b, closed_at: b.closedAt })
    .eq('id', b.id)
  if (error) console.error('updateBill', error)
}
function subscribeBills(
  onChange: (rec: BillRecord | { id: string }, kind: ChangeKind) => void,
): Unsubscribe {
  const channel = supabase
    .channel('bills-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bills' }, (payload) => {
      if (payload.eventType === 'DELETE') {
        onChange({ id: (payload.old as { id: string }).id }, 'delete')
      } else {
        onChange((payload.new as { data: BillRecord }).data, 'upsert')
      }
    })
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

// --- 웨이터 일당 마감 (payouts) ---
async function fetchPayouts(): Promise<PayoutRecord[]> {
  const { data, error } = await supabase
    .from('payouts')
    .select('*')
    .order('day', { ascending: false })
    .limit(1000)
  if (error) throw error
  return (data ?? []).map((r: { data: PayoutRecord }) => r.data)
}
async function upsertPayout(p: PayoutRecord): Promise<void> {
  const { error } = await supabase
    .from('payouts')
    .upsert({ id: p.id, day: p.day, closed_at: p.closedAt, data: p })
  if (error) console.error('upsertPayout', error)
}
async function deletePayout(id: string): Promise<void> {
  const { error } = await supabase.from('payouts').delete().eq('id', id)
  if (error) console.error('deletePayout', error)
}
function subscribePayouts(
  onChange: (rec: PayoutRecord | { id: string }, kind: ChangeKind) => void,
): Unsubscribe {
  const channel = supabase
    .channel('payouts-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'payouts' }, (payload) => {
      if (payload.eventType === 'DELETE') {
        onChange({ id: (payload.old as { id: string }).id }, 'delete')
      } else {
        onChange((payload.new as { data: PayoutRecord }).data, 'upsert')
      }
    })
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

export const storage = {
  fetchSpaces,
  fetchBills,
  insertBill,
  deleteBill,
  updateBill,
  subscribeBills,
  fetchPayouts,
  upsertPayout,
  deletePayout,
  subscribePayouts,
  fetchHostesses,
  fetchMenu,
  fetchSettings,
  fetchMembers,
  insertMember,
  deleteMember,
  updateSpace,
  insertHostess,
  updateHostess,
  deleteHostess,
  insertMenuItem,
  updateMenuItem,
  deleteMenuItem,
  updateSettings,
  subscribeSpaces,
  subscribeHostesses,
  subscribeMenu,
  subscribeSettings,
  subscribeMembers,
  insertClosure,
  fetchClosures,
}
