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
          In 2025, airlines scheduled 160,048 nonstop flights from Orlando International (MCO) to 92
          U.S. destinations. All times are scheduled departures in Orlando local time.
        </p>
        <h3>Route map</h3>
        <p>
          Select a dot or airport code in Overview to filter by destination. Select it again to
          clear the route. The Destination menu lists all 92 airports.
        </p>
        <h3>On-time rate</h3>
        <p>
          Flights that reach the gate early, on schedule or less than 15 minutes late count as on
          time. Cancellations and diversions count against the rate.
        </p>
        <h3>Arrival buffer</h3>
        <p>
          In Compare, the buffer changes only the first row. A flight exactly 30 minutes late misses
          a 30-minute cutoff. The other rows use the standard 15-minute definition.
        </p>
        <h3>Average delay</h3>
        <p>
          Only flights arriving at least 15 minutes late contribute to the average delay. The chart
          splits those minutes by reported cause. A single flight can have several causes. Airspace
          and traffic can include non-extreme weather.
        </p>
        <h3>Comparing airlines</h3>
        <p>
          Flights are grouped by operating airline. Compare the same route and month to account for
          seasonal differences. Hourly and monthly highlights require at least {MIN_SAMPLE} flights.
          An asterisk marks smaller samples in the rankings.
        </p>
        <h3>CSV export</h3>
        <p>
          The file groups flight counts and delay minutes by airline, month and scheduled departure
          hour. It includes only flights that match the current filters.
        </p>
        <a className="text-link" href={SOURCE} target="_blank" rel="noreferrer">
          Bureau of Transportation Statistics <ExternalLink size={14} />
        </a>
      </div>
    </Modal>
  )
}
