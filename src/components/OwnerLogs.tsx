import React, { useState } from 'react';
import { Activity, AlertTriangle, ShieldCheck, Calendar, Search } from 'lucide-react';
import { AuditLog, Business } from '../types';

interface OwnerLogsProps {
  logs: AuditLog[];
  businesses: Business[];
}

export default function OwnerLogs({ logs, businesses }: OwnerLogsProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const getBusinessName = (id?: string | null) => {
    if (!id) return null;
    return businesses.find((b) => b.id === id)?.name || null;
  };

  const getLogTime = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getLogDate = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Filter logs by search term
  const filteredLogs = logs.filter((l) => {
    const term = searchTerm.toLowerCase();
    const actionMatch = l.action.toLowerCase().includes(term);
    const detailsMatch = l.details.toLowerCase().includes(term);
    return actionMatch || detailsMatch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
        <div className="min-w-0">
          <h2 className="text-lg md:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-slate-500" /> Action Log
          </h2>
          <p className="text-slate-550 text-xs mt-0.5">
            List of all actions on the app.
          </p>
        </div>

        {/* Search Audit field */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search logs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 text-slate-800 text-xs font-semibold p-2.5 pl-9 rounded-xl outline-none border border-slate-200 focus:border-slate-405 focus:bg-white"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="divide-y divide-slate-100">
          {filteredLogs.map((l) => {
            const hasBranch = getBusinessName(l.bizId);
            return (
              <div
                key={l.id}
                className="flex flex-col sm:flex-row sm:items-start gap-3 p-4 hover:bg-slate-50/50 transition animate-fade-in"
              >
                {/* Log Event Icon */}
                <div
                  className={`p-2 rounded-xl border shrink-0 ${
                    l.isAlert
                      ? 'bg-rose-50 border-rose-100 text-rose-500'
                      : 'bg-slate-50 border-slate-100 text-slate-600'
                  }`}
                >
                  {l.isAlert ? <AlertTriangle className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                </div>

                {/* Log Details content */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 text-sm">{l.action}</h4>
                      {hasBranch && (
                        <span className="px-1.5 py-0.2 bg-slate-100 border border-slate-200 text-slate-600 text-[9px] font-bold uppercase tracking-wider rounded">
                          {hasBranch}
                        </span>
                      )}
                    </div>
                    {/* Timestamp block */}
                    <div className="text-left sm:text-right shrink-0 flex items-center sm:block gap-2">
                      <span className="text-[10px] text-slate-900 font-extrabold uppercase tracking-wide flex items-center sm:justify-end gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" /> {getLogDate(l.time)}
                      </span>
                      <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mt-0.5 sm:mt-0">
                        {getLogTime(l.time)}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-600 text-xs mt-1 leading-relaxed font-sans">{l.details}</p>
                </div>
              </div>
            );
          })}

          {filteredLogs.length === 0 && (
            <div className="p-16 text-center text-slate-400 italic text-xs">
              No actions found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
