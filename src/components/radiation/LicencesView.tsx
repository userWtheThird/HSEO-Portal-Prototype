// Licences tab — grouped by licence number
import React, { useState } from 'react';
import type { RadiationSource, LicenceRecord } from '../../types';
import { Badge } from './ui';

interface LicencesViewProps {
  sources: RadiationSource[];
  onSelectSource: (id: string) => void;
}

const catLabel = (c?: string) => {
  if (c === 'sealed') return '🔒 Sealed';
  if (c === 'unsealed') return '🧪 Unsealed';
  if (c === 'apparatus') return '⚙️ IA';
  return c || '—';
};

const statusLabel = (s: RadiationSource) => {
  if (s.category === 'apparatus') {
    const stage = s.stage;
    if (stage === 'possess') return 'Possess';
    if (stage === 'possess-use') return 'Possess & Use';
    if (stage === 'decommissioned') return 'Decommissioned';
    return '—';
  }
  if (s.category === 'sealed') {
    const ss = (s as any).sourceStatus;
    if (ss === 'purchasing') return 'Purchasing';
    if (ss === 'in storage') return 'In Storage';
    if (ss === 'in use') return 'In Use';
    if (ss === 'disposed') return 'Disposed';
    return ss || 'In Storage';
  }
  return s.status || '—';
};

const daysUntil = (d: string) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - now.getTime()) / 86400000);
};

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const date = new Date(d);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export function LicencesView({ sources, onSelectSource }: LicencesViewProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [expandedLicence, setExpandedLicence] = useState<string | null>(null);

  const q = search.toLowerCase().trim();

  // Group by licence number
  const groups: Record<string, RadiationSource[]> = {};
  sources.forEach(s => {
    if (catFilter !== 'all' && s.category !== catFilter) return;
    if (q) {
      const hay = [
        s.sourceName, s.equipmentDescription, s.licenceNumber,
        s.custodian, s.department, s.location, (s as any).serialNumber
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return;
    }
    const ln = s.licenceNumber || '—';
    if (!groups[ln]) groups[ln] = [];
    groups[ln].push(s);
  });

  const keys = Object.keys(groups).filter(k => k !== '—').sort();
  if (groups['—']) keys.push('—');

  return (
    <div className="grid gap-4">
      {/* toolbar */}
      <div className="flex flex-wrap gap-2">
        <input
          className="flex-1 min-w-[200px] bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500"
          placeholder="Search source, licence no., custodian, department…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select
          className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
          value={catFilter}
          onChange={e => setCatFilter(e.target.value)}
        >
          <option value="all">All Categories</option>
          <option value="sealed">Sealed Sources</option>
          <option value="unsealed">Unsealed Sources</option>
          <option value="apparatus">Irradiating Apparatus</option>
        </select>
      </div>

      <h3 className="text-sm font-bold text-slate-200">
        📜 Licences <span className="text-slate-500 font-normal">({keys.length} licences)</span>
      </h3>

      {keys.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <div className="text-4xl mb-2">📜</div>
          No licences found for the selected filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-800">
                <th className="pb-2 pr-3">Licence No.</th>
                <th className="pb-2 pr-3">Expiry</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2 pr-3">Categories</th>
                <th className="pb-2 pr-3">Departments</th>
                <th className="pb-2 pr-3">Items</th>
                <th className="pb-2"></th>
              </tr>
            </thead>
            <tbody>
              {keys.map(ln => {
                const items = groups[ln];
                const exp = items[0].licenceExpiryDate;
                const expDays = exp ? daysUntil(exp) : null;
                const cats = [...new Set(items.map(s => s.category))];
                const depts = [...new Set(items.map(s => s.department).filter(Boolean))];
                const expanded = expandedLicence === ln;

                return (
                  <React.Fragment key={ln}>
                    <tr
                      className={`cursor-pointer border-b border-slate-800/50 hover:bg-slate-800/30 ${expanded ? 'bg-amber-500/5' : ''}`}
                      onClick={() => setExpandedLicence(expanded ? null : ln)}
                    >
                      <td className="py-2.5 pr-3 font-mono font-semibold">{ln}</td>
                      <td className="py-2.5 pr-3">
                        {exp ? (
                          <>
                            {fmtDate(exp)}
                            {expDays !== null && expDays <= 0 && (
                              <Badge variant="alert" className="ml-1.5">
                                {expDays < 0 ? 'EXPIRED' : 'EXPIRING'}
                              </Badge>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{statusLabel(items[0])}</td>
                      <td className="py-2.5 pr-3">{cats.map(c => catLabel(c)).join(', ')}</td>
                      <td className="py-2.5 pr-3">{depts.join(', ')}</td>
                      <td className="py-2.5 pr-3">{items.length}</td>
                      <td className="py-2.5 text-center">{expanded ? '▾' : '▸'}</td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td colSpan={7} className="p-0 border-none">
                          <div className="m-2 p-3 bg-slate-800/40 rounded-lg border-l-4 border-amber-500">
                            <h4 className="text-xs font-bold text-slate-300 mb-2">
                              📦 Items under {ln}
                            </h4>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="text-left text-slate-500 border-b border-slate-700">
                                    <th className="pb-1.5 pr-3">Category</th>
                                    <th className="pb-1.5 pr-3">Source / Apparatus</th>
                                    <th className="pb-1.5 pr-3">Department</th>
                                    <th className="pb-1.5 pr-3">Custodian</th>
                                    <th className="pb-1.5 pr-3">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {items.map(s => (
                                    <tr
                                      key={s.id}
                                      className="cursor-pointer hover:bg-slate-700/40 border-b border-slate-800/30"
                                      onClick={(e) => { e.stopPropagation(); onSelectSource(s.id); }}
                                    >
                                      <td className="py-2 pr-3">{catLabel(s.category)}</td>
                                      <td className="py-2 pr-3 font-semibold text-slate-200">
                                        {s.sourceName || s.equipmentDescription || '—'}
                                      </td>
                                      <td className="py-2 pr-3">{s.department || '—'}</td>
                                      <td className="py-2 pr-3">{s.custodian || '—'}</td>
                                      <td className="py-2 pr-3">{statusLabel(s)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            {/* Licence history */}
                            {items.some(s => s.licenceHistory && s.licenceHistory.length > 0) && (
                              <>
                                <h4 className="text-xs font-bold text-slate-300 mt-4 mb-2">
                                  📜 Licence History
                                </h4>
                                <div className="grid gap-2">
                                  {items.flatMap(s =>
                                    (s.licenceHistory || []).map(r => (
                                      <div key={r.id} className="bg-slate-900/50 rounded p-2 text-xs">
                                        <span className="font-mono font-semibold">{r.licenceNumber}</span>
                                        {s.sourceName && (
                                          <span className="text-slate-500 ml-2">({s.sourceName})</span>
                                        )}
                                        <div className="text-slate-400 mt-0.5">
                                          {fmtDate(r.changedDate)} by {r.changedBy}
                                          {r.notes && ` — ${r.notes}`}
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
