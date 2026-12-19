import { useState, useEffect } from 'react';
import {
    CheckCircle2,
    AlertTriangle,
    RefreshCw,
    UserCheck,
    PhoneCall,
    Lock,
    LogOut,
    ShieldCheck,
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function AdminPortal() {
    const [token, setToken] = useState(
        () => localStorage.getItem('care_admin_jwt') || ''
    );
    const [username, setUsername] = useState('admin');
    const [password, setPassword] = useState('');
    const [loginLoading, setLoginLoading] = useState(false);
    const [loginError, setLoginError] = useState('');

    const [bookings, setBookings] = useState([]);
    const [clinics, setClinics] = useState([]);
    const [loading, setLoading] = useState(false);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [clinicFilter, setClinicFilter] = useState('ALL');
    const [toast, setToast] = useState(null);

    const showToast = (msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 4000);
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoginLoading(true);
        setLoginError('');
        try {
            const res = await fetch(`${API_BASE}/admin/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Login failed');
            localStorage.setItem('care_admin_jwt', data.access_token);
            setToken(data.access_token);
            setPassword('');
        } catch (err) {
            setLoginError(err.message);
        } finally {
            setLoginLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('care_admin_jwt');
        setToken('');
        showToast('Logged out of Admin Portal.');
    };

    const fetchData = async (silent = false) => {
        if (!token) return;
        if (!silent) setLoading(true);
        try {
            const [bRes, cRes] = await Promise.all([
                fetch(`${API_BASE}/bookings`),
                fetch(`${API_BASE}/clinics`),
            ]);
            if (bRes.ok) setBookings(await bRes.json());
            if (cRes.ok) setClinics(await cRes.json());
        } catch {
            if (!silent) showToast('Cannot connect to backend at 127.0.0.1:8000', 'error');
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        if (!token) return;
        fetchData();
        const interval = setInterval(() => fetchData(true), 3000);
        return () => clearInterval(interval);
    }, [token]);

    const handleMarkDone = async (serialNo) => {
        try {
            const res = await fetch(`${API_BASE}/bookings/${serialNo}/complete`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            if (res.status === 401) {
                handleLogout();
                showToast('Session expired. Please log in again.', 'error');
                return;
            }
            if (!res.ok) throw new Error();
            showToast(`Checkup done for ${serialNo}. Patient follow-up timer started!`);
            fetchData(true);
        } catch {
            showToast('Failed to update status.', 'error');
        }
    };

    const handleFollowupOverride = async (serialNo, isCured) => {
        try {
            const res = await fetch(`${API_BASE}/bookings/${serialNo}/followup`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    is_cured: isCured,
                    patient_note: isCured
                        ? 'Marked cured by ASHA worker'
                        : 'Escalated by ASHA worker',
                }),
            });
            if (!res.ok) throw new Error();
            const data = await res.json();
            showToast(data.message || data.action, isCured ? 'success' : 'error');
            fetchData(true);
        } catch {
            showToast('Failed to update follow-up.', 'error');
        }
    };

    // --- JWT LOGIN SCREEN ---
    if (!token) {
        return (
            <div className="max-w-md mx-auto px-4 py-16">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
                    <div className="text-center space-y-2">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                            <Lock className="w-6 h-6" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-900">
                            ASHA & PHC Admin Login
                        </h2>
                        <p className="text-xs text-slate-500">
                            JWT-protected access for authorized health center staff
                        </p>
                    </div>

                    {loginError && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 text-center">
                            {loginError}
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                Staff Username
                            </label>
                            <input
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                Password
                            </label>
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter staff password"
                                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loginLoading}
                            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded-xl transition cursor-pointer"
                        >
                            {loginLoading ? 'Verifying...' : 'Sign In with JWT'}
                        </button>
                    </form>

                    <p className="text-[11px] text-center text-slate-400">
                        Demo credentials: <strong>admin</strong> / <strong>asha123</strong>
                    </p>
                </div>
            </div>
        );
    }

    // --- AUTHENTICATED ADMIN DASHBOARD ---
    const filteredBookings = bookings.filter((b) => {
        const matchStatus = statusFilter === 'ALL' || b.status === statusFilter;
        const matchClinic = clinicFilter === 'ALL' || b.clinic_id === clinicFilter;
        return matchStatus && matchClinic;
    });

    const stats = {
        total: bookings.length,
        booked: bookings.filter((b) => b.status === 'BOOKED').length,
        followup: bookings.filter((b) => b.status === 'CHECKUP_DONE').length,
        cured: bookings.filter((b) => b.status === 'CURED').length,
        escalated: bookings.filter((b) => b.status === 'ESCALATED_TO_DOCTOR').length,
    };

    const statusBadge = (status) => {
        const styles = {
            BOOKED: 'bg-blue-100 text-blue-800 border-blue-200',
            CHECKUP_DONE: 'bg-amber-100 text-amber-800 border-amber-200',
            CURED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
            ESCALATED_TO_DOCTOR: 'bg-red-100 text-red-800 border-red-200',
        };
        return (
            <span
                className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${styles[status] || 'bg-slate-100 text-slate-700'
                    }`}
            >
                {status.replaceAll('_', ' ')}
            </span>
        );
    };

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
            {toast && (
                <div
                    className={`fixed top-16 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white ${toast.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'
                        }`}
                >
                    {toast.msg}
                </div>
            )}

            {/* Session Bar */}
            <div className="flex items-center justify-between bg-blue-50 border border-blue-200 px-4 py-2.5 rounded-xl">
                <span className="text-xs font-semibold text-blue-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    Authenticated via JWT (ASHA / PHC Staff)
                </span>
                <button
                    onClick={handleLogout}
                    className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg transition cursor-pointer"
                >
                    <LogOut className="w-3.5 h-3.5" />
                    Logout
                </button>
            </div>

            {/* KPI Row */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-medium text-slate-500">Total Patients</p>
                    <p className="text-2xl font-bold mt-1">{stats.total}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-medium text-blue-600">In Queue</p>
                    <p className="text-2xl font-bold mt-1 text-blue-700">{stats.booked}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-medium text-amber-600">Awaiting Follow-Up</p>
                    <p className="text-2xl font-bold mt-1 text-amber-700">{stats.followup}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-medium text-emerald-600">Cured & Closed</p>
                    <p className="text-2xl font-bold mt-1 text-emerald-700">{stats.cured}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-red-200 bg-red-50/40 shadow-sm">
                    <p className="text-xs font-medium text-red-600">Doctor Escalations</p>
                    <p className="text-2xl font-bold mt-1 text-red-700">{stats.escalated}</p>
                </div>
            </div>

            {/* Filters & Queue Panel */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-bold text-lg flex items-center gap-2">
                        <UserCheck className="w-5 h-5 text-blue-600" />
                        ASHA & Health Center Queue Control
                    </h2>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={clinicFilter}
                            onChange={(e) => setClinicFilter(e.target.value)}
                            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                        >
                            <option value="ALL">All Clinics ({clinics.length})</option>
                            {clinics.map((c) => (
                                <option key={c.clinic_id} value={c.clinic_id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="BOOKED">Booked (Queue)</option>
                            <option value="CHECKUP_DONE">Awaiting Follow-Up</option>
                            <option value="ESCALATED_TO_DOCTOR">Escalated</option>
                            <option value="CURED">Cured</option>
                        </select>

                        <button
                            onClick={() => fetchData(false)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            Sync
                        </button>
                    </div>
                </div>

                {filteredBookings.length === 0 ? (
                    <div className="text-center py-14 text-slate-400 text-sm border-2 border-dashed border-slate-200 rounded-xl">
                        No patients match this filter. New bookings from the User Portal will
                        appear here automatically.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {filteredBookings.map((b) => (
                            <div
                                key={b.serial_no}
                                className={`p-4 rounded-xl border transition ${b.status === 'ESCALATED_TO_DOCTOR'
                                        ? 'bg-red-50 border-red-200'
                                        : 'bg-slate-50 border-slate-200'
                                    }`}
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono font-bold text-sm bg-slate-900 text-white px-2 py-0.5 rounded">
                                                {b.serial_no}
                                            </span>
                                            <span className="font-semibold text-slate-900">
                                                {b.patient_name}
                                            </span>
                                            <span className="text-xs text-slate-500">({b.phone})</span>
                                        </div>
                                        <p className="text-xs text-slate-600 mt-1">
                                            <strong>{b.clinic_name}</strong> • {b.service} •{' '}
                                            <span className="uppercase">{b.channel}</span>
                                        </p>
                                    </div>
                                    {statusBadge(b.status)}
                                </div>

                                <p className="text-sm text-slate-700 mt-2 bg-white px-3 py-2 rounded-lg border border-slate-200">
                                    "{b.symptoms}"
                                </p>

                                <div className="mt-3 flex flex-wrap gap-2">
                                    {b.status === 'BOOKED' && (
                                        <button
                                            onClick={() => handleMarkDone(b.serial_no)}
                                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            Mark Checkup Done & Start Patient Follow-Up Timer
                                        </button>
                                    )}

                                    {b.status === 'CHECKUP_DONE' && (
                                        <>
                                            <button
                                                onClick={() => handleFollowupOverride(b.serial_no, true)}
                                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                            >
                                                Log: Cured (YES)
                                            </button>
                                            <button
                                                onClick={() => handleFollowupOverride(b.serial_no, false)}
                                                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <AlertTriangle className="w-3.5 h-3.5" />
                                                Log: Not Cured → Bridge Doctor
                                            </button>
                                        </>
                                    )}

                                    {b.status === 'ESCALATED_TO_DOCTOR' && (
                                        <div className="text-xs font-bold text-red-700 flex items-center gap-1.5">
                                            <PhoneCall className="w-4 h-4 animate-pulse" />
                                            URGENT: Patient escalated — bridged to on-call doctor!
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}