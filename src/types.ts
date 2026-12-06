export interface OrderItem {
  id: string
  menuId: string
  name: string // 주문 당시 메뉴명 스냅샷
  price: number // 주문 당시 가격 스냅샷
  qty: number // 병 수
  service?: number // 3+1 서비스로 무료 처리된 병 수 (0~qty)
}

// 카톡 양식 자동입력 — 방 하나에 반영할 내용
export interface ImportEntry {
  spaceId: string
  customer?: string
  headcount?: number
  // 각 필드는 "값이 있을 때만 그 방의 해당 항목을 통째로 교체"함 (덧붙이지 않음)
  orders?: { menuId: string; name: string; price: number; qty: number }[]
  girls?: {
    name: string
    memberId: string | null
    startAt: number
    extended?: boolean
    amountOverride?: number | null
    ended?: boolean
  }[]
  expenses?: { name: string; amount: number; kind: 'normal' | 'direct' | 'service' }[]
}

// 웨이터 일당 마감(정산) 기록 — 하루 1건
export interface PayoutRecord {
  id: string // p-YYYY-MM-DD
  day: string // YYYY-MM-DD
  closedAt: number
  workers: string[] // 그날 근무한 웨이터 이름들
  rooms: number // 총 룸 수
  highRooms: number // 5인 이상 방 수
  roomCharge: number // 적용된 일반방 RT 단가(스냅샷)
  rtHighCharge: number // 적용된 5인이상방 RT 단가(스냅샷)
  rtTotal: number // RT 합계
  tips: { name: string; amount: number }[] // 각자 팁(원)
  tipTotal: number
  pool: number // rtTotal + tipTotal
  perPerson: number // pool / workers.length
}

// (레거시) 예전 아가씨 TC 기록 — 새 모델에서는 사용하지 않음, 호환용으로 유지.
export interface TcRecord {
  id: string
  name: string
  amount: number
  label: string
}

// 술 한 병이 추가될 때마다 그 시각을 기록한다. (주류 추가 시간 나열용)
export interface DrinkLog {
  id: string
  menuId: string
  name: string // 추가 당시 메뉴명 스냅샷
  time: number // 추가된 시각(ms)
}

// 안주: 종류별로 추가. 1개 단가는 손님에 따라(시영 1만, 그 외 2만). service=공짜(S.V)
export interface SideItem {
  id: string
  name: string
  qty: number
  service: boolean
}

// 지출: 배달·심부름 등 주류와 TC 사이에 추가하는 금액 (1만원 단위)
// kind: normal=합계 포함, service=공짜(합계 제외·S.V 표시), direct=직결(손님 계산서 제외)
export interface Expense {
  id: string
  name: string
  amount: number
  kind?: 'normal' | 'direct' | 'service'
}

// 멤버: 아가씨를 관리하는 직원. 각자 지정 색이 있다. color '' = 무색(기본)
export interface Member {
  id: string
  name: string
  color: string
}

// 아가씨 1명 (방에 직접 추가). TC는 시작시간부터 블록 단위로 오른다.
export interface Girl {
  id: string
  name: string
  memberId: string | null // 소속 멤버(색), null이면 무소속
  startAt: number // 시작 시각(ms) — 직접 지정/수정 가능
  endAt: number | null // 끝나는 시각, null이면 진행 중(현재까지 계산)
  amountOverride: number | null // 직접 수정한 금액, null이면 자동 계산
  extended?: boolean // 연장 여부 (카톡 양식 '연')
}

export interface Space {
  id: string
  label: string // "401", "501"
  group: string // 표시 구역: 4층 / 5층 ...
  customer: string // 누구 손님 (자유 입력)
  orders: OrderItem[]
  tcLog: TcRecord[] // (레거시) 미사용
  drinkLog: DrinkLog[] // 술 추가 시각 로그 (추가된 순서대로)
  girls: Girl[] // 이 방의 아가씨들
  sides: SideItem[] // 안주
  expenses: Expense[] // 지출(배달·심부름 등)
  headcount: number // 손님 인원수 (RT 계산용)
  service3plus1: boolean // 3+1 서비스 적용 여부
  cardRatio: number // 카드 결제 비율(%) 0~100
  loan: number // 차용 금액(원)
  md?: number // MD 개수 (1개당 10만원)
  openedAt: number | null // 첫 주문/입장 시각, null이면 빈 곳
}

// (레거시) 예전 전역 아가씨 — 새 모델에서는 사용하지 않음, 호환용으로 유지.
export interface Hostess {
  id: string
  name: string
  working: boolean
  roomId: string | null
  enteredAt: number | null
  times: number
}

export interface MenuItem {
  id: string
  name: string
  abbr: string // 현황판 약칭
  price: number
  allocTier?: '' | '12' | '17' | 'custom' // 할당 등급: 12년산 / 17년산 / 직접입력 / 없음
  allocAmount?: number // allocTier==='custom'일 때 병당 할당가(원)
}

// 저장된 계산서 1장 (방 마감 시 스냅샷) — 라이브 데이터가 지워져도 그대로 보인다.
export interface BillGirl {
  name: string
  memberId: string | null
  color: string
  amount: number
}
export interface BillRecord {
  id: string
  day: string
  closedAt: number
  label: string
  customer: string
  orders: OrderItem[]
  sides: SideItem[]
  expenses: Expense[]
  girls: BillGirl[]
  rt: number
  drink: number
  side?: number // 안주 합계
  expense: number
  tc: number
  total: number
  cardRatio: number
  loan: number // 차용
  md?: number // MD 개수
  alloc: number // 할당값(아가씨 TC + 술 할당)
}

export interface ClosureRoom {
  label: string
  customer: string
  drink: number
  tc: number
  rt: number
  total: number
}

export interface ClosureRecord {
  id: string
  closedAt: number
  venueOpenedAt: number | null
  rooms: ClosureRoom[]
}

export interface Settings {
  venueName: string // 업장명 (계산서 상단)
  hourlyRate: number // (레거시) 미사용
  roomCharge: number // 룸티(RT) — 방 기본, 기본 80000
  hallBarCharge: number // (레거시) 미사용
  rtHighCharge: number // N명 이상일 때 RT, 기본 100000
  rtHighFrom: number // 이 인원수부터 rtHighCharge 적용, 기본 5
  tcBlockMinutes: number // TC 블록 길이(분), 기본 30
  tcBlockAmount: number // TC 블록당 금액(원), 기본 60000
  venueOpenedAt: number | null // 오픈 기록 시각
}
