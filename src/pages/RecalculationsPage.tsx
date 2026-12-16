import { useState } from 'react'
import { Link } from 'react-router-dom'
import { companiesApi, recalculationsApi } from '../api/endpoints'
import type {
  InstallmentOrigin,
  RecalculationFilters,
  RecalculationItem,
  RecalculationSituation,
  SortState,
} from '../api/types'
import { MonthInput } from '../components/MonthInput'
import { ErrorBanner, Field, Loading, SortableHeader } from '../components/ui'
import { formatDate, formatMoney, ORIGIN_LABELS } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import { AdvancedToggle, FilterRow } from './ClosingPage'
import type { FilterChip } from './ClosingPage'

// Controle de recálculo: interest and fines of recalculated installment slips (asked on 16/12/2026). The charges are
// the latest slip's value minus the first one's, by competence. Administrator only while it is tested.

const SITUATION_LABELS: Record<RecalculationSituation, string> = {
  PAID: 'Pago',
  OPEN: 'Em aberto',
  CANCELED: 'Guia cancelada',
  DELETED: 'Guia excluída',
}

const SITUATION_BADGES: Record<RecalculationSituation, string> = {
  PAID: 'badge-paid',
  OPEN: 'badge-pending',
  CANCELED: 'badge-canceled',
  DELETED: 'badge-archived',
}

const ORIGINS: InstallmentOrigin[] = ['SEFAZ', 'ECAC', 'PGFN', 'SN']

type SortField = 'COMPANY' | 'SUBJECT' | 'COMPETENCE' | 'DAYS' | 'ORIGINAL' | 'RECALCULATED' | 'CHARGES' | 'PERCENT' | 'SITUATION'

const SITUATION_ORDER: RecalculationSituation[] = ['OPEN', 'PAID', 'CANCELED', 'DELETED']

function monthLabel(month: string): string {
  return `${month.slice(5, 7)}/${month.slice(0, 4)}`
}

