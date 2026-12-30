export type UserRole = 'FISCAL' | 'FINANCIAL' | 'ACCOUNTING' | 'ADMIN'
export type SendStatus = 'SENT' | 'CANCELED' | 'ARCHIVED'
export type SlipStatus = 'PENDING' | 'OVERDUE' | 'PAID'
export type HistoryEventType = 'CREATED' | 'OPENED' | 'RECEIPT_ADDED' | 'RECEIPT_REMOVED' | 'DELETED' | 'RESTORED' | 'REPLACED'

export interface User {
  id: number
  name: string
  email: string
  role: UserRole
  /** Ids of the companies whose slip e-mails this user receives. */
  notificationCompanyIds: number[]
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface UserInput {
  name: string
  email: string
  role: UserRole
  notificationCompanyIds: number[]
  active: boolean
  /** Empty keeps the current password when updating. */
  password?: string
}

export interface LoginResult {
  token: string
  expiresAt: string
  user: User
}

export interface Company {
  id: number
  name: string
  cnpj: string
  formattedCnpj: string
  tradeName: string | null
  /** An inactive company keeps its slips and plans, but isn't offered for new ones. */
  active: boolean
  label: string
  createdAt: string
  updatedAt: string
  /** Ids of the users notified about this company's slips. */
  notifiedUserIds: number[]
  /** Codes of the group's company mapping: digits as text (leading zeros kept), or null. */
  cigamCode: string | null
  dominioCode: string | null
}

export interface CompanyInput {
  name: string
  cnpj: string
  tradeName: string | null
  active: boolean
  notifiedUserIds: number[]
  cigamCode: string | null
  dominioCode: string | null
}

export interface CompanyRef {
  id: number
  name: string
  label: string
}

export interface SlipType {
  id: number
  name: string
  /** Slips of this type may be tied to an installment plan (parcelamento). */
  installment: boolean
}

export interface SlipTypeInput {
  name: string
  installment: boolean
}

/** SN = Simples Nacional: no plan number, at most one per company. */
export type InstallmentOrigin = 'SEFAZ' | 'ECAC' | 'PGFN' | 'SN'

/** Only ACTIVE plans can be picked for a new slip. */
export type InstallmentStatus = 'ACTIVE' | 'RESCINDED' | 'SETTLED'
export type BrazilianState =
  | 'AC' | 'AL' | 'AP' | 'AM' | 'BA' | 'CE' | 'DF' | 'ES' | 'GO' | 'MA' | 'MT' | 'MS' | 'MG' | 'PA'
  | 'PB' | 'PR' | 'PE' | 'PI' | 'RJ' | 'RN' | 'RS' | 'RO' | 'RR' | 'SC' | 'SP' | 'SE' | 'TO'

export interface InstallmentPlan {
  id: number
  /** Null for the Simples Nacional (SN) plan, which has no number. */
  number: string | null
  origin: InstallmentOrigin
  /** Only SEFAZ plans have a state (UF). */
  state: BrazilianState | null
  /** `Parcelamento SEFAZ SP 123`, `Parcelamento PGFN 123`, `Parcelamento 123` (ECAC) or `Parcelamento Simples Nacional`. */
  subject: string
  cigamNumber: string
  company: CompanyRef
  installmentCount: number
  status: InstallmentStatus
  createdAt: string
  updatedAt: string
}

export interface InstallmentPlanInput {
  number: string | null
  origin: InstallmentOrigin
  state: BrazilianState | null
  cigamNumber: string
  companyId: number
  installmentCount: number
  status: InstallmentStatus
}

export interface InstallmentPlanFilters {
  companyIds: string[] | null
  /** Part of the plan number; empty means any. */
  number: string
  /** Part of the Cigam number; empty means any. */
  cigamNumber: string
  /** `null` means "all" (no filter). */
  status: InstallmentStatus | null
  /** `null` means "all" (no filter). */
  origin: InstallmentOrigin | null
}

export interface SlipSummary {
  id: number
  subject: string
  slipType: SlipType
  company: CompanyRef
  amount: number
  sendStatus: SendStatus
  status: SlipStatus
  sentAt: string
  dueDate: string
  /** A partial or extra payment of a tax that already has a slip in the competence. */
  complementary: boolean
}

export interface SlipDetail extends SlipSummary {
  note: string | null
  cigamNumber: string | null
  /** Origin of the slip's installment plan; null when it has none. */
  origin: InstallmentOrigin | null
  competenceDate: string
  sentBy: string
  /** Null when the server hides it from this user (canceled slip, Financial profile). */
  fileUrl: string | null
  receiptUrl: string | null
  paymentDate: string | null
  /** When set, the plan's company/subject/cigamNumber are the ones that count; see SlipFormPage. */
  installmentPlanId: number | null
  /** Which installment of the plan this slip pays; null without a plan. */
  installmentNumber: number | null
}

export interface SlipInput {
  subject: string
  note: string | null
  cigamNumber: string | null
  companyId: number | null
  slipTypeId: number | null
  amount: number | null
  competenceDate: string | null
  dueDate: string | null
  fileUrl: string
  sendStatus?: SendStatus
  installmentPlanId: number | null
  installmentNumber: number | null
  /** A partial or extra payment (no warning about another slip of the same tax and competence); dropped with a plan. */
  complementary: boolean
  /** Creation only: go ahead after the 428 warning about another slip of the same company, plan or type and competence. */
  confirmDuplicate?: boolean
}

/**
 * For the multi-value filters, `null` means "all" (no filter) and an array lists the values to keep.
 * An empty array therefore matches nothing.
 */
export interface SlipFilters {
  companyIds: string[] | null
  slipTypeIds: string[] | null
  origins: string[] | null
  statuses: string[] | null
  /** `yyyy-MM` */
  competenceFrom: string
  /** `yyyy-MM` */
  competenceTo: string
  dueFrom: string
  dueTo: string
  sentFrom: string
  sentTo: string
  /** Full or partial, with or without punctuation. */
  companyCnpj: string
  /** Part of the installment plan number; only the slip list has it (a deleted slip keeps no plan). */
  planNumber?: string
  /** Part of the subject, case and accents ignored; slip list only. */
  subject?: string
  /** Plain decimals (`1234.50`), inclusive; slip list only. */
  amountFrom?: string
  amountTo?: string
}

export interface SlipDeleter {
  id: number
  name: string
}

/**
 * A slip as it was when deleted. `id` identifies this record and `slipId` is the id the slip had;
 * the company, the slip type and the user are copies and may no longer exist.
 */
export interface DeletedSlip extends SlipDetail {
  slipId: number
  fileUrl: string
  deletedAt: string
  deletedBy: SlipDeleter
}

export interface DeletedSlipFilters extends SlipFilters {
  deletedByUserIds: string[] | null
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  totalItems: number
  totalPages: number
}

export interface HistoryEntry {
  eventType: HistoryEventType
  userName: string
  occurredAt: string
}

export interface CalendarDay {
  date: string
  total: number
  pending: number
  overdue: number
  paid: number
}

export interface CalendarSlip {
  id: number
  subject: string
  company: CompanyRef
  amount: number
  /** Null when the server hides it from this user (canceled slip, Financial profile). */
  fileUrl: string | null
  receiptUrl: string | null
  sendStatus: SendStatus
  status: SlipStatus
}

export interface SlipTypeGroup {
  slipType: SlipType
  slips: CalendarSlip[]
}

/** Usage metrics of one month, kept to decide about the hosting. Durations in milliseconds; null without data. */
/** How close the system is to the free plans' limits (`GET /api/usage/limits`). */
export interface PlanLimits {
  email: { remainingToday: number | null; dailyLimit: number; unavailableReason: string | null }
  database: { sizeBytes: number | null; limitBytes: number; largestTables: { name: string; bytes: number }[]; unavailableReason: string | null }
  checkedAt: string
}

export interface UsageSummary {
  /** `yyyy-MM` */
  month: string
  daysWithUse: number
  totalCalls: number
  distinctUsers: number
  startups: number
  averageStartupMillis: number | null
  maxStartupMillis: number | null
  waits: number
  averageWaitMillis: number | null
  maxWaitMillis: number | null
  /** Waits of 10 seconds or more. */
  longWaits: number
  averageLongWaitMillis: number | null
  /** Busiest first. `hour` is 0 to 23, in Brazil; `days` is in how many days that hour had calls. */
  peakHours: { hour: number; calls: number; days: number }[]
  days: { date: string; calls: number; users: number; startups: number }[]
}

/** A column picked to order a list (the server sorts every page); `null` keeps the list's default order. */
export interface SortState<F extends string> {
  field: F
  ascending: boolean
}

/** Status, send status and subject are not sortable: their codes don't sort like their labels. */
export type SlipSortField = 'SLIP_TYPE' | 'SENT_AT' | 'DUE_DATE' | 'AMOUNT'

/** Origin, UF and status are not sortable, for the same reason. */
export type InstallmentPlanSortField = 'NUMBER' | 'COMPANY' | 'CIGAM_NUMBER' | 'INSTALLMENT_COUNT'

// ---------- Controle contábil (etapa 1: saldos dos portadores) ----------

export type HolderType = 'CHECKING' | 'INVESTMENT'
export type BalanceStatus = 'PENDING' | 'DIVERGENT' | 'OK' | 'NO_MOVEMENT'

/** Concluding a task while the previous phase is open: a warning to confirm, or refused. */
export type PhaseDependency = 'WARN' | 'BLOCK'

export interface ClosingAccess {
  allowed: boolean
  accountingAccess: boolean
  /** `yyyy-MM`: the first month the control covers. */
  firstCompetence: string
  phaseDependency: PhaseDependency
}

/** A CNPJ root of the register, and the closing company made from it, if any. */
export interface ClosingCompanyOption {
  cnpjRoot: string
  headOfficeName: string
  unitCount: number
  id: number | null
  name: string | null
  active: boolean
}

export interface ClosingCompany {
  id: number
  name: string
}

export interface BankHolder {
  id: number
  code: string
  description: string
  bank: string | null
  account: string | null
  type: HolderType
  active: boolean
  companyIds: number[]
}

export interface BankHolderInput {
  code: string
  description: string
  bank: string | null
  account: string | null
  type: HolderType
  active: boolean
  companyIds: number[]
}

export interface HolderBalance {
  holder: BankHolder
  imported: boolean
  noMovement: boolean
  statementBalance: number | null
  ledgerBalance: number | null
  difference: number | null
  status: BalanceStatus
  note: string | null
  updatedBy: string | null
  updatedAt: string | null
  /** Not saved in this month: carried over from this month (`yyyy-MM`), marked "sem movimento". */
  carriedFrom: string | null
}

export interface HolderBalanceInput {
  holderId: number
  companyId: number
  competence: string
  imported: boolean
  noMovement: boolean
  statementBalance: number | null
  ledgerBalance: number | null
  note: string | null
}

export interface ImportReport {
  linesRead: number
  balancesSaved: number
  holdersCreated: string[]
  ignored: { line: number; message: string }[]
}

export type OfxOutcome = 'FILLED' | 'KEPT' | 'DUPLICATE' | 'INVESTMENT' | 'NOT_FOUND' | 'AMBIGUOUS' | 'NO_BALANCE' | 'INVALID'

export interface OfxFileResult {
  fileName: string
  outcome: OfxOutcome
  bankCode: string | null
  account: string | null
  holderCode: string | null
  /** The month-end balance read from the file. */
  balance: number | null
  /** The balance already saved, when it was kept. */
  currentBalance: number | null
  message: string | null
}

export interface OfxReport {
  filled: number
  results: OfxFileResult[]
}

// ---------- Controle contábil (etapa 2: tarefas do mês) ----------

export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE' | 'NOT_APPLICABLE'
export type TaskKind = 'MANUAL' | 'CALCULATED'

export interface BalanceSummary {
  total: number
  ok: number
  divergent: number
  pending: number
  noMovement: number
  allChecked: boolean
}

export interface ClosingTask {
  templateId: number
  code: string
  phase: number
  name: string
  description: string | null
  kind: TaskKind
  applicable: boolean
  status: TaskStatus
  /** Concluded by itself: every holder OK (the calculated task only). */
  automatic: boolean
  note: string | null
  doneBy: string | null
  doneAt: string | null
  updatedBy: string | null
  updatedAt: string | null
  balances: BalanceSummary | null
  /** Annual tasks only: the fiscal year they refer to, and the deadline (ECD and ECF), `yyyy-MM-dd`. */
  fiscalYear: number | null
  deadline: string | null
}

/** An item of the last stage, "Pendências": written by hand for one company and month. */
export interface PendingItem {
  id: number
  description: string
  /** PENDING, IN_PROGRESS or DONE. */
  status: TaskStatus
  note: string | null
  createdBy: string
  createdAt: string
  doneBy: string | null
  doneAt: string | null
  updatedBy: string | null
  updatedAt: string | null
  /** `yyyy-MM` it was written in: it shows from there on, until it is resolved. */
  openedIn: string
  /** `yyyy-MM` it was concluded in, the last month it shows in; null while open. */
  resolvedIn: string | null
}

export interface PendingHistoryItem {
  action: 'CREATED' | 'STATUS' | 'EDITED'
  fromStatus: TaskStatus | null
  toStatus: TaskStatus | null
  /** `yyyy-MM` open on the screen. */
  competence: string | null
  /** The note when the status changed; the previous text when it was edited. */
  detail: string | null
  userName: string
  at: string
}

export interface TaskHistoryItem {
  fromStatus: TaskStatus
  toStatus: TaskStatus
  note: string | null
  userName: string
  at: string
  automatic: boolean
}

export interface TaskTemplate {
  id: number
  code: string
  phase: number
  name: string
  description: string | null
  sortOrder: number
  kind: TaskKind
  appliesToAll: boolean
  companyIds: number[]
  /** Annual tasks only: the month they show up in, and whether it is in the year after the fiscal year. */
  annualMonth: number | null
  nextYear: boolean
  lastBusinessDayDeadline: boolean
  /** The competences the task counts in, `yyyy-MM`; null = no limit. */
  validFrom: string | null
  validUntil: string | null
}

/** What the administrator fills in for a task of the catalog (etapa 4). */
export interface TaskTemplateInput {
  name: string
  description: string | null
  phase: number
  annualMonth: number | null
  nextYear: boolean
  lastBusinessDayDeadline: boolean
  validFrom: string | null
  validUntil: string | null
}

export interface MonthProgress {
  /** `yyyy-MM` */
  competence: string
  done: number
  total: number
  started: boolean
  closed: boolean
}

/** Who used the system in a day; hours are 0–23 in Brazil. */
export interface DayUser {
  name: string
  calls: number
  firstHour: number
  lastHour: number
}

export interface DayDetail {
  /** `yyyy-MM-dd` */
  date: string
  calls: number
  startups: number
  users: DayUser[]
}

export interface OverviewMonth {
  /** `yyyy-MM` */
  competence: string
  /** Before the control started: counts as done. */
  beforeControl: boolean
  done: number
  total: number
  started: boolean
  closed: boolean
  percent: number
}

export interface OverviewCompany {
  id: number
  name: string
  percent: number
  months: OverviewMonth[]
}

export interface Overview {
  from: string
  to: string
  firstCompetence: string
  percent: number
  closedMonths: number
  controlMonths: number
  upToDate: number
  companies: OverviewCompany[]
}

// ---------- Recálculos (interest and fines of recalculated installment slips; administrator only for now) ----------

export type RecalculationSituation = 'PAID' | 'OPEN' | 'CANCELED' | 'DELETED'

export interface RecalculationItem {
  id: number
  companyId: number
  companyName: string
  companyCnpj: string | null
  subject: string
  origin: InstallmentOrigin | null
  /** yyyy-MM */
  competence: string
  originalSlipId: number
  /** Null when the latest slip was deleted. */
  currentSlipId: number | null
  originalAmount: number
  originalDueDate: string
  recalculatedAmount: number | null
  recalculatedDueDate: string | null
  days: number | null
  charges: number | null
  percent: number | null
  times: number
  situation: RecalculationSituation
  paymentDate: string | null
  negative: boolean
  counted: boolean
}

export interface RecalculationCompanyTotal {
  companyId: number
  companyName: string
  count: number
  originalAmount: number
  recalculatedAmount: number
  charges: number
  percent: number | null
}

export interface RecalculationReport {
  from: string
  to: string
  paidCharges: number
  openCharges: number
  count: number
  percent: number | null
  companies: RecalculationCompanyTotal[]
  items: RecalculationItem[]
}

export interface RecalculationFilters {
  from: string
  to: string
  companyId: string
  situation: RecalculationSituation | ''
  origin: InstallmentOrigin | ''
}

// ---------- Controle Financeira (28/12/2026; administrator only) ----------

/** A company taking part in the control; the finance company itself has no intercompany accounts. */
export interface FinanceParticipant {
  id: number
  companyId: number
  companyName: string
  /** Trade name when there is one, else the name. */
  shortName: string
  /** Data of the companies register (the control keeps only the link to it; 29/12/2026). */
  tradeName: string | null
  /** Formatted CNPJ. */
  cnpj: string
  cigamCode: string | null
  /** The company's "Cód. Domínio", used as Matriz/Filial in the import files. */
  dominioCode: string | null
  financeCompany: boolean
  accountInFinance: string | null
  financeAccount: string | null
  active: boolean
  /** The finance company's account in this company for one holder, when it differs from `financeAccount`. */
  holderAccounts: { holderId: number; financeAccount: string }[]
  /** CIGAM accounts standing for the company in the finance company's books (the counterpart rule of phase 3). */
  cigamAccounts: string[]
}

export interface FinanceParticipantInput {
  companyId: number
  financeCompany: boolean
  accountInFinance: string | null
  financeAccount: string | null
  active: boolean
  holderAccounts: { holderId: number; financeAccount: string }[]
  cigamAccounts: string[]
}

export interface FinanceHolder {
  id: number
  code: string
  bank: string | null
  /** The participant that owns the bank account ("detentora"). */
  ownerParticipantId: number
  cigamAccount: string | null
  financeBankAccount: string
  active: boolean
}

export type FinanceHolderInput = Omit<FinanceHolder, 'id'>

export interface FinanceUnit {
  code: string
  name: string | null
  /** Null: outside the control, goes to the default account. */
  participantId: number | null
}

export interface StatementRule {
  id: number
  matchText: string
  financeAccount: string
  active: boolean
}

export interface OpeningBalance {
  holderId: number
  participantId: number
  amount: number
  updatedBy: string | null
  updatedAt: string | null
}

export interface FinanceSetup {
  firstCompetence: string
  defaultAccount: string | null
  participants: FinanceParticipant[]
  holders: FinanceHolder[]
  units: FinanceUnit[]
  rules: StatementRule[]
  openingBalances: OpeningBalance[]
}

// ---------- Controle Financeira, phase 3: the month of a holder (28/12/2026) ----------

export interface FinanceFileInfo {
  fileName: string | null
  importedBy: string | null
  importedAt: string | null
}

export interface FinanceCompanyBalance {
  participantId: number
  opening: number
  movement: number
  closing: number
}

export interface FinanceMonth {
  holderId: number
  competence: string
  ofx: FinanceFileInfo | null
  ofxLines: number | null
  ofxReason: string | null
  cigam: FinanceFileInfo | null
  entries: number
  pendingEntries: number
  bankOpening: number | null
  movement: number
  expectedClosing: number | null
  bankClosing: number | null
  difference: number | null
  unallocated: number | null
  companies: FinanceCompanyBalance[]
}

export interface FinanceHolderBalance {
  participantId: number
  holderId: number
  closing: number
}

export type FinanceEntryIssue = 'NO_BANK_SIDE' | 'BANK_BOTH_SIDES' | 'NO_UNIT' | 'UNKNOWN_UNIT'

export interface FinanceEntry {
  id: number
  lineNo: number
  postedOn: string
  entryCode: string | null
  historyCode: string | null
  history: string | null
  description: string | null
  payee: string | null
  document: string | null
  amount: number
  movement: number
  /** The value with the sign of the bank side (positive = into the bank). */
  signed: number
  unit: string | null
  originalUnit: string | null
  unitChanged: boolean
  debitAccount: string | null
  creditAccount: string | null
  originalDebit: string | null
  originalCredit: string | null
  participantId: number | null
  outsideControl: boolean
  issue: FinanceEntryIssue | null
  issueMessage: string | null
  edited: boolean
  editedBy: string | null
  editedAt: string | null
  /** SAME, GROUP or SUM = matched to the statement; NEAR = same value on another day; null = no pair. */
  statementMatch?: 'SAME' | 'GROUP' | 'SUM' | 'NEAR' | null
  /** Taken out of the control (30/12/2026): counts in no balance and in no check. */
  excluded: boolean
  excludedReason: string | null
  /** The parts of a divided entry, each with its company; empty when not divided. */
  parts: FinanceEntryPart[]
}

export interface FinanceEntryPart {
  amount: number
  unit: string
  counterpartAccount: string | null
  history: string | null
  movement: number
  participantId: number | null
  outsideControl: boolean
  issue: FinanceEntryIssue | null
  issueMessage: string | null
}

export interface FinanceEntryPartInput {
  amount: number
  unit: string
  counterpartAccount: string | null
  history: string | null
}

export type DifferenceKind = 'TIMING' | 'CORRECT' | 'JUSTIFIED' | 'STATEMENT_ONLY'

/** A difference between the CIGAM and the bank explained by the user; amount = effect on the day (CIGAM − bank). */
export interface FinanceDifference {
  id: number
  day: string
  otherDay: string | null
  amount: number
  kind: DifferenceKind
  kindLabel: string
  description: string
  memo: string | null
  ownAccount: string | null
  account: string | null
  ruleText: string | null
  corrected: boolean
  pending: boolean
  updatedBy: string | null
  updatedAt: string | null
}

export interface FinanceDifferenceInput {
  holderId: number
  competence: string
  day: string
  otherDay?: string | null
  amount: number
  kind: DifferenceKind
  description?: string | null
  memo?: string | null
  account?: string | null
  corrected?: boolean
}

export interface StatementDayCheck {
  day: string
  cigam: number
  statement: number
  difference: number
  explained: number
  residual: number
  accumulated: number
  unmatchedEntries: number
  unmatchedLines: number
}

export interface TimingSuggestion {
  day: string
  otherDay: string
  amount: number
  reason: string
}

export interface StatementCheck {
  hasOfx: boolean
  hasCigam: boolean
  cigam: number
  statement: number
  difference: number
  residual: number
  pendingDays: number
  pendingDifferences: number
  entries: number
  matchedEntries: number
  lines: number
  matchedLines: number
  days: StatementDayCheck[]
  suggestions: TimingSuggestion[]
  differences: FinanceDifference[]
}

export interface StatementDayEntry {
  id: number
  lineNo: number
  history: string | null
  payee: string | null
  historyCode: string | null
  unit: string | null
  amount: number
  excludedReason?: string | null
}

export interface StatementDayLine {
  lineNo: number
  memo: string | null
  amount: number
  ruleText: string | null
  ruleAccount: string | null
  explainedBy: number | null
}

export interface StatementDay {
  day: string
  entries: StatementDayEntry[]
  lines: StatementDayLine[]
  matchedEntries: number
  matchedLines: number
  withoutBank: StatementDayEntry[]
  /** Taken out of the control: shown, compared with nothing. */
  excluded: StatementDayEntry[]
}

export interface FinanceEntryInput {
  unit: string | null
  debitAccount: string | null
  creditAccount: string | null
  history: string | null
}

export interface FinanceOfxReport {
  lines: number
  opening: number | null
  closing: number | null
  reason: string | null
  otherBank: boolean
}

export interface FinanceCigamReport {
  entries: number
  joined: number
  otherMonths: number
  otherHolders: number
  skipped: string[]
  totalSkipped: number
  keptCorrections: number
  lostCorrections: string[]
  pending: number
  movement: number
}

// ---------- Depara and suppliers (Controle Financeira phase 2, 28/12/2026; administrator only) ----------

/** A company with a column in the Depara and in the suppliers. */
export interface RegistryColumn {
  companyId: number
  companyName: string
  shortName: string
  /** Data of the companies register (29/12/2026). */
  tradeName: string | null
  /** Formatted CNPJ. */
  cnpj: string
  cigamCode: string | null
  dominioCode: string | null
  /** Title of the column in the Depara: the label chosen, else the first word of the name (30/12/2026). */
  columnLabel: string
  label: string | null
}

export interface RegistrySummary {
  columns: RegistryColumn[]
  chartAccounts: number
  suppliers: number
  /** Accounts without a Domínio code, by company id (as text keys in JSON). */
  pendingByCompany: Record<string, number>
}

export interface ChartAccount {
  id: number
  sourceCode: string
  ledgerAccount: string | null
  description: string | null
  level: number | null
  accountType: string | null
  resultType: string | null
  /** `ignored` = the spreadsheet's "0" (desconsiderar). */
  mappings: { companyId: number; domainCode: string | null; ignored: boolean }[]
}

export interface ChartAccountInput {
  sourceCode: string
  ledgerAccount: string | null
  description: string | null
  level: number | null
  accountType: string | null
  resultType: string | null
}

export interface Supplier {
  id: number
  companyCode: string
  name: string
  cnpj: string | null
  accounts: { companyId: number; domainAccount: string }[]
}

export interface SupplierInput {
  companyCode: string
  name: string
  cnpj: string | null
}

export interface RegistryConflict {
  line: number
  key: string
  companyId: number | null
  field: string
  current: string
  inFile: string
}

export interface RegistryImportReport {
  lines: number
  created: number
  filled: number
  unchanged: number
  conflicts: RegistryConflict[]
  totalConflicts: number
  skipped: string[]
  totalSkipped: number
}

export interface CsvFile {
  fileName: string
  content: string
}

/** Histórico de Cadastros (30/12/2026): every change to a register, administrator only. */
export type AuditAction = 'CREATED' | 'UPDATED' | 'DELETED' | 'IMPORTED'

export interface AuditChange {
  field: string
  before: string | null
  after: string | null
}

export interface AuditEntry {
  id: number
  occurredAt: string
  userId: number | null
  userName: string
  entity: string
  entityLabel: string
  recordId: string | null
  recordLabel: string
  action: AuditAction
  summary: string | null
  changes: AuditChange[]
}

export interface AuditOptions {
  entities: { value: string; label: string }[]
  actions: { value: AuditAction; label: string }[]
  users: { id: number | null; name: string }[]
}

export interface AuditFilters {
  from: string
  to: string
  entity: string
  action: AuditAction | ''
  userId: string
  text: string
}
