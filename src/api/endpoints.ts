import { firstDayOfMonth, lastDayOfMonth } from '../lib/format'
import { request } from './client'
import type {
  AuditEntry,
  AuditFilters,
  AuditOptions,
  ChartAccount,
  ChartAccountInput,
  CsvFile,
  RegistryColumn,
  RegistryImportReport,
  RegistrySummary,
  Supplier,
  SupplierInput,
  FinanceCigamReport,
  FinanceDifference,
  FinanceDifferenceInput,
  FinanceEntry,
  FinanceEntryInput,
  FinanceEntryPartInput,
  FinanceHolder,
  FinanceHolderBalance,
  FinanceMonth,
  FinanceOfxReport,
  FinanceHolderInput,
  FinanceParticipantInput,
  FinanceSetup,
  FinanceUnit,
  OpeningBalance,
  StatementRule,
  RecalculationFilters,
  RecalculationReport,
  BankHolder,
  Overview,
  DayDetail,
  MonthProgress,
  ClosingTask,
  PhaseDependency,
  TaskHistoryItem,
  TaskStatus,
  TaskTemplate,
  TaskTemplateInput,
  PendingItem,
  PendingHistoryItem,
  BankHolderInput,
  CalendarDay,
  ClosingAccess,
  ClosingCompany,
  ClosingCompanyOption,
  HolderBalance,
  HolderBalanceInput,
  ImportReport,
  OfxReport,
  Company,
  CompanyInput,
  DeletedSlip,
  DeletedSlipFilters,
  HistoryEntry,
  InstallmentPlan,
  InstallmentPlanFilters,
  InstallmentPlanSortField,
  InstallmentPlanInput,
  LoginResult,
  Page,
  SlipDeleter,
  SlipDetail,
  SlipFilters,
  SlipInput,
  SlipSortField,
  SortState,
  SlipSummary,
  SlipType,
  SlipTypeInput,
  SlipTypeGroup,
  PlanLimits, UsageSummary,
  User,
  UserInput,
  StatementCheck,
  StatementDay,
} from './types'