function percentLabel(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

/** Empty values always last, whatever the direction. */
function compareItems(a: RecalculationItem, b: RecalculationItem, field: SortField, ascending: boolean): number {
  const sign = ascending ? 1 : -1
  const numbers = (x: number | null, y: number | null) => (x === null ? (y === null ? 0 : 1) : y === null ? -1 : sign * (x - y))
  switch (field) {
    case 'COMPANY':
      return sign * a.companyName.localeCompare(b.companyName, 'pt-BR', { sensitivity: 'base' })
    case 'SUBJECT':
      return sign * a.subject.localeCompare(b.subject, 'pt-BR', { numeric: true })
    case 'COMPETENCE':
      return sign * a.competence.localeCompare(b.competence)
    case 'DAYS':
      return numbers(a.days, b.days)
    case 'ORIGINAL':
      return numbers(a.originalAmount, b.originalAmount)
    case 'RECALCULATED':
      return numbers(a.recalculatedAmount, b.recalculatedAmount)
    case 'CHARGES':
      return numbers(a.charges, b.charges)
    case 'PERCENT':
      return numbers(a.percent, b.percent)
    case 'SITUATION':
      return sign * (SITUATION_ORDER.indexOf(a.situation) - SITUATION_ORDER.indexOf(b.situation))
  }
}

function csvNumber(value: number | null): string {
  return value === null ? '' : value.toFixed(2).replace('.', ',')
}

/** Semicolons and decimal commas, with a BOM, so Excel in Portuguese opens it as is. */
function downloadCsv(items: RecalculationItem[], from: string, to: string) {
  const header = [
    'Empresa', 'CNPJ', 'Parcelamento', 'Origem', 'Competência', 'Vencimento original', 'Vencimento recalculado', 'Dias',
    'Valor original', 'Valor recalculado', 'Encargos', '%', 'Recálculos', 'Situação', 'Data de pagamento', 'Diferença negativa',
  ]
  const cell = (value: string) => (/[;"\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  const lines = items.map((item) =>
    [
      item.companyName,
      item.companyCnpj ?? '',
      item.subject,
      item.origin ? ORIGIN_LABELS[item.origin] : '',
      monthLabel(item.competence),
      formatDate(item.originalDueDate),
      item.recalculatedDueDate ? formatDate(item.recalculatedDueDate) : '',
      item.days === null ? '' : String(item.days),
      csvNumber(item.originalAmount),
      csvNumber(item.recalculatedAmount),
      csvNumber(item.charges),
      csvNumber(item.percent),
      String(item.times),
      SITUATION_LABELS[item.situation],
      item.paymentDate ? formatDate(item.paymentDate) : '',
      item.negative ? 'Sim' : 'Não',
    ]
      .map(cell)
      .join(';'),
  )
  const blob = new Blob(['﻿' + [header.join(';'), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `recalculos-${from}-a-${to}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function RecalculationsPage() {
  const [filters, setFilters] = useState<RecalculationFilters>({ from: '', to: '', companyId: '', situation: '', origin: '' })
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [sort, setSort] = useState<SortState<SortField> | null>(null)
  const companies = useLoad(() => companiesApi.list(), [])
  const periodValid = filters.from === '' && filters.to === '' ? true : filters.from !== '' && filters.to !== '' && filters.from <= filters.to
  const query = periodValid ? filters : { ...filters, from: '', to: '' }
  const report = useLoad(() => recalculationsApi.report(query), [query.from, query.to, query.companyId, query.situation, query.origin])
  const data = report.data
  // The first answer brings the default period (January to the current month); the fields show it from then on.
  if (data && filters.from === '' && filters.to === '') setFilters({ ...filters, from: data.from, to: data.to })

  const set = <K extends keyof RecalculationFilters>(key: K, value: RecalculationFilters[K]) => setFilters({ ...filters, [key]: value })
  const chips: FilterChip[] = filters.origin ? [{ label: `Origem: ${ORIGIN_LABELS[filters.origin]}`, clear: () => set('origin', '') }] : []
  const filtering = filters.companyId !== '' || filters.situation !== '' || filters.origin !== ''
  const items = data ? (sort ? [...data.items].sort((a, b) => compareItems(a, b, sort.field, sort.ascending)) : data.items) : []
  const totals = data?.companies.reduce(
    (sum, company) => ({
      count: sum.count + company.count,
      original: sum.original + company.originalAmount,
      recalculated: sum.recalculated + company.recalculatedAmount,
      charges: sum.charges + company.charges,
    }),
    { count: 0, original: 0, recalculated: 0, charges: 0 },
  )
  const onSort = (next: SortState<SortField> | null) => setSort(next)

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Controle de recálculo</h1>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="button"
            disabled={!data || items.length === 0}
            onClick={() => data && downloadCsv(items, data.from, data.to)}
          >
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="card filters filters-recalculations">
        <Field label="Competência de">
          <MonthInput value={filters.from} onChange={(value) => set('from', value)} label="Competência de" />
        </Field>
        <Field label="Até">
          <MonthInput value={filters.to} onChange={(value) => set('to', value)} label="Até" />
        </Field>
        <Field label="Empresa">
          <select value={filters.companyId} onChange={(e) => set('companyId', e.target.value)}>
            <option value="">Todas</option>
            {(companies.data ?? []).map((company) => (
              <option key={company.id} value={company.id}>
                {company.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Situação">
          <select value={filters.situation} onChange={(e) => set('situation', e.target.value as RecalculationSituation | '')}>
            <option value="">Todas</option>
            {SITUATION_ORDER.map((situation) => (
              <option key={situation} value={situation}>
                {SITUATION_LABELS[situation]}
              </option>
            ))}
          </select>
        </Field>
        <AdvancedToggle open={advancedOpen} inUse={chips.length > 0} onToggle={() => setAdvancedOpen(!advancedOpen)} />
        <FilterRow
          chips={chips}
          showChips={!advancedOpen}
          onOpen={() => setAdvancedOpen(true)}
          onClear={filtering ? () => setFilters({ ...filters, companyId: '', situation: '', origin: '' }) : undefined}
        />
        {advancedOpen && (
          <div className="filters-advanced filters-advanced-holders">
            <Field label="Origem">
              <select value={filters.origin} onChange={(e) => set('origin', e.target.value as InstallmentOrigin | '')}>
                <option value="">Todas</option>
                {ORIGINS.map((origin) => (
                  <option key={origin} value={origin}>
                    {ORIGIN_LABELS[origin]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </div>

      {!periodValid && <div className="banner banner-error">A competência inicial não pode ser depois da final.</div>}
      <ErrorBanner message={report.error} onRetry={report.reload} />
      {report.loading && !data && <Loading />}

      {data && totals && (
        <>
          <div className="overview-tiles recalc-tiles">
            <div className="card overview-tile">
              <span>Encargos pagos</span>
              <strong>{formatMoney(data.paidCharges)}</strong>
            </div>
            <div className="card overview-tile">
              <span>Encargos em aberto</span>
              <strong>{formatMoney(data.openCharges)}</strong>
            </div>
            <div className="card overview-tile">
              <span>Recálculos</span>
              <strong>{data.count}</strong>
            </div>
            <div className="card overview-tile">
              <span>Sobre o valor original</span>
              <strong>{percentLabel(data.percent)}</strong>
            </div>
          </div>

          <h2 className="section-title">Por empresa</h2>
          <div className="card table-wrapper">
            <table className="closing-table recalc-table">
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th className="number">Recálculos</th>
                  <th className="number">Valor original</th>
                  <th className="number">Valor recalculado</th>
                  <th className="number">Encargos</th>
                  <th className="number">%</th>
                </tr>
              </thead>
              <tbody>
                {data.companies.map((company) => (
                  <tr key={company.companyId}>
                    <td>
                      <button
                        type="button"
                        className="link-button"
                        title="Mostrar só esta empresa"
                        onClick={() => set('companyId', String(company.companyId))}
                      >
                        {company.companyName}
                      </button>
                    </td>
                    <td className="number">{company.count}</td>
                    <td className="number">{formatMoney(company.originalAmount)}</td>
                    <td className="number">{formatMoney(company.recalculatedAmount)}</td>
                    <td className="number strong">{formatMoney(company.charges)}</td>
                    <td className="number">{percentLabel(company.percent)}</td>
                  </tr>
                ))}
                {data.companies.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted empty-row">
                      Nenhum recálculo no período.
                    </td>
                  </tr>
                )}
              </tbody>
              {data.companies.length > 1 && (
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td className="number">{totals.count}</td>
                    <td className="number">{formatMoney(totals.original)}</td>
                    <td className="number">{formatMoney(totals.recalculated)}</td>
                    <td className="number">{formatMoney(totals.charges)}</td>
                    <td className="number">{percentLabel(data.percent)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Closed when the screen opens; a click on the title shows the recalculations one by one (16/12/2026). */}
          <details className="history-toggle recalc-detail">
            <summary>
              <span className="section-title">Detalhe</span>
              <span className="muted"> · {items.length}</span>
            </summary>
            <div className="card table-wrapper">
              <table className="closing-table recalc-table">
                <thead>
                  <tr>
                    <SortableHeader label="Empresa" field="COMPANY" sort={sort} onSort={onSort} />
                    <SortableHeader label="Parcelamento" field="SUBJECT" sort={sort} onSort={onSort} />
                    <SortableHeader label="Comp." field="COMPETENCE" sort={sort} onSort={onSort} />
                    <th>Vencimento</th>
                    <SortableHeader label="Dias" field="DAYS" sort={sort} onSort={onSort} className="number" />
                    <SortableHeader label="Valor original" field="ORIGINAL" sort={sort} onSort={onSort} className="number" />
                    <SortableHeader label="Valor recalculado" field="RECALCULATED" sort={sort} onSort={onSort} className="number" />
                    <SortableHeader label="Encargos" field="CHARGES" sort={sort} onSort={onSort} className="number" />
                    <SortableHeader label="%" field="PERCENT" sort={sort} onSort={onSort} className="number" />
                    <SortableHeader label="Situação" field="SITUATION" sort={sort} onSort={onSort} />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className={item.counted ? undefined : 'recalc-row-off'}>
                      <td title={item.companyCnpj ?? undefined}>{item.companyName}</td>
                      <td>
                        {item.currentSlipId !== null ? (
                          <Link to={`/slips/${item.currentSlipId}`} title="Abrir a guia recalculada">
                            {item.subject}
                          </Link>
                        ) : (
                          item.subject
                        )}
                        <span className="recalc-times">
                          {item.times > 1 ? `${item.times} recálculos · ` : ''}
                          <Link to={`/slips/${item.originalSlipId}`}>guia original</Link>
                        </span>
                      </td>
                      <td>{monthLabel(item.competence)}</td>
                      <td className="recalc-dates">
                        {formatDate(item.originalDueDate)}
                        {item.recalculatedDueDate && <span className="recalc-times">→ {formatDate(item.recalculatedDueDate)}</span>}
                      </td>
                      <td className="number">{item.days ?? '—'}</td>
                      <td className="number">{formatMoney(item.originalAmount)}</td>
                      <td className="number">{item.recalculatedAmount === null ? '—' : formatMoney(item.recalculatedAmount)}</td>
                      <td className="number strong">{item.charges === null ? '—' : formatMoney(item.charges)}</td>
                      <td className="number">{percentLabel(item.percent)}</td>
                      <td>
                        <span
                          className={`badge ${SITUATION_BADGES[item.situation]}`}
                          title={item.paymentDate ? `Paga em ${formatDate(item.paymentDate)}` : undefined}
                        >
                          {SITUATION_LABELS[item.situation]}
                        </span>
                        {item.negative && <span className="badge badge-overdue recalc-negative">Diferença negativa</span>}
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={10} className="muted empty-row">
                        Nenhum recálculo no período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </>
  )
}
