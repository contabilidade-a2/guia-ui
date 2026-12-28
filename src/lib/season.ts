import { todayIso } from './format'

export type Season = 'christmas' | 'newyear'

const CHECK_INTERVAL_MS = 60_000

/**
 * Christmas look from December 1st to 27th; New Year look from December 28th to January 8th (asked on 26/12/2026 and
 * moved forward to the 28th on 28/12/2026); the rest of the year there is no season. Dates in Brazil.
 */
export function seasonOf(isoDate: string): Season | null {
  const monthDay = isoDate.slice(5, 10)
  if (monthDay >= '12-28' || monthDay <= '01-08') return 'newyear'
  return isoDate.slice(5, 7) === '12' ? 'christmas' : null
}

/** The fireworks show waits for the new year itself: January 1st to 8th, while the New Year look is on. */
export function isFireworksTime(isoDate: string): boolean {
  return seasonOf(isoDate) === 'newyear' && isoDate.slice(5, 7) === '01'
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
