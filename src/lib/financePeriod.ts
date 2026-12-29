import type { FinanceSetup } from '../api/types'
import { todayIso } from './format'

/** The month and holder open in the Controle Financeira (phase 3): the month before the current one, never before the first. */
export interface FinancePeriod {
  competence: string
  holderId: number | null
}

export function defaultPeriod(setup: FinanceSetup): FinancePeriod {
  const today = todayIso().slice(0, 7)
  const [year, month] = today.split('-').map(Number)
  const previous = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`
  const competence = previous < setup.firstCompetence ? setup.firstCompetence : previous
  const holder = setup.holders.find((h) => h.active) ?? setup.holders[0]
  return { competence, holderId: holder?.id ?? null }
}
