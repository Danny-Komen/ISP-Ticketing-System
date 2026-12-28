
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
    Activity,
    AlertCircle,
    CheckCircle2,
    Clock3,
    MessageSquare,
    RefreshCw,
    Ticket,
    Wrench,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

type TechnicianProfile = {
    id: string
    full_name: string
}

type TicketRecord = {
    id: string
    ticket_number: string
    title: string
    description: string
    status: string
    priority: string
    created_at: string
    due_at: string | null
    region_id: string
}

type Region = {
    id: string
    name: string
}

type TicketNote = {
    id: string
    ticket_id: string
    author_id: string
    comment: string
    internal_note: boolean
    created_at: string
}

const statusStyles: Record<string, string> = {
    assigned: 'bg-indigo-500/10 text-indigo-400',
    acknowledged: 'bg-cyan-500/10 text-cyan-400',
    in_progress: 'bg-amber-500/10 text-amber-400',
    pending: 'bg-orange-500/10 text-orange-400',
    resolved: 'bg-emerald-500/10 text-emerald-400',
}

const priorityStyles: Record<string, string> = {
    P1: 'text-red-400',
    P2: 'text-orange-400',
    P3: 'text-amber-400',
    P4: 'text-slate-400',
}

function formatStatus(status: string) {
    return status.replaceAll('_', ' ')
}

