import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage } from '../api/client'
import { companiesApi, registersApi } from '../api/endpoints'
import type {
  ChartAccount,
  ChartAccountInput,
  Company,
  RegistryColumn,
  RegistryImportReport,
  RegistrySummary,
  Supplier,
  SupplierInput,
} from '../api/types'
import { useDialogs } from '../components/dialogContext'
import { ArrowDownIcon, ArrowUpIcon, DeleteIcon, EditIcon, IconButton } from '../components/icons'
import { ErrorBanner, Field, Loading, Modal, Segmented } from '../components/ui'
import { onlyDigits } from '../lib/text'
import { useLoad } from '../lib/useLoad'
import { saveFile } from '../lib/download'
import { companyDetails, companyOption, infoOf, infoOfCompany } from '../lib/companyInfo'

// Depara and suppliers as registers (Controle Financeira phase 2, 28/12/2026; administrator only): the CIGAM → Domínio
// codes of each company, loaded once from the spreadsheets saved as CSV and kept here from then on.

type Tab = 'accounts' | 'suppliers' | 'columns'

const TABS: { value: Tab; label: string }[] = [
  { value: 'accounts', label: 'Depara' },
  { value: 'suppliers', label: 'Fornecedores' },
  { value: 'columns', label: 'Empresas' },
]

const PAGE_SIZE = 50
const dash = <span className="muted">—</span>

/** Waits for a pause in typing before using a text filter. */
function useDebounced<T>(value: T, delay = 400): T {
  const [current, setCurrent] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return current
}

/** Excel saves CSV as UTF-8 or as Windows-1252, depending on the option chosen. */
async function readCsv(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  return utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : utf8
}

