import Tickets from './pages/Tickets'
import Users from './pages/Users'
import Technician from './pages/Technician'
import Operator from './pages/Operator'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  Clock3,
  Headset,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Wifi,
  Wrench,
  Users as UsersIcon,
  X,
} from 'lucide-react'
import { supabase } from './lib/supabase'

type Profile = {
  id: string
  full_name: string
  role: 'admin' | 'operator' | 'technician'
  active: boolean
}

type TicketRecord = {
  id: string
  ticket_number: string
  title: string
  status: string
  priority: string
  created_at: string
  region_id: string
  assigned_to: string | null
}

type Region = {
  id: string
  name: string
  active: boolean
}

type Staff = {
  id: string
  full_name: string
  role: string
  active: boolean
}

const statusStyles: Record<string, string> = {
  new: 'bg-blue-500/10 text-blue-400',
  assigned: 'bg-indigo-500/10 text-indigo-400',
  acknowledged: 'bg-cyan-500/10 text-cyan-400',
  in_progress: 'bg-amber-500/10 text-amber-400',
  pending: 'bg-orange-500/10 text-orange-400',
  resolved: 'bg-emerald-500/10 text-emerald-400',
  closed: 'bg-slate-500/10 text-slate-400',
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
  return new Date(date).toLocaleDateString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function App() {
  const [activePage, setActivePage] = useState<'overview' | 'tickets' | 'users'>('overview')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  const [tickets, setTickets] = useState<TicketRecord[]>([])
  const [regions, setRegions] = useState<Region[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [dashboardLoading, setDashboardLoading] = useState(false)
  const [dashboardError, setDashboardError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, active')
      .eq('id', userId)
      .single()

    if (error) {
      setError('Unable to load your user profile. Please contact the administrator.')
      return
    }

    if (!data.active) {
      await supabase.auth.signOut()
      setError('Your account is inactive. Please contact the administrator.')
      return
    }

    setProfile(data as Profile)
    setError('')
  }

  useEffect(() => {
    let mounted = true

    async function checkSession() {
      const { data } = await supabase.auth.getSession()

      if (mounted && data.session) {
        await loadProfile(data.session.user.id)
      }

      if (mounted) setCheckingSession(false)
    }

    void checkSession()

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return

        if (!session) {
          setProfile(null)
        } else {
          window.setTimeout(() => {
            if (mounted) void loadProfile(session.user.id)
          }, 0)
        }
      }
    )

    return () => {
      mounted = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  const loadDashboard = useCallback(async () => {
    if (!profile || profile.role !== 'admin') return

    setDashboardLoading(true)
    setDashboardError('')

    const [ticketResult, regionResult, staffResult] = await Promise.all([
      supabase
        .from('tickets')
        .select('id, ticket_number, title, status, priority, created_at, region_id, assigned_to')
        .order('created_at', { ascending: false }),

      supabase
        .from('regions')
        .select('id, name, active')
        .order('name'),

      supabase
        .from('profiles')
        .select('id, full_name, role, active')
        .order('full_name'),
    ])

    if (ticketResult.error || regionResult.error || staffResult.error) {
      setDashboardError(
        ticketResult.error?.message ||
        regionResult.error?.message ||
        staffResult.error?.message ||
        'Unable to load dashboard data.'
      )
    } else {
      setTickets(ticketResult.data || [])
      setRegions(regionResult.data || [])
      setStaff(staffResult.data || [])
      setLastUpdated(new Date())
    }

    setDashboardLoading(false)
  }, [profile])

  useEffect(() => {
    if (profile?.role === 'admin') {
      void loadDashboard()
    }
  }, [profile, loadDashboard])

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      setError(error.message)
    } else if (data.user) {
      await loadProfile(data.user.id)
    }

    setLoading(false)
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setDashboardError(error.message)
      return
    }

    setProfile(null)
    setPassword('')
    setTickets([])
  }

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <Activity className="animate-pulse" />
        <span className="ml-3">Loading Beesmart...</span>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-slate-950 text-white">
        <div className="grid min-h-screen lg:grid-cols-2">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 p-12 lg:flex">
            <div className="absolute -left-32 top-40 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />

            <div className="relative flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
                <Wifi size={27} />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-wide">BEESMART</h1>
                <p className="text-xs tracking-widest text-emerald-300">BEDAK NETWORKS</p>
              </div>
            </div>

            <div className="relative max-w-xl">
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-emerald-400">
                Network operations
              </p>
              <h2 className="text-5xl font-bold leading-tight">
                Better support.<br />Smarter operations.
              </h2>
              <p className="mt-6 max-w-md text-lg leading-8 text-slate-300">
                One workspace for managing service requests, coordinating technicians and keeping Beesmart networks running.
              </p>
              <div className="mt-12 grid grid-cols-3 gap-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <Headset className="mb-3 text-emerald-400" />
                  <p className="text-sm font-semibold">Support</p>
                  <p className="mt-1 text-xs text-slate-400">Ticket handling</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <Wrench className="mb-3 text-emerald-400" />
                  <p className="text-sm font-semibold">Field teams</p>
                  <p className="mt-1 text-xs text-slate-400">Work coordination</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <Activity className="mb-3 text-emerald-400" />
                  <p className="text-sm font-semibold">Operations</p>
                  <p className="mt-1 text-xs text-slate-400">Live oversight</p>
                </div>
              </div>
            </div>

            <p className="relative text-xs text-slate-500">
              BEESMART TICKETING SYSTEM · INTERNAL ACCESS
            </p>
          </section>

          <section className="flex items-center justify-center px-6 py-12">
            <div className="w-full max-w-md">
              <div className="mb-10 flex items-center gap-3 lg:hidden">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
                  <Wifi size={24} />
                </div>
                <div>
                  <h1 className="font-bold">BEESMART</h1>
                  <p className="text-xs tracking-widest text-emerald-400">BEDAK NETWORKS</p>
                </div>
              </div>

              <div className="mb-8">
                <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">
                  Welcome back
                </p>
                <h2 className="mt-3 text-3xl font-bold">Sign in to your account</h2>
                <p className="mt-3 text-slate-400">
                  Enter your Beesmart staff credentials to continue.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-300">
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@beesmartbedak.com"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-300">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 pr-12 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      {showPassword ? <X size={19} /> : <Activity size={19} />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-3 font-bold text-slate-950 transition hover:bg-emerald-300 disabled:opacity-60"
                >
                  {loading ? 'Signing in...' : 'Sign in'}
                  {!loading && <ArrowRight size={18} />}
                </button>
              </form>

              <p className="mt-8 text-center text-xs text-slate-500">
                Restricted access · Beesmart Bedak Networks
              </p>
            </div>
          </section>
        </div>
      </main>
    )
  }

  if (profile.role === 'technician') {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="flex h-20 items-center justify-between border-b border-slate-800 px-6">
        <div>
          <h1 className="font-bold tracking-wide">BEESMART</h1>
          <p className="text-xs text-emerald-400">Technician workspace</p>
        </div>

        <button
          onClick={() => void handleLogout()}
          className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          <LogOut size={17} />
          Sign out
        </button>
      </header>

      <Technician
        profile={profile}
        onLogout={() => void handleLogout()}
      />
    </div>
  )
}

