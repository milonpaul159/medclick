import { useState, useEffect } from 'react';
import { Stethoscope, ShieldCheck, User, ExternalLink } from 'lucide-react';
import PatientPortal from './PatientPortal';
import AdminPortal from './AdminPortal';

export default function App() {
  const getInitialMode = () => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'admin' ? 'admin' : 'user';
  };

  const [mode, setMode] = useState(getInitialMode);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', mode);
    window.history.replaceState({}, '', url);
  }, [mode]);

  const otherMode = mode === 'user' ? 'admin' : 'user';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 text-white rounded-xl ${mode === 'admin' ? 'bg-blue-600' : 'bg-emerald-600'
                }`}
            >
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Omnichannel Care Navigator
              </h1>
              <p className="text-xs text-slate-500">
                {mode === 'admin'
                  ? 'Admin Portal • ASHA Worker & Health Center Command Center'
                  : 'Patient Portal • Toll-Free Voice, WhatsApp & Live Queue'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Portal Switcher */}
            <div className="flex p-1 bg-slate-100 rounded-xl">
              <button
                onClick={() => setMode('user')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${mode === 'user'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <User className="w-3.5 h-3.5" />
                User Web
              </button>
              <button
                onClick={() => setMode('admin')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${mode === 'admin'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin (ASHA/PHC)
              </button>
            </div>

            {/* Open Other Portal in New Tab for Side-by-Side Demo */}
            <a
              href={`/?mode=${otherMode}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition"
            >
              Open {otherMode === 'admin' ? 'Admin' : 'User'} Tab
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main>{mode === 'admin' ? <AdminPortal /> : <PatientPortal />}</main>
    </div>
  );
}