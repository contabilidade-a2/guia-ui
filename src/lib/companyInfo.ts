/**
 * How the Controle Financeira and the Depara show a company (29/12/2026): the data always comes from the companies
 * register, so a company is told apart by name, CNPJ and codes, not only by the trade name.
 */
export interface CompanyInfo {
  name: string
  tradeName: string | null
  /** Formatted CNPJ. */
  cnpj: string
  cigamCode: string | null
  dominioCode: string | null
}

/** The register's data of a company (`Company`) in this shape. */
export function infoOfCompany(c: { name: string; tradeName: string | null; formattedCnpj: string; cigamCode: string | null; dominioCode: string | null }): CompanyInfo {
  return { name: c.name, tradeName: c.tradeName || null, cnpj: c.formattedCnpj, cigamCode: c.cigamCode, dominioCode: c.dominioCode }
}

/** A participant or column of the API (`companyName` instead of `name`) in this shape. */
export function infoOf(c: { companyName: string; tradeName: string | null; cnpj: string; cigamCode: string | null; dominioCode: string | null }): CompanyInfo {
  return { name: c.companyName, tradeName: c.tradeName, cnpj: c.cnpj, cigamCode: c.cigamCode, dominioCode: c.dominioCode }
}

/** One line with everything, for tooltips: `NOME LTDA · 00.000.000/0001-00 · Cigam 001 · Domínio 5`. */
export function companyDetails(c: CompanyInfo): string {
  return [
    c.tradeName ? `${c.tradeName} — ${c.name}` : c.name,
    c.cnpj,
    `Cód. Cigam ${c.cigamCode ?? '—'}`,
    `Cód. Domínio ${c.dominioCode ?? '—'}`,
  ].join(' · ')
}

/** Text of a select option: `Fantasia — NOME LTDA (CNPJ)`, or `NOME LTDA (CNPJ)` without a trade name. */
export function companyOption(c: CompanyInfo): string {
  return `${c.tradeName ? `${c.tradeName} — ` : ''}${c.name} (${c.cnpj})`
}