export const authApi = {
  login: (email: string, password: string) => request<LoginResult>('POST', '/api/auth/login', { email, password }),
  me: () => request<User>('GET', '/api/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('PUT', '/api/auth/password', { currentPassword, newPassword }),
}

export const usersApi = {
  list: () => request<User[]>('GET', '/api/users'),
  create: (input: UserInput) => request<User>('POST', '/api/users', input),
  update: (id: number, input: UserInput) => request<User>('PUT', `/api/users/${id}`, input),
  remove: (id: number) => request<void>('DELETE', `/api/users/${id}`),
}

export const companiesApi = {
  list: () => request<Company[]>('GET', '/api/companies'),
  create: (input: CompanyInput) => request<Company>('POST', '/api/companies', input),
  update: (id: number, input: CompanyInput) =>
    request<Company>('PUT', `/api/companies/${id}`, input),
  remove: (id: number) => request<void>('DELETE', `/api/companies/${id}`),
}

export const slipTypesApi = {
  list: () => request<SlipType[]>('GET', '/api/slip-types'),
  create: (input: SlipTypeInput) => request<SlipType>('POST', '/api/slip-types', input),
  update: (id: number, input: SlipTypeInput) => request<SlipType>('PUT', `/api/slip-types/${id}`, input),
  remove: (id: number) => request<void>('DELETE', `/api/slip-types/${id}`),
}

function planParams(filters: InstallmentPlanFilters, sort: SortState<InstallmentPlanSortField> | null) {
  const params = new URLSearchParams()
  appendSort(params, sort)
  filters.companyIds?.forEach((id) => params.append('companyId', id))
  if (filters.number) params.set('number', filters.number)
  if (filters.cigamNumber) params.set('cigamNumber', filters.cigamNumber)
  if (filters.status !== null) params.set('status', filters.status)
  if (filters.origin !== null) params.set('origin', filters.origin)
  return params
}

export const installmentPlansApi = {
  search: (filters: InstallmentPlanFilters, page: number, size: number, sort: SortState<InstallmentPlanSortField> | null = null) => {
    const params = planParams(filters, sort)
    params.set('page', String(page))
    params.set('size', String(size))
    return request<Page<InstallmentPlan>>('GET', `/api/installment-plans?${params}`)
  },
  /** Every plan of the filters, in the list's order, as a CSV file. */
  exportCsv: (filters: InstallmentPlanFilters, sort: SortState<InstallmentPlanSortField> | null) =>
    request<CsvFile>('GET', `/api/installment-plans/export?${planParams(filters, sort)}`),
  /** The ACTIVE plans, unpaged: the plan select of the slip form. */
  activeOptions: () => request<InstallmentPlan[]>('GET', '/api/installment-plans/options?status=ACTIVE'),
  get: (id: number) => request<InstallmentPlan>('GET', `/api/installment-plans/${id}`),
  create: (input: InstallmentPlanInput) => request<InstallmentPlan>('POST', '/api/installment-plans', input),
  update: (id: number, input: InstallmentPlanInput) =>
    request<InstallmentPlan>('PUT', `/api/installment-plans/${id}`, input),
  remove: (id: number) => request<void>('DELETE', `/api/installment-plans/${id}`),
}

function appendSort(params: URLSearchParams, sort: SortState<string> | null) {
  if (!sort) return
  params.set('sort', sort.field)
  params.set('direction', sort.ascending ? 'ASC' : 'DESC')
}

/** Query string shared by the slip list and the deleted slips list. */
function slipSearchParams(filters: SlipFilters, page: number, size: number): URLSearchParams {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  // Repeated parameters (?status=PENDING&status=OVERDUE) match any of the values.
  filters.companyIds?.forEach((id) => params.append('companyId', id))
  filters.slipTypeIds?.forEach((id) => params.append('slipTypeId', id))
  filters.origins?.forEach((origin) => params.append('origin', origin))
  filters.statuses?.forEach((status) => params.append('status', status))
  if (filters.dueFrom) params.set('dueFrom', filters.dueFrom)
  if (filters.dueTo) params.set('dueTo', filters.dueTo)
  if (filters.sentFrom) params.set('sentFrom', filters.sentFrom)
  if (filters.sentTo) params.set('sentTo', filters.sentTo)
  // The API filters competence by date; the screen picks whole months.
  if (filters.competenceFrom) params.set('competenceFrom', firstDayOfMonth(filters.competenceFrom))
  if (filters.competenceTo) params.set('competenceTo', lastDayOfMonth(filters.competenceTo))
  if (filters.companyCnpj) params.set('companyCnpj', filters.companyCnpj)
  if (filters.planNumber) params.set('planNumber', filters.planNumber)
  if (filters.subject) params.set('subject', filters.subject)
  if (filters.amountFrom) params.set('amountFrom', filters.amountFrom)
  if (filters.amountTo) params.set('amountTo', filters.amountTo)
  return params
}

export const slipsApi = {
  search: (filters: SlipFilters, page: number, size: number, sort: SortState<SlipSortField> | null = null) => {
    const params = slipSearchParams(filters, page, size)
    appendSort(params, sort)
    return request<Page<SlipSummary>>('GET', `/api/slips?${params}`)
  },
  get: (id: number) => request<SlipDetail>('GET', `/api/slips/${id}`),
  create: (input: SlipInput) => request<SlipDetail>('POST', '/api/slips', input),
  update: (id: number, input: SlipInput) => request<SlipDetail>('PUT', `/api/slips/${id}`, input),
  remove: (id: number) => request<void>('DELETE', `/api/slips/${id}`),
  // Repeats are safe: the server keeps one opening per user per day.
  registerOpening: (id: number) => request<void>('POST', `/api/slips/${id}/openings`, undefined, { idempotent: true }),
  registerPayment: (id: number, receiptUrl: string, paymentDate: string) =>
    request<SlipDetail>('POST', `/api/slips/${id}/payment`, { receiptUrl, paymentDate }),
  removePayment: (id: number) => request<SlipDetail>('DELETE', `/api/slips/${id}/payment`),
  history: (id: number) => request<HistoryEntry[]>('GET', `/api/slips/${id}/history`),
}

/** Administrator only. */
export const deletedSlipsApi = {
  search: (filters: DeletedSlipFilters, page: number, size: number) => {
    const params = slipSearchParams(filters, page, size)
    filters.deletedByUserIds?.forEach((id) => params.append('deletedByUserId', id))
    return request<Page<DeletedSlip>>('GET', `/api/deleted-slips?${params}`)
  },
  /** Who deleted the slips still kept, including users that no longer exist. */
  deleters: () => request<SlipDeleter[]>('GET', '/api/deleted-slips/deleters'),
  history: (id: number) => request<HistoryEntry[]>('GET', `/api/deleted-slips/${id}/history`),
  /** The slip comes back under the id it had (`slipId`). */
  restore: (id: number) => request<SlipDetail>('POST', `/api/deleted-slips/${id}/restore`),
}

export const calendarApi = {
  month: (year: number, month: number) => request<CalendarDay[]>('GET', `/api/calendar/${year}/${month}`),
  day: (date: string) => request<SlipTypeGroup[]>('GET', `/api/calendar/day/${date}`),
}

export const auditApi = {
  search: (filters: AuditFilters, page: number, size: number) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) })
    if (filters.from) params.set('from', filters.from)
    if (filters.to) params.set('to', filters.to)
    if (filters.entity) params.set('entity', filters.entity)
    if (filters.action) params.set('action', filters.action)
    if (filters.userId) params.set('userId', filters.userId)
    if (filters.text.trim()) params.set('text', filters.text.trim())
    return request<Page<AuditEntry>>('GET', `/api/audit?${params}`)
  },
  options: () => request<AuditOptions>('GET', '/api/audit/options'),
}

