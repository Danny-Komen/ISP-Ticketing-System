
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
    Activity,
    RefreshCw,
    Search,
    UserPlus,
    Users as UsersIcon,
    Headset,
    Wrench,
    CheckCircle2,
    XCircle,
    Pencil,
    Power,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

type UserRole = 'admin' | 'operator' | 'technician'

type StaffMember = {
    id: string
    full_name: string
    role: UserRole
    phone: string | null
    active: boolean
    created_at: string
}

const roleLabels: Record<UserRole, string> = {
    admin: 'Administrator',
    operator: 'Call Centre Operator',
    technician: 'Technician',
}

export default function Users() {
    const [staff, setStaff] = useState<StaffMember[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [saving, setSaving] = useState(false)

    const [search, setSearch] = useState('')
    const [roleFilter, setRoleFilter] = useState('all')
    const [statusFilter, setStatusFilter] = useState('all')

    const [fullName, setFullName] = useState('')
    const [email, setEmail] = useState('')
    const [phone, setPhone] = useState('')
    const [role, setRole] = useState<UserRole>('technician')
    const [password, setPassword] = useState('')

    const [editingStaff, setEditingStaff] =
        useState<StaffMember | null>(null)

    const [editName, setEditName] = useState('')
    const [editPhone, setEditPhone] = useState('')
    const [managementSaving, setManagementSaving] = useState(false)

    const [message, setMessage] = useState('')
    const [error, setError] = useState('')

    const loadStaff = useCallback(async (showRefresh = false) => {
        if (showRefresh) {
            setRefreshing(true)
        } else {
            setLoading(true)
        }

        setError('')

        try {
            const { data, error: queryError } = await supabase
                .from('profiles')
                .select('id, full_name, role, phone, active, created_at')
                .order('created_at', { ascending: false })

            if (queryError) throw queryError

            setStaff((data || []) as StaffMember[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load staff accounts.'
            )
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [])

    useEffect(() => {
        void loadStaff()
    }, [loadStaff])

    const filteredStaff = useMemo(() => {
        const term = search.trim().toLowerCase()

        return staff.filter((person) => {
            const matchesSearch =
                !term ||
                person.full_name.toLowerCase().includes(term) ||
                person.phone?.toLowerCase().includes(term) ||
                person.role.toLowerCase().includes(term)

            const matchesRole =
                roleFilter === 'all' || person.role === roleFilter

            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && person.active) ||
                (statusFilter === 'inactive' && !person.active)

            return matchesSearch && matchesRole && matchesStatus
        })
    }, [staff, search, roleFilter, statusFilter])

    const activeCount = staff.filter((person) => person.active).length
    const technicianCount = staff.filter(
        (person) => person.active && person.role === 'technician'
    ).length
    const operatorCount = staff.filter(
        (person) => person.active && person.role === 'operator'
    ).length

    async function createUser(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        setSaving(true)
        setError('')
        setMessage('')

        try {
            const { data, error: functionError } =
                await supabase.functions.invoke('admin-create-user', {
                    body: {
                        full_name: fullName.trim(),
                        email: email.trim().toLowerCase(),
                        phone: phone.trim() || null,
                        role,
                        password,
                    },
                })

            if (functionError) {
                let details = functionError.message

                try {
                    const response = functionError.context as Response
                    const responseBody = await response.json()

                    if (responseBody?.error) {
                        details = responseBody.error
                    }
                } catch {
                    // Keep the original function error message.
                }

                throw new Error(details)
            }

            if (!data?.user_id) {
                throw new Error(
                    data?.error || 'The server did not confirm account creation.'
                )
            }

            setMessage(
                `${data.full_name} was successfully added as ${roleLabels[data.role as UserRole]}.`
            )

            setFullName('')
            setEmail('')
            setPhone('')
            setRole('technician')
            setPassword('')

            await loadStaff(true)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to create the user account.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function manageUser(payload: Record<string, unknown>) {
        const { data, error: functionError } =
            await supabase.functions.invoke('admin-manage-user', {
                body: payload,
            })

        if (functionError) {
            let details = functionError.message

            try {
                const response = functionError.context as Response
                const responseBody = await response.clone().json()

                if (responseBody?.error) {
                    details = responseBody.error
                }
            } catch {
                // Retain original error.
            }

            throw new Error(details)
        }

        if (data?.error) {
            throw new Error(data.error)
        }

        return data
    }

    function openEdit(person: StaffMember) {
        setEditingStaff(person)
        setEditName(person.full_name)
        setEditPhone(person.phone || '')
        setError('')
        setMessage('')
    }

    async function saveStaffDetails(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        if (!editingStaff) return

        setManagementSaving(true)
        setError('')
        setMessage('')

        try {
            const data = await manageUser({
                action: 'update_profile',
                user_id: editingStaff.id,
                full_name: editName.trim(),
                phone: editPhone.trim() || null,
            })

            setMessage(data.message || 'Staff details updated successfully.')
            setEditingStaff(null)

            await loadStaff(true)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update staff details.'
            )
        } finally {
            setManagementSaving(false)
        }
    }

    async function toggleStaffStatus(person: StaffMember) {
        const newStatus = !person.active

        const confirmed = window.confirm(
            newStatus
                ? `Activate ${person.full_name}'s account?`
                : `Deactivate ${person.full_name}'s account? They will be blocked from signing in.`
        )

        if (!confirmed) return

        setManagementSaving(true)
        setError('')
        setMessage('')

        try {
            const data = await manageUser({
                action: 'set_active',
                user_id: person.id,
                active: newStatus,
            })

            setMessage(
                data.message ||
                `Account ${newStatus ? 'activated' : 'deactivated'} successfully.`
            )

            await loadStaff(true)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to change account status.'
            )
        } finally {
            setManagementSaving(false)
        }
    }

    return (
        <div className="mx-auto max-w-7xl space-y-7 p-5 md:p-8">

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
                        Beesmart Administration
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">
                        User Management
                    </h1>
                    <p className="mt-2 text-slate-500">
                        Manage administrator, operator and technician accounts.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadStaff(true)}
                    disabled={refreshing || loading}
                    className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                    <RefreshCw
                        size={16}
                        className={refreshing ? 'animate-spin' : ''}
                    />
                    Refresh
                </button>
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

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SummaryCard
                    title="Total accounts"
                    value={staff.length}
                    icon={<UsersIcon size={20} />}
                />
                <SummaryCard
                    title="Active accounts"
                    value={activeCount}
                    icon={<Activity size={20} />}
                />
                <SummaryCard
                    title="Technicians"
                    value={technicianCount}
                    icon={<Wrench size={20} />}
                />
                <SummaryCard
                    title="Operators"
                    value={operatorCount}
                    icon={<Headset size={20} />}
                />
            </div>

            <div className="grid items-start gap-6 xl:grid-cols-[1fr_1.4fr]">

                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="mb-6">
                        <div className="flex items-center gap-2">
                            <UserPlus size={20} className="text-blue-600" />
                            <h2 className="text-lg font-bold text-slate-900">
                                Add New User
                            </h2>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            Create a staff account and assign its system role.
                        </p>
                    </div>

                    <form onSubmit={createUser} className="space-y-5">

                        <FormField label="Full Name">
                            <input
                                required
                                maxLength={150}
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="Enter staff member's name"
                                className="form-input"
                            />
                        </FormField>

                        <FormField label="Email Address">
                            <input
                                required
                                type="email"
                                maxLength={254}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="staff@example.com"
                                className="form-input"
                            />
                        </FormField>

                        <FormField label="Phone Number">
                            <input
                                type="tel"
                                maxLength={30}
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="e.g. 0712345678"
                                className="form-input"
                            />
                        </FormField>

                        <FormField label="System Role">
                            <select
                                value={role}
                                onChange={(e) => setRole(e.target.value as UserRole)}
                                className="form-input"
                            >
                                <option value="technician">Technician</option>
                                <option value="operator">Call Centre Operator</option>
                                <option value="admin">Administrator</option>
                            </select>
                        </FormField>

                        <FormField label="Temporary Password">
                            <input
                                required
                                type="password"
                                minLength={12}
                                maxLength={128}
                                autoComplete="new-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="At least 12 characters"
                                className="form-input"
                            />
                            <p className="mt-1 text-xs text-slate-500">
                                Set a unique temporary password and share it securely.
                            </p>
                        </FormField>

                        <button
                            type="submit"
                            disabled={saving}
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <UserPlus size={18} />
                            {saving ? 'Creating Account...' : 'Create User Account'}
                        </button>
                    </form>
                </section>

                <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    {editingStaff && (
                        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-5">
                            <div className="mb-4">
                                <h3 className="font-bold text-slate-900">
                                    Edit Staff Details
                                </h3>
                                <p className="mt-1 text-sm text-slate-600">
                                    Updating {editingStaff.full_name}
                                </p>
                            </div>

                            <form onSubmit={saveStaffDetails} className="space-y-4">
                                <FormField label="Full Name">
                                    <input
                                        required
                                        maxLength={150}
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        className="form-input"
                                    />
                                </FormField>

                                <FormField label="Phone Number">
                                    <input
                                        type="tel"
                                        maxLength={30}
                                        value={editPhone}
                                        onChange={(e) => setEditPhone(e.target.value)}
                                        placeholder="Enter phone number"
                                        className="form-input"
                                    />
                                </FormField>

                                <div className="flex flex-wrap gap-3">
                                    <button
                                        type="submit"
                                        disabled={managementSaving}
                                        className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                    >
                                        {managementSaving ? 'Saving...' : 'Save Changes'}
                                    </button>

                                    <button
                                        type="button"
                                        disabled={managementSaving}
                                        onClick={() => setEditingStaff(null)}
                                        className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    <div className="mb-5">
                        <h2 className="text-lg font-bold text-slate-900">
                            Staff Directory
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            All registered Beesmart staff accounts.
                        </p>
                    </div>

                    <div className="mb-5 grid gap-3 md:grid-cols-3">
                        <div className="relative md:col-span-3">
                            <Search
                                size={17}
                                className="absolute left-3 top-3.5 text-slate-400"
                            />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search staff by name, phone or role..."
                                className="form-input pl-10"
                            />
                        </div>

                        <select
                            value={roleFilter}
                            onChange={(e) => setRoleFilter(e.target.value)}
                            className="form-input"
                        >
                            <option value="all">All roles</option>
                            <option value="admin">Administrators</option>
                            <option value="operator">Operators</option>
                            <option value="technician">Technicians</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="form-input md:col-span-2"
                        >
                            <option value="all">All account statuses</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </div>

                    {loading ? (
                        <div className="py-12 text-center text-sm text-slate-500">
                            Loading staff directory...
                        </div>
                    ) : filteredStaff.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center">
                            <UsersIcon
                                size={32}
                                className="mx-auto mb-3 text-slate-300"
                            />
                            <p className="font-semibold text-slate-700">
                                No staff accounts found
                            </p>
                            <p className="mt-1 text-sm text-slate-500">
                                Try changing your search or filters.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                                        <th className="px-3 py-3">Staff Member</th>
                                        <th className="px-3 py-3">Role</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3">Joined</th>
                                        <th className="px-3 py-3">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredStaff.map((person) => (
                                        <tr
                                            key={person.id}
                                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                                        >
                                            <td className="px-3 py-4">
                                                <div className="font-semibold text-slate-800">
                                                    {person.full_name}
                                                </div>
                                                <div className="mt-1 text-xs text-slate-500">
                                                    {person.phone || 'No phone number'}
                                                </div>
                                            </td>

                                            <td className="px-3 py-4 text-slate-600">
                                                {roleLabels[person.role] || person.role}
                                            </td>

                                            <td className="px-3 py-4">
                                                {person.active ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-700">
                                                        <CheckCircle2 size={13} />
                                                        Active
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                                                        <XCircle size={13} />
                                                        Inactive
                                                    </span>
                                                )}
                                            </td>

                                            <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-500">
                                                {new Date(person.created_at).toLocaleDateString()}
                                            </td>
                                            <td className="whitespace-nowrap px-3 py-4">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={managementSaving}
                                                        onClick={() => openEdit(person)}
                                                        title="Edit staff details"
                                                        className="rounded-lg border border-blue-200 p-2 text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                                                    >
                                                        <Pencil size={16} />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={managementSaving}
                                                        onClick={() => void toggleStaffStatus(person)}
                                                        title={person.active ? 'Deactivate account' : 'Activate account'}
                                                        className={`rounded-lg border p-2 disabled:opacity-50 ${person.active
                                                                ? 'border-red-200 text-red-600 hover:bg-red-50'
                                                                : 'border-green-200 text-green-600 hover:bg-green-50'
                                                            }`}
                                                    >
                                                        <Power size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {!loading && (
                        <p className="mt-4 text-xs text-slate-500">
                            Showing {filteredStaff.length} of {staff.length} accounts.
                        </p>
                    )}
                </section>
            </div>
        </div>
    )
}

function SummaryCard({
    title,
    value,
    icon,
}: {
    title: string
    value: number
    icon: React.ReactNode
}) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">{title}</p>
                <span className="text-blue-600">{icon}</span>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
        </div>
    )
}

function FormField({
    label,
    children,
}: {
    label: string
    children: React.ReactNode
}) {
    return (
        <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
                {label}
            </label>
            {children}
        </div>
    )
}
