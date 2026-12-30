import {
  DndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  PointerSensor,
  type DragEndEvent,
} from '@dnd-kit/core'
import type { Lead, LeadStatus } from '../lib/types'
import { waLink, callLink, relativeTime, waRecency } from '../lib/dates'
import { isFollowupDue, leadStatusLabel } from '../lib/leads'

// "lost" sits between "quoted" and "booked" per how the team actually works
// the board; "cold" sits right after "new".
const COLUMNS: LeadStatus[] = ['new', 'cold', 'contacted', 'quoted', 'lost', 'booked', 'done']

const WA_RECENCY_TITLE: Record<ReturnType<typeof waRecency>, string> = {
  green: 'וואטסאפ נשלח בימיים האחרונים',
  orange: 'לא נשלח וואטסאפ בשבוע האחרון',
  red: 'לא נשלח וואטסאפ 3 שבועות ומעלה',
  gray: 'עוד לא נשלח וואטסאפ',
}

export default function LeadsBoard({
  leads,
  onStatusChange,
  onOpenLead,
  onConvert,
  onWhatsAppClick,
}: {
  leads: Lead[]
  onStatusChange: (id: string, status: LeadStatus) => void
  onOpenLead: (lead: Lead) => void
  onConvert: (lead: Lead) => void
  onWhatsAppClick: (id: string) => void
}) {
  // Without a distance constraint, dnd-kit treats any pointer movement (even
  // a click's natural 1-2px jitter) as a drag, which swallows onClick on the
  // card. Requiring 8px of movement before a drag activates lets plain
  // clicks (open lead) and real drags (change status) coexist.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over) return
    const newStatus = over.id as LeadStatus
    const lead = leads.find((l) => l.id === active.id)
    if (lead && lead.status !== newStatus) {
      onStatusChange(lead.id, newStatus)
    }
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="board">
        {COLUMNS.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            leads={leads.filter((l) => l.status === status)}
            onOpenLead={onOpenLead}
            onConvert={onConvert}
            onWhatsAppClick={onWhatsAppClick}
          />
        ))}
      </div>
    </DndContext>
  )
}

function BoardColumn({
  status,
  leads,
  onOpenLead,
  onConvert,
  onWhatsAppClick,
}: {
  status: LeadStatus
  leads: Lead[]
  onOpenLead: (lead: Lead) => void
  onConvert: (lead: Lead) => void
  onWhatsAppClick: (id: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <div ref={setNodeRef} className={`board-column board-column-${status}${isOver ? ' board-column-over' : ''}`}>
      <div className="board-column-header">
        <span className={`status-badge status-${status}`}>{leadStatusLabel(status)}</span>
        <span className="board-column-count">{leads.length}</span>
      </div>
      <div className="board-column-cards">
        {leads.map((lead) => (
          <BoardCard
            key={lead.id}
            lead={lead}
            onOpen={onOpenLead}
            onConvert={onConvert}
            onWhatsAppClick={onWhatsAppClick}
          />
        ))}
      </div>
    </div>
  )
}

function BoardCard({
  lead,
  onOpen,
  onConvert,
  onWhatsAppClick,
}: {
  lead: Lead
  onOpen: (lead: Lead) => void
  onConvert: (lead: Lead) => void
  onWhatsAppClick: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: lead.id })
  const wa = waLink(lead.phone)
  const call = callLink(lead.phone)
  const canConvert = !lead.customer_id && lead.status !== 'lost'
  const followupDue = isFollowupDue(lead)
  const recency = waRecency(lead.last_wa_click_at)

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 10,
      }
    : undefined

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? 'board-card board-card-dragging' : 'board-card'}
      {...listeners}
      {...attributes}
    >
      <div className="board-card-main" onClick={() => onOpen(lead)}>
        <span className="board-card-name">
          {followupDue && <span className="urgency-dot" title="מעקב לביצוע" />}
          {lead.name ?? 'ליד ללא שם'}
        </span>
        <span className="board-card-meta">
          {[lead.city, lead.service_interest].filter(Boolean).join(' · ')}
        </span>
        <span className="board-card-source">
          {[lead.source, relativeTime(lead.created_at)].filter(Boolean).join(' · ')}
        </span>
      </div>
      <div className="board-card-actions">
        {call && (
          <a
            className="reminder-row-call"
            href={call}
            onClick={(e) => e.stopPropagation()}
            title="התקשר"
          >
            התקשר
          </a>
        )}
        {wa && (
          <a
            className="reminder-row-wa"
            href={wa}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              e.stopPropagation()
              onWhatsAppClick(lead.id)
            }}
          >
            WhatsApp
          </a>
        )}
        <span className={`wa-dot wa-dot-${recency}`} title={WA_RECENCY_TITLE[recency]} />
        {lead.customer_id && <span className="converted-badge">הומר</span>}
        {canConvert && (
          <button
            className="btn-secondary board-card-convert"
            onClick={(e) => {
              e.stopPropagation()
              onConvert(lead)
            }}
          >
            המרה
          </button>
        )}
      </div>
    </div>
  )
}
