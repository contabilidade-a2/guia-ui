import { Fragment, useEffect, useState } from 'react'
import { auditApi } from '../api/endpoints'
import type { AuditAction, AuditEntry, AuditFilters } from '../api/types'
import { ErrorBanner, Field, Loading } from '../components/ui'
import { formatDateTime } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import { AdvancedToggle, FilterRow } from './ClosingPage'
import type { FilterChip } from './ClosingPage'
import { SeasonGreeting } from '../components/ChristmasHoliday'

// Histórico de Cadastros (asked on 30/12/2026): who created, changed or deleted a register, and what changed. Kept for
// good by the server; a CSV load is a single line. Administrator only.

const PAGE_SIZE = 50

const EMPTY_FILTERS: AuditFilters = { from: '', to: '', entity: '', action: '', userId: '', text: '' }

const ACTION_LABELS: Record<AuditAction, string> = {
  CREATED: 'Incluído',
  UPDATED: 'Alterado',
  DELETED: 'Excluído',
  IMPORTED: 'Carga de CSV',
}

// The colors stay in the tags only.
const ACTION_BADGES: Record<AuditAction, string> = {
  CREATED: 'badge-paid',
  UPDATED: 'badge-progress',
  DELETED: 'badge-overdue',
  IMPORTED: 'badge-archived',
}

function useDebounced<T>(value: T, delay = 400): T {
  const [current, setCurrent] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return current
}

/** One line under "O que mudou": the fields, or the counts of a load. */
function changeSummary(entry: AuditEntry): string {
  if (entry.action === 'IMPORTED') return entry.summary ?? ''
  if (entry.action === 'UPDATED') return entry.changes.map((change) => change.field).join(', ')
  if (entry.changes.length === 0) return ''
  return `${entry.changes.length} ${entry.changes.length === 1 ? 'campo' : 'campos'}`
}

export function AuditPage() {
  const [filters, setFilters] = useState<AuditFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const text = useDebounced(filters.text)
  const query = { ...filters, text }

  const options = useLoad(() => auditApi.options(), [])
  const entries = useLoad(() => auditApi.search(query, page, PAGE_SIZE), [JSON.stringify(query), page])

  function set<K extends keyof AuditFilters>(name: K, value: AuditFilters[K]) {
    setFilters((current) => ({ ...current, [name]: value }))
    setPage(0)
  }

  function toggle(id: number) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const users = (options.data?.users ?? []).filter((user) => user.id !== null)
  const chips: FilterChip[] = [
    ...(filters.userId
      ? [{ label: `Usuário: ${users.find((u) => String(u.id) === filters.userId)?.name ?? ''}`, clear: () => set('userId', '') }]
      : []),
    ...(filters.text.trim() ? [{ label: `Texto: ${filters.text.trim()}`, clear: () => set('text', '') }] : []),
  ]
  const filtering = Object.values(filters).some(Boolean)
  const result = entries.data

  return (
    <>
      <div className="page-header">
        <h1>Histórico de Cadastros</h1>
      </div>

      <div className="card filters">
        <Field label="De">
          <input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} />
        </Field>
        <Field label="Até">
          <input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} />
        </Field>
        <Field label="Cadastro">
          <select value={filters.entity} onChange={(e) => set('entity', e.target.value)}>
            <option value="">Todos</option>
            {(options.data?.entities ?? []).map((entity) => (
              <option key={entity.value} value={entity.value}>
                {entity.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ação">
          <select value={filters.action} onChange={(e) => set('action', e.target.value as AuditAction | '')}>
            <option value="">Todas</option>
            {(Object.keys(ACTION_LABELS) as AuditAction[]).map((action) => (
              <option key={action} value={action}>
                {ACTION_LABELS[action]}
              </option>
            ))}
          </select>
        </Field>
        <AdvancedToggle open={advancedOpen} inUse={chips.length > 0} onToggle={() => setAdvancedOpen(!advancedOpen)} />
        <FilterRow
          chips={chips}
          showChips={!advancedOpen}
          onOpen={() => setAdvancedOpen(true)}
          onClear={filtering ? () => { setFilters(EMPTY_FILTERS); setPage(0) } : undefined}
        />
        {advancedOpen && (
          <div className="filters-advanced filters-advanced-holders">
            <Field label="Usuário">
              <select value={filters.userId} onChange={(e) => set('userId', e.target.value)}>
                <option value="">Todos</option>
                {users.map((user) => (
                  <option key={user.id} value={String(user.id)}>
                    {user.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Texto">
              <input
                value={filters.text}
                placeholder="Registro ou valor"
                onChange={(e) => set('text', e.target.value)}
              />
            </Field>
          </div>
        )}
      </div>

      <ErrorBanner message={options.error ?? entries.error} onRetry={entries.reload} />
      {entries.loading && !result && <Loading />}

      {result && (
        <div className="card">
          <div className="table-wrapper">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Data e Hora</th>
                  <th>Usuário</th>
                  <th>Cadastro</th>
                  <th>Registro</th>
                  <th>Ação</th>
                  <th>O que Mudou</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((entry) => {
                  const open = expanded.has(entry.id)
                  const details = entry.changes.length > 0
                  return (
                    <Fragment key={entry.id}>
                      <tr>
                        <td className="nowrap">{formatDateTime(entry.occurredAt)}</td>
                        <td>{entry.userName}</td>
                        <td>{entry.entityLabel}</td>
                        <td>{entry.recordLabel}</td>
                        <td>
                          <span className={`badge ${ACTION_BADGES[entry.action]}`}>{ACTION_LABELS[entry.action]}</span>
                        </td>
                        <td>
                          {details ? (
                            <button type="button" className="link-button audit-toggle" aria-expanded={open} onClick={() => toggle(entry.id)}>
                              <span className="audit-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
                              {changeSummary(entry)}
                            </button>
                          ) : (
                            <span className="muted">{changeSummary(entry)}</span>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr className="audit-details">
                          <td colSpan={6}>
                            <table className="audit-changes">
                              <thead>
                                <tr>
                                  <th>Campo</th>
                                  {entry.action !== 'CREATED' && <th>Antes</th>}
                                  {entry.action !== 'DELETED' && <th>Depois</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {entry.changes.map((change) => (
                                  <tr key={change.field}>
                                    <td>{change.field}</td>
                                    {entry.action !== 'CREATED' && <td>{change.before ?? <span className="muted">—</span>}</td>}
                                    {entry.action !== 'DELETED' && <td>{change.after ?? <span className="muted">—</span>}</td>}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
                {result.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted empty-row">
                      {filtering ? 'Nenhuma alteração encontrada com estes filtros.' : 'Nenhuma alteração de cadastro registrada ainda.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <span className="muted">
              {result.totalItems} {result.totalItems === 1 ? 'registro' : 'registros'}
            </span>
            <SeasonGreeting />
            <button type="button" className="button button-small" disabled={page === 0} onClick={() => setPage(page - 1)}>
              Anterior
            </button>
            <span>
              Página {result.totalPages === 0 ? 0 : page + 1} de {result.totalPages}
            </span>
            <button
              type="button"
              className="button button-small"
              disabled={page + 1 >= result.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </>
  )
}
