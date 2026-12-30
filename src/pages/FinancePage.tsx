import { useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage, fieldErrors } from '../api/client'
import { companiesApi, financeApi } from '../api/endpoints'
import type {
  Company,
  FinanceHolder,
  FinanceHolderInput,
  FinanceParticipant,
  FinanceParticipantInput,
  FinanceSetup,
  FinanceUnit,
  SortState,
  StatementRule,
} from '../api/types'
import { useDialogs } from '../components/dialogContext'
import { DeleteIcon, EditIcon, IconButton } from '../components/icons'
import { SignedMoneyInput } from '../components/SignedMoneyInput'
import { ErrorBanner, Field, Loading, Modal, Segmented, SortableHeader } from '../components/ui'
import { formatMoney } from '../lib/format'
import { onlyDigits } from '../lib/text'
import { useLoad } from '../lib/useLoad'
import { defaultPeriod } from '../lib/financePeriod'
import type { FinancePeriod } from '../lib/financePeriod'
import { FinanceMonthPanel } from './FinanceMonthPanel'
import { companyDetails, companyOption, infoOf } from '../lib/companyInfo'

// Controle Financeira (asked on 28/12/2026; administrator only): each company's balance in the finance company's bank
// accounts. Phase 1: the registers; phase 3 (FinanceMonthPanel): the OFX and CIGAM of each holder and month, the
// entries and the balance of each company. Extrato, Razão, Pendências and Arquivos come in the next phases.

type Tab = 'holders' | 'participants' | 'units' | 'rules' | 'opening'

const TABS: { value: Tab; label: string }[] = [
  { value: 'holders', label: 'Portadores' },
  { value: 'participants', label: 'Empresas' },
  { value: 'units', label: 'Unidades' },
  { value: 'rules', label: 'Regras do extrato' },
  { value: 'opening', label: 'Saldo inicial' },
]

const dash = <span className="muted">—</span>

/** Domínio account codes: digits only, up to 10. */
const accountDigits = (value: string) => onlyDigits(value).slice(0, 10)

function statusBadge(active: boolean, labels: [string, string] = ['Ativo', 'Inativo']) {
  return <span className={`badge ${active ? 'badge-paid' : 'badge-archived'}`}>{active ? labels[0] : labels[1]}</span>
}

/** The finance company's short name once it is registered, "financeira" before that. */
function financeName(setup: FinanceSetup): string {
  return setup.participants.find((p) => p.financeCompany)?.shortName ?? 'financeira'
}

function sortBy<T>(rows: T[], sort: SortState<string> | null, keys: Record<string, (row: T) => string>): T[] {
  if (!sort) return rows
  const key = keys[sort.field]
  const sign = sort.ascending ? 1 : -1
  return [...rows].sort((a, b) => sign * key(a).localeCompare(key(b), 'pt-BR', { numeric: true, sensitivity: 'base' }))
}

type Section = 'summary' | 'entries' | 'statement' | 'registers'

const SECTIONS: { value: Section; label: string }[] = [
  { value: 'summary', label: 'Resumo' },
  { value: 'entries', label: 'Lançamentos' },
  { value: 'statement', label: 'Extrato' },
  { value: 'registers', label: 'Cadastros' },
]

export function FinancePage() {
  const [section, setSection] = useState<Section>('summary')
  const [tab, setTab] = useState<Tab>('holders')
  const setup = useLoad(() => financeApi.setup(), [])
  const companies = useLoad(() => companiesApi.list(), [])
  const [period, setPeriod] = useState<FinancePeriod | null>(null)
  const current = period ?? (setup.data ? defaultPeriod(setup.data) : null)

  return (
    <div className="page finance-page">
      <div className="page-header">
        <h1>Controle Financeira</h1>
      </div>
      <Segmented label="Seção" options={SECTIONS} value={section} onChange={setSection} strong />
      <ErrorBanner message={setup.error ?? companies.error} onRetry={setup.error ? setup.reload : companies.reload} />
      {setup.loading && !setup.data && <Loading />}
      {setup.data && current && section !== 'registers' && (
        <FinanceMonthPanel setup={setup.data} section={section} period={current} onPeriod={setPeriod} onOpenEntries={() => setSection('entries')} onOpenStatement={() => setSection('statement')} />
      )}
      {section === 'registers' && <div className="finance-registers-tabs"><Segmented label="Cadastro" options={TABS} value={tab} onChange={setTab} /></div>}
      {section === 'registers' && setup.data && companies.data && (
        <div className="finance-section">
          {tab === 'holders' && <HoldersSection setup={setup.data} onChanged={setup.reload} />}
          {tab === 'participants' && <ParticipantsSection setup={setup.data} companies={companies.data} onChanged={setup.reload} />}
          {tab === 'units' && <UnitsSection setup={setup.data} onChanged={setup.reload} />}
          {tab === 'rules' && <RulesSection setup={setup.data} onChanged={setup.reload} />}
          {tab === 'opening' && <OpeningSection setup={setup.data} onChanged={setup.reload} />}
        </div>
      )}
    </div>
  )
}

