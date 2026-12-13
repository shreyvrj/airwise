import { useEffect, useRef, type ReactNode } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { SOURCE, MIN_SAMPLE } from './data'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close dialog" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Guide({ close }: { close: () => void }) {
  return (
    <Modal title="About the data" close={close}>
      <div className="guide">
        <p>
          Airwise covers 160,048 scheduled nonstop flights from Orlando International (MCO) to 92
          U.S. destinations between January and December 2025. Times refer to scheduled departures
          in Orlando local time.
        </p>
        <h3>How do I use the map?</h3>
        <p>
          In Overview, select a dot or an airport code to filter by destination. Select it again to
          clear the route. The curves show which airports had scheduled flights from Orlando. Use
          the Destination menu to search all 92 airports.
        </p>
        <h3>What counts as on time?</h3>
        <p>
          An on-time flight arrives at its destination gate less than 15 minutes after its scheduled
          arrival. Early arrivals count. We divide by all scheduled flights, so cancellations and
          diversions reduce the on-time rate.
        </p>
        <h3>What does the arrival buffer change?</h3>
        <p>
          In Compare, select 15, 30, 60 or 120 minutes to see how often each option arrived before
          that cutoff. A flight exactly 30 minutes late misses a 30-minute cutoff. The remaining
          rows use the standard 15-minute definition.
        </p>
        <h3>How long is an average delay?</h3>
        <p>
          Only flights arriving at least 15 minutes late contribute to the average delay. The chart
          splits those minutes by reported cause. A single flight can have several causes. Airspace
          and traffic can include non-extreme weather.
        </p>
        <h3>How should I compare flights?</h3>
        <p>
          The airline is the carrier that operated the flight. Comparing the same destination and
          month helps limit differences in route mix and seasonality. Hourly and monthly highlights
          require at least {MIN_SAMPLE} flights. Smaller samples are marked and listed last in
          rankings.
        </p>
        <p>
          These are historical outcomes. Schedules and conditions change, and small differences may
          reflect chance. The CSV export contains counts and delay minutes for the selected filters,
          grouped by carrier, month and scheduled departure hour.
        </p>
        <a className="text-link" href={SOURCE} target="_blank" rel="noreferrer">
          Bureau of Transportation Statistics <ExternalLink size={14} />
        </a>
      </div>
    </Modal>
  )
}
