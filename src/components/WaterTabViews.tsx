import React, { useState, useMemo } from 'react';
import {
  Droplets, AlertTriangle, CheckCircle, Plus, Activity, Waves,
  ClipboardList, Edit, Trash2, X, FileText, Calendar, MapPin,
  Settings, Database, Download, Upload, Printer, Search, Eye,
  ArrowUpDown, Filter, TrendingUp, Grid, Check, Zap, Layers
} from 'lucide-react';
import * as XLSX from 'xlsx';

// Shared types (duplicated from WaterTab to avoid circular imports)
interface ParamDef { id: string; n: string; c: string; u: string; f: 'n' | 'i' | 'dn'; rl?: number; ref?: string; strict?: boolean; }
interface SPItem { id: string; n: string; wt: string; bld: string; area?: string; areaLink?: string; freq?: string; sampleMonths?: number[]; oneOff?: boolean; }
interface RecItem { id: string; date: string; spId: string; wtId: string; vals: Record<string, any>; sType?: string; rpt?: string; status?: string; ca?: string; rmk?: string; created?: string; reportFile?: { name: string; size: number; data?: string; fileName?: string }; }
interface PresetItem { n: string; params: string[]; }
interface WState { recs: RecItem[]; locs: SPItem[]; spStatus: Record<string, string>; spFreq: Record<string, string>; customParams: ParamDef[]; customPresets: PresetItem[]; customLims: Record<string, Record<string, string>>; }

const WT: Record<string, { n: string; i: number; m: string }> = {
  DRINKING: { n: 'Drinking Fountain', i: 1, m: 'Annually' },
  SPW: { n: 'Swimming Pool', i: 2, m: 'Weekly' },
  DENTAL: { n: 'Dental Water', i: 3, m: 'Quarterly' },
  FOUNTAIN: { n: 'Decorative Fountain', i: 4, m: 'Monthly' },
  POTABLE: { n: 'Potable Water', i: 5, m: 'Monthly' }
};
const FREQ_OPTS: Record<string, { n: string; d: number }> = { W: { n: 'Weekly', d: 7 }, M: { n: 'Monthly', d: 30 }, Q: { n: 'Quarterly', d: 90 }, Y: { n: 'Annually', d: 365 } };
const ST_OPTS: Record<string, string> = { active: 'Active', outoforder: 'Out of Order', renovating: 'Renovating', inactive: 'Inactive' };
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtD(d: string | null | undefined) { if (!d) return '—'; const dt = new Date(d + 'T00:00:00'); return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }
function isRange(l: string | null) { return l && l.includes('-'); }
function normVal(v: any): { tested: boolean; belowRL: boolean; value?: any } | null {
  if (v == null) return null;
  if (typeof v === 'number') return { tested: true, belowRL: false, value: v };
  if (typeof v === 'string') return { tested: true, belowRL: false, value: v };
  if (typeof v === 'object') { if ('tested' in v) return v; if (v.b) return { tested: true, belowRL: true }; if (v.e !== undefined) return { tested: true, belowRL: false, value: v.e }; if (v.v !== undefined) return { tested: true, belowRL: false, value: v.v }; }
  return null;
}