export const usageApi = {
  /** `month` as `yyyy-MM`; the current month when empty. */
  summary: (month: string) => request<UsageSummary>('GET', `/api/usage/summary${month ? `?month=${month}` : ''}`),
  /** E-mails left today (read from Brevo) and the database size, against the free plans' limits. */
  limits: () => request<PlanLimits>('GET', '/api/usage/limits'),
  /** The last seven days, newest first, with who used the system each day. */
  lastWeek: () => request<DayDetail[]>('GET', '/api/usage/last-week'),
}

export const closingApi = {
  access: () => request<ClosingAccess>('GET', '/api/closing/access'),
  setAccountingAccess: (accountingAccess: boolean) => request<void>('PUT', '/api/closing/access', { accountingAccess }),
  companyOptions: () => request<ClosingCompanyOption[]>('GET', '/api/closing/companies'),
  saveCompany: (cnpjRoot: string, name: string, active: boolean) =>
    request<ClosingCompany>('PUT', `/api/closing/companies/${cnpjRoot}`, { name, active }),
  activeCompanies: () => request<ClosingCompany[]>('GET', '/api/closing/companies/active'),
  holders: () => request<BankHolder[]>('GET', '/api/closing/holders'),
  createHolder: (input: BankHolderInput) => request<BankHolder>('POST', '/api/closing/holders', input),
  updateHolder: (id: number, input: BankHolderInput) => request<BankHolder>('PUT', `/api/closing/holders/${id}`, input),
  deleteHolder: (id: number) => request<void>('DELETE', `/api/closing/holders/${id}`),
  /** `competence` as `yyyy-MM`. */
  balances: (companyId: number, competence: string) =>
    request<HolderBalance[]>('GET', `/api/closing/balances?companyId=${companyId}&competence=${competence}`),
  saveBalance: (input: HolderBalanceInput) => request<HolderBalance>('PUT', '/api/closing/balances', input),
  importCsv: (competence: string, csv: string) => request<ImportReport>('POST', '/api/closing/import', { competence, csv }),
  /** Fills only the empty statement balances of the company's checking accounts; nothing else changes. */
  importOfx: (companyId: number, competence: string, files: { name: string; content: string }[]) =>
    request<OfxReport>('POST', '/api/closing/import-ofx', { companyId, competence, files }),
  tasks: (companyId: number, competence: string) =>
    request<ClosingTask[]>('GET', `/api/closing/tasks?companyId=${companyId}&competence=${competence}`),
  /** A 428 answer means the previous phase is open: ask the user and send again with `confirmDependency`. */
  changeTask: (
    templateId: number,
    input: { companyId: number; competence: string; status: TaskStatus; note: string | null; confirmDependency?: boolean },
  ) => request<ClosingTask>('PUT', `/api/closing/tasks/${templateId}`, input),
  /** Every active company over a period; without months, the current fiscal year up to the previous month. */
  overview: (from: string, to: string) =>
    request<Overview>('GET', `/api/closing/overview${from && to ? `?from=${from}&to=${to}` : ''}`),
  /** The last three months up to the current one, oldest first. */
  recentMonths: (companyId: number) => request<MonthProgress[]>('GET', `/api/closing/tasks/months?companyId=${companyId}`),
  taskHistory: (templateId: number, companyId: number, competence: string) =>
    request<TaskHistoryItem[]>(
      'GET',
      `/api/closing/tasks/${templateId}/history?companyId=${companyId}&competence=${competence}`,
    ),
  taskTemplates: () => request<TaskTemplate[]>('GET', '/api/closing/task-templates'),
  pending: (companyId: number, competence: string) =>
    request<PendingItem[]>('GET', `/api/closing/pending?companyId=${companyId}&competence=${competence}`),
  addPending: (companyId: number, competence: string, description: string) =>
    request<PendingItem>('POST', '/api/closing/pending', { companyId, competence, description }),
  changePending: (id: number, change: { competence: string; description?: string; status: TaskStatus; note: string | null }) =>
    request<PendingItem>('PUT', `/api/closing/pending/${id}`, change),
  pendingHistory: (id: number) => request<PendingHistoryItem[]>('GET', `/api/closing/pending/${id}/history`),
  deletePending: (id: number) => request<void>('DELETE', `/api/closing/pending/${id}`),
  createTaskTemplate: (input: TaskTemplateInput) => request<TaskTemplate>('POST', '/api/closing/task-templates', input),
  updateTaskTemplate: (id: number, input: TaskTemplateInput) =>
    request<TaskTemplate>('PUT', `/api/closing/task-templates/${id}`, input),
  deleteTaskTemplate: (id: number) => request<void>('DELETE', `/api/closing/task-templates/${id}`),
  moveTaskTemplate: (id: number, up: boolean) =>
    request<TaskTemplate[]>('POST', `/api/closing/task-templates/${id}/move`, { up }),
  /** Straight to a position inside the phase (from 0), as dragged on screen. */
  placeTaskTemplate: (id: number, position: number) =>
    request<TaskTemplate[]>('POST', `/api/closing/task-templates/${id}/move`, { position }),
  setTaskCompanies: (id: number, appliesToAll: boolean, companyIds: number[]) =>
    request<TaskTemplate>('PUT', `/api/closing/task-templates/${id}/companies`, { appliesToAll, companyIds }),
  setPhaseDependency: (mode: PhaseDependency) => request<void>('PUT', '/api/closing/phase-dependency', { mode }),
}