interface SectionProps {
  setup: FinanceSetup
  onChanged: () => void
}

function useRemove() {
  const dialogs = useDialogs()
  const [error, setError] = useState<string | null>(null)
  async function remove(title: string, message: string, action: () => Promise<void>, onDone: () => void) {
    if (!(await dialogs.confirm({ title, message, confirmLabel: 'Excluir', danger: true }))) return
    setError(null)
    try {
      await action()
      onDone()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }
  return { error, remove }
}

function FormActions({ saving, onClose }: { saving: boolean; onClose: () => void }) {
  return (
    <div className="form-actions">
      <button type="button" className="button" onClick={onClose}>
        Cancelar
      </button>
      <button type="submit" className="button button-primary" disabled={saving}>
        {saving ? 'Salvando…' : 'Salvar'}
      </button>
    </div>
  )
}

/** Runs a save, keeping the API's messages for the form. */
function useSave(onSaved: () => void) {
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  async function save(action: () => Promise<unknown>) {
    setSaving(true)
    setError(null)
    setErrors({})
    try {
      await action()
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
      setErrors(fieldErrors(caught))
    } finally {
      setSaving(false)
    }
  }
  return { error, errors, saving, save }
}

// ---------- holders ----------

function HoldersSection({ setup, onChanged }: SectionProps) {
  const [editing, setEditing] = useState<FinanceHolder | 'new' | null>(null)
  const [sort, setSort] = useState<SortState<string> | null>(null)
  const { error, remove } = useRemove()
  const owner = (id: number) => setup.participants.find((p) => p.id === id)?.shortName ?? `#${id}`
  const ownerDetails = (id: number) => {
    const p = setup.participants.find((x) => x.id === id)
    return p ? companyDetails(infoOf(p)) : undefined
  }
  const finance = financeName(setup)
  const rows = sortBy(setup.holders, sort, {
    CODE: (h) => h.code,
    BANK: (h) => h.bank ?? '',
    OWNER: (h) => owner(h.ownerParticipantId),
  })

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card filters finance-toolbar">
        <button type="button" className="button button-primary" onClick={() => setEditing('new')} disabled={setup.participants.length === 0}>
          Novo portador
        </button>
      </div>
      <div className="card table-wrapper">
        <table className="nowrap-table">
          <thead>
            <tr>
              <SortableHeader label="Portador" field="CODE" sort={sort} onSort={setSort} />
              <SortableHeader label="Banco" field="BANK" sort={sort} onSort={setSort} />
              <SortableHeader label="Detentora" field="OWNER" sort={sort} onSort={setSort} />
              <th>Conta no Cigam</th>
              <th>Conta do banco na {finance}</th>
              <th>Status</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {rows.map((holder) => (
              <tr key={holder.id} className={holder.active ? undefined : 'row-inactive'}>
                <td className="closing-code">{holder.code}</td>
                <td>{holder.bank ?? dash}</td>
                <td title={ownerDetails(holder.ownerParticipantId)}>{owner(holder.ownerParticipantId)}</td>
                <td>{holder.cigamAccount ?? dash}</td>
                <td>{holder.financeBankAccount}</td>
                <td>{statusBadge(holder.active)}</td>
                <td className="row-actions">
                  <IconButton label={`Editar ${holder.code}`} onClick={() => setEditing(holder)}>
                    <EditIcon />
                  </IconButton>
                  <IconButton
                    label={`Excluir ${holder.code}`}
                    danger
                    onClick={() => remove('Excluir portador', holder.code, () => financeApi.deleteHolder(holder.id), onChanged)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="muted empty-row">
                  {setup.participants.length === 0 ? 'Cadastre antes as empresas do controle.' : 'Nenhum portador cadastrado.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing && (
        <HolderForm
          holder={editing === 'new' ? null : editing}
          setup={setup}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            onChanged()
          }}
        />
      )}
    </>
  )
}

function HolderForm({ holder, setup, onClose, onSaved }: { holder: FinanceHolder | null; setup: FinanceSetup; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<FinanceHolderInput>(() => ({
    code: holder?.code ?? '',
    bank: holder?.bank ?? '',
    ownerParticipantId: holder?.ownerParticipantId ?? setup.participants[0]?.id ?? 0,
    cigamAccount: holder?.cigamAccount ?? '',
    financeBankAccount: holder?.financeBankAccount ?? '',
    active: holder?.active ?? true,
  }))
  const { error, errors, saving, save } = useSave(onSaved)
  const finance = financeName(setup)

  function submit(event: FormEvent) {
    event.preventDefault()
    const input = { ...form, bank: form.bank?.trim() || null, cigamAccount: form.cigamAccount || null }
    save(() => (holder ? financeApi.updateHolder(holder.id, input) : financeApi.createHolder(input)))
  }

  return (
    <Modal title={holder ? `Editar portador ${holder.code}` : 'Novo portador'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <div className="form-row">
          <Field label="Portador" error={errors.code}>
            <input
              required
              maxLength={7}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
            />
          </Field>
          <Field label="Banco" error={errors.bank}>
            <input maxLength={100} value={form.bank ?? ''} onChange={(e) => setForm({ ...form, bank: e.target.value })} />
          </Field>
        </div>
        <Field label="Detentora">
          <select value={form.ownerParticipantId} onChange={(e) => setForm({ ...form, ownerParticipantId: Number(e.target.value) })}>
            {setup.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {companyOption(infoOf(p))}
              </option>
            ))}
          </select>
        </Field>
        <div className="form-row">
          <Field label="Conta no Cigam">
            <input inputMode="numeric" value={form.cigamAccount ?? ''} onChange={(e) => setForm({ ...form, cigamAccount: accountDigits(e.target.value) })} />
          </Field>
          <Field label={`Conta do banco na ${finance}`}>
            <input
              required
              inputMode="numeric"
              value={form.financeBankAccount}
              onChange={(e) => setForm({ ...form, financeBankAccount: accountDigits(e.target.value) })}
            />
          </Field>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Ativo
        </label>
        <FormActions saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

// ---------- participants ----------

function holderAccountsLabel(participant: FinanceParticipant, setup: FinanceSetup): string | null {
  const code = (id: number) => setup.holders.find((h) => h.id === id)?.code ?? `#${id}`
  return participant.holderAccounts.map((a) => `${code(a.holderId)}: ${a.financeAccount}`).join(' · ') || null
}

function ParticipantsSection({ setup, companies, onChanged }: SectionProps & { companies: Company[] }) {
  const [editing, setEditing] = useState<FinanceParticipant | 'new' | null>(null)
  const [adding, setAdding] = useState(false)
  const { error, remove } = useRemove()
  const finance = financeName(setup)
  const hasFinance = setup.participants.some((p) => p.financeCompany)

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card filters finance-toolbar">
        {!hasFinance && (
          <button type="button" className="button" onClick={() => setEditing('new')}>
            Incluir financeira
          </button>
        )}
        <button type="button" className="button button-primary" onClick={() => setAdding(true)}>
          Incluir empresas
        </button>
      </div>
      <div className="card table-wrapper">
        <table className="nowrap-table">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>Nome fantasia</th>
              <th>CNPJ</th>
              <th>Cód. Cigam</th>
              <th title="Cód. Domínio da empresa, usado como Matriz/Filial nos arquivos">Cód. Domínio (Matriz/Filial)</th>
              <th>Conta na {finance}</th>
              <th>Conta da {finance} na empresa</th>
              <th>Contas no Cigam</th>
              <th>Status</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {setup.participants.map((p) => {
              const overrides = holderAccountsLabel(p, setup)
              return (
                <tr key={p.id} className={p.active ? undefined : 'row-inactive'}>
                  <td>
                    {p.companyName}
                    {p.financeCompany && <span className="badge badge-archived finance-tag">Financeira</span>}
                  </td>
                  <td>{p.tradeName ?? dash}</td>
                  <td>{p.cnpj}</td>
                  <td>{p.cigamCode ?? dash}</td>
                  <td>{p.dominioCode ?? dash}</td>
                  <td>{p.accountInFinance ?? dash}</td>
                  <td title={overrides ? `Padrão ${p.financeAccount} · ${overrides}` : undefined}>
                    {p.financeCompany ? dash : overrides ? `${p.financeAccount} · ${overrides}` : p.financeAccount}
                  </td>
                  <td>{p.cigamAccounts.length ? p.cigamAccounts.join(', ') : dash}</td>
                  <td>{statusBadge(p.active)}</td>
                  <td className="row-actions">
                    <IconButton label={`Editar ${p.companyName}`} onClick={() => setEditing(p)}>
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      label={`Excluir ${p.companyName}`}
                      danger
                      onClick={() =>
                        remove('Excluir empresa do controle', p.companyName, () => financeApi.deleteParticipant(p.id), onChanged)
                      }
                    >
                      <DeleteIcon />
                    </IconButton>
                  </td>
                </tr>
              )
            })}
            {setup.participants.length === 0 && (
              <tr>
                <td colSpan={10} className="muted empty-row">
                  Nenhuma empresa no controle.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {adding && (
        <ParticipantsBatchForm
          setup={setup}
          companies={companies}
          onClose={() => setAdding(false)}
          onChanged={onChanged}
          onSaved={() => {
            setAdding(false)
            onChanged()
          }}
        />
      )}
      {editing && (
        <ParticipantForm
          participant={editing === 'new' ? null : editing}
          setup={setup}
          companies={companies}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            onChanged()
          }}
        />
      )}
    </>
  )
}

/** The head office of each CNPJ root (branch 0001, else the lowest branch), with how many units the root has. */
function headOffices(companies: Company[]): { company: Company; units: number }[] {
  const roots = new Map<string, Company[]>()
  for (const c of companies) roots.set(c.cnpj.slice(0, 8), [...(roots.get(c.cnpj.slice(0, 8)) ?? []), c])
  return [...roots.values()]
    .map((group) => ({ company: [...group].sort((a, b) => a.cnpj.localeCompare(b.cnpj))[0], units: group.length }))
    .sort((a, b) => (a.company.tradeName ?? a.company.name).localeCompare(b.company.tradeName ?? b.company.name, 'pt-BR'))
}

interface BatchRow {
  checked: boolean
  accountInFinance: string
  financeAccount: string
  cigam: string
  error: string | null
}

interface BatchFormProps {
  setup: FinanceSetup
  companies: Company[]
  onClose: () => void
  onChanged: () => void
  onSaved: () => void
}

/** Several head offices at once (asked on 30/12/2026): one line each, saved one after the other; a line the server
 *  refuses stays open with its message, the saved ones leave the list. */
function ParticipantsBatchForm({ setup, companies, onClose, onChanged, onSaved }: BatchFormProps) {
  const takenRoots = new Set(
    setup.participants.map((p) => companies.find((c) => c.id === p.companyId)?.cnpj.slice(0, 8)).filter(Boolean),
  )
  const [candidates, setCandidates] = useState(() => headOffices(companies.filter((c) => c.active)).filter((h) => !takenRoots.has(h.company.cnpj.slice(0, 8))))
  const [rows, setRows] = useState<Record<number, BatchRow>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const finance = financeName(setup)
  const row = (id: number): BatchRow => rows[id] ?? { checked: false, accountInFinance: '', financeAccount: '', cigam: '', error: null }
  const edit = (id: number, change: Partial<BatchRow>) =>
    setRows((current) => ({ ...current, [id]: { ...row(id), ...current[id], ...change, ...(change.checked === undefined ? { checked: true } : {}) } }))
  const chosen = candidates.filter((h) => row(h.company.id).checked)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const missing = chosen.find((h) => !row(h.company.id).accountInFinance || !row(h.company.id).financeAccount)
    if (missing) {
      setError(`Preencha as duas contas de ${missing.company.tradeName ?? missing.company.name}.`)
      return
    }
    setSaving(true)
    const saved: number[] = []
    for (const h of chosen) {
      const r = row(h.company.id)
      try {
        await financeApi.createParticipant({
          companyId: h.company.id,
          financeCompany: false,
          accountInFinance: r.accountInFinance,
          financeAccount: r.financeAccount,
          active: true,
          holderAccounts: [],
          cigamAccounts: r.cigam.split(/[,;\s]+/).map((code) => code.trim()).filter(Boolean),
        })
        saved.push(h.company.id)
      } catch (caught) {
        setRows((current) => ({ ...current, [h.company.id]: { ...r, error: errorMessage(caught) } }))
      }
    }
    setSaving(false)
    if (saved.length === chosen.length) {
      onSaved()
      return
    }
    setCandidates((current) => current.filter((h) => !saved.includes(h.company.id)))
    if (saved.length) onChanged()
    setError(saved.length ? `${saved.length} incluída(s). Corrija as linhas abaixo.` : 'Nenhuma empresa incluída. Corrija as linhas abaixo.')
  }

  return (
    <Modal title="Incluir Empresas" onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <div className="table-wrapper">
          <table className="nowrap-table finance-batch">
            <thead>
              <tr>
                <th aria-label="Incluir" />
                <th>Matriz</th>
                <th>CNPJ</th>
                <th>Cód. Domínio</th>
                <th>Conta na {finance}</th>
                <th>Conta da {finance} na empresa</th>
                <th title={`Nos lançamentos da unidade da ${finance}, a contrapartida numa destas contas leva o lançamento para esta empresa.`}>
                  Contas no Cigam
                </th>
              </tr>
            </thead>
            <tbody>
              {candidates.map(({ company, units }) => {
                const r = row(company.id)
                return [
                  <tr key={company.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Incluir ${company.name}`}
                        checked={r.checked}
                        onChange={(e) => edit(company.id, { checked: e.target.checked })}
                      />
                    </td>
                    <td title={company.name}>
                      {company.tradeName ?? company.name}
                      {units > 1 && <span className="muted"> · {units} unidades</span>}
                    </td>
                    <td>{company.formattedCnpj}</td>
                    <td>{company.dominioCode ?? dash}</td>
                    <td>
                      <input
                        inputMode="numeric"
                        aria-label={`Conta na ${finance}`}
                        value={r.accountInFinance}
                        onChange={(e) => edit(company.id, { accountInFinance: accountDigits(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        inputMode="numeric"
                        aria-label={`Conta da ${finance} na empresa`}
                        value={r.financeAccount}
                        onChange={(e) => edit(company.id, { financeAccount: accountDigits(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Contas no Cigam"
                        value={r.cigam}
                        onChange={(e) => edit(company.id, { cigam: e.target.value.replace(/[^0-9,; ]/g, '') })}
                      />
                    </td>
                  </tr>,
                  r.error && (
                    <tr key={`${company.id}-error`}>
                      <td />
                      <td colSpan={6} className="field-error">
                        {r.error}
                      </td>
                    </tr>
                  ),
                ]
              })}
              {candidates.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted empty-row">
                    Todas as matrizes ativas já estão no controle.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={saving || chosen.length === 0}>
            {saving ? 'Salvando…' : chosen.length > 1 ? `Incluir ${chosen.length} empresas` : 'Incluir'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface ParticipantFormProps {
  participant: FinanceParticipant | null
  setup: FinanceSetup
  companies: Company[]
  onClose: () => void
  onSaved: () => void
}

function ParticipantForm({ participant, setup, companies, onClose, onSaved }: ParticipantFormProps) {
  const taken = new Set(setup.participants.filter((p) => p.id !== participant?.id).map((p) => p.companyId))
  const options = companies.filter((c) => !taken.has(c.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const otherFinance = setup.participants.some((p) => p.financeCompany && p.id !== participant?.id)
  const [form, setForm] = useState<FinanceParticipantInput>(() => ({
    companyId: participant?.companyId ?? options[0]?.id ?? 0,
    financeCompany: participant?.financeCompany ?? false,
    accountInFinance: participant?.accountInFinance ?? '',
    financeAccount: participant?.financeAccount ?? '',
    active: participant?.active ?? true,
    holderAccounts: participant?.holderAccounts ?? [],
    cigamAccounts: participant?.cigamAccounts ?? [],
  }))
  const [cigamText, setCigamText] = useState((participant?.cigamAccounts ?? []).join(', '))
  const { error, saving, save } = useSave(onSaved)
  const finance = financeName(setup)
  const override = (holderId: number) => form.holderAccounts.find((a) => a.holderId === holderId)?.financeAccount ?? ''
  const setOverride = (holderId: number, value: string) =>
    setForm({
      ...form,
      holderAccounts: [
        ...form.holderAccounts.filter((a) => a.holderId !== holderId),
        ...(value ? [{ holderId, financeAccount: value }] : []),
      ],
    })

  function submit(event: FormEvent) {
    event.preventDefault()
    const input = form.financeCompany
      ? { ...form, accountInFinance: null, financeAccount: null, holderAccounts: [], cigamAccounts: [] }
      : {
          ...form,
          accountInFinance: form.accountInFinance || null,
          financeAccount: form.financeAccount || null,
          cigamAccounts: cigamText.split(/[,;\s]+/).map((code) => code.trim()).filter(Boolean),
        }
    save(() => (participant ? financeApi.updateParticipant(participant.id, input) : financeApi.createParticipant(input)))
  }

  return (
    <Modal title={participant ? `Editar ${participant.companyName}` : 'Incluir empresa'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <Field label="Empresa">
          <select value={form.companyId} onChange={(e) => setForm({ ...form, companyId: Number(e.target.value) })}>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        {!otherFinance && (
          <label className="checkbox">
            <input type="checkbox" checked={form.financeCompany} onChange={(e) => setForm({ ...form, financeCompany: e.target.checked })} />
            É a financeira (dona dos portadores)
          </label>
        )}
        {!form.financeCompany && (
          <>
            <div className="form-row">
              <Field label={`Conta na ${finance}`}>
                <input
                  required
                  inputMode="numeric"
                  value={form.accountInFinance ?? ''}
                  onChange={(e) => setForm({ ...form, accountInFinance: accountDigits(e.target.value) })}
                />
              </Field>
              <Field label={`Conta da ${finance} na empresa`}>
                <input
                  required
                  inputMode="numeric"
                  value={form.financeAccount ?? ''}
                  onChange={(e) => setForm({ ...form, financeAccount: accountDigits(e.target.value) })}
                />
              </Field>
            </div>
            <Field label={`Contas da empresa no Cigam da ${finance}`}>
              <input
                value={cigamText}
                title={`Nos lançamentos da unidade da ${finance}, a contrapartida numa destas contas leva o lançamento para esta empresa.`}
                onChange={(e) => setCigamText(e.target.value.replace(/[^0-9,; ]/g, ''))}
              />
            </Field>
            {setup.holders.length > 0 && (
              <Field label={`Conta da ${finance} na empresa, por portador (vazio = a de cima)`} group>
                <div className="finance-overrides">
                  {setup.holders.map((h) => (
                    <label key={h.id} className="finance-override">
                      <span>{h.code}</span>
                      <input inputMode="numeric" value={override(h.id)} onChange={(e) => setOverride(h.id, accountDigits(e.target.value))} />
                    </label>
                  ))}
                </div>
              </Field>
            )}
          </>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Ativa
        </label>
        <FormActions saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

// ---------- units ----------

function UnitsSection({ setup, onChanged }: SectionProps) {
  const [editing, setEditing] = useState<FinanceUnit | 'new' | null>(null)
  const [participantFilter, setParticipantFilter] = useState('')
  const { error, remove } = useRemove()
  const [defaultError, setDefaultError] = useState<string | null>(null)
  const [defaultAccount, setDefaultAccount] = useState(setup.defaultAccount ?? '')
  const name = (id: number | null) => (id === null ? null : setup.participants.find((p) => p.id === id)?.shortName ?? `#${id}`)
  const details = (id: number | null) => {
    const p = id === null ? undefined : setup.participants.find((x) => x.id === id)
    return p ? companyDetails(infoOf(p)) : undefined
  }
  const rows = setup.units.filter(
    (u) => participantFilter === '' || (participantFilter === 'none' ? u.participantId === null : u.participantId === Number(participantFilter)),
  )

  async function saveDefault() {
    if (defaultAccount === (setup.defaultAccount ?? '')) return
    setDefaultError(null)
    try {
      await financeApi.saveDefaultAccount(defaultAccount)
      onChanged()
    } catch (caught) {
      setDefaultError(errorMessage(caught))
      setDefaultAccount(setup.defaultAccount ?? '')
    }
  }

  return (
    <>
      <ErrorBanner message={error ?? defaultError} />
      <div className="card filters finance-toolbar">
        <Field label="Empresa">
          <select value={participantFilter} onChange={(e) => setParticipantFilter(e.target.value)}>
            <option value="">Todas</option>
            {setup.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {companyOption(infoOf(p))}
              </option>
            ))}
            <option value="none">Fora do controle</option>
          </select>
        </Field>
        <Field label="Conta padrão">
          <input
            className="finance-account-input"
            inputMode="numeric"
            title="Conta usada para as unidades fora do controle e para a unidade que não é da detentora do portador"
            value={defaultAccount}
            onChange={(e) => setDefaultAccount(accountDigits(e.target.value))}
            onBlur={saveDefault}
          />
        </Field>
        <button type="button" className="button button-primary finance-toolbar-end" onClick={() => setEditing('new')}>
          Nova unidade
        </button>
      </div>
      <div className="card table-wrapper">
        <table className="nowrap-table">
          <thead>
            <tr>
              <th>Unidade</th>
              <th>Nome</th>
              <th>Empresa</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {rows.map((unit) => (
              <tr key={unit.code}>
                <td className="closing-code">{unit.code}</td>
                <td>{unit.name ?? dash}</td>
                <td title={details(unit.participantId)}>
                  {name(unit.participantId) ?? (
                    <span className="muted" title={`Vai para a conta padrão ${setup.defaultAccount ?? ''}`}>
                      Fora do controle
                    </span>
                  )}
                </td>
                <td className="row-actions">
                  <IconButton label={`Editar ${unit.code}`} onClick={() => setEditing(unit)}>
                    <EditIcon />
                  </IconButton>
                  <IconButton
                    label={`Excluir ${unit.code}`}
                    danger
                    onClick={() => remove('Excluir unidade', unit.code, () => financeApi.deleteUnit(unit.code), onChanged)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="muted empty-row">
                  Nenhuma unidade.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing && (
        <UnitForm
          unit={editing === 'new' ? null : editing}
          setup={setup}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            onChanged()
          }}
        />
      )}
    </>
  )
}

function UnitForm({ unit, setup, onClose, onSaved }: { unit: FinanceUnit | null; setup: FinanceSetup; onClose: () => void; onSaved: () => void }) {
  const [code, setCode] = useState(unit?.code ?? '')
  const [name, setName] = useState(unit?.name ?? '')
  const [participantId, setParticipantId] = useState<number | null>(unit?.participantId ?? setup.participants[0]?.id ?? null)
  const { error, saving, save } = useSave(onSaved)

  function submit(event: FormEvent) {
    event.preventDefault()
    const padded = code.padStart(3, '0')
    if (!unit && setup.units.some((u) => u.code === padded)) {
      save(() => Promise.reject(new Error(`A unidade ${padded} já está cadastrada.`)))
      return
    }
    save(() => financeApi.saveUnit(padded, name.trim() || null, participantId))
  }

  return (
    <Modal title={unit ? `Editar unidade ${unit.code}` : 'Nova unidade'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <div className="form-row">
          <Field label="Unidade">
            <input
              required
              disabled={!!unit}
              inputMode="numeric"
              placeholder="001"
              value={code}
              onChange={(e) => setCode(onlyDigits(e.target.value).slice(0, 3))}
              onBlur={() => code && setCode(code.padStart(3, '0'))}
            />
          </Field>
          <Field label="Nome">
            <input maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <Field label="Empresa">
          <select value={participantId ?? ''} onChange={(e) => setParticipantId(e.target.value ? Number(e.target.value) : null)}>
            {setup.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {companyOption(infoOf(p))}
              </option>
            ))}
            <option value="">Fora do controle (conta padrão)</option>
          </select>
        </Field>
        <FormActions saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

// ---------- statement rules ----------

function RulesSection({ setup, onChanged }: SectionProps) {
  const [editing, setEditing] = useState<StatementRule | 'new' | null>(null)
  const { error, remove } = useRemove()
  const finance = financeName(setup)

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card filters finance-toolbar">
        <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
          Nova regra
        </button>
      </div>
      <div className="card table-wrapper">
        <table className="nowrap-table">
          <thead>
            <tr>
              <th>O histórico do extrato contém</th>
              <th>Conta na {finance}</th>
              <th>Status</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {setup.rules.map((rule) => (
              <tr key={rule.id} className={rule.active ? undefined : 'row-inactive'}>
                <td>{rule.matchText}</td>
                <td>{rule.financeAccount}</td>
                <td>{statusBadge(rule.active, ['Ativa', 'Inativa'])}</td>
                <td className="row-actions">
                  <IconButton label={`Editar ${rule.matchText}`} onClick={() => setEditing(rule)}>
                    <EditIcon />
                  </IconButton>
                  <IconButton
                    label={`Excluir ${rule.matchText}`}
                    danger
                    onClick={() => remove('Excluir regra', rule.matchText, () => financeApi.deleteRule(rule.id), onChanged)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </td>
              </tr>
            ))}
            {setup.rules.length === 0 && (
              <tr>
                <td colSpan={4} className="muted empty-row">
                  Nenhuma regra cadastrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing && (
        <RuleForm
          rule={editing === 'new' ? null : editing}
          finance={finance}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            onChanged()
          }}
        />
      )}
    </>
  )
}

function RuleForm({ rule, finance, onClose, onSaved }: { rule: StatementRule | null; finance: string; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(rule?.matchText ?? '')
  const [account, setAccount] = useState(rule?.financeAccount ?? '')
  const [active, setActive] = useState(rule?.active ?? true)
  const { error, saving, save } = useSave(onSaved)

  function submit(event: FormEvent) {
    event.preventDefault()
    save(() => (rule ? financeApi.updateRule(rule.id, text, account, active) : financeApi.createRule(text, account, active)))
  }

  return (
    <Modal title={rule ? 'Editar regra' : 'Nova regra'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <Field label="O histórico do extrato contém">
          <input required maxLength={100} value={text} onChange={(e) => setText(e.target.value.toUpperCase())} />
        </Field>
        <Field label={`Conta na ${finance}`}>
          <input required inputMode="numeric" value={account} onChange={(e) => setAccount(accountDigits(e.target.value))} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Ativa
        </label>
        <FormActions saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

// ---------- opening balances ----------

/** The last day of the month before the first competence: "30/09/2026" for 2026-10. */
function openingDate(firstCompetence: string): string {
  const [year, month] = firstCompetence.split('-').map(Number)
  const last = new Date(Date.UTC(year, month - 1, 0))
  return `${String(last.getUTCDate()).padStart(2, '0')}/${String(last.getUTCMonth() + 1).padStart(2, '0')}/${last.getUTCFullYear()}`
}

function OpeningSection({ setup, onChanged }: SectionProps) {
  const [error, setError] = useState<string | null>(null)
  const [values, setValues] = useState(() => new Map(setup.openingBalances.map((b) => [`${b.holderId}:${b.participantId}`, b.amount])))
  const holders = setup.holders.filter((h) => h.active)
  const participants = setup.participants.filter((p) => p.active)
  const value = (holderId: number, participantId: number) => values.get(`${holderId}:${participantId}`) ?? 0
  const total = (holderId: number) => participants.reduce((sum, p) => sum + Math.round(value(holderId, p.id) * 100), 0) / 100

  async function commit(holderId: number, participantId: number, amount: number | null) {
    const key = `${holderId}:${participantId}`
    const previous = values.get(key) ?? 0
    setValues(new Map(values).set(key, amount ?? 0))
    setError(null)
    try {
      await financeApi.saveOpeningBalance(holderId, participantId, amount ?? 0)
    } catch (caught) {
      setError(errorMessage(caught))
      setValues((current) => new Map(current).set(key, previous))
      onChanged()
    }
  }

  if (holders.length === 0 || participants.length === 0) {
    return <div className="card muted empty-row">Cadastre os portadores e as empresas do controle.</div>
  }

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card table-wrapper">
        <table className="nowrap-table finance-opening">
          <thead>
            <tr>
              <th>Saldo em {openingDate(setup.firstCompetence)}</th>
              {participants.map((p) => (
                <th key={p.id} className="numeric" title={companyDetails(infoOf(p))}>
                  {p.shortName}
                  <span className="column-sub">{p.cnpj}</span>
                </th>
              ))}
              <th className="numeric">Total</th>
            </tr>
          </thead>
          <tbody>
            {holders.map((h) => (
              <tr key={h.id}>
                <td className="closing-code" title={h.bank ?? undefined}>
                  {h.code}
                </td>
                {participants.map((p) => (
                  <td key={p.id} className="numeric">
                    <SignedMoneyInput
                      aria-label={`${h.code} · ${p.shortName}`}
                      value={value(h.id, p.id)}
                      onCommit={(amount) => commit(h.id, p.id, amount)}
                    />
                  </td>
                ))}
                <td className="numeric">
                  <strong>{formatMoney(total(h.id))}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
