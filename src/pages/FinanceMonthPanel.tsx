import { useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { errorMessage } from "../api/client";
import { financeApi } from "../api/endpoints";
import type {
  FinanceCigamReport,
  FinanceEntry,
  FinanceHolder,
  FinanceOfxReport,
  FinanceParticipant,
  FinanceSetup,
  FinanceEntryPartInput,
} from "../api/types";
import { useDialogs } from "../components/dialogContext";
import { DeleteIcon, EditIcon, ExcludeIcon, IconButton, SplitIcon } from "../components/icons";
import { CurrencyInput } from "../components/CurrencyInput";
import { MonthInput } from "../components/MonthInput";
import {
  ErrorBanner,
  Field,
  Loading,
  Modal,
  Segmented,
} from "../components/ui";
import { formatDateTime } from "../lib/format";
import type { FinancePeriod } from "../lib/financePeriod";
import { onlyDigits } from "../lib/text";
import { useLoad } from "../lib/useLoad";
import { AdvancedToggle, FilterRow } from "./ClosingPage";
import { companyDetails, companyOption, infoOf } from "../lib/companyInfo";
import { StatementSection } from "./FinanceStatementSection";

// Controle Financeira, phase 3 (28/12/2026): the month of a holder. The OFX and the CIGAM export are imported here,
// each entry gets its company (unit, or the counterpart in the finance company's unit) and the summary shows the
// balance of each company. The rules live in the guia-service (CLAUDE.md, section 12).

const money = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const moneyOrDash = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : money(value);
const isZero = (value: number) => Math.abs(value) < 0.005;

/** The last day of the month (`2026-10` → `31/10`) and of the month before it (`30/09`). */
function monthEnd(competence: string, before = false): string {
  const [year, month] = competence.split("-").map(Number);
  const date = before
    ? new Date(Date.UTC(year, month - 1, 0))
    : new Date(Date.UTC(year, month, 0));
  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const competenceLabel = (competence: string) =>
  `${competence.slice(5, 7)}/${competence.slice(0, 4)}`;
const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function holderLabel(holder: FinanceHolder, setup: FinanceSetup): string {
  const owner = setup.participants.find(
    (p) => p.id === holder.ownerParticipantId,
  )?.shortName;
  return (
    [holder.code, holder.bank].filter(Boolean).join(" · ") +
    (owner ? ` (${owner})` : "")
  );
}

async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD")
    ? new TextDecoder("windows-1252").decode(bytes)
    : utf8;
}

async function readBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

interface PanelProps {
  setup: FinanceSetup;
  section: "summary" | "entries" | "statement";
  period: FinancePeriod;
  onPeriod: (period: FinancePeriod) => void;
  onOpenEntries: () => void;
  onOpenStatement: () => void;
}

type View = "holder" | "company";

const VIEWS: { value: View; label: string }[] = [
  { value: "holder", label: "Portador" },
  { value: "company", label: "Empresa" },
];

export function FinanceMonthPanel({
  setup,
  section,
  period,
  onPeriod,
  onOpenEntries,
  onOpenStatement,
}: PanelProps) {
  const [view, setView] = useState<View>("holder");
  const [version, setVersion] = useState(0);
  const holders = setup.holders.filter(
    (h) => h.active || h.id === period.holderId,
  );
  const holder = setup.holders.find((h) => h.id === period.holderId) ?? null;
  const byHolder = section !== "summary" || view === "holder";
  const competence = period.competence.length === 7 ? period.competence : null;

  return (
    <>
      <div className="card filters finance-toolbar">
        <Field label="Competência">
          <MonthInput
            value={period.competence}
            onChange={(competence) => onPeriod({ ...period, competence })}
            label="Competência"
          />
        </Field>
        {section === "summary" && (
          <Field label="Ver por" group>
            <Segmented
              label="Ver por"
              options={VIEWS}
              value={view}
              onChange={setView}
            />
          </Field>
        )}
        {byHolder && (
          <Field label="Portador">
            <select
              value={period.holderId ?? ""}
              onChange={(e) =>
                onPeriod({ ...period, holderId: Number(e.target.value) })
              }
            >
              {holders.map((h) => (
                <option key={h.id} value={h.id}>
                  {holderLabel(h, setup)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {byHolder && holder && competence && (
          <div className="finance-toolbar-end registry-actions">
            <ImportButtons
              holder={holder}
              competence={competence}
              onDone={() => setVersion(version + 1)}
            />
          </div>
        )}
      </div>
      {holders.length === 0 && (
        <p className="muted">
          Cadastre os portadores em Cadastros → Portadores.
        </p>
      )}
      {competence && section === "summary" && view === "holder" && holder && (
        <HolderSummary
          key={`${holder.id}-${competence}-${version}`}
          setup={setup}
          holder={holder}
          competence={competence}
          onOpenEntries={onOpenEntries}
          onOpenStatement={onOpenStatement}
        />
      )}
      {competence && section === "summary" && view === "company" && (
        <CompanySummary
          key={competence}
          setup={setup}
          competence={competence}
        />
      )}
      {competence && section === "statement" && holder && (
        <StatementSection
          key={`${holder.id}-${competence}-${version}`}
          holder={holder}
          competence={competence}
        />
      )}
      {competence && section === "entries" && holder && (
        <EntriesSection
          key={`${holder.id}-${competence}-${version}`}
          setup={setup}
          holder={holder}
          competence={competence}
        />
      )}
    </>
  );
}

// ---------- imports ----------

type Report =
  | { kind: "ofx"; report: FinanceOfxReport; fileName: string }
  | { kind: "cigam"; report: FinanceCigamReport; fileName: string };

function ImportButtons({
  holder,
  competence,
  onDone,
}: {
  holder: FinanceHolder;
  competence: string;
  onDone: () => void;
}) {
  const ofxInput = useRef<HTMLInputElement>(null);
  const cigamInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"ofx" | "cigam" | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogs = useDialogs();

  async function importOfx(file: File | undefined) {
    if (!file) return;
    setBusy("ofx");
    setError(null);
    try {
      const content = new TextDecoder("windows-1252").decode(
        await file.arrayBuffer(),
      );
      setReport({
        kind: "ofx",
        fileName: file.name,
        report: await financeApi.importOfx(
          holder.id,
          competence,
          file.name,
          content,
        ),
      });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
      if (ofxInput.current) ofxInput.current.value = "";
    }
  }

  async function importCigam(file: File | undefined) {
    if (!file) return;
    try {
      const month = await financeApi.month(holder.id, competence);
      if (
        month.cigam &&
        !(await dialogs.confirm({
          title: "Substituir o Cigam",
          message: `O ${holder.code} já tem o Cigam de ${competenceLabel(competence)}. As correções das linhas que continuarem iguais são mantidas.`,
          confirmLabel: "Substituir",
        }))
      ) {
        return;
      }
      setBusy("cigam");
      setError(null);
      const xlsx = /\.xlsx$/i.test(file.name);
      const content = xlsx ? await readBase64(file) : await readText(file);
      setReport({
        kind: "cigam",
        fileName: file.name,
        report: await financeApi.importCigam(
          holder.id,
          competence,
          file.name,
          content,
          xlsx,
        ),
      });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
      if (cigamInput.current) cigamInput.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={ofxInput}
        type="file"
        accept=".ofx"
        hidden
        onChange={(e) => importOfx(e.target.files?.[0])}
      />
      <input
        ref={cigamInput}
        type="file"
        accept=".xlsx,.csv"
        hidden
        onChange={(e) => importCigam(e.target.files?.[0])}
      />
      <button
        type="button"
        className="button"
        disabled={busy !== null}
        onClick={() => ofxInput.current?.click()}
      >
        {busy === "ofx" ? "Importando…" : "Importar OFX"}
      </button>
      <button
        type="button"
        className="button"
        disabled={busy !== null}
        onClick={() => cigamInput.current?.click()}
      >
        {busy === "cigam" ? "Importando…" : "Importar Cigam"}
      </button>
      {error && (
        <Modal title="Importação" onClose={() => setError(null)}>
          <ErrorBanner message={error} />
        </Modal>
      )}
      {report && (
        <ReportModal report={report} onClose={() => setReport(null)} />
      )}
    </>
  );
}

function Tiles({ items }: { items: [string, string | number][] }) {
  return (
    <div className="registry-tiles">
      {items.map(([label, value]) => (
        <div key={label} className="registry-tile">
          <span className="muted">{label}</span>
          <strong>
            {typeof value === "number" ? value.toLocaleString("pt-BR") : value}
          </strong>
        </div>
      ))}
    </div>
  );
}

function ReportModal({
  report,
  onClose,
}: {
  report: Report;
  onClose: () => void;
}) {
  return (
    <Modal
      title={report.kind === "ofx" ? "OFX importado" : "Cigam importado"}
      onClose={onClose}
    >
      <div className="form">
        <p className="muted">{report.fileName}</p>
        {report.kind === "ofx" ? (
          <>
            <Tiles
              items={[
                ["Movimentos", report.report.lines],
                ["Saldo inicial", moneyOrDash(report.report.opening)],
                ["Saldo final", moneyOrDash(report.report.closing)],
              ]}
            />
            {report.report.reason && (
              <ErrorBanner message={report.report.reason} />
            )}
            {report.report.otherBank && (
              <p className="badge badge-pending">
                O banco do arquivo não é o banco do portador.
              </p>
            )}
          </>
        ) : (
          <>
            <Tiles
              items={[
                ["Lançamentos", report.report.entries],
                ["Com pendência", report.report.pending],
                ["Correções mantidas", report.report.keptCorrections],
                ["Linhas juntadas", report.report.joined],
              ]}
            />
            <p className="muted">
              Fora da competência:{" "}
              {report.report.otherMonths.toLocaleString("pt-BR")} · de outros
              portadores: {report.report.otherHolders.toLocaleString("pt-BR")}
            </p>
            {report.report.lostCorrections.length > 0 && (
              <>
                <h3>
                  Correções que não voltaram{" "}
                  <span className="badge badge-overdue">
                    {report.report.lostCorrections.length}
                  </span>
                </h3>
                <ul className="registry-skipped">
                  {report.report.lostCorrections.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            )}
            {report.report.totalSkipped > 0 && (
              <>
                <h3>
                  Linhas ignoradas{" "}
                  <span className="badge badge-pending">
                    {report.report.totalSkipped}
                  </span>
                </h3>
                <ul className="registry-skipped">
                  {report.report.skipped.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="button button-primary"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- summary ----------

function HolderSummary({
  setup,
  holder,
  competence,
  onOpenEntries,
  onOpenStatement,
}: {
  setup: FinanceSetup;
  holder: FinanceHolder;
  competence: string;
  onOpenEntries: () => void;
  onOpenStatement: () => void;
}) {
  const month = useLoad(
    () => financeApi.month(holder.id, competence),
    [holder.id, competence],
  );
  const statement = useLoad(
    () => financeApi.statementCheck(holder.id, competence).catch(() => null),
    [holder.id, competence],
  );
  const st = statement.data;
  const statementOpen = st ? st.pendingDays + st.pendingDifferences : 0;
  if (month.error)
    return <ErrorBanner message={month.error} onRetry={month.reload} />;
  if (!month.data) return <Loading />;
  const m = month.data;
  const name = (id: number) => setup.participants.find((p) => p.id === id);
  const companies = [...m.companies].sort((a, b) =>
    (name(a.participantId)?.shortName ?? "").localeCompare(
      name(b.participantId)?.shortName ?? "",
      "pt-BR",
    ),
  );
  const start = monthEnd(competence, true);
  const end = monthEnd(competence);
  return (
    <>
      <div className="finance-tiles">
        <div className="card registry-tile">
          <span className="muted">Saldo do banco em {start}</span>
          <strong>{moneyOrDash(m.bankOpening)}</strong>
        </div>
        <div className="card registry-tile">
          <span className="muted">Movimento no Cigam</span>
          <strong>{m.cigam ? money(m.movement) : "—"}</strong>
        </div>
        <div className="card registry-tile">
          <span className="muted">Saldo do banco em {end}</span>
          <strong>{moneyOrDash(m.bankClosing)}</strong>
          {m.difference !== null && m.cigam && (
            <span className="muted small finance-difference">
              Pelo OFX · diferença {money(m.difference)}{" "}
              <span
                className={`badge ${isZero(m.difference) ? "badge-paid" : "badge-overdue"}`}
              >
                {isZero(m.difference) ? "OK" : "Divergente"}
              </span>
            </span>
          )}
          {m.ofxReason && (
            <span className="muted small" title={m.ofxReason}>
              Sem saldo pelo OFX
            </span>
          )}
        </div>
      </div>
      <div className="finance-summary-grid">
        <div className="card table-wrapper">
          <h2 className="card-title">Saldo por empresa</h2>
          <table className="nowrap-table">
            <thead>
              <tr>
                <th>Empresa</th>
                <th className="numeric">Saldo em {start}</th>
                <th className="numeric">Movimento</th>
                <th className="numeric">Saldo em {end}</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.participantId}>
                  <CompanyCell participant={name(c.participantId)} id={c.participantId} />
                  <td className="numeric">{money(c.opening)}</td>
                  <td className="numeric">{money(c.movement)}</td>
                  <td className="numeric">{money(c.closing)}</td>
                </tr>
              ))}
              {m.unallocated !== null && !isZero(m.unallocated) && (
                <tr className="finance-unallocated">
                  <td>Saldo inicial não alocado</td>
                  <td className="numeric">{money(m.unallocated)}</td>
                  <td className="numeric">{money(0)}</td>
                  <td className="numeric">{money(m.unallocated)}</td>
                </tr>
              )}
              {companies.length === 0 &&
                (m.unallocated === null || isZero(m.unallocated)) && (
                  <tr>
                    <td colSpan={4} className="muted empty-row">
                      Sem movimento no mês.
                    </td>
                  </tr>
                )}
            </tbody>
            {m.bankOpening !== null && (
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="numeric">{money(m.bankOpening)}</td>
                  <td className="numeric">{money(m.movement)}</td>
                  <td className="numeric">{moneyOrDash(m.expectedClosing)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <div className="card table-wrapper">
          <h2 className="card-title">Andamento do mês</h2>
          <table className="nowrap-table">
            <thead>
              <tr>
                <th>Etapa</th>
                <th className="numeric">Itens</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <Step
                label="Importar OFX"
                items={m.ofx ? (m.ofxLines ?? 0).toLocaleString("pt-BR") : "—"}
                done={!!m.ofx}
                title={m.ofx ? importedTitle(m.ofx) : undefined}
              />
              <Step
                label="Importar Cigam"
                items={m.cigam ? m.entries.toLocaleString("pt-BR") : "—"}
                done={!!m.cigam}
                title={m.cigam ? importedTitle(m.cigam) : undefined}
              />
              <Step
                label="Lançamentos com pendência"
                items={m.cigam ? m.pendingEntries.toLocaleString("pt-BR") : "—"}
                done={!!m.cigam && m.pendingEntries === 0}
                onClick={m.pendingEntries > 0 ? onOpenEntries : undefined}
              />
              <Step
                label="Conferir com o extrato"
                items={st && st.hasOfx && st.hasCigam ? statementOpen.toLocaleString("pt-BR") : "—"}
                done={!!st && st.hasOfx && st.hasCigam && statementOpen === 0}
                title={st && statementOpen > 0 ? `${st.pendingDays} dias com diferença a explicar · ${st.pendingDifferences} explicações pendentes` : undefined}
                onClick={onOpenStatement}
              />
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function importedTitle(info: {
  fileName: string | null;
  importedBy: string | null;
  importedAt: string | null;
}) {
  return [
    info.fileName,
    info.importedBy,
    info.importedAt ? formatDateTime(info.importedAt) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Step({
  label,
  items,
  done,
  title,
  onClick,
}: {
  label: string;
  items: string;
  done: boolean;
  title?: string;
  onClick?: () => void;
}) {
  return (
    <tr title={title}>
      <td>
        {onClick ? (
          <button type="button" className="link-button" onClick={onClick}>
            {label}
          </button>
        ) : (
          label
        )}
      </td>
      <td className="numeric">{items}</td>
      <td>
        <span className={`badge ${done ? "badge-paid" : "badge-pending"}`}>
          {done ? "Concluído" : "Pendente"}
        </span>
      </td>
    </tr>
  );
}

function CompanySummary({
  setup,
  competence,
}: {
  setup: FinanceSetup;
  competence: string;
}) {
  const balances = useLoad(
    () => financeApi.byCompany(competence),
    [competence],
  );
  if (balances.error)
    return <ErrorBanner message={balances.error} onRetry={balances.reload} />;
  if (!balances.data) return <Loading />;
  const rows = balances.data;
  const holderIds = setup.holders
    .filter((h) => rows.some((r) => r.holderId === h.id))
    .map((h) => h.id);
  const participants = setup.participants
    .filter((p) => rows.some((r) => r.participantId === p.id))
    .sort((a, b) => a.shortName.localeCompare(b.shortName, "pt-BR"));
  const value = (participantId: number, holderId: number) =>
    rows.find(
      (r) => r.participantId === participantId && r.holderId === holderId,
    )?.closing ?? 0;
  const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
  return (
    <div className="card table-wrapper">
      <h2 className="card-title">
        Saldo por empresa em {monthEnd(competence)}
      </h2>
      <table className="nowrap-table">
        <thead>
          <tr>
            <th>Empresa</th>
            {holderIds.map((id) => {
              const h = setup.holders.find((x) => x.id === id)!;
              return (
                <th key={id} className="numeric" title={holderLabel(h, setup)}>
                  {h.code}
                </th>
              );
            })}
            <th className="numeric">Total</th>
          </tr>
        </thead>
        <tbody>
          {participants.map((p) => (
            <tr key={p.id}>
              <td title={companyDetails(infoOf(p))}>
                {p.shortName} <span className="muted company-cnpj">{p.cnpj}</span>
              </td>
              {holderIds.map((id) => (
                <td key={id} className="numeric">
                  {isZero(value(p.id, id)) ? "—" : money(value(p.id, id))}
                </td>
              ))}
              <td className="numeric strong">
                {money(sum(holderIds.map((id) => value(p.id, id))))}
              </td>
            </tr>
          ))}
          {participants.length === 0 && (
            <tr>
              <td colSpan={holderIds.length + 2} className="muted empty-row">
                Sem saldo no mês.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---------- entries ----------

const PAGE = 100;
type Situation = "" | "ok" | "pending" | "edited" | "split" | "excluded";
type MatchSituation = "matched" | "near" | "none";

const MATCH_LABELS: Record<MatchSituation, string> = {
  matched: "Casado",
  near: "Outro dia",
  none: "Sem par",
};

const matchOf = (e: FinanceEntry): MatchSituation =>
  e.statementMatch === "NEAR" ? "near" : e.statementMatch ? "matched" : "none";

function MatchBadge({ entry }: { entry: FinanceEntry }) {
  if (entry.excluded) return <span className="muted">—</span>;
  const m = matchOf(entry);
  const title =
    entry.statementMatch === "GROUP"
      ? "Com outros lançamentos do dia contra um item do extrato"
      : entry.statementMatch === "SUM"
        ? "Contra a soma de itens do extrato do dia"
        : m === "near"
          ? "Mesmo valor no extrato, em outro dia"
          : undefined;
  return (
    <span
      className={`badge ${m === "matched" ? "badge-paid" : m === "near" ? "badge-progress" : "badge-archived"}`}
      title={title}
    >
      {MATCH_LABELS[m]}
    </span>
  );
}

function EntriesSection({
  setup,
  holder,
  competence,
}: {
  setup: FinanceSetup;
  holder: FinanceHolder;
  competence: string;
}) {
  const entries = useLoad(
    () => financeApi.entries(holder.id, competence),
    [holder.id, competence],
  );
  const [changed, setChanged] = useState<Record<number, FinanceEntry>>({});
  const [participant, setParticipant] = useState("");
  const [situation, setSituation] = useState<Situation>("");
  const [text, setText] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [unitChanged, setUnitChanged] = useState("");
  const [fromUnit, setFromUnit] = useState("");
  const [toUnit, setToUnit] = useState("");
  const [account, setAccount] = useState("");
  const [match, setMatch] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<FinanceEntry | null>(null);
  const [splitting, setSplitting] = useState<FinanceEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogs = useDialogs();

  const all = useMemo(
    () => (entries.data ?? []).map((e) => changed[e.id] ?? e),
    [entries.data, changed],
  );
  const units = setup.units.map((u) => u.code);
  const name = (id: number | null) =>
    id === null
      ? null
      : (setup.participants.find((p) => p.id === id)?.shortName ?? null);
  const plain = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  const search = plain(text.trim());
  const filtered = all.filter(
    (e) =>
      (!participant || String(e.participantId) === participant) &&
      (!situation ||
        (situation === "pending"
          ? e.issue !== null && !e.excluded
          : situation === "ok"
            ? e.issue === null && !e.excluded
            : situation === "split"
              ? e.parts.length > 0
              : situation === "excluded"
                ? e.excluded
                : e.edited)) &&
      (!search ||
        plain(`${e.history ?? ""} ${e.payee ?? ""}`).includes(search)) &&
      (!unitChanged || (unitChanged === "yes") === e.unitChanged) &&
      (!fromUnit || e.originalUnit === fromUnit) &&
      (!toUnit || e.unit === toUnit) &&
      (!account ||
        (e.debitAccount ?? "").includes(account) ||
        (e.creditAccount ?? "").includes(account)) &&
      (!match || matchOf(e) === match),
  );
  const reset = () => setPage(0);
  const chips = [
    unitChanged && {
      label: `Unidade alterada: ${unitChanged === "yes" ? "Sim" : "Não"}`,
      clear: () => setUnitChanged(""),
    },
    fromUnit && {
      label: `Unidade no Cigam: ${fromUnit}`,
      clear: () => setFromUnit(""),
    },
    toUnit && { label: `Unidade: ${toUnit}`, clear: () => setToUnit("") },
    account && { label: `Conta: ${account}`, clear: () => setAccount("") },
    match && {
      label: `Extrato: ${MATCH_LABELS[match as MatchSituation]}`,
      clear: () => setMatch(""),
    },
  ].filter(Boolean) as { label: string; clear: () => void }[];
  const shown = filtered.slice(page * PAGE, (page + 1) * PAGE);
  const pages = Math.ceil(filtered.length / PAGE);

  async function save(entry: FinanceEntry, change: Partial<FinanceEntry>) {
    const next = { ...entry, ...change };
    setError(null);
    try {
      const saved = await financeApi.updateEntry(entry.id, {
        unit: next.unit,
        debitAccount: next.debitAccount,
        creditAccount: next.creditAccount,
        history: next.history,
      });
      setChanged((current) => ({
        ...current,
        [entry.id]: { ...saved, statementMatch: entry.statementMatch },
      }));
    } catch (caught) {
      setError(errorMessage(caught));
      setChanged((current) => ({ ...current }));
      throw caught;
    }
  }

  function keep(entry: FinanceEntry, saved: FinanceEntry) {
    setChanged((current) => ({
      ...current,
      [entry.id]: { ...saved, statementMatch: saved.excluded ? null : entry.statementMatch },
    }));
  }

  async function toggleExclusion(entry: FinanceEntry) {
    setError(null);
    if (entry.excluded) {
      const ok = await dialogs.confirm({
        title: "Voltar à Conferência",
        message: `${dayLabel(entry.postedOn)} · ${entry.history ?? ""} · ${money(entry.signed)}`,
        confirmLabel: "Voltar",
      });
      if (!ok) return;
      try {
        keep(entry, await financeApi.excludeEntry(entry.id, false, null));
      } catch (caught) {
        setError(errorMessage(caught));
      }
      return;
    }
    const reason = await dialogs.prompt({
      title: "Tirar da Conferência",
      message: `${dayLabel(entry.postedOn)} · ${entry.history ?? ""} · ${money(entry.signed)}`,
      label: "Motivo",
      confirmLabel: "Tirar",
    });
    if (reason === null) return;
    try {
      keep(entry, await financeApi.excludeEntry(entry.id, true, reason));
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  if (entries.error)
    return <ErrorBanner message={entries.error} onRetry={entries.reload} />;
  if (!entries.data) return <Loading />;

  return (
    <>
      <div className="card filters finance-toolbar">
        <Field label="Empresa">
          <select
            value={participant}
            onChange={(e) => {
              setParticipant(e.target.value);
              reset();
            }}
          >
            <option value="">Todas</option>
            {setup.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {companyOption(infoOf(p))}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Situação">
          <select
            value={situation}
            onChange={(e) => {
              setSituation(e.target.value as Situation);
              reset();
            }}
          >
            <option value="">Todas</option>
            <option value="ok">OK</option>
            <option value="pending">Pendente</option>
            <option value="edited">Corrigidos</option>
            <option value="split">Divididos</option>
            <option value="excluded">Fora da conferência</option>
          </select>
        </Field>
        <Field label="Histórico ou favorecido">
          <input
            value={text}
            placeholder="Buscar"
            onChange={(e) => {
              setText(e.target.value);
              reset();
            }}
          />
        </Field>
        <AdvancedToggle
          open={advancedOpen}
          inUse={chips.length > 0}
          onToggle={() => setAdvancedOpen(!advancedOpen)}
        />
      </div>
      {advancedOpen && (
        <div className="card filters filters-advanced finance-toolbar">
          <Field label="Unidade alterada">
            <select
              value={unitChanged}
              onChange={(e) => {
                setUnitChanged(e.target.value);
                reset();
              }}
            >
              <option value="">Todas</option>
              <option value="yes">Sim</option>
              <option value="no">Não</option>
            </select>
          </Field>
          <Field label="Unidade no Cigam">
            <select
              value={fromUnit}
              onChange={(e) => {
                setFromUnit(e.target.value);
                reset();
              }}
            >
              <option value="">Todas</option>
              {[
                ...new Set(
                  all.map((e) => e.originalUnit).filter(Boolean) as string[],
                ),
              ]
                .sort()
                .map((u) => (
                  <option key={u}>{u}</option>
                ))}
            </select>
          </Field>
          <Field label="Unidade nova">
            <select
              value={toUnit}
              onChange={(e) => {
                setToUnit(e.target.value);
                reset();
              }}
            >
              <option value="">Todas</option>
              {units.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Field>
          <Field label="Extrato">
            <select
              value={match}
              onChange={(e) => {
                setMatch(e.target.value);
                reset();
              }}
            >
              <option value="">Todos</option>
              {(Object.keys(MATCH_LABELS) as MatchSituation[]).map((k) => (
                <option key={k} value={k}>
                  {MATCH_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Conta">
            <input
              className="registry-filter-code"
              inputMode="numeric"
              value={account}
              onChange={(e) => {
                setAccount(onlyDigits(e.target.value));
                reset();
              }}
            />
          </Field>
        </div>
      )}
      <FilterRow
        chips={chips}
        showChips={!advancedOpen}
        onOpen={() => setAdvancedOpen(true)}
      />
      <ErrorBanner message={error} />
      {entries.data.length === 0 ? (
        <p className="muted">
          Importe o Cigam de {competenceLabel(competence)} do {holder.code}.
        </p>
      ) : (
        <div className="card">
          <div className="table-wrapper">
            <table className="nowrap-table finance-entries">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Histórico</th>
                  <th>Favorecido</th>
                  <th>Unidade</th>
                  <th>Empresa</th>
                  <th>Débito</th>
                  <th>Crédito</th>
                  <th className="numeric">Valor</th>
                  <th>Extrato</th>
                  <th>Situação</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={e.excluded ? "finance-row-off" : undefined}>
                    <td>{dayLabel(e.postedOn)}</td>
                    <td className="finance-text" title={e.history ?? undefined}>
                      {e.history ?? "—"}
                    </td>
                    <td
                      className="finance-text finance-payee"
                      title={e.payee ?? undefined}
                    >
                      {e.payee ?? "—"}
                    </td>
                    <td>
                      <div className="finance-unit-cell">
                        <select
                          className="finance-unit"
                          value={e.unit ?? ""}
                          onChange={(event) =>
                            save(e, { unit: event.target.value || null }).catch(
                              () => undefined,
                            )
                          }
                        >
                          {!e.unit && <option value="">—</option>}
                          {e.unit && !units.includes(e.unit) && (
                            <option value={e.unit}>{e.unit}</option>
                          )}
                          {units.map((u) => (
                            <option key={u}>{u}</option>
                          ))}
                        </select>
                        {e.unitChanged && (
                          <span
                            className="badge badge-archived finance-unit-from"
                            title={`Unidade no Cigam: ${e.originalUnit ?? "—"}`}
                          >
                            de {e.originalUnit ?? "—"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className="finance-text finance-company"
                      title={
                        e.outsideControl
                          ? "Unidade fora do controle: fica com a financeira"
                          : undefined
                      }
                    >
                      {e.parts.length > 0 ? (
                        <button
                          type="button"
                          className="link-button"
                          title={e.parts
                            .map((p) => `${p.unit} · ${name(p.participantId) ?? "—"} · ${money(Math.abs(p.amount))}`)
                            .join("\n")}
                          onClick={() => setSplitting(e)}
                        >
                          Dividido em {e.parts.length}
                        </button>
                      ) : (
                        (name(e.participantId) ?? "—")
                      )}
                    </td>
                    <td>
                      <AccountCell
                        value={e.debitAccount}
                        original={e.originalDebit}
                        onSave={(v) => save(e, { debitAccount: v })}
                      />
                    </td>
                    <td>
                      <AccountCell
                        value={e.creditAccount}
                        original={e.originalCredit}
                        onSave={(v) => save(e, { creditAccount: v })}
                      />
                    </td>
                    <td className="numeric">{money(e.signed)}</td>
                    <td>
                      <MatchBadge entry={e} />
                    </td>
                    <td>
                      {e.excluded ? (
                        <span
                          className="badge badge-archived"
                          title={`Fora da conferência${e.excludedReason ? `: ${e.excludedReason}` : ""}`}
                        >
                          Retirado
                        </span>
                      ) : e.issue ? (
                        <span
                          className="badge badge-pending"
                          title={e.issueMessage ?? undefined}
                        >
                          Pendente
                        </span>
                      ) : (
                        <span className="badge badge-paid">OK</span>
                      )}
                    </td>
                    <td className="row-actions">
                      <IconButton
                        label="Editar histórico"
                        onClick={() => setEditing(e)}
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        label={e.parts.length > 0 ? "Ver divisão" : "Dividir"}
                        disabled={e.excluded}
                        onClick={() => setSplitting(e)}
                      >
                        <SplitIcon />
                      </IconButton>
                      <IconButton
                        label={e.excluded ? "Voltar à conferência" : "Tirar da conferência"}
                        onClick={() => toggleExclusion(e)}
                      >
                        <ExcludeIcon />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={11} className="muted empty-row">
                      Nenhum lançamento encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <span className="muted">
              {filtered.length === 0
                ? "Nenhum lançamento"
                : `Mostrando ${page * PAGE + 1}–${page * PAGE + shown.length} de ${filtered.length.toLocaleString("pt-BR")}`}
            </span>
            <button
              type="button"
              className="button button-small"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              Anterior
            </button>
            <span>
              Página {pages === 0 ? 0 : page + 1} de {pages}
            </span>
            <button
              type="button"
              className="button button-small"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              Próxima
            </button>
          </div>
        </div>
      )}
      {splitting && (
        <SplitForm
          entry={splitting}
          units={units}
          bankAccount={holder.cigamAccount}
          companyOf={(unit) => {
            const u = setup.units.find((x) => x.code === unit);
            return u ? name(u.participantId) ?? "Fora do controle" : null;
          }}
          onClose={() => setSplitting(null)}
          onSave={async (parts) => {
            const saved = await financeApi.splitEntry(splitting.id, parts);
            keep(splitting, saved);
            setSplitting(null);
          }}
        />
      )}
      {editing && (
        <HistoryForm
          entry={editing}
          onClose={() => setEditing(null)}
          onSave={async (history) => {
            await save(editing, { history });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

/** A CIGAM account, saved when leaving the field; the file's account shows on hover when it was changed. */
function AccountCell({
  value,
  original,
  onSave,
}: {
  value: string | null;
  original: string | null;
  onSave: (value: string | null) => Promise<void>;
}) {
  const [text, setText] = useState(value ?? "");
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value ?? "");
  }
  const changed = (value ?? "") !== (original ?? "");
  return (
    <input
      className={`registry-code finance-account${changed ? " finance-account-changed" : ""}`}
      inputMode="numeric"
      value={text}
      title={changed ? `No Cigam: ${original ?? "—"}` : undefined}
      onChange={(e) => setText(onlyDigits(e.target.value).slice(0, 20))}
      onBlur={() => {
        if (text === (value ?? "")) return;
        onSave(text || null).catch(() => setText(value ?? ""));
      }}
    />
  );
}

interface PartDraft {
  amount: string;
  unit: string;
  account: string;
  history: string;
}

/**
 * Divides an entry into parts (30/12/2026): each part has its value, its unit (which gives the company) and, if it
 * changes, the counterpart account and the history. The bank side stays the entry's; the parts add up to the value.
 */
function SplitForm({
  entry,
  units,
  bankAccount,
  companyOf,
  onClose,
  onSave,
}: {
  entry: FinanceEntry;
  units: string[];
  bankAccount: string | null;
  companyOf: (unit: string) => string | null;
  onClose: () => void;
  onSave: (parts: FinanceEntryPartInput[]) => Promise<void>;
}) {
  const bankDebit = entry.debitAccount === bankAccount;
  const counterpart = bankDebit ? entry.creditAccount : entry.debitAccount;
  const [parts, setParts] = useState<PartDraft[]>(() =>
    entry.parts.length > 0
      ? entry.parts.map((p) => ({
          amount: p.amount.toFixed(2),
          unit: p.unit,
          account: p.counterpartAccount ?? "",
          history: p.history ?? "",
        }))
      : [
          { amount: entry.amount.toFixed(2), unit: entry.unit ?? "", account: "", history: "" },
          { amount: "", unit: "", account: "", history: "" },
        ],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cents = (text: string) => Math.round(Number(text || "0") * 100);
  const left = Math.round(entry.amount * 100) - parts.reduce((sum, p) => sum + cents(p.amount), 0);
  const change = (i: number, patch: Partial<PartDraft>) =>
    setParts((current) => current.map((p, n) => (n === i ? { ...p, ...patch } : p)));

  async function send(list: FinanceEntryPartInput[]) {
    setSaving(true);
    setError(null);
    try {
      await onSave(list);
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(
      parts.map((p) => ({
        amount: Number(p.amount || "0"),
        unit: p.unit,
        counterpartAccount: p.account || null,
        history: p.history.trim() || null,
      })),
    );
  }

  return (
    <Modal
      title={`Dividir Lançamento de ${dayLabel(entry.postedOn)} · ${money(entry.signed)}`}
      onClose={onClose}
      wide
    >
      <form className="form" onSubmit={submit}>
        <p className="muted small">
          {entry.history ?? "—"}
          {entry.payee ? ` · ${entry.payee}` : ""}
        </p>
        <ErrorBanner message={error} />
        <div className="table-wrapper">
          <table className="nowrap-table split-table">
            <thead>
              <tr>
                <th>Parte</th>
                <th className="numeric">Valor</th>
                <th>Unidade</th>
                <th>Empresa</th>
                <th>Conta ({bankDebit ? "crédito" : "débito"})</th>
                <th>Histórico</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {parts.map((p, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>
                    <CurrencyInput
                      className="split-amount"
                      aria-label={`Valor da parte ${i + 1}`}
                      value={p.amount}
                      onChange={(amount) => change(i, { amount })}
                    />
                  </td>
                  <td>
                    <select
                      className="finance-unit"
                      aria-label={`Unidade da parte ${i + 1}`}
                      value={p.unit}
                      onChange={(e) => change(i, { unit: e.target.value })}
                    >
                      <option value="">—</option>
                      {units.map((u) => (
                        <option key={u}>{u}</option>
                      ))}
                    </select>
                  </td>
                  <td className="finance-text">{(p.unit && companyOf(p.unit)) || "—"}</td>
                  <td>
                    <input
                      className="registry-code finance-account"
                      inputMode="numeric"
                      aria-label={`Conta da parte ${i + 1}`}
                      placeholder={counterpart ?? ""}
                      value={p.account}
                      onChange={(e) => change(i, { account: onlyDigits(e.target.value).slice(0, 20) })}
                    />
                  </td>
                  <td>
                    <input
                      className="split-history"
                      aria-label={`Histórico da parte ${i + 1}`}
                      placeholder={entry.history ?? ""}
                      maxLength={300}
                      value={p.history}
                      onChange={(e) => change(i, { history: e.target.value })}
                    />
                  </td>
                  <td className="row-actions">
                    <IconButton
                      label={`Tirar a parte ${i + 1}`}
                      danger
                      disabled={parts.length <= 2}
                      onClick={() => setParts((current) => current.filter((_, n) => n !== i))}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="split-footer">
          <button
            type="button"
            className="button button-small"
            onClick={() =>
              setParts((current) => [
                ...current,
                { amount: left > 0 ? (left / 100).toFixed(2) : "", unit: "", account: "", history: "" },
              ])
            }
          >
            Incluir parte
          </button>
          <span className={left === 0 ? "badge badge-paid" : "badge badge-pending"}>
            {left === 0
              ? `Soma ${money(entry.amount)}`
              : `${left > 0 ? "Falta" : "Sobra"} ${money(Math.abs(left) / 100)}`}
          </span>
        </div>
        <div className="form-actions">
          {entry.parts.length > 0 && (
            <button type="button" className="button button-danger" disabled={saving} onClick={() => send([])}>
              Desfazer divisão
            </button>
          )}
          <button type="button" className="button" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={saving || left !== 0}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function HistoryForm({
  entry,
  onClose,
  onSave,
}: {
  entry: FinanceEntry;
  onClose: () => void;
  onSave: (history: string | null) => Promise<void>;
}) {
  const [history, setHistory] = useState(entry.history ?? "");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave(history.trim() || null);
    } catch {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`Lançamento de ${dayLabel(entry.postedOn)} · ${money(entry.signed)}`}
      onClose={onClose}
    >
      <form className="form" onSubmit={submit}>
        <Field label="Histórico">
          <textarea
            rows={3}
            maxLength={500}
            value={history}
            onChange={(e) => setHistory(e.target.value)}
          />
        </Field>
        {entry.description && entry.description !== history && (
          <p className="muted small" title="Histórico no Cigam">
            No Cigam: {entry.description}
          </p>
        )}
        {entry.editedBy && entry.editedAt && (
          <p className="muted small">
            Alterado por {entry.editedBy} em {formatDateTime(entry.editedAt)}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={saving}
          >
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** A company in a balance table: short name and CNPJ, with everything from the register in the tooltip. */
function CompanyCell({
  participant,
  id,
}: {
  participant: FinanceParticipant | undefined;
  id: number;
}) {
  if (!participant) return <td>#{id}</td>;
  return (
    <td title={companyDetails(infoOf(participant))}>
      {participant.shortName}{" "}
      <span className="muted company-cnpj">{participant.cnpj}</span>
    </td>
  );
}
