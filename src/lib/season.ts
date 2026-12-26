import { todayIso } from './format'

export type Season = 'christmas' | 'newyear'

const CHECK_INTERVAL_MS = 60_000

/**
 * Christmas look all December; New Year look (fireworks) from January 1st to 8th (asked on 26/12/2026); the rest of
 * the year there is no season. Dates in Brazil.
 */
export function seasonOf(isoDate: string): Season | null {
  if (isoDate.slice(5, 7) === '12') return 'christmas'
  return isoDate.slice(5, 10) <= '01-08' ? 'newyear' : null
}

/** The year being welcomed: this year in January, next year before that. */
export function newYearOf(isoDate: string): number {
  const year = Number(isoDate.slice(0, 4))
  return isoDate.slice(5, 7) === '01' ? year : year + 1
}

export function applySeason(): void {
  const season = seasonOf(todayIso())
  if (season) document.documentElement.dataset.season = season
  else delete document.documentElement.dataset.season
}

/** Applies the season now and keeps it right in a page left open across the turn of the day. */
export function watchSeason(): void {
  applySeason()
  setInterval(applySeason, CHECK_INTERVAL_MS)
  document.addEventListener('visibilitychange', applySeason)
}