// ══════════ DASHBOARD TAB ══════════
export function DashboardTab({ S, allSP, allPM, dashPeriod, setDashPeriod, dashMonth, setDashMonth, dashYear, setDashYear, dashResult, setDashResult, overallPass, spById, wtName, fmtD: _fmtD, setDetRec }: any) {
  const timeFiltered = useMemo(() => S.recs.filter((r: RecItem) => {
    const d = new Date(r.date);
    if (dashPeriod === 'month') return d.getMonth() === dashMonth && d.getFullYear() === dashYear;
    if (dashPeriod === 'year') return d.getFullYear() === dashYear;
    return true;
  }), [S.recs, dashPeriod, dashMonth, dashYear]);

  const stats = useMemo(() => ({
    total: timeFiltered.length,
    passed: timeFiltered.filter((r: RecItem) => overallPass(r) === 'Pass').length,
    failed: timeFiltered.filter((r: RecItem) => overallPass(r) === 'Fail').length,
    retested: timeFiltered.filter((r: RecItem) => r.sType === 'Re-sampling').length,
    points: new Set(timeFiltered.map((r: RecItem) => r.spId)).size
  }), [timeFiltered, overallPass]);

  const tableFiltered = useMemo(() => {
    let f = timeFiltered;
    if (dashResult === 'pass') f = f.filter((r: RecItem) => overallPass(r) === 'Pass');
    else if (dashResult === 'fail') f = f.filter((r: RecItem) => overallPass(r) === 'Fail');
    return [...f].sort((a: RecItem, b: RecItem) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 50);
  }, [timeFiltered, dashResult, overallPass]);

  const years = useMemo(() => { const y = new Date().getFullYear(); return Array.from({ length: 6 }, (_, i) => y - i); }, []);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <label className="text-[10px] text-slate-400 font-bold uppercase">Period:</label>
        <select value={dashPeriod} onChange={e => setDashPeriod(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
          <option value="month">This Month</option><option value="year">This Year</option><option value="all">All Time</option>
        </select>
        {dashPeriod === 'month' && (
          <select value={dashMonth} onChange={e => setDashMonth(Number(e.target.value))} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
            {MONTH_NAMES.map((m, i) => <option key={i} value={i}>{m}</option>)}
          </select>
        )}
        {dashPeriod !== 'all' && (
          <select value={dashYear} onChange={e => setDashYear(Number(e.target.value))} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
        <label className="text-[10px] text-slate-400 font-bold uppercase ml-4">Result:</label>
        <select value={dashResult} onChange={e => setDashResult(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
          <option value="all">All Results</option><option value="pass">Pass</option><option value="fail">Fail</option>
        </select>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { n: stats.total, l: 'Total Samples', c: 'text-cyan-400' },
          { n: stats.passed, l: 'Passed', c: 'text-emerald-400' },
          { n: stats.failed, l: 'Failed', c: 'text-rose-400' },
          { n: stats.retested, l: 'Re-tested', c: 'text-orange-400' },
          { n: stats.points, l: 'Sampling Points', c: 'text-slate-200' }
        ].map((s, i) => (
          <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold ${s.c}`}>{s.n}</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-1">{s.l}</div>
          </div>
        ))}
      </div>

      {/* Recent table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800">
          <h3 className="text-xs font-bold text-slate-200">Samples ({tableFiltered.length})</h3>
        </div>
        <div className="overflow-x-auto max-h-[400px]">
          <table className="w-full text-xs">
            <thead><tr className="bg-slate-950 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-800">
              <th className="px-3 py-2 text-left">Date</th><th className="px-3 py-2 text-left">Point</th>
              <th className="px-3 py-2 text-left">Bldg</th><th className="px-3 py-2 text-left">Water Type</th>
              <th className="px-3 py-2 text-left">Report</th><th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Result</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-800/50">
              {tableFiltered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No records match the selected filters.</td></tr>
              ) : tableFiltered.map((r: RecItem) => {
                const s = spById(r.spId); const op = overallPass(r);
                return (
                  <tr key={r.id} onClick={() => setDetRec(r)} className="cursor-pointer hover:bg-slate-800/30 transition">
                    <td className="px-3 py-2 font-mono text-slate-400">{fmtD(r.date)}</td>
                    <td className="px-3 py-2 text-slate-200 font-semibold">{s?.n || r.spId}</td>
                    <td className="px-3 py-2 text-slate-400">{s?.bld || ''}</td>
                    <td className="px-3 py-2 text-cyan-400">{wtName(r.wtId)}</td>
                    <td className="px-3 py-2 text-slate-400">{r.rpt || ''}</td>
                    <td className="px-3 py-2 text-slate-400">{r.sType || ''}</td>
                    <td className="px-3 py-2">
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${op === 'Pass' ? 'bg-emerald-950/50 text-emerald-400' : op === 'Fail' ? 'bg-rose-950/50 text-rose-400' : 'bg-amber-950/50 text-orange-400'}`}>{op}</span>
                      <span className="ml-1 text-[10px] text-slate-500">{Object.keys(r.vals || {}).length}p</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════ SCHEDULE TAB ══════════
export function ScheduleTab({ S, allSP, activeSP, calcSchedule, schedMode, setSchedMode, schedPickedMonth, setSchedPickedMonth, schedFwt, setSchedFwt, schedFbld, setSchedFbld, buildings, spById, wtName, getFreq, freqName, fmtD: _fmtD, printSched, toast, dl }: any) {
  const sched = useMemo(() => calcSchedule(), [S.recs, S.locs, S.spStatus, S.spFreq]);

  const items = useMemo(() => {
    let list: any[] = [];
    if (schedMode === 'over') list = sched.overdue;
    else if (schedMode === 'this') list = sched.thisMonth;
    else if (schedMode === 'next') list = sched.nextMonth;
    else {
      list = [...sched.overdue, ...sched.thisMonth, ...sched.nextMonth, ...sched.future];
      const order: Record<string, number> = { overdue: 0, this: 1, next: 2, future: 3 };
      list.sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4) || (a.due - b.due));
      if (schedMode === 'month' && schedPickedMonth) {
        const pY = Number(schedPickedMonth.slice(0, 4)), pM = Number(schedPickedMonth.slice(5, 7));
        const moStart = new Date(pY, pM - 1, 1), moEnd = new Date(pY, pM, 0);
        list = list.filter((i: any) => i.due && i.due >= moStart && i.due <= moEnd);
      }
    }
    if (schedFwt) list = list.filter((i: any) => i.wtId === schedFwt);
    if (schedFbld) list = list.filter((i: any) => { const s = spById(i.spId); return s && s.bld === schedFbld; });
    return list;
  }, [sched, schedMode, schedPickedMonth, schedFwt, schedFbld, spById]);

  function expSchedCsv() {
    if (!items.length) { toast('No schedule data to export.', 'error'); return; }
    const hd = ['Status', 'Point', 'Building', 'Type', 'Interval', 'Last Sampled', 'Due Date', 'Days'];
    const rows = items.map((item: any) => {
      const s = spById(item.spId);
      const days = item.due ? Math.ceil((item.due.getTime() - Date.now()) / 86400000) : null;
      return [item.status, s?.n || item.spId, s?.bld || '', wtName(item.wtId), freqName(getFreq(item.spId)), item.lastDate ? fmtD(item.lastDate) : 'Never', item.due ? fmtD(item.due.toISOString().slice(0, 10)) : '—', days === null ? '—' : days < 0 ? Math.abs(days) + 'd overdue' : days === 0 ? 'Today' : days + 'd'];
    });
    const csv = [hd, ...rows].map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    dl(csv, 'WSP_Schedule_' + new Date().toISOString().slice(0, 10) + '.csv', 'text/csv');
    toast('Schedule exported!');
  }

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { n: sched.overdue.length, l: 'Overdue', c: 'text-rose-400' },
          { n: sched.thisMonth.length, l: 'This Month', c: 'text-orange-400' },
          { n: sched.nextMonth.length, l: 'Next Month', c: 'text-cyan-400' },
          { n: sched.future.length, l: 'Future', c: 'text-emerald-400' }
        ].map((s, i) => (
          <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold ${s.c}`}>{s.n}</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-1">{s.l}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <button onClick={() => setSchedMode('over')} className={`px-3 py-1 rounded text-xs font-bold transition ${schedMode === 'over' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>Overdue</button>
          <button onClick={() => setSchedMode('this')} className={`px-3 py-1 rounded text-xs font-bold transition ${schedMode === 'this' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>This Month</button>
          <button onClick={() => setSchedMode('next')} className={`px-3 py-1 rounded text-xs font-bold transition ${schedMode === 'next' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>Next Month</button>
          <button onClick={() => { setSchedMode('all'); setSchedPickedMonth(''); }} className={`px-3 py-1 rounded text-xs font-bold transition ${schedMode === 'all' ? 'bg-slate-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>Full Schedule</button>
          <input type="month" value={schedPickedMonth} onChange={e => { setSchedPickedMonth(e.target.value); if (e.target.value) setSchedMode('month'); else setSchedMode('this'); }} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" />
          <select value={schedFwt} onChange={e => setSchedFwt(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
            <option value="">All Types</option>{Object.entries(WT).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}
          </select>
          <select value={schedFbld} onChange={e => setSchedFbld(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
            <option value="">All Bldg</option>{buildings.map((b: string) => <option key={b} value={b}>{b}</option>)}
          </select>
          <button onClick={expSchedCsv} className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded transition"><Download className="h-3 w-3" />CSV</button>
          <button onClick={printSched} className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded transition"><Printer className="h-3 w-3" />Print</button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto max-h-[450px] border border-slate-800 rounded-lg">
          <table className="w-full text-xs">
            <thead><tr className="bg-slate-950 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-800 sticky top-0">
              <th className="px-3 py-2 text-left">Status</th><th className="px-3 py-2 text-left">Point</th>
              <th className="px-3 py-2 text-left">Bldg</th><th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Interval</th><th className="px-3 py-2 text-left">Last Sampled</th>
              <th className="px-3 py-2 text-left">Due Date</th><th className="px-3 py-2 text-left">Days</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-800/50">
              {items.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No sampling points in this category.</td></tr>
              ) : items.map((item: any, idx: number) => {
                const s = spById(item.spId);
                const days = item.due ? Math.ceil((item.due.getTime() - Date.now()) / 86400000) : null;
                const badge = item.status === 'overdue' ? 'bg-rose-950/50 text-rose-400' : item.status === 'this' ? 'bg-amber-950/50 text-orange-400' : item.status === 'next' ? 'bg-cyan-950/50 text-cyan-400' : 'bg-emerald-950/50 text-emerald-400';
                return (
                  <tr key={idx} className="hover:bg-slate-800/20">
                    <td className="px-3 py-2"><span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${badge}`}>{item.status === 'overdue' ? 'OVERDUE' : item.status === 'this' ? 'DUE' : item.status === 'next' ? 'UPCOMING' : 'FUTURE'}</span></td>
                    <td className="px-3 py-2 text-slate-200 font-semibold">{s?.n || item.spId}</td>
                    <td className="px-3 py-2 text-slate-400">{s?.bld || ''}</td>
                    <td className="px-3 py-2 text-cyan-400">{wtName(item.wtId)}</td>
                    <td className="px-3 py-2 text-slate-300">{freqName(getFreq(item.spId))}</td>
                    <td className="px-3 py-2 font-mono text-slate-400">{item.lastDate ? fmtD(item.lastDate) : <span className="text-rose-400">Never</span>}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{item.due ? fmtD(item.due.toISOString().slice(0, 10)) : '—'}</td>
                    <td className="px-3 py-2">{days === null ? '—' : days < 0 ? <span className="text-rose-400 font-bold">{Math.abs(days)}d overdue</span> : days === 0 ? <span className="text-orange-400 font-bold">Today</span> : <span className="text-slate-300">{days}d</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════ ADD RECORD TAB ══════════
export function AddRecordTab({ allSP, activeSP, allPM, S, formWt, setFormWt, formSpIds, setFormSpIds, formDate, setFormDate, formSType, setFormSType, formRpt, setFormRpt, formStatus, setFormStatus, formCa, setFormCa, formRmk, setFormRmk, formVals, setFormVals, formReportFile, setFormReportFile, editRecId, spSearch, setSpSearch, handleSaveRec, resetForm, getLim, wtName, toast }: any) {
  const filteredSP = useMemo(() => {
    let pts = activeSP;
    if (formWt) pts = pts.filter((s: SPItem) => s.wt === formWt);
    if (spSearch) {
      const q = spSearch.toLowerCase();
      pts = pts.filter((s: SPItem) => [s.id, s.n, s.bld, s.area || ''].join(' ').toLowerCase().includes(q));
    }
    return pts;
  }, [activeSP, formWt, spSearch]);

  function toggleSp(id: string) {
    setFormSpIds((prev: string[]) => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }
  function toggleParam(pid: string) {
    setFormVals((prev: any) => {
      const cur = prev[pid] || { tested: false, belowRL: false, value: '' };
      return { ...prev, [pid]: { ...cur, tested: !cur.tested, value: cur.tested ? '' : cur.value, belowRL: false } };
    });
  }
  function toggleBRL(pid: string) {
    setFormVals((prev: any) => {
      const cur = prev[pid] || { tested: true, belowRL: false, value: '' };
      return { ...prev, [pid]: { ...cur, belowRL: !cur.belowRL, value: !cur.belowRL ? '' : cur.value } };
    });
  }
  function selectAllParams() {
    const next: any = {};
    allPM.forEach((p: ParamDef) => { next[p.id] = { tested: true, belowRL: false, value: '' }; });
    setFormVals(next);
  }
  function markAllBelowRL() {
    setFormVals((prev: any) => {
      const next = { ...prev };
      allPM.forEach((p: ParamDef) => { if (next[p.id]?.tested && p.f !== 'dn') next[p.id] = { ...next[p.id], belowRL: true, value: '' }; });
      return next;
    });
  }
  function applyPresetSel(idxStr: string) {
    if (idxStr === '') return;
    const preset = S.customPresets[parseInt(idxStr)];
    if (!preset) return;
    const fv: any = {};
    preset.params.forEach((pid: string) => { fv[pid] = { tested: true, belowRL: false, value: '' }; });
    setFormVals(fv);
    toast('Applied preset: ' + preset.n);
  }
  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) { setFormReportFile(null); return; }
    if (f.size > 5 * 1024 * 1024) { toast('File too large. Max 5MB.', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => setFormReportFile({ name: f.name, size: f.size, data: reader.result as string });
    reader.readAsDataURL(f);
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <h2 className="text-sm font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2">
        <Plus className="h-4 w-4 text-cyan-400" />{editRecId ? 'Edit Record' : 'New Sampling Record'}
      </h2>
      <form onSubmit={handleSaveRec} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Water Type *</label>
            <select value={formWt} onChange={e => { setFormWt(e.target.value); setFormSpIds([]); }} className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200" required>
              <option value="">-- Select --</option>
              {Object.entries(WT).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Sampling Date *</label>
            <input type="date" value={formDate} onChange={e => setFormDate(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200" required />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Sampling Type</label>
            <select value={formSType} onChange={e => setFormSType(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200">
              <option>Scheduled</option><option>Re-sampling</option><option>Investigation</option><option>One-time</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Report Number</label>
            <input value={formRpt} onChange={e => setFormRpt(e.target.value)} placeholder="e.g. 5001" className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200" />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Status</label>
            <select value={formStatus} onChange={e => setFormStatus(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200">
              <option>Pass</option><option>Failed - Re-sampling Required</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Upload Report</label>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={handleFile} className="text-xs text-slate-400" />
            {formReportFile && <span className="ml-2 text-[10px] text-emerald-400">📎 {formReportFile.name}</span>}
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Corrective Action</label>
            <input value={formCa} onChange={e => setFormCa(e.target.value)} placeholder="Describe corrective action if any" className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Remarks</label>
            <textarea value={formRmk} onChange={e => setFormRmk(e.target.value)} rows={2} placeholder="General remarks..." className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 resize-none" />
          </div>
        </div>

        {/* Sampling Points */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-[10px] text-slate-400 uppercase font-bold">Sampling Point(s) * ({formSpIds.length} selected)</label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setFormSpIds(filteredSP.map((s: SPItem) => s.id))} className="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold">All</button>
              <button type="button" onClick={() => setFormSpIds([])} className="text-[10px] text-slate-400 hover:text-slate-200 font-bold">Clear</button>
            </div>
          </div>
          <input value={spSearch} onChange={e => setSpSearch(e.target.value)} placeholder="Search point, area, or bldg..." className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 mb-2" />
          <div className="max-h-[160px] overflow-y-auto border border-slate-800 rounded-lg p-2 space-y-0.5">
            {filteredSP.length === 0 ? <p className="text-xs text-slate-500 p-2">Select water type first</p> :
              filteredSP.map((s: SPItem) => (
                <label key={s.id} className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer text-xs transition ${formSpIds.includes(s.id) ? 'bg-cyan-950/30 text-cyan-300' : 'hover:bg-slate-800 text-slate-300'}`}>
                  <input type="checkbox" checked={formSpIds.includes(s.id)} onChange={() => toggleSp(s.id)} className="accent-cyan-500" />
                  <span className="font-semibold">{s.n}</span>
                  <span className="text-slate-500 ml-auto text-[10px]">{s.bld}</span>
                </label>
              ))}
          </div>
        </div>

        {/* Parameters */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-slate-200">Test Results</h3>
            <div className="flex items-center gap-2">
              <button type="button" onClick={selectAllParams} className="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold">Select All</button>
              <button type="button" onClick={markAllBelowRL} className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold">Mark All &lt;RL</button>
              {S.customPresets && S.customPresets.length > 0 && (
                <select defaultValue="" onChange={e => { applyPresetSel(e.target.value); e.target.value = ''; }} title="Apply a saved preset" className="text-[10px] bg-slate-950 border border-slate-800 text-slate-300 rounded px-1.5 py-0.5 font-bold cursor-pointer">
                  <option value="">Preset: -- Choose --</option>
                  {S.customPresets.map((p: PresetItem, i: number) => <option key={i} value={i}>{p.n}</option>)}
                </select>
              )}
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mb-2">Fill in only tested parameters. Leave blank for those not included.</p>
          <div className="space-y-1 max-h-[300px] overflow-y-auto">
            {allPM.map((p: ParamDef) => {
              const st = formVals[p.id] || { tested: false, belowRL: false, value: '' };
              const lim = formWt ? getLim(formWt, p.id) : null;
              return (
                <div key={p.id} className={`flex items-center gap-2 px-2 py-1.5 rounded border text-xs ${st.tested ? 'border-slate-700 bg-slate-800/50' : 'border-slate-800/50 bg-slate-900/30 opacity-50'}`}>
                  <input type="checkbox" checked={st.tested} onChange={() => toggleParam(p.id)} className="accent-cyan-500 w-3.5 h-3.5" />
                  <span className="font-semibold text-slate-200 min-w-[90px]">{p.n}</span>
                  {lim && <span className="text-[9px] text-slate-500">lim: {isRange(lim) ? lim.split('-').join('–') : (p.strict ? '< ' : '≤ ') + lim}</span>}
                  {st.tested && p.f !== 'dn' && (
                    <label className="flex items-center gap-1 text-[10px] text-emerald-400 cursor-pointer">
                      <input type="checkbox" checked={st.belowRL} onChange={() => toggleBRL(p.id)} className="accent-emerald-500 w-3 h-3" />&lt;RL
                    </label>
                  )}
                  {st.tested && !st.belowRL && (
                    p.f === 'dn' ? (
                      <select value={st.value} onChange={e => setFormVals((prev: any) => ({ ...prev, [p.id]: { ...prev[p.id], value: e.target.value } }))} className="bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-xs text-slate-200">
                        <option value="">--</option><option value="detected">Detected</option><option value="not_detected">Not Detected</option>
                      </select>
                    ) : (
                      <>
                        <input type="number" step={p.f === 'i' ? '1' : 'any'} value={st.value} onChange={e => setFormVals((prev: any) => ({ ...prev, [p.id]: { ...prev[p.id], value: e.target.value } }))} className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-xs text-slate-200 font-mono" placeholder="value" />
                        <span className="text-[10px] text-slate-500">{p.u}</span>
                      </>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2 pt-2 border-t border-slate-800">
          <button type="submit" className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition">Save Record</button>
          <button type="button" onClick={resetForm} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-4 py-2 rounded-lg transition">Clear</button>
        </div>
      </form>
    </div>
  );
}

// ══════════ RECORDS TAB ══════════
export function RecordsTab({ S, recSearch, setRecSearch, recFwt, setRecFwt, recFbld, setRecFbld, recFres, setRecFres, recSort, setRecSort, setDetRec, buildings, overallPass, spById, wtName, fmtD: _fmtD }: any) {
  const filtered = useMemo(() => {
    const q = (recSearch || '').toLowerCase();
    let f = S.recs.filter((r: RecItem) => {
      if (recFwt && r.wtId !== recFwt) return false;
      if (recFbld) { const s = spById(r.spId); if (!s || s.bld !== recFbld) return false; }
      if (recFres && overallPass(r) !== recFres) return false;
      if (q) { const s = spById(r.spId); const hay = [s ? s.n : '', s ? s.bld : '', wtName(r.wtId), r.rpt, r.date, r.status].join(' ').toLowerCase(); if (!hay.includes(q)) return false; }
      return true;
    });
    return [...f].sort((a: RecItem, b: RecItem) => {
      const col = recSort.col; let va: any, vb: any;
      if (col === 'date' || col === undefined) { va = new Date(a.date || 0).getTime(); vb = new Date(b.date || 0).getTime(); return recSort.dir === 'asc' ? va - vb : vb - va; }
      else if (col === 'point') { const sa = spById(a.spId), sb = spById(b.spId); va = sa ? sa.n : a.spId; vb = sb ? sb.n : b.spId; }
      else if (col === 'bldg') { const sa = spById(a.spId), sb = spById(b.spId); va = sa ? sa.bld : ''; vb = sb ? sb.bld : ''; }
      else if (col === 'type') { va = wtName(a.wtId); vb = wtName(b.wtId); }
      else if (col === 'rpt') { va = a.rpt || ''; vb = b.rpt || ''; }
      else if (col === 'status') { va = a.status || ''; vb = b.status || ''; }
      else if (col === 'result') { va = overallPass(a); vb = overallPass(b); }
      else { va = ''; vb = ''; }
      va = va || ''; vb = vb || '';
      const cmp = String(va).localeCompare(String(vb), undefined, { numeric: true });
      return recSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [S.recs, recSearch, recFwt, recFbld, recFres, recSort, spById, overallPass, wtName]);

  const toggleSort = (col: string) => setRecSort((prev: any) => ({ col, dir: prev.col === col && prev.dir === 'asc' ? 'desc' : 'asc' }));
  const sortIcon = (col: string) => recSort.col === col ? (recSort.dir === 'asc' ? ' ▲' : ' ▼') : '';
  const Th = ({ col, children }: any) => <th onClick={() => toggleSort(col)} className="px-3 py-2 text-left cursor-pointer select-none hover:text-slate-200">{children}{sortIcon(col)}</th>;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <div className="p-4 border-b border-slate-800 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
          <input value={recSearch} onChange={e => setRecSearch(e.target.value)} placeholder="Search records..." className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded pl-7 pr-2 py-1.5" />
        </div>
        <select value={recFwt} onChange={e => setRecFwt(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
          <option value="">All Types</option>{Object.entries(WT).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}
        </select>
        <select value={recFbld} onChange={e => setRecFbld(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
          <option value="">All Bldg/Cats</option>{buildings.map((b: string) => <option key={b} value={b}>{b}</option>)}
        </select>
        <select value={recFres} onChange={e => setRecFres(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">
          <option value="">All Results</option><option value="Pass">Pass</option><option value="Fail">Fail</option>
        </select>
      </div>
      <div className="overflow-x-auto max-h-[520px]">
        <table className="w-full text-xs">
          <thead><tr className="bg-slate-950 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-800 sticky top-0">
            <Th col="date">Date</Th><Th col="point">Point</Th><Th col="bldg">Bldg/Cat</Th><Th col="type">Type</Th><Th col="rpt">Report</Th><Th col="status">Status</Th><Th col="result">Result</Th><th className="px-3 py-2"></th>
          </tr></thead>
          <tbody className="divide-y divide-slate-800/50">
            {filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No records found.</td></tr>
            ) : filtered.map((r: RecItem) => {
              const s = spById(r.spId); const op = overallPass(r); const ptSt = S.spStatus[r.spId] || 'active';
              return (
                <tr key={r.id} className="hover:bg-slate-800/30 transition">
                  <td className="px-3 py-2 font-mono text-slate-400">{fmtD(r.date)}</td>
                  <td className="px-3 py-2 text-slate-200 font-semibold">{s?.n || r.spId}{ptSt !== 'active' && <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-400">{ST_OPTS[ptSt]}</span>}</td>
                  <td className="px-3 py-2 text-slate-400">{s?.bld || ''}</td>
                  <td className="px-3 py-2 text-cyan-400">{wtName(r.wtId)}</td>
                  <td className="px-3 py-2 text-slate-400">{r.rpt || ''}</td>
                  <td className="px-3 py-2 text-slate-400">{r.status || ''}</td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${op === 'Pass' ? 'bg-emerald-950/50 text-emerald-400' : op === 'Fail' ? 'bg-rose-950/50 text-rose-400' : 'bg-amber-950/50 text-orange-400'}`}>{op}</span>
                    <span className="ml-1 text-[10px] text-slate-500">{Object.keys(r.vals || {}).length}p</span>
                  </td>
                  <td className="px-3 py-2"><button onClick={() => setDetRec(r)} className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-semibold transition">View</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ══════════ LOCATIONS TAB ══════════
export function LocationsTab({ S, allSP, locSearch, setLocSearch, locFwt, setLocFwt, locFbld, setLocFbld, locFst, setLocFst, locShowInactive, setLocShowInactive, locSort, setLocSort, showLocForm, setShowLocForm, locEditId, locForm, setLocForm, handleLocSubmit, startEditLoc, delLoc, getSt, setSt, getFreq, setFreq, freqName, wtName }: any) {
  const points = useMemo(() => {
    const q = (locSearch || '').toLowerCase();
    let pts = allSP.filter((s: SPItem) => {
      const st = getSt(s.id);
      if (!locShowInactive && st === 'inactive') return false;
      if (locFst && st !== locFst) return false;
      if (locFwt && s.wt !== locFwt) return false;
      if (locFbld && s.bld !== locFbld) return false;
      if (q) { const hay = [s.id, s.n, s.bld, s.area, wtName(s.wt)].join(' ').toLowerCase(); if (!hay.includes(q)) return false; }
      return true;
    });
    return [...pts].sort((a: SPItem, b: SPItem) => {
      const col = locSort.col; let va: any, vb: any;
      if (col === 'n') { va = a.n; vb = b.n; }
      else if (col === 'bld') { va = a.bld; vb = b.bld; }
      else if (col === 'area') { va = a.area; vb = b.area; }
      else if (col === 'wt') { va = wtName(a.wt); vb = wtName(b.wt); }
      else if (col === 'freq') { va = getFreq(a.id); vb = getFreq(b.id); }
      else if (col === 'status') { va = getSt(a.id); vb = getSt(b.id); }
      else { va = a.id; vb = b.id; }
      va = va || ''; vb = vb || '';
      const cmp = String(va).localeCompare(String(vb), undefined, { numeric: true });
      return locSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [allSP, locSearch, locFwt, locFbld, locFst, locShowInactive, locSort, getSt, getFreq, wtName]);

  const toggleSort = (col: string) => setLocSort((prev: any) => ({ col, dir: prev.col === col && prev.dir === 'asc' ? 'desc' : 'asc' }));
  const sortIcon = (col: string) => locSort.col === col ? (locSort.dir === 'asc' ? ' ▲' : ' ▼') : '';
  const Th = ({ col, children }: any) => <th onClick={() => toggleSort(col)} className="px-3 py-2 text-left cursor-pointer select-none hover:text-slate-200">{children}{sortIcon(col)}</th>;
  const toggleMonth = (m: number) => setLocForm((f: any) => ({ ...f, sampleMonths: (f.sampleMonths || []).includes(m) ? f.sampleMonths.filter((x: number) => x !== m) : [...(f.sampleMonths || []), m] }));
  const allMonthsOn = (locForm.sampleMonths || []).length === 12;
  const toggleAllMonths = () => setLocForm((f: any) => ({ ...f, sampleMonths: allMonthsOn ? [] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }));
  const toggleOneOff = () => setLocForm((f: any) => ({ ...f, oneOff: !f.oneOff, freq: !f.oneOff ? 'N' : '', sampleMonths: !f.oneOff ? [] : f.sampleMonths }));

  return (
    <div className="space-y-4">
      {/* Add form */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <button onClick={() => setShowLocForm(!showLocForm)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${showLocForm ? 'bg-slate-700 text-slate-200' : 'bg-cyan-600 hover:bg-cyan-500 text-white'}`}>
          <Plus className="h-3.5 w-3.5" />{showLocForm ? 'Cancel' : 'Add Sampling Point'}
        </button>
        {showLocForm && (
          <form onSubmit={handleLocSubmit} className="mt-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-200">{locEditId ? 'Edit Sampling Point' : 'Add New Sampling Point'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Point ID *</label><input value={locForm.id} onChange={e => setLocForm((f: any) => ({ ...f, id: e.target.value }))} placeholder="e.g. UG06-1F" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Display Name *</label><input value={locForm.n} onChange={e => setLocForm((f: any) => ({ ...f, n: e.target.value }))} placeholder="e.g. UG06 1F Pantry" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Water Type *</label><select value={locForm.wt} onChange={e => setLocForm((f: any) => ({ ...f, wt: e.target.value }))} className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5"><option value="">-- Select --</option>{Object.entries(WT).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}</select></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Bldg/Cat *</label><input value={locForm.bld} onChange={e => setLocForm((f: any) => ({ ...f, bld: e.target.value }))} placeholder="e.g. UG06" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Area</label><input value={locForm.area} onChange={e => setLocForm((f: any) => ({ ...f, area: e.target.value }))} placeholder="e.g. Pantry, Kitchen Sink" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Area Link (URL)</label><input value={locForm.areaLink} onChange={e => setLocForm((f: any) => ({ ...f, areaLink: e.target.value }))} placeholder="https://..." className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Sampling Frequency</label><select value={locForm.freq} disabled={locForm.oneOff} onChange={e => setLocForm((f: any) => ({ ...f, freq: e.target.value }))} className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5 disabled:opacity-50"><option value="">Default (from water type)</option><option value="W">Weekly</option><option value="M">Monthly</option><option value="Q">Quarterly</option><option value="Y">Annually</option><option value="N">Nil (one-off only)</option></select></div>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 font-bold uppercase">Sample Months (leave empty for all months)</label>
              <div className="flex items-center gap-4 mt-1 mb-2">
                <label className="text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={allMonthsOn} disabled={locForm.oneOff} onChange={toggleAllMonths} className="accent-cyan-500 w-3 h-3" />Select All</label>
                <label className="text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={locForm.oneOff} onChange={toggleOneOff} className="accent-amber-500 w-3 h-3" />One-off (sample once, no recurring schedule)</label>
              </div>
              <div className="flex flex-wrap gap-2">
                {MONTH_NAMES.map((m, i) => (
                  <label key={i} className="text-[11px] text-slate-300 flex items-center gap-1 px-2 py-1 bg-slate-950 border border-slate-800 rounded cursor-pointer"><input type="checkbox" checked={(locForm.sampleMonths || []).includes(i + 1)} disabled={locForm.oneOff} onChange={() => toggleMonth(i + 1)} className="accent-cyan-500 w-3 h-3" />{m}</label>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button type="submit" className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition">{locEditId ? 'Update Location' : 'Add Location'}</button>
              <button type="button" onClick={() => { setShowLocForm(false); }} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-4 py-2 rounded-lg transition">Cancel</button>
            </div>
          </form>
        )}
      </div>

      {/* List */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="text-xs font-bold text-slate-200 mb-3">All Sampling Points <span className="text-slate-500 font-normal">({points.length} points)</span></h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input value={locSearch} onChange={e => setLocSearch(e.target.value)} placeholder="Search locations..." className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded pl-7 pr-2 py-1.5" />
            </div>
            <select value={locFwt} onChange={e => setLocFwt(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5"><option value="">All Types</option>{Object.entries(WT).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}</select>
            <select value={locFbld} onChange={e => setLocFbld(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5"><option value="">All Bldg/Cats</option>{[...new Set(allSP.map((s: SPItem) => s.bld))].sort().map((b: any) => <option key={b} value={b}>{b}</option>)}</select>
            <select value={locFst} onChange={e => setLocFst(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5"><option value="">All Statuses</option>{Object.entries(ST_OPTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <label className="text-[11px] text-slate-400 flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={locShowInactive} onChange={e => setLocShowInactive(e.target.checked)} className="accent-cyan-500 w-3 h-3" />Show inactive</label>
          </div>
          <div className="mt-2 text-[10px] text-slate-500 flex flex-wrap gap-3">
            <span><span className="text-emerald-400">●</span> Active</span><span><span className="text-rose-400">●</span> Out of Order</span><span><span className="text-orange-400">●</span> Renovating</span><span><span className="text-slate-500">●</span> Inactive</span>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full text-xs">
            <thead><tr className="bg-slate-950 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-800 sticky top-0">
              <Th col="id">ID</Th><Th col="n">Name</Th><Th col="bld">Bldg/Cat</Th><Th col="area">Area</Th><Th col="wt">Water Type</Th><Th col="freq">Frequency</Th><th className="px-3 py-2 text-left">Sample Months</th><Th col="status">Status</Th><th className="px-3 py-2"></th>
            </tr></thead>
            <tbody className="divide-y divide-slate-800/50">
              {points.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">No locations found.</td></tr>
              ) : points.map((s: SPItem) => {
                const st = getSt(s.id); const freq = getFreq(s.id); const loc = S.locs.find((l: SPItem) => l.id === s.id);
                const isUser = !!loc; const sampleMonths = loc?.sampleMonths || []; const isOneOff = !!loc?.oneOff;
                const rowCls = st === 'outoforder' ? 'bg-rose-950/20' : st === 'renovating' ? 'bg-amber-950/20' : st === 'inactive' ? 'opacity-50' : '';
                const monthsDisplay = isOneOff ? <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-950/50 text-orange-400">One-off</span> : (sampleMonths.length > 0 ? sampleMonths.map(m => MONTH_NAMES[m - 1]).join(', ') : <span className="text-slate-500">All months</span>);
                return (
                  <tr key={s.id} className={`${rowCls} hover:bg-slate-800/20`}>
                    <td className="px-3 py-2 font-mono text-slate-400">{s.id}</td>
                    <td className="px-3 py-2 text-slate-200 font-semibold">{s.n}</td>
                    <td className="px-3 py-2 text-slate-400">{s.bld}</td>
                    <td className="px-3 py-2 text-slate-400">{s.areaLink ? <a href={s.areaLink} target="_blank" rel="noopener" className="text-cyan-400 underline">{s.area || s.areaLink}</a> : (s.area || '')}</td>
                    <td className="px-3 py-2 text-cyan-400">{wtName(s.wt)}</td>
                    <td className="px-3 py-2">{isOneOff ? <span className="text-slate-500 text-[11px]">Nil (one-off)</span> : <select value={freq} onChange={e => setFreq(s.id, e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-[11px] rounded px-1.5 py-1"><option value="">Default</option>{Object.entries(FREQ_OPTS).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}</select>}</td>
                    <td className="px-3 py-2 text-[11px] text-slate-300">{monthsDisplay}</td>
                    <td className="px-3 py-2"><select value={st} onChange={e => setSt(s.id, e.target.value)} className={`bg-slate-950 border border-slate-800 text-[11px] rounded px-1.5 py-1 ${st === 'active' ? 'text-emerald-400' : st === 'outoforder' ? 'text-rose-400' : st === 'renovating' ? 'text-orange-400' : 'text-slate-400'}`}>{Object.entries(ST_OPTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                    <td className="px-3 py-2"><div className="flex gap-1"><button onClick={() => startEditLoc(s.id)} className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition" title="Edit"><Edit className="h-3 w-3" /></button>{isUser && <button onClick={() => delLoc(s.id)} className="p-1 bg-slate-800 hover:bg-rose-900 text-rose-400 rounded transition" title="Delete"><Trash2 className="h-3 w-3" /></button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════ PARAMETERS TAB ══════════
export function ParametersTab({ S, allPM, paramSearch, setParamSearch, paramFcat, setParamFcat, showParamForm, setShowParamForm, paramEditId, paramForm, setParamForm, handleParamSubmit, startEditParam, delParam, getLim, showPresetForm, setShowPresetForm, presetEditIdx, setPresetEditIdx, presetForm, setPresetForm, handlePresetSubmit, save, toast, setFormVals, setTab }: any) {
  const cats = useMemo(() => [...new Set(allPM.map((p: ParamDef) => p.c))].sort(), [allPM]);
  const filtered = useMemo(() => {
    const q = (paramSearch || '').toLowerCase();
    return allPM.filter((p: ParamDef) => {
      if (q && !(p.n.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || p.u.toLowerCase().includes(q))) return false;
      if (paramFcat && p.c !== paramFcat) return false;
      return true;
    });
  }, [allPM, paramSearch, paramFcat]);

  const setLim = (wt: string, v: string) => setParamForm((f: any) => ({ ...f, lims: { ...f.lims, [wt]: v } }));
  const togglePresetParam = (pid: string) => setPresetForm((f: any) => ({ ...f, params: f.params.includes(pid) ? f.params.filter((x: string) => x !== pid) : [...f.params, pid] }));
  const startEditPreset = (idx: number) => { const p = S.customPresets[idx]; setPresetEditIdx(idx); setPresetForm({ n: p.n, params: [...p.params] }); setShowPresetForm(true); };
  const delPreset = (idx: number) => { if (!confirm('Delete preset "' + S.customPresets[idx].n + '"?')) return; save({ customPresets: S.customPresets.filter((_: any, i: number) => i !== idx) }); setPresetEditIdx(null); toast('Preset deleted'); };
  const applyPreset = (idx: number) => {
    const preset = S.customPresets[idx]; if (!preset) return;
    const fv: Record<string, any> = {};
    preset.params.forEach((pid: string) => { fv[pid] = { tested: true, belowRL: false, value: '' }; });
    setFormVals(fv); setTab('add'); toast('Applied preset: ' + preset.n);
  };

  return (
    <div className="space-y-4">
      {/* Add parameter */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <button onClick={() => setShowParamForm(!showParamForm)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${showParamForm ? 'bg-slate-700 text-slate-200' : 'bg-cyan-600 hover:bg-cyan-500 text-white'}`}>
          <Plus className="h-3.5 w-3.5" />{showParamForm ? 'Cancel' : 'Add Parameter'}
        </button>
        {showParamForm && (
          <form onSubmit={handleParamSubmit} className="mt-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-200">{paramEditId ? 'Edit Parameter' : 'Add New Parameter'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Parameter ID *</label><input value={paramForm.id} onChange={e => setParamForm((f: any) => ({ ...f, id: e.target.value }))} placeholder="e.g. CHLORINE" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Display Name *</label><input value={paramForm.n} onChange={e => setParamForm((f: any) => ({ ...f, n: e.target.value }))} placeholder="e.g. Chlorine" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Category</label><select value={paramForm.c} onChange={e => setParamForm((f: any) => ({ ...f, c: e.target.value }))} className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5">{['Physical', 'Microbiological', 'Specific Pathogen', 'Inorganic', 'Metals', 'Chemical', 'Other'].map(c => <option key={c} value={c}>{c}</option>)}</select></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Unit *</label><input value={paramForm.u} onChange={e => setParamForm((f: any) => ({ ...f, u: e.target.value }))} placeholder="e.g. mg/L" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Reporting Level</label><input type="number" step="any" min="0" value={paramForm.rl} onChange={e => setParamForm((f: any) => ({ ...f, rl: e.target.value }))} placeholder="e.g. 0.5" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Reference Level / Range</label><input value={paramForm.ref} onChange={e => setParamForm((f: any) => ({ ...f, ref: e.target.value }))} placeholder="e.g. 6.5-8.5 or 500" className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
              <div><label className="text-[10px] text-slate-400 font-bold uppercase">Value Type</label><select value={paramForm.f} onChange={e => setParamForm((f: any) => ({ ...f, f: e.target.value }))} className="w-full mt-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5"><option value="n">Decimal</option><option value="i">Integer</option><option value="dn">Detected / Not Detected</option></select></div>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 font-bold uppercase">Limits by Water Type</label>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-1">
                {Object.keys(WT).map(wt => (
                  <div key={wt}><div className="text-[9px] text-slate-500 mb-0.5">{WT[wt].n}</div><input value={paramForm.lims[wt] || ''} onChange={e => setLim(wt, e.target.value)} placeholder="—" className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1" /></div>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button type="submit" className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition">{paramEditId ? 'Update Parameter' : 'Add Parameter'}</button>
              <button type="button" onClick={() => setShowParamForm(false)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-4 py-2 rounded-lg transition">Cancel</button>
            </div>
          </form>
        )}
      </div>

      {/* Presets */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-1.5"><Layers className="h-4 w-4 text-cyan-400" />Preset Sets</h3>
          <button onClick={() => { setShowPresetForm(!showPresetForm); if (!showPresetForm) { setPresetEditIdx(null); setPresetForm({ n: '', params: [] }); } }} className={`ml-auto flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold transition ${showPresetForm ? 'bg-slate-700 text-slate-200' : 'bg-cyan-600 hover:bg-cyan-500 text-white'}`}><Plus className="h-3 w-3" />{showPresetForm ? 'Hide' : 'Add Preset'}</button>
        </div>
        {showPresetForm && (
          <form onSubmit={handlePresetSubmit} className="mb-3 p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-2">
            <div><label className="text-[10px] text-slate-400 font-bold uppercase">Preset Name *</label><input value={presetForm.n} onChange={e => setPresetForm((f: any) => ({ ...f, n: e.target.value }))} placeholder="e.g. Basic Microbiological" className="w-full mt-1 bg-slate-900 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5" /></div>
            <div>
              <label className="text-[10px] text-slate-400 font-bold uppercase">Parameters *</label>
              <label className="text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer mt-1 mb-1"><input type="checkbox" checked={presetForm.params.length === allPM.length} onChange={e => setPresetForm((f: any) => ({ ...f, params: e.target.checked ? allPM.map((p: ParamDef) => p.id) : [] }))} className="accent-cyan-500 w-3 h-3" />Select All</label>
              <div className="flex flex-wrap gap-1.5 max-h-[160px] overflow-y-auto p-2 bg-slate-900 rounded">
                {allPM.map((p: ParamDef) => (
                  <label key={p.id} className="text-[11px] text-slate-300 flex items-center gap-1 px-2 py-1 bg-slate-950 border border-slate-800 rounded cursor-pointer"><input type="checkbox" checked={presetForm.params.includes(p.id)} onChange={() => togglePresetParam(p.id)} className="accent-cyan-500 w-3 h-3" />{p.n}</label>
                ))}
              </div>
            </div>
            <div className="flex gap-2"><button type="submit" className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg transition">{presetEditIdx !== null ? 'Update Preset' : 'Save Preset'}</button><button type="button" onClick={() => { setShowPresetForm(false); setPresetEditIdx(null); setPresetForm({ n: '', params: [] }); }} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-4 py-1.5 rounded-lg transition">Cancel</button></div>
          </form>
        )}
        {S.customPresets.length === 0 ? <p className="text-xs text-slate-500">No custom presets yet. Click "+ Add Preset" to create one.</p> : (
          <div className="flex flex-wrap gap-2">
            {S.customPresets.map((preset: PresetItem, idx: number) => (
              <div key={idx} className="flex-1 min-w-[220px] max-w-[340px] p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
                <div className="flex items-center justify-between mb-1">
                  <strong className="text-[11px] text-slate-200">{preset.n}</strong>
                  <div className="flex gap-1">
                    <button onClick={() => applyPreset(idx)} className="p-1 bg-slate-800 hover:bg-emerald-900 text-emerald-400 rounded transition" title="Apply to Add Record"><Check className="h-3 w-3" /></button>
                    <button onClick={() => startEditPreset(idx)} className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition" title="Edit"><Edit className="h-3 w-3" /></button>
                    <button onClick={() => delPreset(idx)} className="p-1 bg-slate-800 hover:bg-rose-900 text-rose-400 rounded transition" title="Delete"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500">{preset.params.length} params: {preset.params.map((pid: string) => allPM.find((x: ParamDef) => x.id === pid)?.n || pid).join(', ')}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Parameter table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="text-xs font-bold text-slate-200 mb-3">All Parameters <span className="text-slate-500 font-normal">({filtered.length} of {allPM.length})</span></h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[160px]"><Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" /><input value={paramSearch} onChange={e => setParamSearch(e.target.value)} placeholder="Search parameters..." className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded pl-7 pr-2 py-1.5" /></div>
            <select value={paramFcat} onChange={e => setParamFcat(e.target.value)} className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1.5"><option value="">All Categories</option>{cats.map((c: any) => <option key={c} value={c}>{c}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[460px]">
          <table className="w-full text-xs">
            <thead><tr className="bg-slate-950 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-800 sticky top-0">
              <th className="px-3 py-2 text-left">ID</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Category</th><th className="px-3 py-2 text-left">Unit</th><th className="px-3 py-2 text-left">Report Level</th><th className="px-3 py-2 text-left">Reference</th><th className="px-3 py-2 text-left">Limits by Water Type</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2"></th>
            </tr></thead>
            <tbody className="divide-y divide-slate-800/50">
              {filtered.length === 0 ? <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">No parameters found</td></tr> : filtered.map((p: ParamDef) => {
                const isCustom = S.customParams.some((cp: ParamDef) => cp.id === p.id);
                const refDisplay = getLim('DRINKING', p.id) || (p.ref || '—');
                const vtDisplay = p.f === 'i' ? 'Integer' : p.f === 'dn' ? 'Detected/Not' : 'Decimal';
                const wtLimits = Object.keys(WT).map(wt => { const lim = getLim(wt, p.id); if (!lim) return null; const isCustomLim = S.customLims[wt] && S.customLims[wt][p.id] !== undefined; return <span key={wt} className={`inline-block text-[9px] px-1.5 py-0.5 rounded m-0.5 ${isCustomLim ? 'bg-amber-950/60 text-orange-300' : 'bg-cyan-950/50 text-cyan-300'}`}>{WT[wt].n}: {lim}{isCustomLim ? ' *' : ''}</span>; }).filter(Boolean);
                return (
                  <tr key={p.id} className="hover:bg-slate-800/20">
                    <td className="px-3 py-2 font-mono text-slate-400">{p.id}</td>
                    <td className="px-3 py-2 text-slate-200 font-semibold">{p.n}</td>
                    <td className="px-3 py-2 text-slate-400">{p.c}</td>
                    <td className="px-3 py-2 text-slate-400">{p.u}</td>
                    <td className="px-3 py-2 text-slate-400">{p.rl != null ? p.rl : '—'}</td>
                    <td className="px-3 py-2 text-slate-400">{refDisplay}</td>
                    <td className="px-3 py-2 max-w-[280px]">{wtLimits.length > 0 ? wtLimits : <span className="text-slate-500 text-[10px]">No specific limits</span>}</td>
                    <td className="px-3 py-2 text-slate-400">{vtDisplay}</td>
                    <td className="px-3 py-2 whitespace-nowrap"><div className="flex gap-1"><button onClick={() => startEditParam(p.id)} className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition" title="Edit"><Edit className="h-3 w-3" /></button>{isCustom && <button onClick={() => delParam(p.id)} className="p-1 bg-slate-800 hover:bg-rose-900 text-rose-400 rounded transition" title="Delete"><Trash2 className="h-3 w-3" /></button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════ IMPORT / EXPORT TAB ══════════
export function ImportExportTab({ expFrom, setExpFrom, expTo, setExpTo, expXlsx, expCsv, expLocXlsx, expLocCsv, expSchedXlsx, expSchedCsv, backup, handleRestore, handleImportFile, impPreview, setImpPreview, confImpRec, impLocPreview, setImpLocPreview, confImpLoc, impSchedPreview, setImpSchedPreview, confImpSched }: any) {
  const Preview = ({ data, onConfirm, onCancel, label }: any) => data ? (
    <div className="mt-2">
      <p className="text-xs text-slate-300 mb-1"><strong>{data.rows.length}</strong> {label} found.</p>
      <div className="overflow-x-auto max-h-[200px] border border-slate-800 rounded">
        <table className="w-full text-[10px]">
          <thead><tr className="bg-slate-950">{data.hd.map((h: string, i: number) => <th key={i} className="px-2 py-1 text-left text-slate-400 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {data.rows.slice(0, 8).map((r: any[], i: number) => <tr key={i} className="border-t border-slate-800/50">{data.hd.map((_: any, j: number) => <td key={j} className="px-2 py-1 text-slate-300">{String(r[j] ?? '')}</td>)}</tr>)}
            {data.rows.length > 8 && <tr><td colSpan={data.hd.length} className="px-2 py-1 text-center text-slate-500">... and {data.rows.length - 8} more</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2 mt-2">
        <button onClick={onConfirm} className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition">Import</button>
        <button onClick={onCancel} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-3 py-1.5 rounded-lg transition">Cancel</button>
      </div>
    </div>
  ) : null;

  const Section = ({ title, desc, children }: any) => (
    <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
      <h4 className="text-xs font-bold text-slate-200 mb-0.5">{title}</h4>
      <p className="text-[10px] text-slate-500 mb-2">{desc}</p>
      {children}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Records */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-cyan-400" />Records Data</h3>
        <div className="space-y-3">
          <Section title="Export" desc="Download records as Excel (.xlsx) or CSV. Leave dates empty to export all.">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <label className="text-[11px] text-slate-400 font-semibold">From:</label>
              <input type="date" value={expFrom} onChange={e => setExpFrom(e.target.value)} className="bg-slate-900 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1" />
              <label className="text-[11px] text-slate-400 font-semibold">To:</label>
              <input type="date" value={expTo} onChange={e => setExpTo(e.target.value)} className="bg-slate-900 border border-slate-800 text-slate-200 text-xs rounded px-2 py-1" />
              <button onClick={() => { setExpFrom(''); setExpTo(''); }} className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded transition">Clear Dates</button>
            </div>
            <div className="flex gap-2">
              <button onClick={expXlsx} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition"><Download className="h-3 w-3" />Export to Excel (.xlsx)</button>
              <button onClick={expCsv} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition"><Download className="h-3 w-3" />Export as CSV</button>
            </div>
          </Section>
          <Section title="Import" desc="Upload an Excel (.xlsx) or CSV file. New parameters will be auto-detected.">
            <input type="file" accept=".xlsx,.xls,.csv" onChange={e => handleImportFile(e, 'rec')} className="text-xs text-slate-400 file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 file:text-xs file:cursor-pointer" />
            <Preview data={impPreview} onConfirm={confImpRec} onCancel={() => setImpPreview(null)} label="records" />
          </Section>
        </div>
      </div>

      {/* Locations */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-1.5"><MapPin className="h-4 w-4 text-cyan-400" />Locations</h3>
        <div className="space-y-3">
          <Section title="Export" desc="Download all sampling points with their statuses as Excel (.xlsx) or CSV.">
            <div className="flex gap-2">
              <button onClick={expLocXlsx} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition"><Download className="h-3 w-3" />Export Locations to Excel</button>
              <button onClick={expLocCsv} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition"><Download className="h-3 w-3" />Export Locations as CSV</button>
            </div>
          </Section>
          <Section title="Import" desc="Upload a file with sampling point definitions. New points added; existing points updated.">
            <input type="file" accept=".xlsx,.xls,.csv" onChange={e => handleImportFile(e, 'loc')} className="text-xs text-slate-400 file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 file:text-xs file:cursor-pointer" />
            <Preview data={impLocPreview} onConfirm={confImpLoc} onCancel={() => setImpLocPreview(null)} label="locations" />
          </Section>
        </div>
      </div>

      {/* Schedule */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-1.5"><Calendar className="h-4 w-4 text-cyan-400" />Schedule</h3>
        <div className="space-y-3">
          <Section title="Export" desc="Download schedule settings (frequency and status) for all sampling points.">
            <div className="flex gap-2">
              <button onClick={expSchedXlsx} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition"><Download className="h-3 w-3" />Export Schedule to Excel</button>
              <button onClick={expSchedCsv} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition"><Download className="h-3 w-3" />Export Schedule as CSV</button>
            </div>
          </Section>
          <Section title="Import" desc="Upload a file with schedule settings. Existing settings will be updated.">
            <input type="file" accept=".xlsx,.xls,.csv" onChange={e => handleImportFile(e, 'sched')} className="text-xs text-slate-400 file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 file:text-xs file:cursor-pointer" />
            <Preview data={impSchedPreview} onConfirm={confImpSched} onCancel={() => setImpSchedPreview(null)} label="schedule rows" />
          </Section>
        </div>
      </div>

      {/* Data management */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-1.5"><Database className="h-4 w-4 text-cyan-400" />Data Management</h3>
        <div className="flex flex-wrap gap-2">
          <button onClick={backup} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition"><Download className="h-3 w-3" />Backup All Data (JSON)</button>
          <label className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"><Upload className="h-3 w-3" />Restore from Backup<input type="file" accept=".json" onChange={handleRestore} className="hidden" /></label>
        </div>
      </div>
    </div>
  );
}

// ══════════ DETAIL MODAL ══════════
export function DetailModal({ rec, allPM, spById, wtName, getLim, chkPass, overallPass, canEdit, onClose, onEdit, onDelete }: any) {
  const s = spById(rec.spId);
  const op = overallPass(rec);
  const entries = Object.entries(rec.vals || {});
  const testedEntries = entries.filter(([, v]) => { const nv = normVal(v); return nv && nv.tested; });
  const allPids = allPM.map((p: ParamDef) => p.id);
  const untested = allPids.filter((pid: string) => !entries.find(([k]) => k === pid));
  const editable = canEdit(rec);
  const Field = ({ label, children }: any) => <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5"><div className="text-[9px] text-slate-500 uppercase font-bold mb-0.5">{label}</div><div className="text-xs text-slate-200 break-words">{children || '—'}</div></div>;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
          <h3 className="text-sm font-bold text-slate-100">{s ? s.n : rec.spId}</h3>
          <div className="flex items-center gap-1.5">
            {editable && <button onClick={onEdit} className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-semibold transition"><Edit className="h-3 w-3" />Edit</button>}
            <button onClick={onDelete} className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-rose-900 text-rose-400 rounded text-[11px] font-semibold transition"><Trash2 className="h-3 w-3" />Delete</button>
            <button onClick={onClose} className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            <Field label="Sampling Date">{fmtD(rec.date)}</Field>
            <Field label="Water Type">{wtName(rec.wtId)}</Field>
            <Field label="Bldg/Cat">{s?.bld || '—'}</Field>
            <Field label="Area">{s?.areaLink ? <a href={s.areaLink} target="_blank" rel="noopener" className="text-cyan-400 underline">{s.area || s.areaLink}</a> : (s?.area || '—')}</Field>
            <Field label="Sampling Type">{rec.sType || '—'}</Field>
            <Field label="Report Number">{rec.rpt || '—'}</Field>
            <Field label="Status">{rec.status || '—'}</Field>
            <Field label="Overall Result"><span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${op === 'Pass' ? 'bg-emerald-950/50 text-emerald-400' : op === 'Fail' ? 'bg-rose-950/50 text-rose-400' : 'bg-amber-950/50 text-orange-400'}`}>{op}</span></Field>
            {rec.created && <Field label="Created">{editable ? <span className="text-emerald-400">Editable (24h window)</span> : <span className="text-rose-400">Edit expired</span>}</Field>}
          </div>
          {rec.reportFile && (
            <Field label="Report File">{rec.reportFile.data ? <a href={rec.reportFile.data} download={rec.reportFile.name} className="text-cyan-400 font-semibold">📎 {rec.reportFile.name} ({(rec.reportFile.size / 1024).toFixed(1)} KB)</a> : <span className="text-slate-400">📎 {rec.reportFile.name}</span>}</Field>
          )}
          {rec.ca && <Field label="Corrective Action">{rec.ca}</Field>}
          {rec.rmk && <Field label="Remarks">{rec.rmk}</Field>}

          <div>
            <p className="text-[11px] text-slate-500 mb-2">{testedEntries.length} of {allPids.length} parameters tested</p>
            {testedEntries.length > 0 && (
              <div className="overflow-x-auto border border-slate-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead><tr className="bg-slate-950 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-800">
                    <th className="px-3 py-2 text-left">Parameter</th><th className="px-3 py-2 text-left">Value</th><th className="px-3 py-2 text-left">Unit</th><th className="px-3 py-2 text-left">Limit</th><th className="px-3 py-2 text-left">Result</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {testedEntries.map(([pid, val]) => {
                      const nv = normVal(val); if (!nv) return null;
                      const p = allPM.find((x: ParamDef) => x.id === pid); const lim = getLim(rec.wtId, pid); const ok = chkPass(pid, val, lim);
                      const limTxt = lim ? (isRange(lim) ? lim.split('-').join(' – ') : (p?.strict ? '< ' : '≤ ') + lim) : '—';
                      let valTxt: any;
                      if (nv.belowRL) valTxt = <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-950/50 text-cyan-300">&lt; RL</span>;
                      else if (nv.value === 'detected') valTxt = <strong className="text-rose-400">Detected</strong>;
                      else if (nv.value === 'not_detected') valTxt = <strong className="text-emerald-400">Not Detected</strong>;
                      else if (nv.value != null) valTxt = <strong className="text-slate-100">{String(nv.value)}</strong>;
                      else valTxt = '—';
                      return (
                        <tr key={pid}>
                          <td className="px-3 py-2 text-slate-200">{p ? p.n : pid}</td>
                          <td className="px-3 py-2">{valTxt}</td>
                          <td className="px-3 py-2 text-slate-400">{p ? p.u : ''}</td>
                          <td className="px-3 py-2 text-slate-400">{limTxt}</td>
                          <td className="px-3 py-2">{ok === null ? '—' : ok ? <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-950/50 text-emerald-400">Pass</span> : <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-950/50 text-rose-400">FAIL</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {untested.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] text-slate-500 mb-1.5">Not tested:</p>
                <div className="flex flex-wrap gap-1.5">{untested.map((pid: string) => { const p = allPM.find((x: ParamDef) => x.id === pid); return <span key={pid} className="text-[11px] px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-500">{p ? p.n : pid}</span>; })}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