export const recalculationsApi = {
  /** Period by competence (yyyy-MM); empty from/to = January to the current month. */
  report: (filters: RecalculationFilters) => {
    const params = new URLSearchParams()
    if (filters.from && filters.to) {
      params.set('competenceFrom', filters.from)
      params.set('competenceTo', filters.to)
    }
    if (filters.companyId) params.set('companyId', filters.companyId)
    if (filters.situation) params.set('situation', filters.situation)
    if (filters.origin) params.set('origin', filters.origin)
    return request<RecalculationReport>('GET', `/api/recalculations?${params}`)
  },
}

/** Controle Financeira (administrator only). Phase 1: the registers, read in one call. */
export const financeApi = {
  setup: () => request<FinanceSetup>('GET', '/api/finance/setup'),
  saveDefaultAccount: (account: string) => request<void>('PUT', '/api/finance/default-account', { account }),
  createParticipant: (input: FinanceParticipantInput) => request<{ id: number }>('POST', '/api/finance/participants', input),
  updateParticipant: (id: number, input: FinanceParticipantInput) =>
    request<{ id: number }>('PUT', `/api/finance/participants/${id}`, input),
  deleteParticipant: (id: number) => request<void>('DELETE', `/api/finance/participants/${id}`),
  createHolder: (input: FinanceHolderInput) => request<FinanceHolder>('POST', '/api/finance/holders', input),
  updateHolder: (id: number, input: FinanceHolderInput) => request<FinanceHolder>('PUT', `/api/finance/holders/${id}`, input),
  deleteHolder: (id: number) => request<void>('DELETE', `/api/finance/holders/${id}`),
  /** `code` with up to three digits; the server keeps it with three (`7` → `007`). */
  saveUnit: (code: string, name: string | null, participantId: number | null) =>
    request<FinanceUnit>('PUT', `/api/finance/units/${encodeURIComponent(code)}`, { name, participantId }),
  deleteUnit: (code: string) => request<void>('DELETE', `/api/finance/units/${encodeURIComponent(code)}`),
  createRule: (matchText: string, financeAccount: string, active: boolean) =>
    request<StatementRule>('POST', '/api/finance/statement-rules', { matchText, financeAccount, active }),
  updateRule: (id: number, matchText: string, financeAccount: string, active: boolean) =>
    request<StatementRule>('PUT', `/api/finance/statement-rules/${id}`, { matchText, financeAccount, active }),
  deleteRule: (id: number) => request<void>('DELETE', `/api/finance/statement-rules/${id}`),
  /** Zero removes the opening balance. */
  saveOpeningBalance: (holderId: number, participantId: number, amount: number) =>
    request<OpeningBalance>('PUT', '/api/finance/opening-balances', { holderId, participantId, amount }),
  // Phase 3: the month of a holder.
  month: (holderId: number, competence: string) =>
    request<FinanceMonth>('GET', `/api/finance/month?holderId=${holderId}&competence=${competence}`),
  byCompany: (competence: string) => request<FinanceHolderBalance[]>('GET', `/api/finance/by-company?competence=${competence}`),
  entries: (holderId: number, competence: string) =>
    request<FinanceEntry[]>('GET', `/api/finance/entries?holderId=${holderId}&competence=${competence}`),
  updateEntry: (id: number, input: FinanceEntryInput) => request<FinanceEntry>('PUT', `/api/finance/entries/${id}`, input),
  splitEntry: (id: number, parts: FinanceEntryPartInput[]) =>
    request<FinanceEntry>('PUT', `/api/finance/entries/${id}/split`, { parts }),
  excludeEntry: (id: number, excluded: boolean, reason: string | null) =>
    request<FinanceEntry>('PUT', `/api/finance/entries/${id}/exclusion`, { excluded, reason }),
  statementCheck: (holderId: number, competence: string) =>
    request<StatementCheck>('GET', `/api/finance/statement-check?holderId=${holderId}&competence=${competence}`),
  statementDay: (holderId: number, competence: string, day: string) =>
    request<StatementDay>('GET', `/api/finance/statement-check/day?holderId=${holderId}&competence=${competence}&day=${day}`),
  createDifference: (input: FinanceDifferenceInput) => request<FinanceDifference>('POST', '/api/finance/differences', input),
  updateDifference: (id: number, input: FinanceDifferenceInput) =>
    request<FinanceDifference>('PUT', `/api/finance/differences/${id}`, input),
  deleteDifference: (id: number) => request<void>('DELETE', `/api/finance/differences/${id}`),
  importOfx: (holderId: number, competence: string, fileName: string, content: string) =>
    request<FinanceOfxReport>('POST', '/api/finance/import-ofx', { holderId, competence, fileName, content }),
  /** An `.xlsx` goes in Base64 (`base64` true); a CSV as text. */
  importCigam: (holderId: number, competence: string, fileName: string, content: string, base64: boolean) =>
    request<FinanceCigamReport>('POST', '/api/finance/import-cigam', { holderId, competence, fileName, content, base64 }),
}

