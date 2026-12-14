import type { BalanceStatus, BrazilianState, HistoryEventType, InstallmentOrigin, InstallmentStatus, SendStatus, SlipStatus, UserRole, HolderType, TaskStatus } from '../api/types'

const TIME_ZONE = 'America/Sao_Paulo'

/** `2026-10-05` → `05/10/2026`, without going through Date (no time zone shift). */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

/** `2026-09-01` → `09/2026`. */
export function formatMonth(isoDate: string): string {
  const [year, month] = isoDate.split('-')
  return `${month}/${year}`
}

/** `2026-09` → first (`2026-09-01`) or last (`2026-09-30`) day of that month. */
export function firstDayOfMonth(month: string): string {
  return `${month}-01`
}

export function lastDayOfMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return toIsoDate(year, monthNumber, new Date(year, monthNumber, 0).getDate())
}

export function formatDateTime(isoInstant: string): string {
  return new Date(isoInstant).toLocaleString('pt-BR', { timeZone: TIME_ZONE, dateStyle: 'short', timeStyle: 'short' })
}

/** An instant as a date only (`2026-10-05T14:30:00Z` → `05/10/2026`), in Brazil's time zone. */
export function formatInstantDate(isoInstant: string): string {
  return new Date(isoInstant).toLocaleDateString('pt-BR', { timeZone: TIME_ZONE })
}

export function formatMoney(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** `400` → `0,4 s`; `45000` → `45 s`; `150000` → `2 min 30 s`. */
export function formatDuration(millis: number): string {
  if (millis < 10_000) return `${(millis / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`
  const seconds = Math.round(millis / 1000)
  if (seconds < 60) return `${seconds} s`
  const rest = seconds % 60
  return rest === 0 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 60)} min ${rest} s`
}

/** Today in Brazil as `yyyy-MM-dd`, whatever the browser's time zone. */
export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date())
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Whole days from today (in Brazil) to `isoDate`: 1 is tomorrow, -2 was two days ago. */
export function daysFromToday(isoDate: string): number {
  const toUtc = (iso: string) => {
    const [year, month, day] = iso.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtc(isoDate) - toUtc(todayIso())) / 86_400_000)
}

/** `hoje`, `amanhã`, `em 5 dias`, `ontem`, `há 3 dias`. */
export function relativeDay(isoDate: string): string {
  const days = daysFromToday(isoDate)
  if (days === 0) return 'hoje'
  if (days === 1) return 'amanhã'
  if (days === -1) return 'ontem'
  return days > 0 ? `em ${days} dias` : `há ${-days} dias`
}

/** Day of the week of a `yyyy-MM-dd` date, without a time zone shift. */
export function weekdayOf(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).getDay()
}

/** `2026-10-09` → `9 de outubro`. */
export function formatDayMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-').map(Number)
  return `${day} de ${MONTH_NAMES[month - 1].toLowerCase()}`
}

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

export const WEEKDAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export const WEEKDAY_FULL_NAMES = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado',
]

/** Shared by the list and the details screen. */
export const DELETE_SLIP_CONFIRMATION = 'Você tem certeza que deseja excluir?'

export const ROLE_LABELS: Record<UserRole, string> = {
  FISCAL: 'Fiscal',
  FINANCIAL: 'Financeiro',
  ACCOUNTING: 'Contábil',
  ADMIN: 'Administrador',
}

export const ORIGIN_LABELS: Record<InstallmentOrigin, string> = {
  SEFAZ: 'SEFAZ',
  ECAC: 'ECAC',
  PGFN: 'PGFN',
  SN: 'SN',
}

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  ACTIVE: 'Ativo',
  RESCINDED: 'Rescindido',
  SETTLED: 'Liquidado',
}

export const STATE_LABELS: Record<BrazilianState, string> = {
  AC: 'AC – Acre',
  AL: 'AL – Alagoas',
  AP: 'AP – Amapá',
  AM: 'AM – Amazonas',
  BA: 'BA – Bahia',
  CE: 'CE – Ceará',
  DF: 'DF – Distrito Federal',
  ES: 'ES – Espírito Santo',
  GO: 'GO – Goiás',
  MA: 'MA – Maranhão',
  MT: 'MT – Mato Grosso',
  MS: 'MS – Mato Grosso do Sul',
  MG: 'MG – Minas Gerais',
  PA: 'PA – Pará',
  PB: 'PB – Paraíba',
  PR: 'PR – Paraná',
  PE: 'PE – Pernambuco',
  PI: 'PI – Piauí',
  RJ: 'RJ – Rio de Janeiro',
  RN: 'RN – Rio Grande do Norte',
  RS: 'RS – Rio Grande do Sul',
  RO: 'RO – Rondônia',
  RR: 'RR – Roraima',
  SC: 'SC – Santa Catarina',
  SP: 'SP – São Paulo',
  SE: 'SE – Sergipe',
  TO: 'TO – Tocantins',
}

export const SLIP_STATUS_LABELS: Record<SlipStatus, string> = {
  PENDING: 'Pendente',
  OVERDUE: 'Vencida',
  PAID: 'Paga',
}

export const SEND_STATUS_LABELS: Record<SendStatus, string> = {
  SENT: 'Enviado',
  CANCELED: 'Cancelado',
  ARCHIVED: 'Arquivado',
}

export const HISTORY_EVENT_LABELS: Record<HistoryEventType, string> = {
  CREATED: 'Guia cadastrada',
  OPENED: 'Guia aberta',
  RECEIPT_ADDED: 'Comprovante adicionado',
  RECEIPT_REMOVED: 'Comprovante removido',
  DELETED: 'Guia excluída',
  RESTORED: 'Guia restaurada',
  REPLACED: 'Cancelada: substituída por nova guia',
}

export const BALANCE_STATUS_LABELS: Record<BalanceStatus, string> = {
  PENDING: 'Pendente',
  DIVERGENT: 'Divergente',
  OK: 'OK',
  NO_MOVEMENT: 'Sem movimento',
}

/** Existing badge colours: OK green, divergent red, pending amber, no movement grey. */
export const BALANCE_STATUS_BADGES: Record<BalanceStatus, string> = {
  PENDING: 'badge-pending',
  DIVERGENT: 'badge-overdue',
  OK: 'badge-paid',
  NO_MOVEMENT: 'badge-archived',
}

export const HOLDER_TYPE_LABELS: Record<HolderType, string> = {
  CHECKING: 'Conta corrente',
  INVESTMENT: 'Aplicação',
}

/** `12345678` → `12.345.678` (the root of a CNPJ). */
export function formatCnpjRoot(root: string): string {
  return `${root.slice(0, 2)}.${root.slice(2, 5)}.${root.slice(5, 8)}`
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  DONE: 'Concluído',
  NOT_APPLICABLE: 'Não se aplica',
}

/** The system's status colours, plus blue for "Em andamento" (decided by the user on 25/11/2026). */
export const TASK_STATUS_BADGES: Record<TaskStatus, string> = {
  PENDING: 'badge-pending',
  IN_PROGRESS: 'badge-progress',
  DONE: 'badge-paid',
  NOT_APPLICABLE: 'badge-archived',
}

/** The stages by their names only (the user asked for no "Fase 1" on 26/11/2026). */
export const PHASE_TITLES: Record<number, string> = {
  1: 'Importações e confrontos',
  2: 'Conciliação',
  3: 'Encerramento mensal',
  4: 'Tarefas anuais',
}
