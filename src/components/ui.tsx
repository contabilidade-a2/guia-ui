import { useEffect, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { wakingStore } from '../api/client'
import type { SendStatus, SlipStatus, SortState } from '../api/types'
import { SEND_STATUS_LABELS, SLIP_STATUS_LABELS } from '../lib/format'
import { nextSort } from '../lib/sort'

export function SlipStatusBadge({ status }: { status: SlipStatus }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{SLIP_STATUS_LABELS[status]}</span>
}

export function SendStatusBadge({ status }: { status: SendStatus }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{SEND_STATUS_LABELS[status]}</span>
}

export function ErrorBanner({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (!message) return null
  return (
    <div className="banner banner-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="button button-small" onClick={onRetry}>
          Tentar novamente
        </button>
      )}
    </div>
  )
}

/** Shown over any screen while a call waits for the back-end to wake up (the call retries by itself). */
export function WakingNotice() {
  const waking = useSyncExternalStore(wakingStore.subscribe, wakingStore.getSnapshot)
  if (!waking) return null
  return (
    <div className="waking-notice" role="status">
      <span className="waking-spinner" aria-hidden="true" />
      Iniciando o sistema, isso pode levar alguns instantes…
    </div>
  )
}

export function Loading() {
  return <p className="muted">Carregando…</p>
}

interface FieldProps {
  label: string
  /** For controls that hold several inputs (a nested <label> is invalid HTML). */
  group?: boolean
  className?: string
  error?: string
  hint?: string
  children: ReactNode
}

export function Field({ label, group, className, error, hint, children }: FieldProps) {
  const content = (
    <>
      <span className="field-label">{label}</span>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </>
  )
  const classes = className ? `field ${className}` : 'field'
  return group ? <div className={classes}>{content}</div> : <label className={classes}>{content}</label>
}

interface SegmentedProps<T extends string> {
  /** Accessible name of the group. */
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  /** Fills the chosen option with the accent colour instead of a soft tint. */
  strong?: boolean
}

/** A few buttons side by side, one of them chosen: a compact alternative to a select. */
export function Segmented<T extends string>({ label, options, value, onChange, disabled, strong }: SegmentedProps<T>) {
  const classes = ['segmented']
  if (strong) classes.push('segmented-strong')
  if (disabled) classes.push('segmented-disabled')
  return (
    <div className={classes.join(' ')} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  /** A wider window, for a table inside it. */
  wide?: boolean
}

export function Modal({ title, onClose, children, wide }: ModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={wide ? 'modal modal-wide' : 'modal'} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}

interface SortableHeaderProps<F extends string> {
  label: string
  field: F
  sort: SortState<F> | null
  onSort: (sort: SortState<F> | null) => void
  className?: string
}

/** A column header that orders the list by its column. */
/** The thin arrow of the sortable headers: up for ascending (also the hint on a column at rest), down for descending. */
function SortArrow({ down }: { down: boolean }) {
  return (
    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={down ? 'M6 2v8M2.5 6.5 6 10l3.5-3.5' : 'M6 10V2M2.5 5.5 6 2l3.5 3.5'} />
    </svg>
  )
}

export function SortableHeader<F extends string>({ label, field, sort, onSort, className }: SortableHeaderProps<F>) {
  const active = sort?.field === field
  const ariaSort = !active ? 'none' : sort.ascending ? 'ascending' : 'descending'
  return (
    <th className={className} aria-sort={ariaSort}>
      <button
        type="button"
        className={`sort-button${active ? ' sort-button-active' : ''}`}
        onClick={() => onSort(nextSort(sort, field))}
        title={`Ordenar por ${label.toLowerCase()}`}
      >
        {label}
        <span className="sort-arrow" aria-hidden="true">
          <SortArrow down={active && !sort.ascending} />
        </span>
      </button>
    </th>
  )
}
