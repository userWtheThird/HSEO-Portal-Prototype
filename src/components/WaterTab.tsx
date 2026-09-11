import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Droplets, AlertTriangle, CheckCircle, Plus, Activity, Waves,
  ClipboardList, Edit, Trash2, XCircle, Clock, MapPin, Settings,
  X, FileText, Calendar, Layers, ChevronRight, Filter, TrendingUp,
  Save, Grid, Check, Zap, Download, Upload, Printer, Search,
  ArrowUpDown, Eye, RefreshCw, Database, FolderSync, Lock, Unlock
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { User, WaterLog, Location, Person } from '../types';
import { DashboardTab, ScheduleTab, AddRecordTab, RecordsTab, LocationsTab, ParametersTab, ImportExportTab, DetailModal } from './WaterTabViews';

// ══════════ WATER TYPE CONSTANTS ══════════
const WT: Record<string, { n: string; i: number; m: string }> = {
  DRINKING: { n: 'Drinking Fountain', i: 1, m: 'Annually' },
  SPW: { n: 'Swimming Pool', i: 2, m: 'Weekly' },
  DENTAL: { n: 'Dental Water', i: 3, m: 'Quarterly' },
  FOUNTAIN: { n: 'Decorative Fountain', i: 4, m: 'Monthly' },
  POTABLE: { n: 'Potable Water', i: 5, m: 'Monthly' }
};

// ══════════ BUILT-IN PARAMETERS ══════════
interface ParamDef { id: string; n: string; c: string; u: string; f: 'n' | 'i' | 'dn'; rl?: number; ref?: string; strict?: boolean; }
const PM: ParamDef[] = [
  { id: 'pH', n: 'pH', c: 'Physical', u: 'pH unit', f: 'n', rl: 0.1, ref: '6.5-8.5' },
  { id: 'TURB', n: 'Turbidity', c: 'Physical', u: 'NTU', f: 'n', rl: 0.2, ref: '0.5' },
  { id: 'TEMP', n: 'Temperature', c: 'Physical', u: '°C', f: 'n', rl: 0.1, ref: '25' },
  { id: 'HPC', n: 'HPC', c: 'Microbiological', u: 'CFU/mL', f: 'i', rl: 1, ref: '500' },
  { id: 'ECOLI', n: 'E. coli', c: 'Microbiological', u: 'CFU/100mL', f: 'i', rl: 1, ref: '0' },
  { id: 'TC', n: 'Total Coliform', c: 'Microbiological', u: 'CFU/100mL', f: 'i', rl: 1, ref: '0' },
  { id: 'LEG', n: 'Legionella', c: 'Specific Pathogen', u: 'CFU/mL', f: 'i', rl: 10, ref: '10', strict: true },
  { id: 'VC', n: 'Vibrio cholerae', c: 'Specific Pathogen', u: 'per 100mL', f: 'dn', rl: 1, ref: '0' },
  { id: 'PB', n: 'Lead', c: 'Metals', u: 'µg/L', f: 'n', rl: 5, ref: '10' },
  { id: 'CU', n: 'Copper', c: 'Metals', u: 'mg/L', f: 'n', rl: 0.05, ref: '1' },
  { id: 'NI', n: 'Nickel', c: 'Metals', u: 'µg/L', f: 'n', rl: 1, ref: '70' },
  { id: 'SB', n: 'Antimony', c: 'Metals', u: 'µg/L', f: 'n', rl: 2.5, ref: '10' },
  { id: 'AS', n: 'Arsenic', c: 'Metals', u: 'µg/L', f: 'n', rl: 2.5, ref: '10' },
  { id: 'CD', n: 'Cadmium', c: 'Metals', u: 'µg/L', f: 'n', rl: 2.5, ref: '3' },
  { id: 'CR', n: 'Chromium', c: 'Metals', u: 'µg/L', f: 'n', rl: 0.25, ref: '50' },
  { id: 'ZN', n: 'Zinc', c: 'Metals', u: 'mg/L', f: 'n', rl: 0.1, ref: '3' },
  { id: 'F', n: 'Fluoride', c: 'Chemical', u: 'mg/L', f: 'n', rl: 0.2, ref: '1.5' },
  { id: 'N', n: 'Nitrate', c: 'Chemical', u: 'mg/L', f: 'n', rl: 2.2, ref: '10' },
  { id: 'S', n: 'Sulfate', c: 'Chemical', u: 'mg/L', f: 'n', rl: 5, ref: '250' }
];

// ══════════ BUILT-IN LIMITS ══════════
const LIM: Record<string, Record<string, string>> = {
  DRINKING: { pH: '6.5-8.5', TURB: '0.5', TEMP: '25', HPC: '500', ECOLI: '0', TC: '0', LEG: '10', PB: '10', CU: '1', NI: '70', SB: '10', AS: '10', CD: '3', CR: '50', ZN: '3', F: '1.5', N: '10', S: '250' },
  SPW: { pH: '7.2-7.8', TURB: '5', TEMP: '30', HPC: '200', ECOLI: '0', TC: '0', LEG: '10', VC: '0' },
  DENTAL: { HPC: '200', ECOLI: '0', TC: '0', LEG: '10', PB: '10', CU: '1', F: '1.5', N: '10' },
  FOUNTAIN: { pH: '6.5-9.0', TURB: '0.5', LEG: '10', HPC: '1000' },
  POTABLE: { pH: '6.5-8.5', TURB: '0.5', HPC: '500', ECOLI: '0', TC: '0', PB: '10', CU: '1', F: '1.5', N: '10', S: '250' }
};

const FREQ_OPTS: Record<string, { n: string; d: number }> = {
  W: { n: 'Weekly', d: 7 }, M: { n: 'Monthly', d: 30 },
  Q: { n: 'Quarterly', d: 90 }, Y: { n: 'Annually', d: 365 }
};
const ST_OPTS: Record<string, string> = { active: 'Active', outoforder: 'Out of Order', renovating: 'Renovating', inactive: 'Inactive' };
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ══════════ INTERNAL DATA TYPES ══════════
interface SPItem { id: string; n: string; wt: string; bld: string; area?: string; areaLink?: string; freq?: string; sampleMonths?: number[]; oneOff?: boolean; }
interface RecItem { id: string; date: string; spId: string; wtId: string; vals: Record<string, any>; sType?: string; rpt?: string; status?: string; ca?: string; rmk?: string; created?: string; reportFile?: { name: string; size: number; data?: string; fileName?: string }; }
interface PresetItem { n: string; params: string[]; }
interface WState { recs: RecItem[]; locs: SPItem[]; spStatus: Record<string, string>; spFreq: Record<string, string>; customParams: ParamDef[]; customPresets: PresetItem[]; customLims: Record<string, Record<string, string>>; }

