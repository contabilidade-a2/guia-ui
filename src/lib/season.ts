import { todayIso } from './format'

export type Season = 'christmas'

const CHECK_INTERVAL_MS = 60_000

/** The Christmas look is worn every December (in Brazil); the rest of the year there is no season. */
export function seasonOf(isoDate: string): Season | null {
  return isoDate.slice(5, 7) === '12' ? 'christmas' : null
}

export function applySeason(): void {
  const season = seasonOf(todayIso())
  if (season) document.documentElement.dataset.season = season
  else delete document.documentElement.dataset.season
}

/** Applies the season now and keeps it right in a page left open across the turn of the month. */
export function watchSeason(): void {
  applySeason()
  setInterval(applySeason, CHECK_INTERVAL_MS)
  document.addEventListener('visibilitychange', applySeason)
}