if (profile.role === 'operator') {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="flex h-20 items-center justify-between border-b border-slate-800 px-6">
        <div>
          <h1 className="font-bold tracking-wide">BEESMART</h1>
          <p className="text-xs text-emerald-400">
            Call Centre workspace
          </p>
        </div>

        <button
          onClick={() => void handleLogout()}
          className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          <LogOut size={17} />
          Sign out
        </button>
      </header>

      <Operator profile={profile} />
    </div>
  )
}

if (profile.role !== 'admin') {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
      <section className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-8">
        <ShieldCheck className="mb-5 text-emerald-400" size={36} />
        <h1 className="text-2xl font-bold">Welcome, {profile.full_name}</h1>
        <p className="mt-2 text-slate-400">
          You are signed in as {profile.role}. This role's workspace is being prepared.
        </p>
        <button
          onClick={() => void handleLogout()}
          className="mt-6 rounded-lg border border-slate-600 px-5 py-3 hover:bg-slate-800"
        >
          Sign out
        </button>
      </section>
    </main>
  )
}

  const totalTickets = tickets.length
  const openTickets = tickets.filter(ticket =>
    !['resolved', 'closed'].includes(ticket.status)
  ).length
  const unassignedTickets = tickets.filter(ticket =>
    !ticket.assigned_to && ticket.status !== 'closed'
  ).length
  const inProgressTickets = tickets.filter(ticket =>
    ticket.status === 'in_progress'
  ).length
  const resolvedTickets = tickets.filter(ticket =>
    ticket.status === 'resolved'
  ).length
  const activeTechnicians = staff.filter(person =>
    person.role === 'technician' && person.active
  ).length
  const activeOperators = staff.filter(person =>
    person.role === 'operator' && person.active
  ).length

  const regionCounts = regions.map(region => ({
    ...region,
    count: tickets.filter(ticket => ticket.region_id === region.id).length,
  }))

  const regionMax = Math.max(...regionCounts.map(region => region.count), 1)

  const recentTickets = tickets.slice(0, 7)

  const metrics = [
    {
      label: 'Total tickets',
      value: totalTickets,
      note: 'All recorded tickets',
      icon: Ticket,
      color: 'text-blue-400',
      background: 'bg-blue-500/10',
    },
    {
      label: 'Open tickets',
      value: openTickets,
      note: 'Awaiting completion',
      icon: Clock3,
      color: 'text-amber-400',
      background: 'bg-amber-500/10',
    },
    {
      label: 'Unassigned',
      value: unassignedTickets,
      note: 'Need technician assignment',
      icon: AlertCircle,
      color: 'text-orange-400',
      background: 'bg-orange-500/10',
    },
    {
      label: 'In progress',
      value: inProgressTickets,
      note: 'Currently being worked on',
      icon: Activity,
      color: 'text-emerald-400',
      background: 'bg-emerald-500/10',
    },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800 bg-slate-900 transition-transform lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-20 items-center justify-between border-b border-slate-800 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
              <Wifi size={23} />
            </div>
            <div>
              <p className="font-bold tracking-wide">BEESMART</p>
              <p className="text-[10px] tracking-[0.18em] text-emerald-400">BEDAK NETWORKS</p>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="text-slate-400 lg:hidden" aria-label="Close menu">
            <X />
          </button>
        </div>

        <div className="px-4 py-6">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            Workspace
          </p>
          <div className="space-y-2">
  <button
    onClick={() => {
      setActivePage('overview')
      setMobileMenuOpen(false)
    }}
    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition ${
      activePage === 'overview'
        ? 'bg-emerald-500/10 text-emerald-400'
        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
    }`}
  >
    <LayoutDashboard size={19} />
    Overview
  </button>

  <button
    onClick={() => {
      setActivePage('tickets')
      setMobileMenuOpen(false)
    }}
    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition ${
      activePage === 'tickets'
        ? 'bg-emerald-500/10 text-emerald-400'
        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
    }`}
  >
    <Ticket size={19} />
    Tickets
  </button>
    <button
    onClick={() => {
      setActivePage('users')
      setMobileMenuOpen(false)
    }}
    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition ${
      activePage === 'users'
        ? 'bg-emerald-500/10 text-emerald-400'
        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
    }`}
  >
    <UsersIcon size={19} />
    User Management
  </button>
</div>
        </div>

        <div className="mt-auto border-t border-slate-800 p-4">
          <div className="mb-4 flex items-center gap-3 rounded-lg bg-slate-800/70 p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
              <ShieldCheck size={19} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{profile.full_name}</p>
              <p className="text-xs capitalize text-slate-400">{profile.role}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-400 transition hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-800 bg-slate-950/95 px-5 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenuOpen(true)} className="text-slate-400 lg:hidden" aria-label="Open menu">
              <Menu />
            </button>
            <div>
              <h1 className="text-lg font-bold md:text-xl">
                {activePage === 'overview'
  ? 'Operations overview'
  : activePage === 'tickets'
    ? 'Ticket management'
    : 'User management'}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Beesmart ticketing and service management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => void loadDashboard()}
              disabled={dashboardLoading}
              title="Refresh dashboard"
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw size={16} className={dashboardLoading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <div className="hidden h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-emerald-400 sm:flex">
              <Bell size={17} />
            </div>
          </div>
        </header>

        {activePage === 'overview' ? (
        <main className="mx-auto max-w-7xl space-y-7 p-5 md:p-8">
          <section className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-emerald-400">Administrator workspace</p>
              <h2 className="mt-1 text-2xl font-bold md:text-3xl">
                Good day, {profile.full_name.split(' ')[0]}
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Here's the current state of your service operations.
              </p>
            </div>
            <div className="text-xs text-slate-500">
              {lastUpdated
                ? `Last updated ${lastUpdated.toLocaleTimeString('en-KE')}`
                : 'Loading data...'}
            </div>
          </section>

          {dashboardError && (
            <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle size={18} />
                Dashboard data could not be loaded
              </div>
              <p className="mt-2 break-words">{dashboardError}</p>
            </div>
          )}

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(metric => {
              const Icon = metric.icon
              return (
                <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm text-slate-400">{metric.label}</p>
                      <p className="mt-3 text-3xl font-bold tabular-nums">
                        {dashboardLoading ? '—' : metric.value}
                      </p>
                    </div>
                    <div className={`rounded-lg p-3 ${metric.background} ${metric.color}`}>
                      <Icon size={21} />
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">{metric.note}</p>
                </div>
              )
            })}
          </section>

          <section className="grid gap-5 xl:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 xl:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold">Regional distribution</h3>
                  <p className="mt-1 text-xs text-slate-500">Tickets recorded by service region</p>
                </div>
                <MapPin className="text-emerald-400" size={21} />
              </div>

              <div className="mt-7 space-y-6">
                {regionCounts.map(region => (
                  <div key={region.id}>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="font-medium">{region.name}</span>
                      <span className="tabular-nums text-slate-400">{region.count} tickets</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${(region.count / regionMax) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
                {regionCounts.length === 0 && (
                  <p className="text-sm text-slate-500">No regions have been configured.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <h3 className="font-bold">Team overview</h3>
              <p className="mt-1 text-xs text-slate-500">Active staff accounts</p>

              <div className="mt-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400">
                      <Wrench size={19} />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Technicians</p>
                      <p className="text-xs text-slate-500">Active accounts</p>
                    </div>
                  </div>
                  <span className="text-xl font-bold tabular-nums">{activeTechnicians}</span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-blue-500/10 p-2 text-blue-400">
                      <Headset size={19} />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Operators</p>
                      <p className="text-xs text-slate-500">Active accounts</p>
                    </div>
                  </div>
                  <span className="text-xl font-bold tabular-nums">{activeOperators}</span>
                </div>

                <div className="border-t border-slate-800 pt-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Resolved tickets</span>
                    <span className="font-semibold text-emerald-400">{resolvedTickets}</span>
                  </div>
                  <div className="mt-3 flex justify-between text-sm">
                    <span className="text-slate-400">Active regions</span>
                    <span className="font-semibold">{regions.filter(region => region.active).length}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-5">
              <div>
                <h3 className="font-bold">Recent tickets</h3>
                <p className="mt-1 text-xs text-slate-500">Latest service requests across all regions</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Ticket size={16} />
                {totalTickets} total
              </div>
            </div>

            {recentTickets.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-800/50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-4">Ticket</th>
                      <th className="px-5 py-4">Issue</th>
                      <th className="px-5 py-4">Region</th>
                      <th className="px-5 py-4">Priority</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {recentTickets.map(ticket => (
                      <tr key={ticket.id} className="hover:bg-slate-800/30">
                        <td className="px-5 py-4 font-semibold text-emerald-400">
                          {ticket.ticket_number}
                        </td>
                        <td className="max-w-[220px] truncate px-5 py-4">{ticket.title}</td>
                        <td className="px-5 py-4 text-slate-400">
                          {regions.find(region => region.id === ticket.region_id)?.name || 'Unknown'}
                        </td>
                        <td className={`px-5 py-4 font-semibold ${priorityStyles[ticket.priority] || ''}`}>
                          {ticket.priority}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[ticket.status] || 'bg-slate-700 text-slate-300'}`}>
                            {formatStatus(ticket.status)}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-slate-400">
                          {formatDate(ticket.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-slate-500">
                  <Ticket size={25} />
                </div>
                <h4 className="mt-4 font-semibold">No tickets yet</h4>
                <p className="mt-2 max-w-sm text-sm text-slate-500">
                  Tickets created by your call centre operators will appear here.
                </p>
              </div>
            )}
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5 text-xs text-slate-500">
            <span>Beesmart Bedak Networks · Ticketing System</span>
            <span>Administrator workspace · V1</span>
          </footer>
          </main>
) : activePage === 'tickets' ? (
  <Tickets />
) : (
  <Users />
)}
      </div>
    </div>
  )
}

export default App
