import { useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage } from '../api/client'
import { financeApi } from '../api/endpoints'
import type {
  DifferenceKind,
  FinanceDifference,
  FinanceDifferenceInput,
  FinanceHolder,
  StatementCheck,
  StatementDayCheck,
  StatementDayEntry,
  TimingSuggestion,
} from '../api/types'
import { useDialogs } from '../components/dialogContext'
import { DeleteIcon, EditIcon, IconButton } from '../components/icons'
import { SignedMoneyInput } from '../components/SignedMoneyInput'
import { ErrorBanner, Field, Loading, Modal } from '../components/ui'
import { onlyDigits } from '../lib/text'
import { useLoad } from '../lib/useLoad'

// Controle Financeira, phase 4 (30/12/2026): the CIGAM against the bank statement, day by day, and the differences
// explained by the user. The rules live in the guia-service (CLAUDE.md, section 12).

const money = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const isZero = (value: number) => Math.abs(value) < 0.005
const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

type Show = 'differences' | 'all'

const KINDS: { value: Exclude<DifferenceKind, 'STATEMENT_ONLY'>; label: string }[] = [
  { value: 'CORRECT', label: 'Corrigir' },
  { value: 'JUSTIFIED', label: 'Justificado' },
  { value: 'TIMING', label: 'Data diferente' },
]

function DayStatus({ day, suggestion, onSuggestion }: { day: StatementDayCheck; suggestion?: TimingSuggestion; onSuggestion: () => void }) {
  if (isZero(day.difference)) return <span className="badge badge-paid">OK</span>
  if (isZero(day.residual))
    return (
      <span className="badge badge-paid" title="Diferença explicada">
        Explicado
      </span>
    )
  if (suggestion)
    return (
      <button
        type="button"
        className="badge-button"
        title={`${suggestion.reason} Falta explicar ${money(day.residual)}.`}
        onClick={(event) => {
          event.stopPropagation()
          onSuggestion()
        }}
      >
        <span className="badge badge-progress">Sugestão</span>
      </button>
    )
  return (
    <span className="badge badge-pending" title={`Falta explicar ${money(day.residual)}`}>
      Pendente
    </span>
  )
}

function TreatmentBadge({ difference }: { difference: FinanceDifference }) {
  if (difference.kind === 'CORRECT')
    return difference.corrected ? (
      <span className="badge badge-paid">Corrigido</span>
    ) : (
      <span className="badge badge-pending">Corrigir</span>
    )
  return <span className="badge badge-archived">{difference.kindLabel}</span>
}

