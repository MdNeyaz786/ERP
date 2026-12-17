import React from 'react';
import { ShieldAlert, ExternalLink, Lock } from 'lucide-react';

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-[#06090e] text-slate-100 flex flex-col justify-between p-6 relative overflow-hidden">
      {/* Background Subtle Gradient Blobs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-red-950/20 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[300px] h-[300px] bg-amber-950/15 rounded-full blur-[100px] pointer-events-none" />

      {/* Top Brand Header */}
      <header className="w-full flex items-center justify-between py-4 px-4 sm:px-8 border-b border-slate-800/50">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400 font-bold text-lg tracking-wider">
            FB
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-200 tracking-wide">FLOOR BOOK</h2>
            <p className="text-[10px] text-slate-500 font-mono tracking-wider uppercase"> Ledger Portal</p>
          </div>
        </div>

        <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-900/80 border border-red-900/40 text-xs text-red-400 font-mono">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span>Access Restricted</span>
        </div>
      </header>

      {/* Main Content Card */}
      <main className="w-full max-w-lg mx-auto my-auto py-12">
        <div className="glass-panel rounded-2xl p-8 md:p-10 border border-slate-800/80 shadow-2xl relative">
          <div className="w-14 h-14 rounded-2xl bg-red-950/40 border border-red-800/40 flex items-center justify-center text-red-400 mb-6 mx-auto shadow-inner">
            <ShieldAlert className="w-7 h-7" />
          </div>

          <div className="text-center space-y-3">
            <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
              Internal Financial Portal
            </h1>
            <div className="inline-block px-3 py-1 rounded-md bg-slate-900 border border-slate-800 text-xs font-mono text-amber-400/90 tracking-wide uppercase">
              Restricted Access Level 4
            </div>

            <p className="text-sm text-slate-400 leading-relaxed pt-2">
              This terminal is reserved exclusively for validated internal financial staff. Access requires an authenticated <strong className="text-slate-200">Accountant</strong> or <strong className="text-slate-200">Admin</strong> session in Floor Book.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800/60 flex flex-col space-y-4">
            <a
              href="/"
              className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-semibold text-sm flex items-center justify-center space-x-2 transition-all duration-200 shadow-lg shadow-amber-950/30 group"
            >
              <span>Return to Floor Book Login</span>
              <ExternalLink className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </a>

            <div className="flex items-center justify-center space-x-2 text-[11px] text-slate-500 font-mono">
              <Lock className="w-3.5 h-3.5 text-slate-600" />
              <span>TLS 1.3 Encrypted Session Verification</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-7xl mx-auto py-4 border-t border-slate-900/60 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-600 space-y-2 sm:space-y-0 font-mono">
        <div>&copy; {new Date().getFullYear()} Floor Book. All rights reserved.</div>
        <div className="text-[11px]">System ID: floor-book-erp</div>
      </footer>
    </div>
  );
}
