import { todayIso } from '../lib/format'
import { newYearOf } from '../lib/season'

/** Star and "Natal" on December 25th of the calendar, seen only in the Christmas season (christmas.css). */
export function ChristmasHoliday() {
  return (
    <span className="christmas-only calendar-holiday">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.2 6.3 19.6l1.5-6.5-5-4.4 6.6-.6z" />
      </svg>
      <span>Natal</span>
    </span>
  )
}

/** "Réveillon" on December 31st and "Ano Novo" on January 1st, seen only in the New Year season (newyear.css). */
export function NewYearHoliday({ label }: { label: string }) {
  return (
    <span className="newyear-only calendar-holiday">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" />
      </svg>
      <span>{label}</span>
    </span>
  )
}

/**
 * Next to the page buttons of the lists: "Boas festas!" in the Christmas season (christmas.css) and "Feliz 2027!" (the
 * year being welcomed) in the New Year season (newyear.css).
 */
export function SeasonGreeting() {
  return (
    <>
      <span className="christmas-only season-greeting">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.2 6.3 19.6l1.5-6.5-5-4.4 6.6-.6z" />
        </svg>
        Boas festas!
      </span>
      <span className="newyear-only season-greeting">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" />
        </svg>
        Feliz {newYearOf(todayIso())}!
      </span>
    </>
  )
}
