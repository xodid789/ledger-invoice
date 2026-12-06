// 카드 결제 할증: 시영 사장 10%, 그 외 15%
export function cardRate(customer: string): number {
  return (customer || '').includes('시영') ? 0.1 : 0.15
}

// 만원 단위 올림 (151,000 → 160,000)
export function ceilMan(n: number): number {
  return Math.ceil(n / 10000) * 10000
}

// 안주 1개 단가: 시영 사장 1만원, 그 외 2만원
export function sideUnitPrice(customer: string): number {
  return (customer || '').includes('시영') ? 10000 : 20000
}

export interface PaySplit {
  ratio: number // 카드 비율 0~100
  cardBase: number // 할증 전 카드 기준금액
  cashAmount: number // 현금 금액
  cardAmount: number // 카드 금액(할증+올림)
}

// total: 기본 합계, cardRatio: 카드 비율(%)
export function splitPayment(total: number, cardRatio: number, customer: string): PaySplit {
  const ratio = Math.max(0, Math.min(100, Math.round(cardRatio || 0)))
  const cardBase = Math.round((total * ratio) / 100)
  const cashAmount = total - cardBase
  const cardAmount = cardBase > 0 ? ceilMan(cardBase * (1 + cardRate(customer))) : 0
  return { ratio, cardBase, cashAmount, cardAmount }
}