function headerOf(csv: string): string[] {
  const first = csv.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  const delimiter = [';', '\t', ','].reduce((best, d) => (first.split(d).length > first.split(best).length ? d : best), ';')
  return first.split(delimiter).map((name) => name.trim().replace(/^"|"$/g, ''))
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()

function Pager({ page, totalPages, totalItems, shown, onPage }: { page: number; totalPages: number; totalItems: number; shown: number; onPage: (page: number) => void }) {
  return (
    <div className="pagination">
      <span className="muted">{totalItems === 0 ? 'Nenhum registro' : `Mostrando ${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + shown} de ${totalItems.toLocaleString('pt-BR')}`}</span>
      <button type="button" className="button button-small" disabled={page === 0} onClick={() => onPage(page - 1)}>
        Anterior
      </button>
      <span>
        Página {totalPages === 0 ? 0 : page + 1} de {totalPages}
      </span>
      <button type="button" className="button button-small" disabled={page + 1 >= totalPages} onClick={() => onPage(page + 1)}>
        Próxima
      </button>
    </div>
  )
}

export function RegistersPage() {
  const [tab, setTab] = useState<Tab>('accounts')
  const summary = useLoad(() => registersApi.summary(), [])
  const companies = useLoad(() => companiesApi.list(), [])

  return (
    <div className="page registers-page">
      <div className="page-header">
        <h1>Depara e Fornecedores</h1>
      </div>
      <Segmented label="Seção" options={TABS} value={tab} onChange={setTab} strong />
      <ErrorBanner message={summary.error ?? companies.error} onRetry={summary.error ? summary.reload : companies.reload} />
      {!summary.data && summary.loading && <Loading />}
      {summary.data && companies.data && (
        <div className="finance-section">
          {tab === 'accounts' && <AccountsSection summary={summary.data} onChanged={summary.reload} />}
          {tab === 'suppliers' && <SuppliersSection summary={summary.data} onChanged={summary.reload} />}
          {tab === 'columns' && <ColumnsSection summary={summary.data} companies={companies.data} onChanged={summary.reload} />}
        </div>
      )}
    </div>
  )
}

interface SectionProps {
  summary: RegistrySummary
  onChanged: () => void
}

/** One Domínio code per company, saved when leaving the field; it goes back if the server refuses. */
function CodeCell({ value, title, onSave }: { value: string; title?: string; onSave: (value: string) => Promise<void> }) {
  const [text, setText] = useState(value)
  const [last, setLast] = useState(value)
  const [invalid, setInvalid] = useState(false)
  if (value !== last) {
    setLast(value)
    setText(value)
  }
  return (
    <input
      className={['registry-code', invalid ? 'input-invalid' : ''].filter(Boolean).join(' ')}
      inputMode="numeric"
      title={title}
      value={text}
      onChange={(e) => setText(onlyDigits(e.target.value).slice(0, 10))}
      onBlur={async () => {
        if (text === value) return
        try {
          setInvalid(false)
          await onSave(text)
        } catch {
          setInvalid(true)
          setText(value)
        }
      }}
    />
  )
}

// ---------- Depara ----------

function AccountsSection({ summary, onChanged }: SectionProps) {
  const [text, setText] = useState('')
  const [pendingFor, setPendingFor] = useState<number | null>(null)
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<ChartAccount | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogs = useDialogs()
  const search = useDebounced(text)
  const accounts = useLoad(() => registersApi.chartAccounts({ text: search, pendingFor, page, size: PAGE_SIZE }), [search, pendingFor, page])
  const columns = summary.columns

  async function saveMapping(account: ChartAccount, companyId: number, value: string) {
    setError(null)
    try {
      await registersApi.saveMapping(account.id, companyId, value)
      onChanged()
    } catch (caught) {
      setError(errorMessage(caught))
      throw caught
    }
  }

  async function remove(account: ChartAccount) {
    if (!(await dialogs.confirm({ title: 'Excluir conta', message: `${account.sourceCode} ${account.description ?? ''}`, confirmLabel: 'Excluir', danger: true }))) return
    try {
      await registersApi.deleteChartAccount(account.id)
      accounts.reload()
      onChanged()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card filters finance-toolbar">
        <Field label="Conta">
          <input value={text} placeholder="Código, classificação ou descrição" onChange={(e) => { setText(e.target.value); setPage(0) }} />
        </Field>
        <Field label="Sem código em">
          <select value={pendingFor ?? ''} onChange={(e) => { setPendingFor(e.target.value ? Number(e.target.value) : null); setPage(0) }}>
            <option value="">—</option>
            {columns.map((c) => (
              <option key={c.companyId} value={c.companyId}>
                {companyOption(infoOf(c))} ({(summary.pendingByCompany[c.companyId] ?? 0).toLocaleString('pt-BR')})
              </option>
            ))}
          </select>
        </Field>
        <div className="finance-toolbar-end registry-actions">
          <button type="button" className="button" onClick={async () => { const file = await registersApi.exportChartAccounts(); saveFile(file.fileName, file.content) }}>
            Exportar CSV
          </button>
          <button type="button" className="button" onClick={() => setImporting(true)}>
            Carregar CSV
          </button>
          <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
            Nova conta
          </button>
        </div>
      </div>
      <ErrorBanner message={accounts.error} onRetry={accounts.reload} />
      {accounts.data && (
        <div className="card">
          <div className="table-wrapper">
            <table className="nowrap-table registry-table">
              <thead>
                <tr>
                  <th>Código Cigam</th>
                  <th>Conta contábil</th>
                  <th>Descrição</th>
                  {columns.map((c) => (
                    <th key={c.companyId} title={companyDetails(infoOf(c))}>
                      {c.columnLabel}
                      <span className="column-sub">{c.cnpj}</span>
                    </th>
                  ))}
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {accounts.data.items.map((account) => (
                  <tr key={account.id}>
                    <td className="closing-code">{account.sourceCode}</td>
                    <td>{account.ledgerAccount ?? dash}</td>
                    <td className="registry-description" title={account.description ?? undefined}>
                      {account.description ?? dash}
                    </td>
                    {columns.map((c) => {
                      const mapping = account.mappings.find((m) => m.companyId === c.companyId)
                      const value = mapping?.ignored ? '0' : (mapping?.domainCode ?? '')
                      return (
                        <td key={c.companyId}>
                          <CodeCell value={value} title={mapping?.ignored ? 'Desconsiderar' : undefined} onSave={(v) => saveMapping(account, c.companyId, v)} />
                        </td>
                      )
                    })}
                    <td className="row-actions">
                      <IconButton label={`Editar ${account.sourceCode}`} onClick={() => setEditing(account)}>
                        <EditIcon />
                      </IconButton>
                      <IconButton label={`Excluir ${account.sourceCode}`} danger onClick={() => remove(account)}>
                        <DeleteIcon />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                {accounts.data.items.length === 0 && (
                  <tr>
                    <td colSpan={columns.length + 4} className="muted empty-row">
                      Nenhuma conta encontrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} totalPages={accounts.data.totalPages} totalItems={accounts.data.totalItems} shown={accounts.data.items.length} onPage={setPage} />
        </div>
      )}
      {editing && (
        <AccountForm
          account={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            accounts.reload()
            onChanged()
          }}
        />
      )}
      {importing && (
        <ImportModal
          title="Carregar o Depara"
          columns={columns}
          fixed={['Código', 'Conta Contábil', 'Descrição', 'Grau', 'Tipo', 'Resultado']}
          send={registersApi.importChartAccounts}
          onClose={() => setImporting(false)}
          onDone={() => {
            accounts.reload()
            onChanged()
          }}
        />
      )}
    </>
  )
}

function AccountForm({ account, onClose, onSaved }: { account: ChartAccount | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<ChartAccountInput>({
    sourceCode: account?.sourceCode ?? '',
    ledgerAccount: account?.ledgerAccount ?? '',
    description: account?.description ?? '',
    level: account?.level ?? null,
    accountType: account?.accountType ?? '',
    resultType: account?.resultType ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      if (account) await registersApi.updateChartAccount(account.id, form)
      else await registersApi.createChartAccount(form)
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={account ? `Editar conta ${account.sourceCode}` : 'Nova conta'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <div className="form-row">
          <Field label="Código Cigam">
            <input required inputMode="numeric" value={form.sourceCode} onChange={(e) => setForm({ ...form, sourceCode: onlyDigits(e.target.value).slice(0, 20) })} />
          </Field>
          <Field label="Conta contábil">
            <input maxLength={40} value={form.ledgerAccount ?? ''} onChange={(e) => setForm({ ...form, ledgerAccount: e.target.value })} />
          </Field>
        </div>
        <Field label="Descrição">
          <input maxLength={200} value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <div className="form-row">
          <Field label="Grau">
            <input inputMode="numeric" value={form.level ?? ''} onChange={(e) => setForm({ ...form, level: e.target.value ? Number(onlyDigits(e.target.value).slice(0, 2)) : null })} />
          </Field>
          <Field label="Tipo">
            <input maxLength={40} value={form.accountType ?? ''} onChange={(e) => setForm({ ...form, accountType: e.target.value })} />
          </Field>
          <Field label="Resultado">
            <input maxLength={40} value={form.resultType ?? ''} onChange={(e) => setForm({ ...form, resultType: e.target.value })} />
          </Field>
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

// ---------- suppliers ----------

function SuppliersSection({ summary, onChanged }: SectionProps) {
  const [name, setName] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [code, setCode] = useState('')
  const [withoutAccountFor, setWithoutAccountFor] = useState<number | null>(null)
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogs = useDialogs()
  const filters = useDebounced({ name, cnpj, code })
  const suppliers = useLoad(
    () => registersApi.suppliers({ text: filters.name, cnpj: filters.cnpj, companyCode: filters.code, withoutAccountFor, page, size: PAGE_SIZE }),
    [filters.name, filters.cnpj, filters.code, withoutAccountFor, page],
  )
  const columns = summary.columns
  const reset = () => setPage(0)

  async function saveAccount(supplier: Supplier, companyId: number, value: string) {
    setError(null)
    try {
      await registersApi.saveSupplierAccount(supplier.id, companyId, value)
    } catch (caught) {
      setError(errorMessage(caught))
      throw caught
    }
  }

  async function remove(supplier: Supplier) {
    if (!(await dialogs.confirm({ title: 'Excluir fornecedor', message: `${supplier.companyCode} ${supplier.name}`, confirmLabel: 'Excluir', danger: true }))) return
    try {
      await registersApi.deleteSupplier(supplier.id)
      suppliers.reload()
      onChanged()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card filters finance-toolbar">
        <Field label="Nome">
          <input value={name} onChange={(e) => { setName(e.target.value); reset() }} />
        </Field>
        <Field label="CNPJ/CPF">
          <input className="registry-filter-small" value={cnpj} onChange={(e) => { setCnpj(e.target.value); reset() }} />
        </Field>
        <Field label="Cód. empresa">
          <input className="registry-filter-code" inputMode="numeric" value={code} onChange={(e) => { setCode(onlyDigits(e.target.value)); reset() }} />
        </Field>
        <Field label="Sem conta em">
          <select value={withoutAccountFor ?? ''} onChange={(e) => { setWithoutAccountFor(e.target.value ? Number(e.target.value) : null); reset() }}>
            <option value="">—</option>
            {columns.map((c) => (
              <option key={c.companyId} value={c.companyId}>
                {companyOption(infoOf(c))}
              </option>
            ))}
          </select>
        </Field>
        <div className="finance-toolbar-end registry-actions">
          <button type="button" className="button" onClick={async () => { const file = await registersApi.exportSuppliers(); saveFile(file.fileName, file.content) }}>
            Exportar CSV
          </button>
          <button type="button" className="button" onClick={() => setImporting(true)}>
            Carregar CSV
          </button>
          <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
            Novo fornecedor
          </button>
        </div>
      </div>
      <ErrorBanner message={suppliers.error} onRetry={suppliers.reload} />
      {suppliers.data && (
        <div className="card">
          <div className="table-wrapper">
            <table className="nowrap-table registry-table">
              <thead>
                <tr>
                  <th>Cód. empresa</th>
                  <th>Nome</th>
                  <th>CNPJ/CPF</th>
                  {columns.map((c) => (
                    <th key={c.companyId} title={companyDetails(infoOf(c))}>
                      {c.shortName}
                      <span className="column-sub">{c.cnpj}</span>
                    </th>
                  ))}
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {suppliers.data.items.map((supplier) => (
                  <tr key={supplier.id}>
                    <td className="closing-code">{supplier.companyCode}</td>
                    <td className="registry-description" title={supplier.name}>
                      {supplier.name}
                    </td>
                    <td>{supplier.cnpj ?? dash}</td>
                    {columns.map((c) => (
                      <td key={c.companyId}>
                        <CodeCell
                          value={supplier.accounts.find((a) => a.companyId === c.companyId)?.domainAccount ?? ''}
                          onSave={(v) => saveAccount(supplier, c.companyId, v)}
                        />
                      </td>
                    ))}
                    <td className="row-actions">
                      <IconButton label={`Editar ${supplier.name}`} onClick={() => setEditing(supplier)}>
                        <EditIcon />
                      </IconButton>
                      <IconButton label={`Excluir ${supplier.name}`} danger onClick={() => remove(supplier)}>
                        <DeleteIcon />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                {suppliers.data.items.length === 0 && (
                  <tr>
                    <td colSpan={columns.length + 4} className="muted empty-row">
                      Nenhum fornecedor encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} totalPages={suppliers.data.totalPages} totalItems={suppliers.data.totalItems} shown={suppliers.data.items.length} onPage={setPage} />
        </div>
      )}
      {editing && (
        <SupplierForm
          supplier={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            suppliers.reload()
            onChanged()
          }}
        />
      )}
      {importing && (
        <ImportModal
          title="Carregar os fornecedores"
          columns={columns}
          fixed={['Código da Empresa', 'Nome', 'CNPJ']}
          send={registersApi.importSuppliers}
          onClose={() => setImporting(false)}
          onDone={() => {
            suppliers.reload()
            onChanged()
          }}
        />
      )}
    </>
  )
}

function SupplierForm({ supplier, onClose, onSaved }: { supplier: Supplier | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<SupplierInput>({ companyCode: supplier?.companyCode ?? '', name: supplier?.name ?? '', cnpj: supplier?.cnpj ?? '' })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const input = { ...form, cnpj: form.cnpj || null }
      if (supplier) await registersApi.updateSupplier(supplier.id, input)
      else await registersApi.createSupplier(input)
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={supplier ? 'Editar fornecedor' : 'Novo fornecedor'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBanner message={error} />
        <div className="form-row">
          <Field label="Código da empresa">
            <input required inputMode="numeric" value={form.companyCode} onChange={(e) => setForm({ ...form, companyCode: onlyDigits(e.target.value).slice(0, 20) })} />
          </Field>
          <Field label="CNPJ/CPF">
            <input maxLength={18} value={form.cnpj ?? ''} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} />
          </Field>
        </div>
        <Field label="Nome">
          <input required maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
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

// ---------- CSV load ----------

interface ImportModalProps {
  title: string
  columns: RegistryColumn[]
  /** The file's own columns; every other one may be a company column. */
  fixed: string[]
  send: (csv: string, columns: Record<string, number>) => Promise<RegistryImportReport>
  onClose: () => void
  onDone: () => void
}

function ImportModal({ title, columns, fixed, send, onClose, onDone }: ImportModalProps) {
  const [csv, setCsv] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [report, setReport] = useState<RegistryImportReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const fixedKeys = new Set(fixed.map(plain))
  const extra = csv ? headerOf(csv).filter((name) => name && !fixedKeys.has(plain(name))) : []
  const nameOf = (id: number | null) => columns.find((c) => c.companyId === id)?.shortName ?? '—'
  // Companies without a column yet can be chosen too: they get one when the file is loaded (28/12/2026, the button was
  // disabled while no company had a column).
  const companies = useLoad(() => companiesApi.list(), [])
  const others = (companies.data ?? [])
    .filter((c) => !columns.some((col) => col.companyId === c.id))
    .map((c) => ({ companyId: c.id, companyName: c.name, shortName: c.tradeName || c.name, info: infoOfCompany(c) }))
    .sort((a, b) => a.shortName.localeCompare(b.shortName, 'pt-BR'))
  const options = [...columns, ...others]

  async function choose(file: File | undefined) {
    if (!file) return
    setReport(null)
    setError(null)
    const text = await readCsv(file)
    setCsv(text)
    setFileName(file.name)
    // A column whose title has a company's name or short name starts mapped to it (the Depara export uses the name
    // since 30/12/2026); the full name is tried first, so a short name inside another company's name does not win.
    const guess: Record<string, string> = {}
    const fits = (title: string, label: string) =>
      plain(title).includes(plain(label)) || plain(label).includes(plain(title.replace(/^conta contabil\s*/i, '')))
    headerOf(text).forEach((name) => {
      const match = options.find((c) => fits(name, c.companyName)) ?? options.find((c) => fits(name, c.shortName))
      if (match && !fixedKeys.has(plain(name))) guess[name] = String(match.companyId)
    })
    setChoices(guess)
  }

  async function submit() {
    if (!csv) return
    setSending(true)
    setError(null)
    try {
      const mapped = Object.fromEntries(Object.entries(choices).filter(([, id]) => id).map(([name, id]) => [name, Number(id)]))
      const added = [...new Set(Object.values(mapped))].filter((id) => !columns.some((c) => c.companyId === id))
      if (added.length > 0) await registersApi.saveColumns([...columns.map((c) => c.companyId), ...added])
      setReport(await send(csv, mapped))
      onDone()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="form">
        <ErrorBanner message={error} />
        {!report && (
          <>
            <Field label="Arquivo CSV">
              <input type="file" accept=".csv,text/csv" onChange={(e) => choose(e.target.files?.[0])} />
            </Field>
            {extra.length > 0 && (
              <table className="nowrap-table registry-map">
                <thead>
                  <tr>
                    <th>Coluna do arquivo</th>
                    <th>Empresa</th>
                  </tr>
                </thead>
                <tbody>
                  {extra.map((name) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td>
                        <select value={choices[name] ?? ''} onChange={(e) => setChoices({ ...choices, [name]: e.target.value })}>
                          <option value="">Não carregar</option>
                          {columns.map((c) => (
                            <option key={c.companyId} value={c.companyId}>
                              {companyOption(infoOf(c))}
                            </option>
                          ))}
                          {others.length > 0 && (
                            <optgroup label="Sem coluna (será incluída)">
                              {others.map((c) => (
                                <option key={c.companyId} value={c.companyId}>
                                  {companyOption(c.info)}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="form-actions">
              <button type="button" className="button" onClick={onClose}>
                Cancelar
              </button>
              <button type="button" className="button button-primary" disabled={!csv || sending} onClick={submit}>
                {sending ? 'Carregando…' : 'Carregar'}
              </button>
            </div>
          </>
        )}
        {report && (
          <>
            <ImportOutcome report={report} />
            <p className="muted" title={fileName}>
              {fileName}
            </p>
            <div className="registry-tiles">
              {([['Linhas', report.lines], ['Novos', report.created], ['Completados', report.filled], ['Sem mudança', report.unchanged]] as const).map(([label, value]) => (
                <div key={label} className="registry-tile">
                  <span className="muted">{label}</span>
                  <strong>{value.toLocaleString('pt-BR')}</strong>
                </div>
              ))}
            </div>
            {report.totalConflicts > 0 && (
              <>
                <h3>
                  Diferentes do cadastro <span className="badge badge-overdue">{report.totalConflicts.toLocaleString('pt-BR')}</span>
                </h3>
                <div className="table-wrapper registry-report">
                  <table className="nowrap-table">
                    <thead>
                      <tr>
                        <th>Linha</th>
                        <th>Registro</th>
                        <th>Empresa</th>
                        <th>No cadastro</th>
                        <th>No arquivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.conflicts.map((c) => (
                        <tr key={`${c.line}-${c.companyId}`}>
                          <td>{c.line}</td>
                          <td className="registry-description" title={c.key}>{c.key}</td>
                          <td>{nameOf(c.companyId)}</td>
                          <td>{c.current}</td>
                          <td>{c.inFile}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {report.totalSkipped > 0 && (
              <>
                <h3>
                  Linhas ignoradas <span className="badge badge-pending">{report.totalSkipped.toLocaleString('pt-BR')}</span>
                </h3>
                <ul className="registry-skipped">
                  {report.skipped.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            )}
            <div className="form-actions">
              <button type="button" className="button button-primary" onClick={onClose}>
                Fechar
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`

/** One line on top of the result saying how the load ended, so a long report still reads as done at a glance. */
function ImportOutcome({ report }: { report: RegistryImportReport }) {
  const changes =
    report.created + report.filled === 0
      ? 'nenhuma mudança no cadastro'
      : [report.created > 0 && count(report.created, 'novo', 'novos'), report.filled > 0 && count(report.filled, 'completado', 'completados')]
          .filter(Boolean)
          .join(' e ')
  const notes = [
    report.totalConflicts > 0 && count(report.totalConflicts, 'diferente do cadastro', 'diferentes do cadastro'),
    report.totalSkipped > 0 && count(report.totalSkipped, 'linha ignorada', 'linhas ignoradas'),
  ].filter(Boolean)
  return notes.length === 0 ? (
    <div className="banner banner-success" role="status">
      Carga concluída: {changes}.
    </div>
  ) : (
    <div className="banner banner-warning" role="status">
      Carga concluída: {changes}. Confira abaixo: {notes.join(' e ')}.
    </div>
  )
}

// ---------- columns ----------

function ColumnsSection({ summary, companies, onChanged }: SectionProps & { companies: Company[] }) {
  const [ids, setIds] = useState(summary.columns.map((c) => c.companyId))
  const [adding, setAdding] = useState('')
  const [error, setError] = useState<string | null>(null)
  const name = (id: number) => {
    const company = companies.find((c) => c.id === id)
    return company ? (company.tradeName || company.name) : `#${id}`
  }
  const options = companies.filter((c) => !ids.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const dialogs = useDialogs()

  async function removeColumn(id: number) {
    const ok = await dialogs.confirm({
      title: 'Tirar Empresa do Depara',
      message: `${companies.find((c) => c.id === id)?.name ?? name(id)}. Os códigos já informados ficam guardados e voltam se a empresa for incluída de novo.`,
      confirmLabel: 'Tirar',
      danger: true,
    })
    if (ok) save(ids.filter((other) => other !== id))
  }

  async function save(next: number[]) {
    const previous = ids
    setIds(next)
    setError(null)
    try {
      await registersApi.saveColumns(next)
      onChanged()
    } catch (caught) {
      setError(errorMessage(caught))
      setIds(previous)
    }
  }

  const move = (index: number, by: number) => {
    const next = [...ids]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    save(next)
  }

  return (
    <>
      <ErrorBanner message={error} />
      <div className="card filters finance-toolbar">
        <Field label="Empresa">
          <select value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">—</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <button type="button" className="button button-primary" disabled={!adding} onClick={() => { save([...ids, Number(adding)]); setAdding('') }}>
          Incluir coluna
        </button>
      </div>
      <div className="card table-wrapper">
        <table className="nowrap-table">
          <thead>
            <tr>
              <th>Coluna</th>
              <th>Nome na Coluna</th>
              <th>Empresa</th>
              <th>Nome fantasia</th>
              <th>CNPJ</th>
              <th>Cód. Cigam</th>
              <th>Cód. Domínio</th>
              <th className="numeric">Contas sem código</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {ids.map((id, index) => (
              <tr key={id}>
                <td>{index + 1}</td>
                <td>
                  <ColumnLabelInput column={summary.columns.find((c) => c.companyId === id)} companyId={id} onSaved={onChanged} onError={setError} />
                </td>
                <CompanyColumns company={companies.find((c) => c.id === id)} id={id} />
                <td className="numeric">{(summary.pendingByCompany[id] ?? 0).toLocaleString('pt-BR')}</td>
                <td className="row-actions">
                  <IconButton label="Subir" disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUpIcon />
                  </IconButton>
                  <IconButton label="Descer" disabled={index === ids.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDownIcon />
                  </IconButton>
                  <IconButton label={`Tirar ${name(id)}`} danger onClick={() => removeColumn(id)}>
                    <DeleteIcon />
                  </IconButton>
                </td>
              </tr>
            ))}
            {ids.length === 0 && (
              <tr>
                <td colSpan={9} className="muted empty-row">
                  Nenhuma empresa com coluna.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** The short name in the title of the company's Depara column; empty = the first word of the name (30/12/2026). */
function ColumnLabelInput({ column, companyId, onSaved, onError }: {
  column: RegistryColumn | undefined
  companyId: number
  onSaved: () => void
  onError: (message: string | null) => void
}) {
  const saved = column?.label ?? ''
  const [text, setText] = useState(saved)
  const [last, setLast] = useState(saved)
  if (saved !== last) {
    setLast(saved)
    setText(saved)
  }
  if (!column) return <span className="muted">—</span>
  const firstWord = column.companyName.trim().split(/\s+/)[0]
  async function commit() {
    const value = text.trim()
    if (value === saved) return
    onError(null)
    try {
      await registersApi.saveColumnLabel(companyId, value)
      onSaved()
    } catch (caught) {
      onError(errorMessage(caught))
      setText(saved)
    }
  }
  return (
    <input
      className="column-label-input"
      value={text}
      maxLength={40}
      placeholder={firstWord}
      aria-label="Nome na coluna"
      title="Vazio: a primeira palavra do nome da empresa"
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

/** The register's data of a company with a column: name, trade name, CNPJ and the Cigam and Domínio codes. */
function CompanyColumns({ company, id }: { company: Company | undefined; id: number }) {
  if (!company) return <td colSpan={5}>#{id}</td>
  return (
    <>
      <td>{company.name}</td>
      <td>{company.tradeName || dash}</td>
      <td>{company.formattedCnpj}</td>
      <td>{company.cigamCode ?? dash}</td>
      <td>{company.dominioCode ?? dash}</td>
    </>
  )
}