const LS_KEY = 'WSP_STATE_V2';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ══════════ HELPERS ══════════
function normVal(v: any): { tested: boolean; belowRL: boolean; value?: any } | null {
  if (v == null) return null;
  if (typeof v === 'number') return { tested: true, belowRL: false, value: v };
  if (typeof v === 'string') return { tested: true, belowRL: false, value: v };
  if (typeof v === 'object') {
    if ('tested' in v) return v;
    if (v.b) return { tested: true, belowRL: true };
    if (v.e !== undefined) return { tested: true, belowRL: false, value: v.e };
    if (v.v !== undefined) return { tested: true, belowRL: false, value: v.v };
  }
  return null;
}
function compressVals(vals: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  Object.entries(vals || {}).forEach(([k, v]) => {
    const nv = normVal(v);
    if (!nv || !nv.tested) return;
    if (nv.belowRL) out[k] = { b: true };
    else if (typeof nv.value === 'number') out[k] = nv.value;
    else out[k] = { e: nv.value };
  });
  return out;
}
function isRange(l: string | null) { return l && l.includes('-'); }
function fmtD(d: string | null | undefined) {
  if (!d) return '—';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
function dl(content: string, name: string, type: string) {
  const b = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}

// ══════════ COMPONENT ══════════
interface WaterTabProps {
  currentUser: User;
  waterLogs: WaterLog[];
  locations: Location[];
  persons: Person[];
  onAddWaterLog: (log: WaterLog, logDetails: string) => void;
  onBatchAddWaterLogs?: (logs: WaterLog[], logDetails: string) => void;
}

export default function WaterTab({ currentUser, waterLogs, locations, persons, onAddWaterLog, onBatchAddWaterLogs }: WaterTabProps) {
  // ── Tab state ──
  const [tab, setTab] = useState<'dash' | 'sched' | 'add' | 'rec' | 'loc' | 'param' | 'io'>('dash');

  // ── Core data state ──
  const [S, setS] = useState<WState>({ recs: [], locs: [], spStatus: {}, spFreq: {}, customParams: [], customPresets: [], customLims: {} });
  const [loaded, setLoaded] = useState(false);

  // ── Dashboard filters ──
  const [dashPeriod, setDashPeriod] = useState<'month' | 'year' | 'all'>('month');
  const [dashMonth, setDashMonth] = useState(new Date().getMonth());
  const [dashYear, setDashYear] = useState(new Date().getFullYear());
  const [dashResult, setDashResult] = useState<'all' | 'pass' | 'fail'>('all');

  // ── Schedule state ──
  const [schedMode, setSchedMode] = useState<'over' | 'this' | 'next' | 'all' | 'month'>('this');
  const [schedPickedMonth, setSchedPickedMonth] = useState('');
  const [schedFwt, setSchedFwt] = useState('');
  const [schedFbld, setSchedFbld] = useState('');

  // ── Add Record form state ──
  const [formWt, setFormWt] = useState('');
  const [formSpIds, setFormSpIds] = useState<string[]>([]);
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formSType, setFormSType] = useState('Scheduled');
  const [formRpt, setFormRpt] = useState('');
  const [formStatus, setFormStatus] = useState('Pass');
  const [formCa, setFormCa] = useState('');
  const [formRmk, setFormRmk] = useState('');
  const [formVals, setFormVals] = useState<Record<string, { tested: boolean; belowRL: boolean; value: string }>>({});
  const [formReportFile, setFormReportFile] = useState<{ name: string; size: number; data?: string } | null>(null);
  const [editRecId, setEditRecId] = useState('');
  const [spSearch, setSpSearch] = useState('');

  // ── Records tab state ──
  const [recSearch, setRecSearch] = useState('');
  const [recFwt, setRecFwt] = useState('');
  const [recFbld, setRecFbld] = useState('');
  const [recFres, setRecFres] = useState('');
  const [recSort, setRecSort] = useState<{ col: string; dir: 'asc' | 'desc' }>({ col: 'date', dir: 'desc' });
  const [detRec, setDetRec] = useState<RecItem | null>(null);

  // ── Locations tab state ──
  const [showLocForm, setShowLocForm] = useState(false);
  const [locEditId, setLocEditId] = useState('');
  const [locForm, setLocForm] = useState({ id: '', n: '', wt: '', bld: '', area: '', areaLink: '', freq: '', sampleMonths: [] as number[], oneOff: false });
  const [locSearch, setLocSearch] = useState('');
  const [locFwt, setLocFwt] = useState('');
  const [locFbld, setLocFbld] = useState('');
  const [locFst, setLocFst] = useState('');
  const [locShowInactive, setLocShowInactive] = useState(false);
  const [locSort, setLocSort] = useState<{ col: string; dir: 'asc' | 'desc' }>({ col: 'id', dir: 'asc' });

  // ── Parameters tab state ──
  const [showParamForm, setShowParamForm] = useState(false);
  const [paramEditId, setParamEditId] = useState('');
  const [paramForm, setParamForm] = useState({ id: '', n: '', c: 'Physical', u: '', rl: '', ref: '', f: 'n' as string, lims: {} as Record<string, string> });
  const [paramSearch, setParamSearch] = useState('');
  const [paramFcat, setParamFcat] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetEditIdx, setPresetEditIdx] = useState<number | null>(null);
  const [presetForm, setPresetForm] = useState({ n: '', params: [] as string[] });

  // ── Import/Export state ──
  const [expFrom, setExpFrom] = useState('');
  const [expTo, setExpTo] = useState('');
  const [impPreview, setImpPreview] = useState<{ hd: string[]; rows: any[][] } | null>(null);
  const [impLocPreview, setImpLocPreview] = useState<{ hd: string[]; rows: any[][] } | null>(null);
  const [impSchedPreview, setImpSchedPreview] = useState<{ hd: string[]; rows: any[][] } | null>(null);

  // ── Toast ──
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const toast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 2500);
  }, []);

  // ── Load from localStorage ──
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) { setS(JSON.parse(raw)); }
    } catch (e) { console.error('WSP load error', e); }
    setLoaded(true);
  }, []);

  // ── Persist to localStorage ──
  const save = useCallback((next?: Partial<WState>) => {
    setS(prev => {
      const updated = next ? { ...prev, ...next } : prev;
      try { localStorage.setItem(LS_KEY, JSON.stringify(updated)); } catch (e) {}
      return updated;
    });
  }, []);

  // ── Derived helpers ──
  const allSP = useMemo((): SPItem[] => {
    const customIds = new Set(S.locs.map(l => l.id));
    const builtIn: SPItem[] = []; // No built-in SP in this version
    return [...builtIn.filter(sp => !customIds.has(sp.id)), ...S.locs];
  }, [S.locs]);

  const activeSP = useMemo(() => allSP.filter(s => getSt(s.id) === 'active'), [allSP, S.spStatus]);
  const allPM = useMemo((): ParamDef[] => [...PM, ...S.customParams], [S.customParams]);
  const buildings = useMemo(() => [...new Set(allSP.map(s => s.bld))].sort(), [allSP]);

  function getSt(id: string) { return S.spStatus[id] || 'active'; }
  function setSt(id: string, st: string) {
    const next = { ...S.spStatus };
    if (st === 'active') delete next[id]; else next[id] = st;
    save({ spStatus: next });
  }
  function getFreq(id: string) {
    if (S.spFreq[id]) return S.spFreq[id];
    const cl = S.locs.find(l => l.id === id);
    if (cl && cl.freq) return cl.freq;
    return 'M';
  }
  function setFreq(id: string, f: string) {
    const next = { ...S.spFreq };
    if (!f) delete next[id]; else next[id] = f;
    save({ spFreq: next });
  }
  function freqName(f: string) { if (f === 'N') return 'Nil'; return FREQ_OPTS[f] ? FREQ_OPTS[f].n : 'Default'; }
  function spById(id: string) { return allSP.find(s => s.id === id); }
  function wtName(id: string) { return WT[id] ? WT[id].n : id; }
  function getLim(wtId: string, pId: string): string | null {
    const c = S.customLims[wtId]?.[pId];
    if (c !== undefined && c !== null && c !== '') return c;
    const builtIn = (LIM[wtId] || {})[pId];
    if (builtIn !== undefined && builtIn !== null && builtIn !== '') return builtIn;
    const p = allPM.find(x => x.id === pId);
    if (p && p.ref !== undefined && p.ref !== null && p.ref !== '') return p.ref;
    return null;
  }
  function chkPass(pId: string, val: any, lim: string | null): boolean | null {
    const nv = normVal(val);
    if (!nv || !nv.tested) return null;
    if (nv.belowRL) return true;
    if (!lim) return null;
    const p = allPM.find(x => x.id === pId);
    if (p?.f === 'dn') return nv.value === 'not_detected';
    if (isRange(lim)) {
      const [lo, hi] = lim.split('-').map(Number);
      const v = typeof nv.value === 'number' ? nv.value : parseFloat(nv.value);
      if (isNaN(v)) return null;
      return v >= lo && v <= hi;
    }
    const v = typeof nv.value === 'number' ? nv.value : parseFloat(nv.value);
    if (isNaN(v)) return null;
    const l = parseFloat(lim);
    return p?.strict ? v < l : v <= l;
  }
  function overallPass(rec: RecItem): 'Pass' | 'Fail' | 'Pending' {
    const entries = Object.entries(rec.vals || {});
    if (!entries.length) return 'Pending';
    let anyFail = false;
    entries.forEach(([pid, val]) => {
      const lim = getLim(rec.wtId, pid);
      const ok = chkPass(pid, val, lim);
      if (ok === false) anyFail = true;
    });
    return anyFail ? 'Fail' : 'Pass';
  }
  function canEdit(rec: RecItem) {
    if (!rec.created) return false;
    const created = new Date(rec.created);
    const now = new Date();
    return (now.getTime() - created.getTime()) / (1000 * 60 * 60) < 24;
  }

  // ══════════ SCHEDULE CALCULATION ══════════
  function calcSchedule() {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const thisEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const nextEnd = new Date(now.getFullYear(), now.getMonth() + 2, 0);
    const overdue: any[] = [], thisMonth: any[] = [], nextMonth: any[] = [], future: any[] = [];
    activeSP.forEach(sp => {
      const loc = S.locs.find(l => l.id === sp.id);
      const sampleMonths = loc?.sampleMonths || [];
      if (loc?.oneOff && S.recs.some(r => r.spId === sp.id)) return;
      const currentMonth = now.getMonth() + 1;
      const nextMonthNum = (now.getMonth() + 1) % 12 + 1;
      if (sampleMonths.length > 0) {
        if (!sampleMonths.includes(currentMonth) && !sampleMonths.includes(nextMonthNum)) return;
      }
      const ptRecs = S.recs.filter(r => r.spId === sp.id).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const lastRec = ptRecs[0];
      const lastDate = lastRec ? new Date(lastRec.date + 'T00:00:00') : null;
      const freq = getFreq(sp.id);
      const freqDays = FREQ_OPTS[freq] ? FREQ_OPTS[freq].d : 30;
      let due: Date | null = null;
      if (sampleMonths.length > 0) {
        const sorted = [...sampleMonths].sort((a, b) => a - b);
        if (lastDate) {
          const lastMonth = lastDate.getMonth() + 1;
          const lastYear = lastDate.getFullYear();
          const nextSchedAfterSample = sorted.find(m => m > lastMonth);
          let fulfilledMonth: number, fulfilledYear: number;
          if (nextSchedAfterSample) { fulfilledMonth = nextSchedAfterSample; fulfilledYear = lastYear; }
          else { fulfilledMonth = sorted[0]; fulfilledYear = lastYear + 1; }
          const idx = sorted.indexOf(fulfilledMonth);
          const nextIdx = (idx + 1) % sorted.length;
          const nextMo = sorted[nextIdx];
          due = nextMo > fulfilledMonth ? new Date(fulfilledYear, nextMo, 0) : new Date(fulfilledYear + 1, nextMo, 0);
        } else {
          const upcoming = sorted.find(m => m >= currentMonth);
          due = upcoming ? new Date(now.getFullYear(), upcoming, 0) : new Date(now.getFullYear(), sorted[sorted.length - 1], 0);
        }
      } else if (lastDate) {
        due = new Date(lastDate.getTime() + freqDays * 86400000);
      } else {
        due = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      }
      const item = { spId: sp.id, wtId: sp.wt, lastDate: lastDate ? lastDate.toISOString().slice(0, 10) : null, due, sampleMonths, status: '' };
      if (!due) return;
      if (due < now) { item.status = 'overdue'; overdue.push(item); }
      else if (due <= thisEnd) { item.status = 'this'; thisMonth.push(item); }
      else if (due <= nextEnd) { item.status = 'next'; nextMonth.push(item); }
      else { item.status = 'future'; future.push(item); }
    });
    overdue.sort((a, b) => a.due - b.due);
    thisMonth.sort((a, b) => a.due - b.due);
    nextMonth.sort((a, b) => a.due - b.due);
    future.sort((a, b) => a.due - b.due);
    return { overdue, thisMonth, nextMonth, future };
  }

  // ══════════ SAVE RECORD ══════════
  function handleSaveRec(e: React.FormEvent) {
    e.preventDefault();
    if (!formWt || !formSpIds.length) { toast('Select water type and at least one sampling point.', 'error'); return; }
    const vals: Record<string, any> = {};
    const missing: string[] = [];
    allPM.forEach(p => {
      const st = formVals[p.id];
      if (!st?.tested) return;
      if (p.f === 'dn') {
        if (!st.value) { missing.push(p.n); return; }
        vals[p.id] = { tested: true, belowRL: false, value: st.value };
      } else if (st.belowRL) {
        vals[p.id] = { tested: true, belowRL: true };
      } else {
        if (!st.value) { missing.push(p.n); return; }
        const num = p.f === 'i' ? parseInt(st.value) : parseFloat(st.value);
        vals[p.id] = { tested: true, belowRL: false, value: num };
      }
    });
    if (missing.length) { toast('Enter value or check <RL for: ' + missing.join(', '), 'error'); return; }
    if (editRecId) {
      const next = S.recs.map(r => r.id === editRecId ? { ...r, spId: formSpIds[0], wtId: formWt, date: formDate, sType: formSType, rpt: formRpt, status: formStatus, ca: formCa, rmk: formRmk, vals, ...(formReportFile ? { reportFile: formReportFile } : {}) } : r);
      save({ recs: next });
      toast('Record updated!');
    } else {
      const newRecs = formSpIds.map(spId => ({
        id: uid(), spId, wtId: formWt, date: formDate, sType: formSType, rpt: formRpt, status: formStatus, ca: formCa, rmk: formRmk, vals: { ...vals }, created: new Date().toISOString(),
        ...(formReportFile ? { reportFile: formReportFile } : {})
      }));
      save({ recs: [...S.recs, ...newRecs] });
      toast(newRecs.length + ' record(s) saved!');
    }
    resetForm();
    setTab('rec');
  }
  function resetForm() {
    setEditRecId(''); setFormWt(''); setFormSpIds([]); setFormDate(new Date().toISOString().slice(0, 10));
    setFormSType('Scheduled'); setFormRpt(''); setFormStatus('Pass'); setFormCa(''); setFormRmk('');
    setFormVals({}); setFormReportFile(null); setSpSearch('');
  }

  // ══════════ EXPORT HELPERS ══════════
  function buildExp() {
    const hd = ['Date', 'SamplingPoint', 'Building', 'Area', 'WaterType', 'SamplingType', 'ReportNumber', 'Status', 'CorrectiveAction', 'Remarks'];
    allPM.forEach(p => { hd.push(p.n); hd.push(p.n + ' BelowRL'); });
    const filtered = S.recs.filter(r => {
      if (expFrom && r.date < expFrom) return false;
      if (expTo && r.date > expTo) return false;
      return true;
    });
    const rows = filtered.map(r => {
      const s = spById(r.spId);
      const row: any[] = [r.date, r.spId, s?.bld || '', s?.area || '', wtName(r.wtId), r.sType || '', r.rpt || '', r.status || '', r.ca || '', r.rmk || ''];
      allPM.forEach(p => {
        const nv = normVal(r.vals?.[p.id]);
        if (!nv || !nv.tested) { row.push(''); row.push(''); }
        else if (nv.belowRL) { row.push('<RL'); row.push('Yes'); }
        else { row.push(nv.value != null ? nv.value : ''); row.push('No'); }
      });
      return row;
    });
    return { hd, rows, count: filtered.length };
  }
  function expXlsx() {
    if (!S.recs.length) { toast('No records.', 'error'); return; }
    const { hd, rows, count } = buildExp();
    if (!count) { toast('No records in selected date range.', 'error'); return; }
    const ws = XLSX.utils.aoa_to_sheet([hd, ...rows]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Records');
    XLSX.writeFile(wb, 'WSP_Records_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    toast(count + ' record(s) exported!');
  }
  function expCsv() {
    if (!S.recs.length) { toast('No records.', 'error'); return; }
    const { hd, rows, count } = buildExp();
    if (!count) { toast('No records in selected date range.', 'error'); return; }
    const csv = [hd, ...rows].map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    dl(csv, 'WSP_Sampling_' + new Date().toISOString().slice(0, 10) + '.csv', 'text/csv');
    toast(count + ' record(s) exported!');
  }
  function expLocXlsx() {
    const hd = ['Point ID', 'Name', 'Building', 'Area', 'Area Link', 'Water Type', 'Frequency', 'Sample Months', 'Status'];
    const rows = allSP.map(s => {
      const loc = S.locs.find(l => l.id === s.id);
      const sm = loc?.sampleMonths || [];
      return [s.id, s.n, s.bld, s.area || '', s.areaLink || '', wtName(s.wt), freqName(getFreq(s.id)), sm.length > 0 ? sm.map(m => MONTH_NAMES[m - 1]).join(', ') : 'All', ST_OPTS[getSt(s.id)] || 'Active'];
    });
    const ws = XLSX.utils.aoa_to_sheet([hd, ...rows]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Locations');
    XLSX.writeFile(wb, 'WSP_Locations_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    toast('Locations exported!');
  }
  function expLocCsv() {
    const hd = ['Point ID', 'Name', 'Building', 'Area', 'Area Link', 'Water Type', 'Frequency', 'Sample Months', 'Status'];
    const rows = allSP.map(s => {
      const loc = S.locs.find(l => l.id === s.id);
      const sm = loc?.sampleMonths || [];
      return [s.id, s.n, s.bld, s.area || '', s.areaLink || '', wtName(s.wt), freqName(getFreq(s.id)), sm.length > 0 ? sm.map(m => MONTH_NAMES[m - 1]).join(', ') : 'All', ST_OPTS[getSt(s.id)] || 'Active'];
    });
    const csv = [hd, ...rows].map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    dl(csv, 'WSP_Locations_' + new Date().toISOString().slice(0, 10) + '.csv', 'text/csv');
    toast('Locations exported!');
  }
  function buildSchedExp() {
    const hd = ['SamplingPoint', 'Name', 'WaterType', 'Building', 'Area', 'Frequency', 'Status', 'SampleMonths'];
    const rows = allSP.map(s => {
      const loc = S.locs.find(l => l.id === s.id);
      const freq = getFreq(s.id);
      const status = getSt(s.id);
      const sm = loc?.sampleMonths || [];
      return [s.id, s.n, wtName(s.wt), s.bld || '', s.area || '', freq ? freqName(freq) : 'Default', ST_OPTS[status] || status, sm.join(';')];
    });
    return { hd, rows };
  }
  function expSchedXlsx() {
    const { hd, rows } = buildSchedExp();
    if (!rows.length) { toast('No locations.', 'error'); return; }
    const ws = XLSX.utils.aoa_to_sheet([hd, ...rows]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Schedule');
    XLSX.writeFile(wb, 'WSP_Schedule_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    toast('Schedule exported!');
  }
  function expSchedCsv() {
    const { hd, rows } = buildSchedExp();
    if (!rows.length) { toast('No locations.', 'error'); return; }
    const csv = [hd, ...rows].map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    dl(csv, 'WSP_Schedule_' + new Date().toISOString().slice(0, 10) + '.csv', 'text/csv');
    toast('Schedule exported!');
  }
  function backup() {
    const d = { recs: S.recs.map(r => ({ ...r, vals: compressVals(r.vals) })), locs: S.locs, spStatus: S.spStatus, spFreq: S.spFreq, customParams: S.customParams, customPresets: S.customPresets, customLims: S.customLims, exported: new Date().toISOString() };
    dl(JSON.stringify(d, null, 2), 'WSP_Backup_' + new Date().toISOString().slice(0, 10) + '.json', 'application/json');
    toast('Backup downloaded!');
  }
  function handleRestore(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = (ev) => {
      try {
        const d = JSON.parse(ev.target?.result as string);
        const recs = d.recs || d.records;
        if (!recs) throw new Error('Invalid');
        if (!confirm('Restore ' + recs.length + ' records? This replaces all current data.')) return;
        save({ recs, locs: d.locs || [], spStatus: d.spStatus || {}, spFreq: d.spFreq || {}, customParams: d.customParams || [], customPresets: d.customPresets || [], customLims: d.customLims || {} });
        toast('Restored!');
      } catch (err) { toast('Invalid file.', 'error'); }
    };
    rd.readAsText(f); e.target.value = '';
  }
  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>, type: 'rec' | 'loc' | 'sched') {
    const f = e.target.files?.[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (json.length < 2) { toast('Empty file.', 'error'); return; }
        const hd = json[0].map((h: any) => String(h).trim());
        const rows = json.slice(1).filter((r: any[]) => r.some(c => c != null && c !== ''));
        if (type === 'rec') setImpPreview({ hd, rows });
        else if (type === 'loc') setImpLocPreview({ hd, rows });
        else setImpSchedPreview({ hd, rows });
      } catch (err: any) { toast('Error: ' + err.message, 'error'); }
    };
    rd.readAsArrayBuffer(f); e.target.value = '';
  }
  function confImpRec() {
    if (!impPreview) return;
    const { hd, rows } = impPreview;
    const fm: Record<string, number> = {};
    hd.forEach((h, i) => {
      const l = h.toLowerCase();
      if (l.includes('date') && !l.includes('planned') && !l.includes('report')) fm.date = i;
      else if (l.includes('samplingpoint') || l === 'sp') fm.spId = i;
      else if (l.includes('watertype') || l.includes('water type')) fm.wtId = i;
      else if (l.includes('report') && l.includes('number')) fm.rpt = i;
      else if (l.includes('status')) fm.status = i;
      else if (l.includes('corrective')) fm.ca = i;
      else if (l.includes('remark')) fm.rmk = i;
      else if (l.includes('sampling') && l.includes('type')) fm.sType = i;
    });
    let n = 0;
    const newRecs: RecItem[] = [];
    rows.forEach(r => {
      const rec: any = { id: uid(), vals: {} };
      Object.entries(fm).forEach(([k, idx]) => { rec[k] = r[idx] != null ? String(r[idx]) : ''; });
      if (!rec.date && !rec.spId) return;
      if (!rec.wtId) { const s = spById(rec.spId); rec.wtId = s ? s.wt : 'DRINKING'; }
      newRecs.push(rec); n++;
    });
    save({ recs: [...S.recs, ...newRecs] });
    setImpPreview(null);
    toast(n + ' records imported!');
  }
  function confImpLoc() {
    if (!impLocPreview) return;
    const { hd, rows } = impLocPreview;
    const fm: Record<string, number> = {};
    hd.forEach((h, i) => {
      const l = h.toLowerCase();
      if ((l.includes('point') && l.includes('id')) || l === 'id') fm.id = i;
      else if (l.includes('name')) fm.n = i;
      else if (l.includes('building')) fm.bld = i;
      else if (l.includes('link')) fm.link = i;
      else if (l.includes('area')) fm.area = i;
      else if (l.includes('water') && l.includes('type')) fm.wt = i;
      else if (l.includes('freq')) fm.freq = i;
      else if (l.includes('month')) fm.months = i;
      else if (l.includes('status')) fm.st = i;
    });
    if (fm.id === undefined) fm.id = 0;
    if (fm.n === undefined) fm.n = 1;
    const wtMap: Record<string, string> = {};
    Object.entries(WT).forEach(([k, v]) => { wtMap[v.n.toLowerCase()] = k; wtMap[k.toLowerCase()] = k; });
    const stMap: Record<string, string> = {};
    Object.entries(ST_OPTS).forEach(([k, v]) => { stMap[v.toLowerCase()] = k; stMap[k.toLowerCase()] = k; });
    const freqMap: Record<string, string> = {};
    Object.entries(FREQ_OPTS).forEach(([k, v]) => { freqMap[v.n.toLowerCase()] = k; freqMap[k.toLowerCase()] = k; });
    let added = 0, updated = 0;
    const nextLocs = [...S.locs];
    const nextStatus = { ...S.spStatus };
    const nextFreq = { ...S.spFreq };
    rows.forEach(r => {
      const id = r[fm.id] != null ? String(r[fm.id]).trim() : '';
      if (!id) return;
      const name = r[fm.n] != null ? String(r[fm.n]).trim() : '';
      const bld = r[fm.bld] != null ? String(r[fm.bld]).trim() : '';
      const area = r[fm.area] != null ? String(r[fm.area]).trim() : '';
      const areaLink = fm.link !== undefined && r[fm.link] != null ? String(r[fm.link]).trim() : '';
      let wtId = '';
      if (fm.wt !== undefined && r[fm.wt] != null) wtId = wtMap[String(r[fm.wt]).trim().toLowerCase()] || '';
      let st = 'active';
      if (fm.st !== undefined && r[fm.st] != null) st = stMap[String(r[fm.st]).trim().toLowerCase()] || 'active';
      let freq = '';
      if (fm.freq !== undefined && r[fm.freq] != null) freq = freqMap[String(r[fm.freq]).trim().toLowerCase()] || '';
      const idx = nextLocs.findIndex(l => l.id === id);
      const locItem: SPItem = { id, n: name, wt: wtId, bld, area, ...(areaLink ? { areaLink } : {}), ...(freq ? { freq } : {}) };
      if (idx >= 0) { nextLocs[idx] = { ...nextLocs[idx], ...locItem }; updated++; }
      else { nextLocs.push(locItem); added++; }
      if (st !== 'active') nextStatus[id] = st; else delete nextStatus[id];
      if (freq) nextFreq[id] = freq; else delete nextFreq[id];
    });
    save({ locs: nextLocs, spStatus: nextStatus, spFreq: nextFreq });
    setImpLocPreview(null);
    toast(added + ' added, ' + updated + ' updated!');
  }
  function confImpSched() {
    if (!impSchedPreview) return;
    const { hd, rows } = impSchedPreview;
    const fm: Record<string, number> = {};
    hd.forEach((h, i) => {
      const l = h.toLowerCase();
      if ((l.includes('point') && l.includes('id')) || l === 'id') fm.id = i;
      else if (l.includes('freq')) fm.freq = i;
      else if (l.includes('status')) fm.st = i;
      else if (l.includes('month')) fm.months = i;
    });
    if (fm.id === undefined) fm.id = 0;
    const freqMap: Record<string, string> = {};
    Object.entries(FREQ_OPTS).forEach(([k, v]) => { freqMap[v.n.toLowerCase()] = k; freqMap[k.toLowerCase()] = k; });
    freqMap['annual'] = 'Y'; freqMap['yearly'] = 'Y'; freqMap['default'] = '';
    const stMap: Record<string, string> = {};
    Object.entries(ST_OPTS).forEach(([k, v]) => { stMap[v.toLowerCase()] = k; stMap[k.toLowerCase()] = k; });
    let updated = 0;
    const nextFreq = { ...S.spFreq };
    const nextStatus = { ...S.spStatus };
    const nextLocs = [...S.locs];
    rows.forEach(r => {
      const id = r[fm.id] != null ? String(r[fm.id]).trim() : '';
      if (!id) return;
      if (fm.freq !== undefined && r[fm.freq] != null) {
        const fs = String(r[fm.freq]).trim().toLowerCase();
        const fk = freqMap[fs];
        if (fk !== undefined) { if (fk) nextFreq[id] = fk; else delete nextFreq[id]; updated++; }
      }
      if (fm.st !== undefined && r[fm.st] != null) {
        const ss = String(r[fm.st]).trim().toLowerCase();
        const sk = stMap[ss];
        if (sk) { if (sk === 'active') delete nextStatus[id]; else nextStatus[id] = sk; updated++; }
      }
      if (fm.months !== undefined && r[fm.months] != null) {
        const ms = String(r[fm.months]).trim();
        const loc = nextLocs.find(l => l.id === id);
        if (loc) { loc.sampleMonths = ms ? ms.split(';').map(Number).filter(n => n >= 1 && n <= 12) : []; updated++; }
      }
    });
    save({ spFreq: nextFreq, spStatus: nextStatus, locs: nextLocs });
    setImpSchedPreview(null);
    toast('Schedule updated! (' + updated + ' settings)');
  }

  // ══════════ LOCATION FORM ══════════
  function handleLocSubmit(e: React.FormEvent) {
    e.preventDefault();
    const f = locForm;
    if (!f.id || !f.n || !f.wt || !f.bld) { toast('Fill required fields.', 'error'); return; }
    const locItem: SPItem = { id: f.id, n: f.n, wt: f.wt, bld: f.bld, area: f.area, ...(f.areaLink ? { areaLink: f.areaLink } : {}) };
    if (f.oneOff) { locItem.oneOff = true; locItem.freq = 'N'; }
    else { if (f.freq) locItem.freq = f.freq; if (f.sampleMonths.length > 0) locItem.sampleMonths = f.sampleMonths; }
    if (locEditId) {
      const next = S.locs.map(l => l.id === locEditId ? { ...l, ...locItem } : l);
      if (!S.locs.some(l => l.id === locEditId)) next.push(locItem);
      save({ locs: next });
      toast('Location "' + f.n + '" updated!');
    } else {
      if (allSP.some(s => s.id === f.id)) { toast('Point ID already exists.', 'error'); return; }
      save({ locs: [...S.locs, locItem] });
      toast('Location "' + f.n + '" added!');
    }
    setShowLocForm(false); setLocEditId('');
    setLocForm({ id: '', n: '', wt: '', bld: '', area: '', areaLink: '', freq: '', sampleMonths: [], oneOff: false });
  }
  function startEditLoc(id: string) {
    const sp = spById(id); if (!sp) return;
    const loc = S.locs.find(l => l.id === id);
    setLocEditId(id);
    setLocForm({ id: sp.id, n: sp.n, wt: sp.wt, bld: sp.bld, area: sp.area || '', areaLink: sp.areaLink || '', freq: loc?.freq || '', sampleMonths: loc?.sampleMonths || [], oneOff: !!loc?.oneOff });
    setShowLocForm(true);
  }
  function delLoc(id: string) {
    if (!confirm('Delete this location?')) return;
    save({ locs: S.locs.filter(l => l.id !== id) });
    toast('Location deleted.');
  }

  // ══════════ PARAMETER FORM ══════════
  function handleParamSubmit(e: React.FormEvent) {
    e.preventDefault();
    const f = paramForm;
    if (!f.id || !f.n || !f.u) { toast('Fill required fields.', 'error'); return; }
    const pDef: ParamDef = { id: f.id.toUpperCase(), n: f.n, c: f.c, u: f.u, f: f.f as any, rl: f.rl ? parseFloat(f.rl) : undefined, ref: f.ref || undefined };
    if (paramEditId) {
      const idx = S.customParams.findIndex(p => p.id === paramEditId);
      if (idx >= 0) { const next = [...S.customParams]; next[idx] = pDef; save({ customParams: next }); }
      else { const bi = PM.find(p => p.id === paramEditId); if (bi) { Object.assign(bi, pDef); } }
      // Save limits
      const nextLims = { ...S.customLims };
      Object.keys(f.lims).forEach(wt => {
        if (!nextLims[wt]) nextLims[wt] = {};
        if (f.lims[wt]) nextLims[wt][pDef.id] = f.lims[wt];
        else delete nextLims[wt]?.[pDef.id];
      });
      save({ customLims: nextLims });
      toast('Parameter updated');
    } else {
      if (allPM.some(p => p.id === pDef.id)) { toast('Parameter ID already exists', 'error'); return; }
      save({ customParams: [...S.customParams, pDef] });
      const nextLims = { ...S.customLims };
      Object.keys(f.lims).forEach(wt => { if (f.lims[wt]) { if (!nextLims[wt]) nextLims[wt] = {}; nextLims[wt][pDef.id] = f.lims[wt]; } });
      save({ customLims: nextLims });
      toast('Parameter added');
    }
    setShowParamForm(false); setParamEditId('');
    setParamForm({ id: '', n: '', c: 'Physical', u: '', rl: '', ref: '', f: 'n', lims: {} });
  }
  function startEditParam(pid: string) {
    const p = allPM.find(x => x.id === pid); if (!p) return;
    setParamEditId(pid);
    const lims: Record<string, string> = {};
    Object.keys(WT).forEach(wt => { const l = getLim(wt, pid); if (l) lims[wt] = l; });
    setParamForm({ id: p.id, n: p.n, c: p.c, u: p.u, rl: p.rl != null ? String(p.rl) : '', ref: p.ref || '', f: p.f, lims });
    setShowParamForm(true);
  }
  function delParam(pid: string) {
    if (!S.customParams.some(p => p.id === pid)) { toast('Built-in parameters cannot be deleted', 'error'); return; }
    if (!confirm('Delete parameter "' + (allPM.find(p => p.id === pid)?.n || pid) + '"?')) return;
    const nextLims = { ...S.customLims };
    Object.keys(nextLims).forEach(wt => { delete nextLims[wt][pid]; });
    save({ customParams: S.customParams.filter(p => p.id !== pid), customLims: nextLims });
    toast('Parameter deleted');
  }
  function handlePresetSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!presetForm.n || !presetForm.params.length) { toast('Enter name and select parameters', 'error'); return; }
    if (presetEditIdx !== null) {
      const next = [...S.customPresets]; next[presetEditIdx] = { n: presetForm.n, params: presetForm.params };
      save({ customPresets: next }); toast('Preset updated!');
    } else {
      save({ customPresets: [...S.customPresets, { n: presetForm.n, params: presetForm.params }] }); toast('Preset created!');
    }
    setShowPresetForm(false); setPresetEditIdx(null); setPresetForm({ n: '', params: [] });
  }

  // ══════════ PRINT SCHEDULE ══════════
  function printSched() {
    const sched = calcSchedule();
    let items: any[] = [];
    if (schedMode === 'over') items = sched.overdue;
    else if (schedMode === 'this') items = sched.thisMonth;
    else if (schedMode === 'next') items = sched.nextMonth;
    else items = [...sched.overdue, ...sched.thisMonth, ...sched.nextMonth, ...sched.future];
    if (!items.length) { toast('No schedule data to print.', 'error'); return; }
    const w = window.open('', '_blank', 'width=900,height=600');
    if (!w) { toast('Popup blocked.', 'error'); return; }
    const rows = items.map(item => {
      const s = spById(item.spId);
      const days = item.due ? Math.ceil((item.due.getTime() - Date.now()) / 86400000) : null;
      return `<tr><td>${item.status.toUpperCase()}</td><td>${s?.n || item.spId}</td><td>${s?.bld || ''}</td><td>${wtName(item.wtId)}</td><td>${freqName(getFreq(item.spId))}</td><td>${item.lastDate ? fmtD(item.lastDate) : 'Never'}</td><td>${item.due ? fmtD(item.due.toISOString().slice(0, 10)) : '—'}</td><td>${days === null ? '—' : days < 0 ? Math.abs(days) + 'd overdue' : days === 0 ? 'Today' : days + 'd'}</td></tr>`;
    }).join('');
    w.document.write(`<html><head><title>WSP Schedule</title><style>body{font-family:Segoe UI,Arial,sans-serif;margin:20px}table{border-collapse:collapse;width:100%;font-size:11px}th{background:#f5f7fa;border:1px solid #d2d0ce;padding:5px 8px;text-align:left}td{border:1px solid #d2d0ce;padding:4px 8px}</style></head><body><h2>Water Sampling Schedule</h2><p style="font-size:11px;color:#605e5c">Generated ${new Date().toLocaleString()}</p><table><thead><tr><th>Status</th><th>Point</th><th>Bldg</th><th>Type</th><th>Interval</th><th>Last Sampled</th><th>Due</th><th>Days</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
    w.document.close();
  }

  // ══════════ RENDER ══════════
  const TABS = [
    { id: 'dash' as const, label: 'Dashboard', icon: Activity },
    { id: 'sched' as const, label: 'Schedule', icon: Calendar },
    { id: 'add' as const, label: 'Add Record', icon: Plus },
    { id: 'rec' as const, label: 'Records', icon: ClipboardList },
    { id: 'loc' as const, label: 'Locations', icon: MapPin },
    { id: 'param' as const, label: 'Parameters', icon: Settings },
    { id: 'io' as const, label: 'Import / Export', icon: Database },
  ];

  if (!loaded) return <div className="p-8 text-center text-slate-400">Loading…</div>;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Droplets className="text-cyan-400 h-5 w-5" />
          <h1 className="text-lg font-bold text-slate-100">Water Sanitation Program</h1>
        </div>
        <div className="flex flex-wrap gap-1">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${tab === t.id ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}>
              <t.icon className="h-3.5 w-3.5" />{t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Toast */}
      {toastMsg && (
        <div className={`fixed bottom-4 right-4 px-4 py-2 rounded-lg text-white text-xs font-bold z-50 shadow-lg ${toastMsg.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'}`}>
          {toastMsg.text}
        </div>
      )}

      {/* ═══ DASHBOARD TAB ═══ */}
      {tab === 'dash' && <DashboardTab S={S} allSP={allSP} allPM={allPM} dashPeriod={dashPeriod} setDashPeriod={setDashPeriod} dashMonth={dashMonth} setDashMonth={setDashMonth} dashYear={dashYear} setDashYear={setDashYear} dashResult={dashResult} setDashResult={setDashResult} overallPass={overallPass} spById={spById} wtName={wtName} fmtD={fmtD} setDetRec={setDetRec} />}

      {/* ═══ SCHEDULE TAB ═══ */}
      {tab === 'sched' && <ScheduleTab S={S} allSP={allSP} activeSP={activeSP} calcSchedule={calcSchedule} schedMode={schedMode} setSchedMode={setSchedMode} schedPickedMonth={schedPickedMonth} setSchedPickedMonth={setSchedPickedMonth} schedFwt={schedFwt} setSchedFwt={setSchedFwt} schedFbld={schedFbld} setSchedFbld={setSchedFbld} buildings={buildings} spById={spById} wtName={wtName} getFreq={getFreq} freqName={freqName} fmtD={fmtD} printSched={printSched} toast={toast} dl={dl} />}

      {/* ═══ ADD RECORD TAB ═══ */}
      {tab === 'add' && <AddRecordTab allSP={allSP} activeSP={activeSP} allPM={allPM} S={S} formWt={formWt} setFormWt={setFormWt} formSpIds={formSpIds} setFormSpIds={setFormSpIds} formDate={formDate} setFormDate={setFormDate} formSType={formSType} setFormSType={setFormSType} formRpt={formRpt} setFormRpt={setFormRpt} formStatus={formStatus} setFormStatus={setFormStatus} formCa={formCa} setFormCa={setFormCa} formRmk={formRmk} setFormRmk={setFormRmk} formVals={formVals} setFormVals={setFormVals} formReportFile={formReportFile} setFormReportFile={setFormReportFile} editRecId={editRecId} spSearch={spSearch} setSpSearch={setSpSearch} handleSaveRec={handleSaveRec} resetForm={resetForm} getLim={getLim} wtName={wtName} toast={toast} />}

      {/* ═══ RECORDS TAB ═══ */}
      {tab === 'rec' && <RecordsTab S={S} allSP={allSP} allPM={allPM} recSearch={recSearch} setRecSearch={setRecSearch} recFwt={recFwt} setRecFwt={setRecFwt} recFbld={recFbld} setRecFbld={setRecFbld} recFres={recFres} setRecFres={setRecFres} recSort={recSort} setRecSort={setRecSort} detRec={detRec} setDetRec={setDetRec} buildings={buildings} overallPass={overallPass} spById={spById} wtName={wtName} getLim={getLim} chkPass={chkPass} canEdit={canEdit} fmtD={fmtD} save={save} toast={toast} setTab={setTab} setEditRecId={setEditRecId} setFormWt={setFormWt} setFormSpIds={setFormSpIds} setFormDate={setFormDate} setFormSType={setFormSType} setFormRpt={setFormRpt} setFormStatus={setFormStatus} setFormCa={setFormCa} setFormRmk={setFormRmk} setFormVals={setFormVals} allPM2={allPM} normVal={normVal} />}

      {/* ═══ LOCATIONS TAB ═══ */}
      {tab === 'loc' && <LocationsTab S={S} allSP={allSP} buildings={buildings} locSearch={locSearch} setLocSearch={setLocSearch} locFwt={locFwt} setLocFwt={setLocFwt} locFbld={locFbld} setLocFbld={setLocFbld} locFst={locFst} setLocFst={setLocFst} locShowInactive={locShowInactive} setLocShowInactive={setLocShowInactive} locSort={locSort} setLocSort={setLocSort} showLocForm={showLocForm} setShowLocForm={setShowLocForm} locEditId={locEditId} locForm={locForm} setLocForm={setLocForm} handleLocSubmit={handleLocSubmit} startEditLoc={startEditLoc} delLoc={delLoc} getSt={getSt} setSt={setSt} getFreq={getFreq} setFreq={setFreq} freqName={freqName} wtName={wtName} save={save} />}

      {/* ═══ PARAMETERS TAB ═══ */}
      {tab === 'param' && <ParametersTab S={S} allPM={allPM} paramSearch={paramSearch} setParamSearch={setParamSearch} paramFcat={paramFcat} setParamFcat={setParamFcat} showParamForm={showParamForm} setShowParamForm={setShowParamForm} paramEditId={paramEditId} paramForm={paramForm} setParamForm={setParamForm} handleParamSubmit={handleParamSubmit} startEditParam={startEditParam} delParam={delParam} getLim={getLim} showPresetForm={showPresetForm} setShowPresetForm={setShowPresetForm} presetEditIdx={presetEditIdx} setPresetEditIdx={setPresetEditIdx} presetForm={presetForm} setPresetForm={setPresetForm} handlePresetSubmit={handlePresetSubmit} save={save} toast={toast} setFormVals={setFormVals} setTab={setTab} />}

      {/* ═══ IMPORT/EXPORT TAB ═══ */}
      {tab === 'io' && <ImportExportTab S={S} allSP={allSP} allPM={allPM} expFrom={expFrom} setExpFrom={setExpFrom} expTo={expTo} setExpTo={setExpTo} expXlsx={expXlsx} expCsv={expCsv} expLocXlsx={expLocXlsx} expLocCsv={expLocCsv} expSchedXlsx={expSchedXlsx} expSchedCsv={expSchedCsv} backup={backup} handleRestore={handleRestore} handleImportFile={handleImportFile} impPreview={impPreview} setImpPreview={setImpPreview} confImpRec={confImpRec} impLocPreview={impLocPreview} setImpLocPreview={setImpLocPreview} confImpLoc={confImpLoc} impSchedPreview={impSchedPreview} setImpSchedPreview={setImpSchedPreview} confImpSched={confImpSched} toast={toast} />}

      {/* ═══ DETAIL MODAL ═══ */}
      {detRec && <DetailModal rec={detRec} allPM={allPM} spById={spById} wtName={wtName} getLim={getLim} chkPass={chkPass} overallPass={overallPass} canEdit={canEdit} fmtD={fmtD} normVal={normVal} onClose={() => setDetRec(null)} onEdit={() => {
        const r = detRec;
        setEditRecId(r.id); setFormWt(r.wtId); setFormSpIds([r.spId]); setFormDate(r.date);
        setFormSType(r.sType || 'Scheduled'); setFormRpt(r.rpt || ''); setFormStatus(r.status || 'Pass');
        setFormCa(r.ca || ''); setFormRmk(r.rmk || '');
        const fv: Record<string, { tested: boolean; belowRL: boolean; value: string }> = {};
        Object.entries(r.vals || {}).forEach(([pid, val]) => {
          const nv = normVal(val);
          if (nv?.tested) fv[pid] = { tested: true, belowRL: !!nv.belowRL, value: nv.belowRL ? '' : String(nv.value ?? '') };
        });
        setFormVals(fv); setDetRec(null); setTab('add');
      }} onDelete={() => {
        if (!confirm('Delete this record?')) return;
        save({ recs: S.recs.filter(r => r.id !== detRec.id) });
        setDetRec(null); toast('Deleted.');
      }} />}
    </div>
  );
}
