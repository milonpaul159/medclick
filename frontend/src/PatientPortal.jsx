import { useState, useEffect } from 'react';
import {
    Phone,
    MessageSquare,
    Mic,
    MicOff,
    CheckCircle2,
    AlertTriangle,
    CalendarCheck,
    Building2,
    Clock,
    PhoneCall,
    Timer,
    Activity,
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function PatientPortal() {
    const [clinics, setClinics] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [triageLoading, setTriageLoading] = useState(false);
    const [bookingLoading, setBookingLoading] = useState(false);
    const [toast, setToast] = useState(null);

    // Patient Intake State
    const [channel, setChannel] = useState('voice_call');
    const [language, setLanguage] = useState('bn');
    const [patientName, setPatientName] = useState('Ramesh Mondal');
    const [phone, setPhone] = useState('+919832011223');
    const [area, setArea] = useState('Andal');
    const [problemText, setProblemText] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [triageResult, setTriageResult] = useState(null);

    // Tracked Patient Serial & Live Timers
    const [trackedSerial, setTrackedSerial] = useState(
        () => localStorage.getItem('care_tracked_serial') || ''
    );
    const [waitSeconds, setWaitSeconds] = useState(0);
    const [followupCountdown, setFollowupCountdown] = useState(10);
    const [followupReady, setFollowupReady] = useState(false);

    const showToast = (msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 4000);
    };

    const fetchData = async () => {
        try {
            const [bRes, cRes] = await Promise.all([
                fetch(`${API_BASE}/bookings`),
                fetch(`${API_BASE}/clinics`),
            ]);
            if (bRes.ok) setBookings(await bRes.json());
            if (cRes.ok) setClinics(await cRes.json());
        } catch {
            // silent retry on poll
        }
    };

    // Auto-poll every 3 seconds for real-time sync with Admin Portal
    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 3000);
        return () => clearInterval(interval);
    }, []);

    // Active booking for this user
    const activeBooking =
        bookings.find((b) => b.serial_no === trackedSerial) ||
        bookings.find((b) => b.phone === phone) ||
        null;

    // Calculate queue position in the same clinic
    const clinicQueue = activeBooking
        ? bookings
            .filter(
                (b) =>
                    b.clinic_id === activeBooking.clinic_id && b.status === 'BOOKED'
            )
            .reverse()
        : [];
    const queuePosition = activeBooking
        ? clinicQueue.findIndex((b) => b.serial_no === activeBooking.serial_no) + 1
        : 0;

    // Live Estimated Wait Timer (when BOOKED)
    useEffect(() => {
        if (activeBooking?.status === 'BOOKED') {
            const clinic = clinics.find((c) => c.clinic_id === activeBooking.clinic_id);
            const baseMins = clinic?.wait_time_mins || 15;
            const estimatedSecs = Math.max(1, queuePosition || 1) * baseMins * 60;
            setWaitSeconds((prev) => (prev > 0 ? prev : estimatedSecs));

            const timer = setInterval(() => {
                setWaitSeconds((prev) => (prev > 0 ? prev - 1 : 0));
            }, 1000);
            return () => clearInterval(timer);
        } else {
            setWaitSeconds(0);
        }
    }, [activeBooking?.serial_no, activeBooking?.status, queuePosition]);

    // Live Follow-Up Loop Timer (when Admin marks CHECKUP_DONE)
    useEffect(() => {
        if (activeBooking?.status === 'CHECKUP_DONE') {
            if (followupReady) return;
            const timer = setInterval(() => {
                setFollowupCountdown((prev) => {
                    if (prev <= 1) {
                        setFollowupReady(true);
                        clearInterval(timer);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
            return () => clearInterval(timer);
        } else {
            setFollowupCountdown(10);
            setFollowupReady(false);
        }
    }, [activeBooking?.status, followupReady]);

    const formatTimer = (totalSecs) => {
        const mins = Math.floor(totalSecs / 60);
        const secs = totalSecs % 60;
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    const toggleVoiceInput = () => {
        const SpeechRecognition =
            window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            showToast('Voice input works best in Chrome/Edge.', 'error');
            return;
        }
        if (isListening) return;

        const recognition = new SpeechRecognition();
        recognition.lang =
            language === 'bn' ? 'bn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
        recognition.interimResults = false;

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onerror = () => {
            setIsListening(false);
            showToast('Mic error. Allow microphone permission.', 'error');
        };
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            setProblemText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        };
        recognition.start();
    };

    const handleTriage = async (e) => {
        e.preventDefault();
        if (!problemText.trim()) {
            showToast('Please enter or speak your symptoms.', 'error');
            return;
        }
        setTriageLoading(true);
        setTriageResult(null);
        try {
            const res = await fetch(`${API_BASE}/triage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone,
                    area,
                    problem_text: problemText,
                    channel,
                }),
            });
            if (!res.ok) throw new Error();
            setTriageResult(await res.json());
        } catch {
            showToast('AI Triage failed. Check backend server.', 'error');
        } finally {
            setTriageLoading(false);
        }
    };

    const handleBook = async () => {
        if (!triageResult) return;
        setBookingLoading(true);
        try {
            const clinic = triageResult.recommended_clinic;
            const triage = triageResult.triage || {};
            const service =
                triage.recommended_service ||
                triage.service ||
                triage.department ||
                'General OPD';

            const res = await fetch(`${API_BASE}/book`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone,
                    patient_name: patientName || 'Guest Patient',
                    clinic_id: clinic.clinic_id,
                    service,
                    symptoms: problemText,
                    language,
                    channel,
                }),
            });
            if (!res.ok) throw new Error();
            const data = await res.json();
            setTrackedSerial(data.booking.serial_no);
            localStorage.setItem('care_tracked_serial', data.booking.serial_no);
            showToast(data.message, 'success');
            setTriageResult(null);
            setProblemText('');
            fetchData();
        } catch {
            showToast('Could not confirm booking.', 'error');
        } finally {
            setBookingLoading(false);
        }
    };

    const handlePatientFollowup = async (isCured) => {
        if (!activeBooking) return;
        try {
            const res = await fetch(
                `${API_BASE}/bookings/${activeBooking.serial_no}/followup`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        is_cured: isCured,
                        patient_note: isCured
                            ? 'Patient confirmed recovery via User Portal'
                            : 'Symptoms still persisting — requested doctor call',
                    }),
                }
            );
            if (!res.ok) throw new Error();
            const data = await res.json();
            showToast(data.message || data.action, isCured ? 'success' : 'error');
            fetchData();
        } catch {
            showToast('Could not submit follow-up response.', 'error');
        }
    };

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
            {toast && (
                <div
                    className={`fixed top-16 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white ${toast.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'
                        }`}
                >
                    {toast.msg}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* LEFT: Toll-Free Call & WhatsApp Intake */}
                <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="font-bold text-lg flex items-center gap-2 text-slate-900">
                                <Activity className="w-5 h-5 text-emerald-600" />
                                24×7 AI Health Helpline
                            </h2>
                            <p className="text-xs text-slate-500">
                                Speak or message in Bengali, Hindi, or English
                            </p>
                        </div>
                        <span className="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full font-medium">
                            {clinics.length} Govt Clinics Live
                        </span>
                    </div>

                    {/* Channel Switcher */}
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                        <button
                            type="button"
                            onClick={() => setChannel('voice_call')}
                            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${channel === 'voice_call'
                                    ? 'bg-white text-emerald-700 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                        >
                            <Phone className="w-4 h-4" />
                            Toll-Free Call
                        </button>
                        <button
                            type="button"
                            onClick={() => setChannel('whatsapp')}
                            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${channel === 'whatsapp'
                                    ? 'bg-white text-emerald-700 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                        >
                            <MessageSquare className="w-4 h-4" />
                            WhatsApp Chat
                        </button>
                    </div>

                    <form onSubmit={handleTriage} className="space-y-3.5">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                    Your Name
                                </label>
                                <input
                                    value={patientName}
                                    onChange={(e) => setPatientName(e.target.value)}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                    Phone Number
                                </label>
                                <input
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                    Village / Area
                                </label>
                                <select
                                    value={area}
                                    onChange={(e) => setArea(e.target.value)}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                    <option value="Andal">Andal (713321)</option>
                                    <option value="Asansol">Asansol (713301)</option>
                                    <option value="Raniganj">Raniganj (713347)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                    Language
                                </label>
                                <select
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                    <option value="bn">Bengali (বাংলা)</option>
                                    <option value="hi">Hindi (हिन्दी)</option>
                                    <option value="en">English</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-xs font-medium text-slate-600">
                                    {channel === 'voice_call'
                                        ? 'Speak Your Health Problem'
                                        : 'Type WhatsApp Message'}
                                </label>
                                <button
                                    type="button"
                                    onClick={toggleVoiceInput}
                                    className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium transition cursor-pointer ${isListening
                                            ? 'bg-red-100 text-red-700 animate-pulse'
                                            : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                        }`}
                                >
                                    {isListening ? (
                                        <>
                                            <MicOff className="w-3.5 h-3.5" /> Listening...
                                        </>
                                    ) : (
                                        <>
                                            <Mic className="w-3.5 h-3.5" /> Speak
                                        </>
                                    )}
                                </button>
                            </div>
                            <textarea
                                rows={3}
                                value={problemText}
                                onChange={(e) => setProblemText(e.target.value)}
                                placeholder="e.g. আমার ৩ দিন ধরে জ্বর আর কাশি / Fever and cough for 3 days..."
                                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={triageLoading}
                            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-xl transition cursor-pointer"
                        >
                            {triageLoading ? 'Analyzing with Gemini AI...' : 'Get AI Recommendation'}
                        </button>
                    </form>

                    {triageResult && (
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                                        Nearest Matched Govt Clinic
                                    </p>
                                    <h3 className="font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                                        <Building2 className="w-4 h-4 text-emerald-600" />
                                        {triageResult.recommended_clinic.name}
                                    </h3>
                                </div>
                                <span className="px-2.5 py-1 bg-white rounded-lg text-xs font-bold text-emerald-800 border border-emerald-200">
                                    ₹{triageResult.recommended_clinic.consultation_fee} OPD
                                </span>
                            </div>

                            {(triageResult.triage?.reply_message ||
                                triageResult.triage?.patient_reply ||
                                triageResult.triage?.reason) && (
                                    <p className="text-sm text-slate-700 bg-white p-3 rounded-lg border border-emerald-100">
                                        {triageResult.triage.reply_message ||
                                            triageResult.triage.patient_reply ||
                                            triageResult.triage.reason}
                                    </p>
                                )}

                            <button
                                onClick={handleBook}
                                disabled={bookingLoading}
                                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
                            >
                                <CalendarCheck className="w-4 h-4" />
                                {bookingLoading
                                    ? 'Booking Serial Number...'
                                    : 'Confirm & Get Live Serial Token'}
                            </button>
                        </div>
                    )}
                </section>

                {/* RIGHT: Live Clinic Queue & Follow-Up Loop Timer */}
                <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="font-bold text-lg flex items-center gap-2 text-slate-900">
                                <Timer className="w-5 h-5 text-blue-600" />
                                Live Clinic Queue & Follow-Up Timer
                            </h2>
                            <p className="text-xs text-slate-500">
                                Real-time token status & post-visit recovery check-in
                            </p>
                        </div>
                        <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            Live Sync
                        </span>
                    </div>

                    {!activeBooking ? (
                        <div className="text-center py-14 text-slate-400 text-sm border-2 border-dashed border-slate-200 rounded-xl">
                            No active serial token yet. Use the Call or WhatsApp helpline on the
                            left to get your live queue token.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Digital Token Card */}
                            <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs uppercase tracking-wider text-slate-400">
                                        Your Digital Serial Token
                                    </span>
                                    <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                        {activeBooking.status.replaceAll('_', ' ')}
                                    </span>
                                </div>
                                <div className="flex items-baseline justify-between">
                                    <p className="text-3xl font-mono font-bold tracking-tight">
                                        {activeBooking.serial_no}
                                    </p>
                                    <p className="text-sm text-slate-300">
                                        Fee: ₹{activeBooking.consultation_fee}
                                    </p>
                                </div>
                                <p className="text-sm text-slate-300">
                                    {activeBooking.clinic_name} • {activeBooking.service}
                                </p>
                            </div>

                            {/* STATE 1: BOOKED -> Live Queue & Wait Countdown */}
                            {activeBooking.status === 'BOOKED' && (
                                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold uppercase text-blue-700 flex items-center gap-1.5">
                                            <Clock className="w-4 h-4" />
                                            Live Queue Status
                                        </span>
                                        <span className="text-xs font-bold text-blue-900">
                                            Position #{queuePosition || 1} in Queue
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-blue-100">
                                        <div>
                                            <p className="text-xs text-slate-500">Estimated Wait Time</p>
                                            <p className="text-2xl font-mono font-bold text-blue-700">
                                                {formatTimer(waitSeconds)}
                                            </p>
                                        </div>
                                        <p className="text-xs text-slate-500 max-w-[180px] text-right">
                                            Waiting for clinic / ASHA worker to mark your checkup done.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* STATE 2: CHECKUP_DONE -> Automated Follow-Up Timer */}
                            {activeBooking.status === 'CHECKUP_DONE' && (
                                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold uppercase text-amber-800 flex items-center gap-1.5">
                                            <Timer className="w-4 h-4" />
                                            Automated Follow-Up Loop
                                        </span>
                                        {!followupReady && (
                                            <button
                                                onClick={() => setFollowupReady(true)}
                                                className="text-xs underline text-amber-700 cursor-pointer"
                                            >
                                                Check-in Now
                                            </button>
                                        )}
                                    </div>

                                    {!followupReady ? (
                                        <div className="bg-white p-4 rounded-xl border border-amber-100 text-center space-y-1">
                                            <p className="text-xs text-slate-500">
                                                Checkup completed! Follow-up call/WhatsApp arriving in:
                                            </p>
                                            <p className="text-3xl font-mono font-bold text-amber-600">
                                                00:{String(followupCountdown).padStart(2, '0')}
                                            </p>
                                            <p className="text-[11px] text-slate-400">
                                                (Demo timer: 10 sec = 48-hour post-visit check-in)
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="bg-white p-4 rounded-xl border border-amber-200 space-y-3">
                                            <p className="text-sm font-semibold text-slate-900">
                                                Hello {activeBooking.patient_name}, are you feeling cured
                                                after your visit to {activeBooking.clinic_name}?
                                            </p>
                                            <div className="grid grid-cols-2 gap-2.5">
                                                <button
                                                    onClick={() => handlePatientFollowup(true)}
                                                    className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    Yes, I'm Cured
                                                </button>
                                                <button
                                                    onClick={() => handlePatientFollowup(false)}
                                                    className="py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                                                >
                                                    <AlertTriangle className="w-4 h-4" />
                                                    No, Call Doctor
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* STATE 3: CURED */}
                            {activeBooking.status === 'CURED' && (
                                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                                    <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                                    <div>
                                        <p className="font-bold text-emerald-900 text-sm">
                                            Recovery Confirmed — Case Closed
                                        </p>
                                        <p className="text-xs text-emerald-700">
                                            Glad you are feeling better! You can start a new triage
                                            anytime.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* STATE 4: ESCALATED TO DOCTOR */}
                            {activeBooking.status === 'ESCALATED_TO_DOCTOR' && (
                                <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3">
                                    <div className="p-2.5 bg-red-600 text-white rounded-full animate-pulse">
                                        <PhoneCall className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="font-bold text-red-900 text-sm">
                                            Connecting You to On-Call Doctor...
                                        </p>
                                        <p className="text-xs text-red-700">
                                            Your case has been escalated. Please keep your phone (
                                            {activeBooking.phone}) ready.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}