export function StatementSection({
  holder,
  competence,
  onChanged,
}: {
  holder: FinanceHolder
  competence: string
  onChanged?: () => void
}) {
  const check = useLoad(() => financeApi.statementCheck(holder.id, competence), [holder.id, competence])
  const dialogs = useDialogs()
  const [show, setShow] = useState<Show>('differences')
  const [openDay, setOpenDay] = useState<string | null>(null)
  const [editing, setEditing] = useState<FinanceDifference | { day: string; amount: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (check.error) return <ErrorBanner message={check.error} onRetry={check.reload} />
  if (!check.data) return <Loading />
  const c = check.data
  const reload = () => {
    check.reload()
    onChanged?.()
  }
  const base = { holderId: holder.id, competence }

  async function run(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function confirmSuggestion(s: TimingSuggestion) {
    const ok = await dialogs.confirm({
      title: 'Data diferente',
      message: `${money(Math.abs(s.amount))} lançado no Cigam em ${dayLabel(s.day)} e no banco em ${dayLabel(s.otherDay)}. ${s.reason}`,
      confirmLabel: 'Confirmar',
    })
    if (ok) await run(() => financeApi.createDifference({ ...base, day: s.day, otherDay: s.otherDay, amount: s.amount, kind: 'TIMING' }))
  }

  async function remove(d: FinanceDifference) {
    const ok = await dialogs.confirm({
      title: 'Excluir explicação',
      message: 'Você tem certeza que deseja excluir?',
      confirmLabel: 'Excluir',
      danger: true,
    })
    if (ok) await run(() => financeApi.deleteDifference(d.id))
  }

  const input = (d: FinanceDifference, change: Partial<FinanceDifferenceInput>): FinanceDifferenceInput => ({
    ...base,
    day: d.day,
    otherDay: d.otherDay,
    amount: d.amount,
    kind: d.kind,
    description: d.description,
    memo: d.memo,
    account: d.ownAccount,
    corrected: d.corrected,
    ...change,
  })

  if (!c.hasOfx || !c.hasCigam)
    return (
      <p className="muted">
        Importe o OFX e o Cigam de {competence.slice(5, 7)}/{competence.slice(0, 4)} do {holder.code}.
      </p>
    )

  const suggestionOf = (day: string) => c.suggestions.find((s) => s.day === day || s.otherDay === day)
  const days = show === 'all' ? c.days : c.days.filter((d) => !isZero(d.difference))
  const explained = c.differences.filter((d) => d.kind !== 'STATEMENT_ONLY')
  const statementOnly = c.differences.filter((d) => d.kind === 'STATEMENT_ONLY')

  return (
    <>
      <div className="finance-tiles">
        <div className="card registry-tile">
          <span className="muted">Movimento no Cigam</span>
          <strong>{money(c.cigam)}</strong>
        </div>
        <div className="card registry-tile">
          <span className="muted">Movimento no extrato</span>
          <strong>{money(c.statement)}</strong>
        </div>
        <div className="card registry-tile">
          <span className="muted">Diferença (Cigam − extrato)</span>
          <strong>{money(c.difference)}</strong>
          <span className="muted small finance-difference">
            Falta explicar {money(c.residual)}{' '}
            <span className={`badge ${c.pendingDays === 0 ? 'badge-paid' : 'badge-pending'}`}>
              {c.pendingDays === 0 ? 'OK' : `${c.pendingDays} ${c.pendingDays === 1 ? 'dia' : 'dias'}`}
            </span>
          </span>
        </div>
        <div className="card registry-tile">
          <span className="muted">Casados</span>
          <strong title="Lançamentos do Cigam e itens do extrato com par">
            {c.matchedEntries.toLocaleString('pt-BR')} de {c.entries.toLocaleString('pt-BR')}
          </strong>
          <span className="muted small">
            Extrato: {c.matchedLines.toLocaleString('pt-BR')} de {c.lines.toLocaleString('pt-BR')}
          </span>
        </div>
      </div>
      <ErrorBanner message={error} />
      <div className="finance-summary-grid statement-grid">
        <div className="card table-wrapper">
          <div className="card-title-row">
            <h2 className="card-title">Cigam × extrato, dia a dia</h2>
            <select aria-label="Mostrar" value={show} onChange={(e) => setShow(e.target.value as Show)}>
              <option value="differences">Só dias com diferença</option>
              <option value="all">Todos os dias</option>
            </select>
          </div>
          <table className="nowrap-table statement-days">
            <thead>
              <tr>
                <th>Dia</th>
                <th className="numeric">Cigam</th>
                <th className="numeric">Extrato</th>
                <th className="numeric">Diferença</th>
                <th className="numeric">Acumulada</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const s = suggestionOf(d.day)
                return (
                  <tr key={d.day} className="clickable-row" onClick={() => setOpenDay(d.day)} title="Ver o dia">
                    <td>
                      <button type="button" className="link-button" onClick={() => setOpenDay(d.day)}>
                        {dayLabel(d.day)}
                      </button>
                    </td>
                    <td className="numeric">{money(d.cigam)}</td>
                    <td className="numeric">{money(d.statement)}</td>
                    <td className="numeric">{money(d.difference)}</td>
                    <td className="numeric">{money(d.accumulated)}</td>
                    <td>
                      <DayStatus day={d} suggestion={isZero(d.residual) ? undefined : s} onSuggestion={() => s && confirmSuggestion(s)} />
                    </td>
                  </tr>
                )
              })}
              {days.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted empty-row">
                    {c.days.length === 0 ? 'Sem movimento no mês.' : 'Nenhum dia com diferença.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="statement-side">
          <div className="card table-wrapper">
            <h2 className="card-title">Diferenças explicadas</h2>
            <table className="nowrap-table statement-explained">
              <thead>
                <tr>
                  <th>Dia</th>
                  <th>O que aconteceu</th>
                  <th className="numeric">Valor</th>
                  <th>Tratamento</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {explained.map((d) => (
                  <tr key={d.id}>
                    <td>
                      {dayLabel(d.day)}
                      {d.otherDay && <span className="muted"> → {dayLabel(d.otherDay)}</span>}
                    </td>
                    <td className="finance-text" title={[d.description, d.updatedBy].filter(Boolean).join(' · ')}>
                      {d.description}
                    </td>
                    <td className="numeric">{money(d.amount)}</td>
                    <td>
                      {d.kind === 'CORRECT' ? (
                        <button
                          type="button"
                          className="badge-button"
                          title={d.corrected ? 'Marcar como não corrigido' : 'Marcar como corrigido'}
                          onClick={() => run(() => financeApi.updateDifference(d.id, input(d, { corrected: !d.corrected })))}
                        >
                          <TreatmentBadge difference={d} />
                        </button>
                      ) : (
                        <TreatmentBadge difference={d} />
                      )}
                    </td>
                    <td className="row-actions">
                      <IconButton label="Editar" onClick={() => setEditing(d)}>
                        <EditIcon />
                      </IconButton>
                      <IconButton label="Excluir" danger onClick={() => remove(d)}>
                        <DeleteIcon />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                {explained.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted empty-row">
                      Nenhuma diferença explicada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="card table-wrapper">
            <h2 className="card-title">Itens só no extrato</h2>
            <table className="nowrap-table statement-only">
              <thead>
                <tr>
                  <th>Dia</th>
                  <th>Histórico do extrato</th>
                  <th className="numeric">Valor</th>
                  <th>Conta na financeira</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {statementOnly.map((d) => (
                  <tr key={d.id}>
                    <td>{dayLabel(d.day)}</td>
                    <td className="finance-text" title={d.memo ?? d.description}>
                      {d.memo ?? d.description}
                    </td>
                    <td className="numeric">{money(-d.amount)}</td>
                    <td>
                      <RuleAccount
                        difference={d}
                        onSave={(account) => run(() => financeApi.updateDifference(d.id, input(d, { account })))}
                      />
                    </td>
                    <td className="row-actions">
                      <IconButton label="Excluir" danger onClick={() => remove(d)}>
                        <DeleteIcon />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                {statementOnly.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted empty-row">
                      Nenhum item só no extrato.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {openDay && (
        <DayModal
          holder={holder}
          competence={competence}
          check={c}
          day={openDay}
          onClose={() => setOpenDay(null)}
          onExplain={(amount) => setEditing({ day: openDay, amount })}
          onStatementOnly={(memo, amount) =>
            run(() => financeApi.createDifference({ ...base, day: openDay, amount: -amount, kind: 'STATEMENT_ONLY', memo }))
          }
          onSuggestion={confirmSuggestion}
        />
      )}
      {editing && (
        <DifferenceForm
          competence={competence}
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (change) => {
            if ('id' in editing) await financeApi.updateDifference(editing.id, input(editing, change))
            else
              await financeApi.createDifference({
                ...base,
                day: editing.day,
                amount: editing.amount,
                kind: 'CORRECT',
                ...change,
              })
            setEditing(null)
            reload()
          }}
        />
      )}
    </>
  )
}

/** The account of a statement-only item: typed here, or the statement rule's (shown until something is typed). */
function RuleAccount({ difference, onSave }: { difference: FinanceDifference; onSave: (account: string | null) => void }) {
  const [text, setText] = useState(difference.ownAccount ?? '')
  const rule = difference.ruleText ? `Regra "${difference.ruleText}" → ${difference.account}` : null
  return (
    <span className="statement-account">
      <input
        className="registry-code finance-account"
        inputMode="numeric"
        aria-label="Conta na financeira"
        value={text}
        placeholder={difference.ownAccount ? undefined : (difference.ruleText ? difference.account ?? '' : '')}
        title={rule ?? undefined}
        onChange={(e) => setText(onlyDigits(e.target.value).slice(0, 20))}
        onBlur={() => {
          if (text !== (difference.ownAccount ?? '')) onSave(text || null)
        }}
      />
      {!difference.ownAccount && rule && <span className="muted small">Regra "{difference.ruleText}"</span>}
      {difference.pending && <span className="badge badge-pending">Informar a conta</span>}
    </span>
  )
}

function EntryRows({ entries }: { entries: StatementDayEntry[] }) {
  return (
    <>
      {entries.map((e) => (
        <tr key={e.id}>
          <td className="finance-text" title={e.excludedReason ? `Motivo: ${e.excludedReason}` : (e.history ?? undefined)}>
            {e.history ?? '—'}
          </td>
          <td className="finance-text finance-payee" title={e.payee ?? undefined}>
            {e.payee ?? '—'}
          </td>
          <td>{e.unit ?? '—'}</td>
          <td className="numeric">{money(e.amount)}</td>
        </tr>
      ))}
    </>
  )
}

function DayModal({
  holder,
  competence,
  check,
  day,
  onClose,
  onExplain,
  onStatementOnly,
  onSuggestion,
}: {
  holder: FinanceHolder
  competence: string
  check: StatementCheck
  day: string
  onClose: () => void
  onExplain: (amount: number) => void
  onStatementOnly: (memo: string | null, amount: number) => Promise<void>
  onSuggestion: (s: TimingSuggestion) => void
}) {
  const detail = useLoad(() => financeApi.statementDay(holder.id, competence, day), [holder.id, competence, day, check])
  const totals = check.days.find((d) => d.day === day)
  const suggestion = check.suggestions.find((s) => s.day === day || s.otherDay === day)
  const d = detail.data
  return (
    <Modal title={`Dia ${dayLabel(day)}`} onClose={onClose} wide>
      {totals && (
        <div className="finance-tiles statement-day-tiles">
          <div className="registry-tile">
            <span className="muted">Cigam</span>
            <strong>{money(totals.cigam)}</strong>
          </div>
          <div className="registry-tile">
            <span className="muted">Extrato</span>
            <strong>{money(totals.statement)}</strong>
          </div>
          <div className="registry-tile">
            <span className="muted">Diferença</span>
            <strong>{money(totals.difference)}</strong>
          </div>
          <div className="registry-tile">
            <span className="muted">Falta explicar</span>
            <strong>{money(totals.residual)}</strong>
          </div>
        </div>
      )}
      <div className="form-actions statement-day-actions">
        {suggestion && totals && !isZero(totals.residual) && (
          <button type="button" className="button" title={suggestion.reason} onClick={() => onSuggestion(suggestion)}>
            Data diferente: {dayLabel(suggestion.day)} → {dayLabel(suggestion.otherDay)}
          </button>
        )}
        {totals && !isZero(totals.residual) && (
          <button type="button" className="button button-primary" onClick={() => onExplain(totals.residual)}>
            Explicar diferença
          </button>
        )}
      </div>
      <ErrorBanner message={detail.error} onRetry={detail.reload} />
      {!d && !detail.error && <Loading />}
      {d && (
        <>
          <p className="muted small">
            Casados no dia: {d.matchedEntries} lançamentos do Cigam e {d.matchedLines} itens do extrato.
          </p>
          {d.withoutBank.length > 0 && (
            <>
              <h3 className="modal-subtitle">Lançamentos que não movimentam o banco</h3>
              <div className="table-wrapper">
                <table className="nowrap-table statement-day-table">
                  <thead>
                    <tr>
                      <th>Histórico</th>
                      <th>Favorecido</th>
                      <th>Unidade</th>
                      <th className="numeric">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <EntryRows entries={d.withoutBank} />
                  </tbody>
                </table>
              </div>
            </>
          )}
          {d.excluded?.length > 0 && (
            <>
              <h3 className="modal-subtitle">Lançamentos fora da conferência</h3>
              <div className="table-wrapper">
                <table className="nowrap-table statement-day-table">
                  <thead>
                    <tr>
                      <th>Histórico</th>
                      <th>Favorecido</th>
                      <th>Unidade</th>
                      <th className="numeric">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <EntryRows entries={d.excluded} />
                  </tbody>
                </table>
              </div>
            </>
          )}
          <h3 className="modal-subtitle">Lançamentos do Cigam sem par</h3>
          <div className="table-wrapper">
            <table className="nowrap-table statement-day-table">
              <thead>
                <tr>
                  <th>Histórico</th>
                  <th>Favorecido</th>
                  <th>Unidade</th>
                  <th className="numeric">Valor</th>
                </tr>
              </thead>
              <tbody>
                <EntryRows entries={d.entries} />
                {d.entries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted empty-row">
                      Nenhum.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <h3 className="modal-subtitle">Itens do extrato sem par</h3>
          <div className="table-wrapper">
            <table className="nowrap-table statement-day-table">
              <thead>
                <tr>
                  <th>Histórico do extrato</th>
                  <th className="numeric">Valor</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {d.lines.map((l) => (
                  <tr key={l.lineNo}>
                    <td className="finance-text" title={l.memo ?? undefined}>
                      {l.memo ?? '—'}
                    </td>
                    <td className="numeric">{money(l.amount)}</td>
                    <td className="row-actions">
                      {l.explainedBy ? (
                        <span className="badge badge-archived">Só no extrato</span>
                      ) : (
                        <button
                          type="button"
                          className="button button-small"
                          title={l.ruleText ? `Regra "${l.ruleText}" → ${l.ruleAccount}` : 'Sem regra: informe a conta depois'}
                          onClick={() => onStatementOnly(l.memo, l.amount).then(detail.reload)}
                        >
                          Só no extrato
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {d.lines.length === 0 && (
                  <tr>
                    <td colSpan={3} className="muted empty-row">
                      Nenhum.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  )
}

function DifferenceForm({
  competence,
  initial,
  onClose,
  onSave,
}: {
  competence: string
  initial: FinanceDifference | { day: string; amount: number }
  onClose: () => void
  onSave: (change: Partial<FinanceDifferenceInput>) => Promise<void>
}) {
  const existing = 'id' in initial ? initial : null
  const [kind, setKind] = useState<DifferenceKind>(existing?.kind ?? 'CORRECT')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [amount, setAmount] = useState<number | null>(initial.amount)
  const [otherDay, setOtherDay] = useState(existing?.otherDay?.slice(8, 10) ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await onSave({
        kind,
        description: description.trim() || null,
        amount: amount ?? 0,
        otherDay: kind === 'TIMING' && otherDay ? `${competence}-${otherDay.padStart(2, '0')}` : null,
      })
    } catch (caught) {
      setError(errorMessage(caught))
      setSaving(false)
    }
  }

  return (
    <Modal title={existing ? 'Editar Explicação' : `Explicar Diferença de ${dayLabel(initial.day)}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        {kind === 'STATEMENT_ONLY' ? null : (
          <Field label="Tratamento">
            <select value={kind} onChange={(e) => setKind(e.target.value as DifferenceKind)}>
              {KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="O que aconteceu">
          <textarea value={description} maxLength={500} rows={3} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="form-grid">
          <Field label="Valor (Cigam − extrato)">
            <SignedMoneyInput value={amount} onCommit={setAmount} />
          </Field>
          {kind === 'TIMING' && (
            <Field label="Dia no banco">
              <input
                inputMode="numeric"
                value={otherDay}
                placeholder="dd"
                onChange={(e) => setOtherDay(onlyDigits(e.target.value).slice(0, 2))}
              />
            </Field>
          )}
        </div>
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