function formatDate(date: string) {
    return new Date(date).toLocaleString('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

export default function Technician({
    profile,
}: {
    profile: TechnicianProfile
    onLogout: () => void
}) {
    const [tickets, setTickets] = useState<TicketRecord[]>([])
    const [regions, setRegions] = useState<Region[]>([])
    const [ticketNotes, setTicketNotes] = useState<TicketNote[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [selectedTicket, setSelectedTicket] = useState<string | null>(null)
    const [note, setNote] = useState('')
    const [saving, setSaving] = useState(false)


    const loadTickets = useCallback(async (refresh = false) => {
        if (refresh) {
            setRefreshing(true)
        } else {
            setLoading(true)
        }

        setError('')

        try {
            const [ticketResult, regionResult] = await Promise.all([
                supabase
                    .from('tickets')
                    .select(
                        'id, ticket_number, title, description, status, priority, created_at, due_at, region_id'
                    )
                    .eq('assigned_to', profile.id)
                    .order('created_at', { ascending: false }),

                supabase
                    .from('regions')
                    .select('id, name')
                    .order('name'),
            ])

            if (ticketResult.error) throw ticketResult.error
            if (regionResult.error) throw regionResult.error

            const loadedTickets = (ticketResult.data || []) as TicketRecord[]

            setTickets(loadedTickets)
            setRegions(regionResult.data || [])

            if (loadedTickets.length > 0) {
                const { data: notesData, error: notesError } = await supabase
                    .from('ticket_comments')
                    .select('id, ticket_id, author_id, comment, internal_note, created_at')
                    .in(
                        'ticket_id',
                        loadedTickets.map(ticket => ticket.id)
                    )
                    .order('created_at', { ascending: true })

                if (notesError) throw notesError

                setTicketNotes(notesData || [])
            } else {
                setTicketNotes([])
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load assigned tickets.'
            )
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [profile.id])

    useEffect(() => {
        void loadTickets()
    }, [loadTickets])

    async function updateStatus(ticketId: string, newStatus: string) {
        setSaving(true)
        setError('')
        setMessage('')

        try {
            const { error: updateError } = await supabase.rpc(
                'technician_update_ticket_status',
                {
                    p_ticket_id: ticketId,
                    p_new_status: newStatus,
                }
            )

            if (updateError) throw updateError

            setMessage(`Ticket successfully updated to ${formatStatus(newStatus)}.`)
            await loadTickets(true)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update ticket status.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function addNote(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        if (!selectedTicket || !note.trim()) return

        setSaving(true)
        setError('')
        setMessage('')

        try {
            const { error: noteError } = await supabase.rpc(
                'technician_add_ticket_note',
                {
                    p_ticket_id: selectedTicket,
                    p_comment: note.trim(),
                }
            )

            if (noteError) throw noteError

            setNote('')
            setMessage('Work note added successfully.')
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to add work note.'
            )
        } finally {
            setSaving(false)
        }
    }

    const openTickets = tickets.filter(
        ticket => !['resolved', 'closed'].includes(ticket.status)
    ).length

    const criticalTickets = tickets.filter(
        ticket => ticket.priority === 'P1' &&
            !['resolved', 'closed'].includes(ticket.status)
    ).length

    const inProgressTickets = tickets.filter(
        ticket => ticket.status === 'in_progress'
    ).length

    function renderActions(ticket: TicketRecord) {
        switch (ticket.status) {
            case 'assigned':
                return (
                    <button
                        disabled={saving}
                        onClick={() => void updateStatus(ticket.id, 'acknowledged')}
                        className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                    >
                        Acknowledge ticket
                    </button>
                )

            case 'acknowledged':
                return (
                    <button
                        disabled={saving}
                        onClick={() => void updateStatus(ticket.id, 'in_progress')}
                        className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                    >
                        Start work
                    </button>
                )

            case 'in_progress':
                return (
                    <div className="flex flex-wrap gap-2">
                        <button
                            disabled={saving}
                            onClick={() => void updateStatus(ticket.id, 'pending')}
                            className="rounded-lg border border-orange-500/40 px-4 py-2 text-sm font-semibold text-orange-400 hover:bg-orange-500/10 disabled:opacity-50"
                        >
                            Mark pending
                        </button>
                        <button
                            disabled={saving}
                            onClick={() => void updateStatus(ticket.id, 'resolved')}
                            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                            Resolve ticket
                        </button>
                    </div>
                )

            case 'pending':
                return (
                    <div className="flex flex-wrap gap-2">
                        <button
                            disabled={saving}
                            onClick={() => void updateStatus(ticket.id, 'in_progress')}
                            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                        >
                            Resume work
                        </button>
                        <button
                            disabled={saving}
                            onClick={() => void updateStatus(ticket.id, 'resolved')}
                            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                            Resolve ticket
                        </button>
                    </div>
                )

            default:
                return (
                    <span className="text-sm text-emerald-400">
                        <CheckCircle2 className="mr-1 inline" size={16} />
                        Awaiting operator review
                    </span>
                )
        }
    }

    return (
        <main className="mx-auto max-w-7xl space-y-7 p-5 md:p-8">
            <section className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-sm font-medium text-emerald-400">
                        Technician workspace
                    </p>
                    <h2 className="mt-1 text-2xl font-bold md:text-3xl">
                        Good day, {profile.full_name.split(' ')[0]}
                    </h2>
                    <p className="mt-2 text-sm text-slate-400">
                        Manage your assigned network service requests.
                    </p>
                </div>

                <button
                    onClick={() => void loadTickets(true)}
                    disabled={refreshing}
                    className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                    <RefreshCw
                        size={16}
                        className={refreshing ? 'animate-spin' : ''}
                    />
                    Refresh
                </button>
            </section>

            {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
                    <AlertCircle className="mr-2 inline" size={18} />
                    {error}
                </div>
            )}

            {message && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
                    <CheckCircle2 className="mr-2 inline" size={18} />
                    {message}
                </div>
            )}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    {
                        label: 'Assigned tickets',
                        value: tickets.length,
                        icon: Ticket,
                        color: 'text-blue-400',
                    },
                    {
                        label: 'Open tickets',
                        value: openTickets,
                        icon: Clock3,
                        color: 'text-amber-400',
                    },
                    {
                        label: 'Critical tickets',
                        value: criticalTickets,
                        icon: AlertCircle,
                        color: 'text-red-400',
                    },
                    {
                        label: 'In progress',
                        value: inProgressTickets,
                        icon: Activity,
                        color: 'text-emerald-400',
                    },
                ].map(metric => {
                    const Icon = metric.icon

                    return (
                        <div
                            key={metric.label}
                            className="rounded-xl border border-slate-800 bg-slate-900 p-5"
                        >
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-slate-400">{metric.label}</p>
                                <Icon className={metric.color} size={21} />
                            </div>
                            <p className="mt-4 text-3xl font-bold tabular-nums">
                                {loading ? '—' : metric.value}
                            </p>
                        </div>
                    )
                })}
            </section>

            <section className="space-y-4">
                <div>
                    <h3 className="text-lg font-bold">My assigned tickets</h3>
                    <p className="mt-1 text-sm text-slate-500">
                        Service requests assigned to your account.
                    </p>
                </div>

                {loading ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
                        <Activity className="mx-auto mb-3 animate-pulse" size={25} />
                        Loading your tickets...
                    </div>
                ) : tickets.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-900 px-5 py-14 text-center">
                        <Ticket className="mx-auto text-slate-500" size={35} />
                        <h4 className="mt-4 font-semibold">No assigned tickets</h4>
                        <p className="mt-2 text-sm text-slate-500">
                            Tickets assigned to you will appear here.
                        </p>
                    </div>
                ) : (
                    tickets.map(ticket => (
                        <article
                            key={ticket.id}
                            className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="font-semibold text-emerald-400">
                                            {ticket.ticket_number}
                                        </span>
                                        <span
                                            className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${statusStyles[ticket.status] || 'bg-slate-700 text-slate-300'
                                                }`}
                                        >
                                            {formatStatus(ticket.status)}
                                        </span>
                                    </div>

                                    <h4 className="mt-3 text-lg font-bold">
                                        {ticket.title}
                                    </h4>

                                    <p className="mt-2 text-sm leading-6 text-slate-400">
                                        {ticket.description}
                                    </p>

                                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                                        <span>
                                            Region: {regions.find(region => region.id === ticket.region_id)?.name || 'Unknown'}
                                        </span>
                                        <span className={priorityStyles[ticket.priority] || ''}>
                                            Priority: {ticket.priority}
                                        </span>
                                        <span>Created: {formatDate(ticket.created_at)}</span>
                                        {ticket.due_at && (
                                            <span>Due: {formatDate(ticket.due_at)}</span>
                                        )}
                                    </div>
                                </div>

                                <Wrench className="text-emerald-400" size={22} />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-5 py-4">
                                <button
                                    onClick={() => {
                                        setSelectedTicket(
                                            selectedTicket === ticket.id ? null : ticket.id
                                        )
                                        setNote('')
                                    }}
                                    className="flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-emerald-400"
                                >
                                    <MessageSquare size={17} />
                                    Add work note
                                </button>

                                {renderActions(ticket)}
                            </div>

                            <div className="border-t border-slate-800 px-5 py-4">
                                <h5 className="mb-3 text-sm font-semibold text-slate-300">
                                    Ticket notes
                                </h5>

                                {ticketNotes.filter(item => item.ticket_id === ticket.id).length === 0 ? (
                                    <p className="text-sm text-slate-500">
                                        No notes recorded yet.
                                    </p>
                                ) : (
                                    <div className="space-y-3">
                                        {ticketNotes
                                            .filter(item => item.ticket_id === ticket.id)
                                            .map(item => (
                                                <div
                                                    key={item.id}
                                                    className="rounded-lg border border-slate-800 bg-slate-950/50 p-3"
                                                >
                                                    <div className="mb-2 flex items-center justify-between gap-3">
                                                        <span className="text-xs font-medium text-emerald-400">
                                                            {item.internal_note ? 'Internal note' : 'Comment'}
                                                        </span>

                                                        <span className="text-xs text-slate-500">
                                                            {formatDate(item.created_at)}
                                                        </span>
                                                    </div>

                                                    <p className="text-sm leading-6 text-slate-300">
                                                        {item.comment}
                                                    </p>
                                                </div>
                                            ))}
                                    </div>
                                )}
                            </div>

                            {selectedTicket === ticket.id && (
                                <form
                                    onSubmit={addNote}
                                    className="space-y-3 border-t border-slate-800 bg-slate-950/50 p-5"
                                >
                                    <label className="block text-sm font-semibold">
                                        Internal work note
                                    </label>

                                    <textarea
                                        required
                                        maxLength={5000}
                                        rows={3}
                                        value={note}
                                        onChange={event => setNote(event.target.value)}
                                        placeholder="Describe the work performed, findings or next steps..."
                                        className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-white outline-none focus:border-emerald-400"
                                    />

                                    <button
                                        type="submit"
                                        disabled={saving || !note.trim()}
                                        className="rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                                    >
                                        {saving ? 'Saving...' : 'Save Work Note'}
                                    </button>
                                </form>
                            )}
                        </article>
                    ))
                )}
            </section>

            <footer className="border-t border-slate-800 pt-5 text-xs text-slate-500">
                Beesmart Bedak Networks · Technician workspace
            </footer>
        </main>
    )
}
