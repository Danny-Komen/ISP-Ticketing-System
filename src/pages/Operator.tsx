
import Tickets from './Tickets'
import { Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
    Search,
    RefreshCw,
    Clock3,
    AlertCircle,
    CheckCircle2,
    UserRound,
    MessageSquare,
    History,
    X,
    ArrowRightLeft,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

type OperatorProfile = {
    id: string
    full_name: string
}

type Ticket = {
    id: string
    ticket_number: string
    title: string
    description: string
    region_id: string
    priority: string
    status: string
    assigned_to: string | null
    due_at: string | null
    acknowledged_at: string | null
    resolved_at: string | null
    closed_at: string | null
    resolution_notes: string | null
    created_at: string
    updated_at: string
}

type Region = {
    id: string
    name: string
}

type Technician = {
    id: string
    full_name: string
}

type Comment = {
    id: string
    ticket_id: string
    author_id: string
    comment: string
    internal_note: boolean
    created_at: string
}

type TicketEvent = {
    id: string
    ticket_id: string
    actor_id: string | null
    event_type: string
    old_value: unknown
    new_value: unknown
    created_at: string
}

type Assignment = {
    id: string
    ticket_id: string
    assigned_to: string | null
    assigned_by: string | null
    assigned_at: string
}

type FilterStatus =
    | 'all'
    | 'new'
    | 'assigned'
    | 'acknowledged'
    | 'in_progress'
    | 'pending'
    | 'resolved'
    | 'closed'

const statusLabels: Record<string, string> = {
    new: 'New',
    assigned: 'Assigned',
    acknowledged: 'Acknowledged',
    in_progress: 'In progress',
    pending: 'Pending',
    resolved: 'Resolved',
    closed: 'Closed',
}

const priorityColors: Record<string, string> = {
    P1: 'text-red-400 bg-red-500/10 border-red-500/20',
    P2: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
    P3: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
    P4: 'text-slate-400 bg-slate-500/10 border-slate-500/20',
}

function formatDate(value: string | null) {
    if (!value) return '—'
    return new Date(value).toLocaleString()
}

function getSlaStatus(ticket: Ticket) {
    if (
        ticket.status === 'resolved' ||
        ticket.status === 'closed' ||
        !ticket.due_at
    ) {
        return { label: 'SLA stopped', color: 'text-slate-400' }
    }

    const remaining = new Date(ticket.due_at).getTime() - Date.now()

    if (remaining < 0) {
        return { label: 'Overdue', color: 'text-red-400' }
    }

    if (remaining < 60 * 60 * 1000) {
        return { label: 'Due soon', color: 'text-yellow-400' }
    }

    return { label: 'Within SLA', color: 'text-emerald-400' }
}

export default function Operator({ profile }: { profile: OperatorProfile }) {
    const [tickets, setTickets] = useState<Ticket[]>([])
    const [regions, setRegions] = useState<Region[]>([])
    const [technicians, setTechnicians] = useState<Technician[]>([])
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null)
    const [showCreateForm, setShowCreateForm] = useState(false)

    const [comments, setComments] = useState<Comment[]>([])
    const [events, setEvents] = useState<TicketEvent[]>([])
    const [assignments, setAssignments] = useState<Assignment[]>([])

    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState<FilterStatus>('all')
    const [priorityFilter, setPriorityFilter] = useState('all')
    const [regionFilter, setRegionFilter] = useState('all')

    const [assignedTo, setAssignedTo] = useState('')
    const [note, setNote] = useState('')

    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    const loadTickets = useCallback(async () => {
        const { data, error: queryError } = await supabase
            .from('tickets')
            .select(
                'id,ticket_number,title,description,region_id,priority,status,assigned_to,due_at,acknowledged_at,resolved_at,closed_at,resolution_notes,created_at,updated_at',
            )
            .order('created_at', { ascending: false })

        if (queryError) throw queryError

        const loadedTickets = (data ?? []) as Ticket[]
        setTickets(loadedTickets)

        setSelectedTicket((current) => {
            if (!current) return current
            return loadedTickets.find((ticket) => ticket.id === current.id) ?? null
        })
    }, [])

    const loadInitialData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const [regionResult, technicianResult] = await Promise.all([
                supabase
                    .from('regions')
                    .select('id,name')
                    .order('name'),
                supabase
                    .from('profiles')
                    .select('id,full_name')
                    .eq('role', 'technician')
                    .eq('active', true)
                    .order('full_name'),
            ])

            if (regionResult.error) throw regionResult.error
            if (technicianResult.error) throw technicianResult.error

            setRegions((regionResult.data ?? []) as Region[])
            setTechnicians((technicianResult.data ?? []) as Technician[])

            await loadTickets()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load operator workspace.')
        } finally {
            setLoading(false)
        }
    }, [loadTickets])

    const loadTicketDetails = useCallback(async (ticket: Ticket) => {
        setSelectedTicket(ticket)
        setAssignedTo(ticket.assigned_to ?? '')
        setNote('')
        setMessage('')
        setError('')

        const [commentResult, eventResult, assignmentResult] = await Promise.all([
            supabase
                .from('ticket_comments')
                .select('id,ticket_id,author_id,comment,internal_note,created_at')
                .eq('ticket_id', ticket.id)
                .order('created_at', { ascending: false }),
            supabase
                .from('ticket_events')
                .select('id,ticket_id,actor_id,event_type,old_value,new_value,created_at')
                .eq('ticket_id', ticket.id)
                .order('created_at', { ascending: false }),
            supabase
                .from('ticket_assignments')
                .select('id,ticket_id,assigned_to,assigned_by,assigned_at')
                .eq('ticket_id', ticket.id)
                .order('assigned_at', { ascending: false }),
        ])

        if (commentResult.error) {
            setError(commentResult.error.message)
            return
        }
        if (eventResult.error) {
            setError(eventResult.error.message)
            return
        }
        if (assignmentResult.error) {
            setError(assignmentResult.error.message)
            return
        }

        setComments((commentResult.data ?? []) as Comment[])
        setEvents((eventResult.data ?? []) as TicketEvent[])
        setAssignments((assignmentResult.data ?? []) as Assignment[])
    }, [])

    useEffect(() => {
        void loadInitialData()
    }, [loadInitialData])

    const filteredTickets = useMemo(() => {
        const term = search.trim().toLowerCase()

        return tickets.filter((ticket) => {
            const matchesSearch =
                !term ||
                ticket.ticket_number.toLowerCase().includes(term) ||
                ticket.title.toLowerCase().includes(term) ||
                ticket.description.toLowerCase().includes(term)

            const matchesStatus =
                statusFilter === 'all' || ticket.status === statusFilter

            const matchesPriority =
                priorityFilter === 'all' || ticket.priority === priorityFilter

            const matchesRegion =
                regionFilter === 'all' || ticket.region_id === regionFilter

            return matchesSearch && matchesStatus && matchesPriority && matchesRegion
        })
    }, [tickets, search, statusFilter, priorityFilter, regionFilter])

    const regionName = (regionId: string) =>
        regions.find((region) => region.id === regionId)?.name ?? 'Unknown region'

    const technicianName = (technicianId: string | null) => {
        if (!technicianId) return 'Unassigned'
        return technicians.find((technician) => technician.id === technicianId)?.full_name
            ?? 'Technician'
    }

    const refresh = async () => {
        setMessage('')
        setError('')

        try {
            await loadTickets()

            if (selectedTicket) {
                const latest = await supabase
                    .from('tickets')
                    .select(
                        'id,ticket_number,title,description,region_id,priority,status,assigned_to,due_at,acknowledged_at,resolved_at,closed_at,resolution_notes,created_at,updated_at',
                    )
                    .eq('id', selectedTicket.id)
                    .single()

                if (latest.error) throw latest.error
                await loadTicketDetails(latest.data as Ticket)
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Refresh failed.')
        }
    }

    const saveAssignment = async (event: FormEvent) => {
        event.preventDefault()
        if (!selectedTicket) return

        if ((selectedTicket.assigned_to ?? '') === assignedTo) {
            setMessage('No assignment changes to save.')
            return
        }

        setSaving(true)
        setError('')
        setMessage('')

        try {
            const { error: updateError } = await supabase
                .from('tickets')
                .update({ assigned_to: assignedTo || null })
                .eq('id', selectedTicket.id)

            if (updateError) throw updateError

            setMessage('Technician assignment updated successfully.')
            await refresh()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update assignment.')
        } finally {
            setSaving(false)
        }
    }

    const addNote = async (event: FormEvent) => {
        event.preventDefault()
        if (!selectedTicket || !note.trim()) return

        setSaving(true)
        setError('')
        setMessage('')

        try {
            const { error: insertError } = await supabase
                .from('ticket_comments')
                .insert({
                    ticket_id: selectedTicket.id,
                    author_id: profile.id,
                    comment: note.trim(),
                    internal_note: true,
                })

            if (insertError) throw insertError

            setNote('')
            setMessage('Internal note added.')
            await loadTicketDetails(selectedTicket)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not add note.')
        } finally {
            setSaving(false)
        }
    }

    const reviewResolution = async (newStatus: 'closed' | 'in_progress') => {
        if (!selectedTicket) return

        const confirmation =
            newStatus === 'closed'
                ? 'Approve this resolution and close the ticket?'
                : 'Return this ticket to in progress?'

        if (!window.confirm(confirmation)) return

        setSaving(true)
        setError('')
        setMessage('')

        try {
            const updates =
                newStatus === 'closed'
                    ? { status: 'closed', closed_at: new Date().toISOString() }
                    : { status: 'in_progress' }

            const { error: updateError } = await supabase
                .from('tickets')
                .update(updates)
                .eq('id', selectedTicket.id)

            if (updateError) throw updateError

            setMessage(
                newStatus === 'closed'
                    ? 'Ticket approved and closed.'
                    : 'Ticket returned to the technician.',
            )

            await refresh()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update ticket status.')
        } finally {
            setSaving(false)
        }
    }

    const openTickets = tickets.filter(
        (ticket) => !['resolved', 'closed'].includes(ticket.status),
    ).length

    const overdueTickets = tickets.filter(
        (ticket) => getSlaStatus(ticket).label === 'Overdue',
    ).length

    if (loading) {
        return (
            <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
                Loading operator workspace...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-slate-950 p-4 text-slate-100 md:p-6">
            <div className="mx-auto max-w-[1600px] space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-sm text-emerald-400">Beesmart Operations</p>
                        <h1 className="mt-1 text-2xl font-bold">Call Centre Workspace</h1>
                        <p className="mt-1 text-sm text-slate-400">
                            Welcome, {profile.full_name}
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={() => setShowCreateForm((current) => !current)}
                            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500"
                        >
                            <Plus size={16} />
                            {showCreateForm ? 'Hide form' : 'Create Ticket'}
                        </button>

                        <button
                            onClick={() => void refresh()}
                            disabled={saving}
                            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
                        >
                            <RefreshCw size={16} />
                            Refresh
                        </button>
                    </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <p className="text-sm text-slate-400">Total tickets</p>
                        <p className="mt-2 text-3xl font-bold">{tickets.length}</p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <p className="text-sm text-slate-400">Open tickets</p>
                        <p className="mt-2 text-3xl font-bold text-emerald-400">
                            {openTickets}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <p className="text-sm text-slate-400">Overdue tickets</p>
                        <p className="mt-2 text-3xl font-bold text-red-400">
                            {overdueTickets}
                        </p>
                    </div>
                </div>

                {showCreateForm && (
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="font-semibold">Create a new ticket</h2>
                            <button
                                onClick={() => setShowCreateForm(false)}
                                className="text-sm text-slate-400 hover:text-white"
                            >
                                Close
                            </button>
                        </div>

                        <Tickets
                            onCreated={() => {
                                setShowCreateForm(false)
                                void refresh()
                            }}
                        />
                    </div>
                )}

                {error && (
                    <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                        <AlertCircle size={18} className="mt-0.5 shrink-0" />
                        {error}
                    </div>
                )}

                {message && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
                        <CheckCircle2 size={18} />
                        {message}
                    </div>
                )}

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.9fr)]">
                    <section className="min-w-0 rounded-xl border border-slate-800 bg-slate-900">
                        <div className="border-b border-slate-800 p-4">
                            <h2 className="font-semibold">Ticket queue</h2>

                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                                <div className="relative">
                                    <Search
                                        size={17}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                                    />
                                    <input
                                        value={search}
                                        onChange={(event) => setSearch(event.target.value)}
                                        placeholder="Search tickets..."
                                        className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-10 pr-3 text-sm outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <select
                                    value={statusFilter}
                                    onChange={(event) =>
                                        setStatusFilter(event.target.value as FilterStatus)
                                    }
                                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                                >
                                    <option value="all">All statuses</option>
                                    {Object.entries(statusLabels).map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>

                                <select
                                    value={priorityFilter}
                                    onChange={(event) => setPriorityFilter(event.target.value)}
                                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                                >
                                    <option value="all">All priorities</option>
                                    <option value="P1">P1 - Critical</option>
                                    <option value="P2">P2 - High</option>
                                    <option value="P3">P3 - Medium</option>
                                    <option value="P4">P4 - Low</option>
                                </select>

                                <select
                                    value={regionFilter}
                                    onChange={(event) => setRegionFilter(event.target.value)}
                                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                                >
                                    <option value="all">All regions</option>
                                    {regions.map((region) => (
                                        <option key={region.id} value={region.id}>
                                            {region.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="max-h-[760px] overflow-y-auto">
                            {filteredTickets.length === 0 ? (
                                <div className="p-10 text-center text-sm text-slate-500">
                                    No tickets match your filters.
                                </div>
                            ) : (
                                filteredTickets.map((ticket) => {
                                    const sla = getSlaStatus(ticket)
                                    const active = selectedTicket?.id === ticket.id

                                    return (
                                        <button
                                            key={ticket.id}
                                            onClick={() => void loadTicketDetails(ticket)}
                                            className={`w-full border-b border-slate-800 p-4 text-left transition hover:bg-slate-800/70 ${active ? 'bg-slate-800' : ''
                                                }`}
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-xs font-semibold text-emerald-400">
                                                    {ticket.ticket_number}
                                                </span>
                                                <span
                                                    className={`rounded-md border px-2 py-1 text-xs ${priorityColors[ticket.priority] ?? priorityColors.P4
                                                        }`}
                                                >
                                                    {ticket.priority}
                                                </span>
                                            </div>

                                            <h3 className="mt-2 font-medium">{ticket.title}</h3>

                                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400">
                                                <span>{regionName(ticket.region_id)}</span>
                                                <span>{statusLabels[ticket.status] ?? ticket.status}</span>
                                                <span>{technicianName(ticket.assigned_to)}</span>
                                            </div>

                                            <div className="mt-3 flex items-center justify-between text-xs">
                                                <span className={sla.color}>
                                                    <Clock3 size={13} className="mr-1 inline" />
                                                    {sla.label}
                                                </span>
                                                <span className="text-slate-500">
                                                    {formatDate(ticket.created_at)}
                                                </span>
                                            </div>
                                        </button>
                                    )
                                })
                            )}
                        </div>
                    </section>

                    <section className="min-w-0 space-y-5">
                        {!selectedTicket ? (
                            <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
                                <MessageSquare size={32} className="text-slate-600" />
                                <h2 className="mt-4 font-semibold">Select a ticket</h2>
                                <p className="mt-2 text-sm text-slate-500">
                                    Choose a ticket from the queue to view its details and manage it.
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-semibold text-emerald-400">
                                                {selectedTicket.ticket_number}
                                            </p>
                                            <h2 className="mt-2 text-xl font-bold">
                                                {selectedTicket.title}
                                            </h2>
                                        </div>

                                        <button
                                            onClick={() => setSelectedTicket(null)}
                                            title="Close details"
                                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>

                                    <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                                        {selectedTicket.description}
                                    </p>

                                    <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                                        <div>
                                            <p className="text-xs text-slate-500">Region</p>
                                            <p className="mt-1">{regionName(selectedTicket.region_id)}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-slate-500">Priority</p>
                                            <p className="mt-1">{selectedTicket.priority}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-slate-500">Status</p>
                                            <p className="mt-1">
                                                {statusLabels[selectedTicket.status] ?? selectedTicket.status}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-slate-500">SLA deadline</p>
                                            <p className="mt-1">{formatDate(selectedTicket.due_at)}</p>
                                        </div>
                                    </div>

                                    <div className="mt-5 rounded-lg bg-slate-950 p-3">
                                        <p className="text-xs text-slate-500">Current technician</p>
                                        <p className="mt-1 flex items-center gap-2 text-sm">
                                            <UserRound size={15} className="text-emerald-400" />
                                            {technicianName(selectedTicket.assigned_to)}
                                        </p>
                                    </div>

                                    <form onSubmit={saveAssignment} className="mt-5 space-y-3">
                                        <label className="block text-sm font-medium">
                                            Assign or reassign technician
                                        </label>
                                        <div className="flex gap-2">
                                            <select
                                                value={assignedTo}
                                                onChange={(event) => setAssignedTo(event.target.value)}
                                                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                                            >
                                                <option value="">Unassigned</option>
                                                {technicians.map((technician) => (
                                                    <option key={technician.id} value={technician.id}>
                                                        {technician.full_name}
                                                    </option>
                                                ))}
                                            </select>

                                            <button
                                                type="submit"
                                                disabled={saving}
                                                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
                                            >
                                                <ArrowRightLeft size={15} />
                                                Assign
                                            </button>
                                        </div>
                                    </form>

                                    {selectedTicket.status === 'resolved' && (
                                        <div className="mt-5 border-t border-slate-800 pt-5">
                                            <p className="mb-3 text-sm font-semibold">
                                                Resolution review
                                            </p>

                                            {selectedTicket.resolution_notes && (
                                                <p className="mb-4 rounded-lg bg-slate-950 p-3 text-sm text-slate-300">
                                                    {selectedTicket.resolution_notes}
                                                </p>
                                            )}

                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    onClick={() => void reviewResolution('closed')}
                                                    disabled={saving}
                                                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
                                                >
                                                    Approve and close
                                                </button>
                                                <button
                                                    onClick={() => void reviewResolution('in_progress')}
                                                    disabled={saving}
                                                    className="rounded-lg border border-orange-500/40 px-4 py-2 text-sm text-orange-300 hover:bg-orange-500/10 disabled:opacity-50"
                                                >
                                                    Return to technician
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                    <h3 className="flex items-center gap-2 font-semibold">
                                        <MessageSquare size={17} className="text-emerald-400" />
                                        Internal notes
                                    </h3>

                                    <form onSubmit={addNote} className="mt-4 space-y-3">
                                        <textarea
                                            value={note}
                                            onChange={(event) => setNote(event.target.value)}
                                            rows={3}
                                            placeholder="Add an internal note..."
                                            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm outline-none focus:border-emerald-500"
                                        />
                                        <button
                                            type="submit"
                                            disabled={saving || !note.trim()}
                                            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
                                        >
                                            Add internal note
                                        </button>
                                    </form>

                                    <div className="mt-5 space-y-3">
                                        {comments.length === 0 ? (
                                            <p className="text-sm text-slate-500">No notes recorded yet.</p>
                                        ) : (
                                            comments.map((comment) => (
                                                <div key={comment.id} className="rounded-lg bg-slate-950 p-3">
                                                    <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                                                        <span>{comment.internal_note ? 'Internal note' : 'Comment'}</span>
                                                        <span>{formatDate(comment.created_at)}</span>
                                                    </div>
                                                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">
                                                        {comment.comment}
                                                    </p>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                    <h3 className="flex items-center gap-2 font-semibold">
                                        <History size={17} className="text-emerald-400" />
                                        Ticket history
                                    </h3>

                                    <div className="mt-4 space-y-4">
                                        <div>
                                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                Assignment history
                                            </p>
                                            {assignments.length === 0 ? (
                                                <p className="text-sm text-slate-500">No assignment history.</p>
                                            ) : (
                                                assignments.map((assignment) => (
                                                    <div key={assignment.id} className="mb-2 rounded-lg bg-slate-950 p-3 text-sm">
                                                        <p>
                                                            Assigned to: {technicianName(assignment.assigned_to)}
                                                        </p>
                                                        <p className="mt-1 text-xs text-slate-500">
                                                            {formatDate(assignment.assigned_at)}
                                                        </p>
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        <div>
                                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                Ticket events
                                            </p>
                                            {events.length === 0 ? (
                                                <p className="text-sm text-slate-500">No events recorded.</p>
                                            ) : (
                                                events.map((item) => (
                                                    <div key={item.id} className="mb-2 rounded-lg bg-slate-950 p-3">
                                                        <p className="text-sm font-medium">{item.event_type.replaceAll('_', ' ')}</p>
                                                        <p className="mt-1 text-xs text-slate-500">
                                                            {formatDate(item.created_at)}
                                                        </p>
                                                        <p className="mt-2 break-all text-xs text-slate-400">
                                                            {item.new_value
                                                                ? JSON.stringify(item.new_value)
                                                                : 'No additional details'}
                                                        </p>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </div>
    )
}
