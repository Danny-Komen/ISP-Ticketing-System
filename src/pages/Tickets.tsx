
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Region = {
  id: string
  name: string
}

type Technician = {
  id: string
  full_name: string
}

export default function Tickets({
  onCreated,
}: {
  onCreated?: () => void
} = {}) {
  const [regions, setRegions] = useState<Region[]>([])
  const [technicians, setTechnicians] = useState<Technician[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [regionId, setRegionId] = useState('')
  const [priority, setPriority] = useState('P3')
  const [assignedTo, setAssignedTo] = useState('')

  useEffect(() => {
    loadFormData()
  }, [])

  async function loadFormData() {
    setLoading(true)
    setError('')

    const [regionResult, technicianResult] = await Promise.all([
      supabase
        .from('regions')
        .select('id, name')
        .eq('active', true)
        .order('name'),

      supabase
        .from('profiles')
        .select('id, full_name')
        .eq('role', 'technician')
        .eq('active', true)
        .order('full_name'),
    ])

    if (regionResult.error || technicianResult.error) {
      setError(
        regionResult.error?.message ||
        technicianResult.error?.message ||
        'Unable to load form data.'
      )
    } else {
      setRegions(regionResult.data || [])
      setTechnicians(technicianResult.data || [])
    }

    setLoading(false)
  }


  async function createTicket(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')

    try {
      const { data, error: rpcError } = await supabase.rpc('create_ticket', {
        p_title: title.trim(),
        p_description: description.trim(),
        p_region_id: regionId,
        p_priority: priority,
        p_assigned_to: assignedTo || null,
      })

      if (rpcError) {
        throw rpcError
      }

      const createdTicket = data?.[0]

      if (!createdTicket) {
        throw new Error('Ticket creation returned no confirmation.')
      }

      setMessage(
        `Ticket ${createdTicket.created_ticket_number} created successfully. Status: ${createdTicket.created_ticket_status}.`
      )

      setTitle('')
      setDescription('')
      setRegionId('')
      setPriority('P3')
      setAssignedTo('')
      onCreated?.()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while creating the ticket.'
      )
    } finally {
      setSaving(false)
    }
  }


  if (loading) {
    return <div className="p-8 text-slate-500">Loading ticket form...</div>
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
          Beesmart Operations
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">
          Create New Ticket
        </h1>
        <p className="mt-2 text-slate-500">
          Record a network issue and assign it to a technician.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {message}
        </div>
      )}

      <form
        onSubmit={createTicket}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Ticket Title
          </label>
          <input
            required
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Customer experiencing intermittent connectivity"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Issue Description
          </label>
          <textarea
            required
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the reported problem, affected equipment and troubleshooting already attempted..."
            className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Region
            </label>
            <select
              required
              value={regionId}
              onChange={(e) => setRegionId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3"
            >
              <option value="">Select region</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3"
            >
              <option value="P1">P1 — Critical</option>
              <option value="P2">P2 — High</option>
              <option value="P3">P3 — Medium</option>
              <option value="P4">P4 — Low</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Assign Technician
          </label>
          <select
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3"
          >
            <option value="">Leave unassigned</option>
            {technicians.map((technician) => (
              <option key={technician.id} value={technician.id}>
                {technician.full_name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-5">
          <button
            type="submit"
            disabled={saving || regions.length === 0}
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Creating Ticket...' : 'Create Ticket'}
          </button>
        </div>
      </form>
    </div>
  )
}