const query = (params: Record<string, string | number | null | undefined>) => {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => value !== null && value !== undefined && value !== '' && search.set(key, String(value)))
  const text = search.toString()
  return text ? `?${text}` : ''
}

/** Depara and suppliers as registers (administrator only). */
export const registersApi = {
  summary: () => request<RegistrySummary>('GET', '/api/registers/summary'),
  saveColumns: (companyIds: number[]) => request<RegistryColumn[]>('PUT', '/api/registers/columns', { companyIds }),
  saveColumnLabel: (companyId: number, label: string) =>
    request<RegistryColumn>('PUT', `/api/registers/columns/${companyId}/label`, { label }),
  chartAccounts: (filters: { text?: string; pendingFor?: number | null; page: number; size: number }) =>
    request<Page<ChartAccount>>('GET', `/api/registers/chart-accounts${query(filters)}`),
  createChartAccount: (input: ChartAccountInput) => request<ChartAccount>('POST', '/api/registers/chart-accounts', input),
  updateChartAccount: (id: number, input: ChartAccountInput) => request<ChartAccount>('PUT', `/api/registers/chart-accounts/${id}`, input),
  /** "0" = desconsiderar; empty removes the code. */
  saveMapping: (id: number, companyId: number, value: string) =>
    request<ChartAccount>('PUT', `/api/registers/chart-accounts/${id}/mappings/${companyId}`, { value }),
  deleteChartAccount: (id: number) => request<void>('DELETE', `/api/registers/chart-accounts/${id}`),
  importChartAccounts: (csv: string, columns: Record<string, number>) =>
    request<RegistryImportReport>('POST', '/api/registers/chart-accounts/import', { csv, columns }),
  exportChartAccounts: () => request<CsvFile>('GET', '/api/registers/chart-accounts/export'),
  suppliers: (filters: { text?: string; cnpj?: string; companyCode?: string; withoutAccountFor?: number | null; page: number; size: number }) =>
    request<Page<Supplier>>('GET', `/api/registers/suppliers${query(filters)}`),
  createSupplier: (input: SupplierInput) => request<Supplier>('POST', '/api/registers/suppliers', input),
  updateSupplier: (id: number, input: SupplierInput) => request<Supplier>('PUT', `/api/registers/suppliers/${id}`, input),
  saveSupplierAccount: (id: number, companyId: number, value: string) =>
    request<Supplier>('PUT', `/api/registers/suppliers/${id}/accounts/${companyId}`, { value }),
  deleteSupplier: (id: number) => request<void>('DELETE', `/api/registers/suppliers/${id}`),
  importSuppliers: (csv: string, columns: Record<string, number>) =>
    request<RegistryImportReport>('POST', '/api/registers/suppliers/import', { csv, columns }),
  exportSuppliers: () => request<CsvFile>('GET', '/api/registers/suppliers/export'),
}
