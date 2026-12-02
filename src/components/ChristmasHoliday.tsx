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

/** "Boas festas!" at the foot of every screen, seen only in the Christmas season (christmas.css). */
export function SeasonGreeting() {
  return (
    <footer className="christmas-only season-footer">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.2 6.3 19.6l1.5-6.5-5-4.4 6.6-.6z" />
      </svg>
      Boas festas!
    </footer>
  )
}
