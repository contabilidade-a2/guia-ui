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

/** "Boas festas!" next to the page buttons of the lists, seen only in the Christmas season (christmas.css). */
export function SeasonGreeting() {
  return (
    <span className="christmas-only season-greeting">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.2 6.3 19.6l1.5-6.5-5-4.4 6.6-.6z" />
      </svg>
      Boas festas!
    </span>
  )
}
