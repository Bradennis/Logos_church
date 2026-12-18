// Story 1.4 — the UX-DR4 KPI card pattern (handoff "Global shell": 12px/600
// uppercase letterspaced label → 28px/700 tabular number, accent for money →
// 13px delta line in success/warning/danger). Presentation only: real KPI
// data lands with Epic 2's dashboard story; money strings render through
// core/money.formatCedis — the app's sole money renderer (landed in 1.7).
export type KpiDeltaTone = 'success' | 'warning' | 'danger'

const DELTA_CLASS: Record<KpiDeltaTone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
}

const CARD_CLASS = 'rounded-card border border-line bg-card p-5'
const LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-400'
const VALUE_CLASS = 'mt-2 text-[28px] font-bold leading-9 tabular-nums'
const VALUE_MONEY_CLASS = 'text-indigo-700'
const VALUE_PLAIN_CLASS = 'text-ink-900'
const DELTA_LINE_CLASS = 'mt-1 text-[13px]'

export type KpiCardProps = {
  label: string
  value: string
  /** Money values take the accent color (handoff: "accent for money"). */
  money?: boolean
  delta?: { text: string; tone: KpiDeltaTone }
}

export function KpiCard({ label, value, money = false, delta }: KpiCardProps) {
  return (
    <div className={CARD_CLASS}>
      <p className={LABEL_CLASS}>{label}</p>
      <p className={`${VALUE_CLASS} ${money ? VALUE_MONEY_CLASS : VALUE_PLAIN_CLASS}`}>
        {value}
      </p>
      {delta ? (
        <p className={`${DELTA_LINE_CLASS} ${DELTA_CLASS[delta.tone]}`}>{delta.text}</p>
      ) : null}
    </div>
  )
}
