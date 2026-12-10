import React, { useState } from 'react';
import {
  ClipboardCheck, Plus, Calendar, Check, X,
  ChevronRight, ChevronDown, Download, Camera, Clock,
  Image as ImageIcon, ArrowLeft, Moon, Sun, Building2, CheckCircle2, Circle, Bell, AlertTriangle, ClipboardList, CalendarCheck, FileText, Filter,
  Send, MessageSquare, RotateCcw, ShieldCheck, Upload
} from 'lucide-react';
import jsPDF from 'jspdf';
import { Inspection, User as AppUser, Location, Person, Finding, FiscalYearConfig, InspectionFinding } from '../types';
import { computeFYRange } from './SettingsTab';

interface InspectionTabProps {
  currentUser: AppUser;
  inspections: Inspection[];
  locations: Location[];
  persons: Person[];
  allUsers: AppUser[];
  inspectionFindings?: InspectionFinding[];
  endorsers: string[];
  onAddInspections: (inspections: Inspection[], logDetails: string) => void;
  onUpdateFindings: (inspectionId: string, findingId: string, status: 'open' | 'resolved', correctiveAction?: string) => void;
  onUpdateInspection: (updated: Inspection) => void;
  onUpdateInspections: (updated: Inspection[], logDetails: string) => void;
  onEndorseInspection: (inspectionId: string, decision: 'approve' | 'request_changes', comment: string) => void;
  onIssueReport: (inspectionId: string) => void;
  onReviewRectification: (inspectionId: string, decision: 'accept' | 'rework', note: string) => void;
  fiscalYear: FiscalYearConfig;
}

const CATEGORIES = ['fire safety', 'biosafety', 'chemical safety', 'housekeeping', 'electrical', 'general'];
const CURRENT_YEAR = String(new Date().getFullYear());

// Determine required inspections per year based on location's inspectionFrequency or room nature fallback
const getRequiredInspections = (loc: Location): number => {
  if (loc.inspectionFrequency) return loc.inspectionFrequency;
  const lower = loc.roomNature.toLowerCase();
  if (lower.includes('lab')) return 2;
  return 1;
};

// Interval in months between inspections based on frequency
const getIntervalMonths = (loc: Location): number => {
  const freq = getRequiredInspections(loc);
  return Math.round(12 / freq);
};

// Calculate next inspection due date for a location (only scheduled inspections count)
const getNextInspectionDue = (loc: Location, inspections: Inspection[]): string | null => {
  const locInspections = inspections
    .filter(i => i.locationId === loc.id && i.date && i.inspectionType !== 'night')
    .sort((a, b) => b.date.localeCompare(a.date));
  if (locInspections.length === 0) {
    // If there's a start month, use that; otherwise overdue
    return loc.inspectionStartMonth ? loc.inspectionStartMonth + '-01' : null;
  }
  const lastDate = new Date(locInspections[0].date);
  const interval = getIntervalMonths(loc);
  const next = new Date(lastDate);
  next.setMonth(next.getMonth() + interval);
  return next.toISOString().split('T')[0];
};

const formatMonthYear = (dateStr: string): string => {
  const d = new Date(dateStr);
  return d.toLocaleString('en', { month: 'short', year: 'numeric' });
};

// Check if location's inspectionStartMonth is within the next 7 days
const isUpcomingInspection = (loc: Location): boolean => {
  if (!loc.inspectionStartMonth) return false;
  const startDate = new Date(loc.inspectionStartMonth + '-01');
  const today = new Date();
  const weekFromNow = new Date();
  weekFromNow.setDate(today.getDate() + 7);
  // Show if start month is this month or next month, and we're within 7 days of the start
  const startMonth = new Date(loc.inspectionStartMonth + '-01');
  const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return startMonth.getTime() === currentMonth.getTime() || startMonth.getTime() === nextMonth.getTime();
};

const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Scheduled',
  drafting_report: 'Drafting Report',
  report_due: 'Report Due',
  supervisor_review: 'Supervisor Review',
  revision_requested: 'Revision Requested',
  approved: 'Approved',
  issued: 'Issued',
  pending_rectification: 'Pending Rectification',
  rectification_review: 'Rectification Review',
  closed: 'Closed'
};

const STATUS_COLORS: Record<string, string> = {
  scheduled: 'bg-slate-900/80 text-sky-300 border-sky-500/30',
  drafting_report: 'bg-slate-900/80 text-orange-300 border-amber-500/30',
  report_due: 'bg-slate-900/80 text-rose-300 border-rose-500/30',
  supervisor_review: 'bg-slate-900/80 text-purple-300 border-purple-500/30',
  revision_requested: 'bg-slate-900/80 text-orange-300 border-amber-500/30',
  approved: 'bg-slate-900/80 text-emerald-300 border-emerald-500/30',
  issued: 'bg-slate-900/80 text-indigo-300 border-indigo-500/30',
  pending_rectification: 'bg-slate-900/80 text-rose-300 border-rose-500/30',
  rectification_review: 'bg-slate-900/80 text-cyan-300 border-cyan-500/30',
  closed: 'bg-slate-900/80 text-slate-400 border-slate-600/30'
};

// Statuses that count as an inspection "in the pipeline" (booked through report due)
const isActiveInspection = (insp: Inspection): boolean =>
  insp.inspectionStatus === 'scheduled' ||
  insp.inspectionStatus === 'drafting_report' ||
  insp.inspectionStatus === 'report_due';

export default function InspectionTab({
  currentUser, inspections, locations, persons, allUsers, inspectionFindings = [], endorsers,
  onAddInspections, onUpdateFindings, onUpdateInspection, onUpdateInspections,
  onEndorseInspection, onIssueReport, onReviewRectification,
  fiscalYear
}: InspectionTabProps) {
  // View navigation: dashboard → department → detail
  const [view, setView] = useState<'dashboard' | 'department' | 'detail'>('dashboard');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedInspectionId, setSelectedInspectionId] = useState<string | null>(null);

  // Collapsible pipeline sections (default all expanded)
  const [sectionOpen, setSectionOpen] = useState<Record<string, boolean>>({
    needsInspection: true, scheduled: true, records: true, workflow: true
  });
  const toggleSection = (key: string) => setSectionOpen(prev => ({ ...prev, [key]: !prev[key] }));

  // Date range filter for Sections 3 & 4
  type Preset = 'thisFY' | 'lastFY' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'custom';
  const [datePreset, setDatePreset] = useState<Preset>('thisFY');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Compute the active date range based on preset + fiscalYear
  const activeDateRange = React.useMemo(() => {
    const fyRange = computeFYRange(fiscalYear);
    const fyStartYear = fyRange.startYear;
    const fyEndYear = fyRange.endYear;
    const fyS = fyRange.start;
    const fyE = fyRange.end;

    switch (datePreset) {
      case 'thisFY': return { start: fyS, end: fyE };
      case 'lastFY': {
        const lastS = `${fyStartYear - 1}-${String(fiscalYear.startMonth).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}`;
        const lastE = `${fyEndYear - 1}-${String(fiscalYear.endMonth).padStart(2, '0')}-${String(fiscalYear.endDay).padStart(2, '0')}`;
        return { start: lastS, end: lastE };
      }
      case 'Q1': return { start: fyS, end: `${fyStartYear}-${String(fiscalYear.startMonth + 2).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}` };
      case 'Q2': {
        const q2sMonth = fiscalYear.startMonth + 3;
        const q2sYear = q2sMonth > 12 ? fyStartYear + 1 : fyStartYear;
        const q2eMonth = fiscalYear.startMonth + 5;
        const q2eYear = q2eMonth > 12 ? fyStartYear + 1 : fyStartYear;
        return { start: `${q2sYear}-${String(q2sMonth > 12 ? q2sMonth - 12 : q2sMonth).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}`, end: `${q2eYear}-${String(q2eMonth > 12 ? q2eMonth - 12 : q2eMonth).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}` };
      }
      case 'Q3': {
        const q3sMonth = fiscalYear.startMonth + 6;
        const q3sYear = q3sMonth > 12 ? fyStartYear + 1 : fyStartYear;
        const q3eMonth = fiscalYear.startMonth + 8;
        const q3eYear = q3eMonth > 12 ? fyStartYear + 1 : fyStartYear;
        return { start: `${q3sYear}-${String(q3sMonth > 12 ? q3sMonth - 12 : q3sMonth).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}`, end: `${q3eYear}-${String(q3eMonth > 12 ? q3eMonth - 12 : q3eMonth).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}` };
      }
      case 'Q4': {
        const q4sMonth = fiscalYear.startMonth + 9;
        const q4sYear = q4sMonth > 12 ? fyStartYear + 1 : fyStartYear;
        return { start: `${q4sYear}-${String(q4sMonth > 12 ? q4sMonth - 12 : q4sMonth).padStart(2, '0')}-${String(fiscalYear.startDay).padStart(2, '0')}`, end: fyE };
      }
      case 'custom': return { start: customStart, end: customEnd };
      default: return { start: fyS, end: fyE };
    }
  }, [datePreset, fiscalYear, customStart, customEnd]);

  // Schedule form
  const [isScheduling, setIsScheduling] = useState(false);
  const [schedLocationIds, setSchedLocationIds] = useState<string[]>([]);
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('');
  const [schedType, setSchedType] = useState<'scheduled' | 'night'>('scheduled');

  // Rooms ticked in the Outstanding list (bulk scheduling)
  const [selectedOutstandingIds, setSelectedOutstandingIds] = useState<string[]>([]);
  const toggleOutstandingSelection = (id: string) => setSelectedOutstandingIds(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  // Scheduled inspections ticked for bulk change of schedule
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');
  const [selectedScheduledIds, setSelectedScheduledIds] = useState<string[]>([]);
  const toggleScheduledSelection = (id: string) => setSelectedScheduledIds(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  // Finding draft
  const [isDraftingFinding, setIsDraftingFinding] = useState(false);
  const [newFindingCat, setNewFindingCat] = useState(CATEGORIES[0]);
  const [newFindingCode, setNewFindingCode] = useState('');
  const [newFindingDesc, setNewFindingDesc] = useState('');
  const [newFindingLevel, setNewFindingLevel] = useState<1|2|3>(1);
  const [newFindingFollowUp, setNewFindingFollowUp] = useState('');
  const [newFindingPhoto, setNewFindingPhoto] = useState<string | null>(null);
  const [selectedStdFindingId, setSelectedStdFindingId] = useState<string | null>(null);
  const [rectificationInputs, setRectificationInputs] = useState<Record<string, string>>({});
  const [endorsementText, setEndorsementText] = useState('');
  const [rectificationReviewText, setRectificationReviewText] = useState('');
  // Endorser chosen per report (defaults to the one already assigned)
  const [endorserDraft, setEndorserDraft] = useState<Record<string, string>>({});

  // Get unique categories from standardized findings database
  const stdFindingCategories = Array.from(new Set(inspectionFindings.map(f => f.category))).sort();
  const allCategories = [...new Set([...CATEGORIES, ...stdFindingCategories])].sort();

  // Get standardized findings for selected category
  const stdFindingsForCategory = inspectionFindings.filter(f => f.category === newFindingCat);

  // Handle standardized finding selection
  const handleStdFindingSelect = (findingId: string) => {
    setSelectedStdFindingId(findingId);
    if (findingId) {
      const stdFinding = inspectionFindings.find(f => f.id === findingId);
      if (stdFinding) {
        setNewFindingCode(stdFinding.findingCode);
        setNewFindingDesc(stdFinding.description);
        setNewFindingFollowUp(stdFinding.followUpAction);
        setNewFindingLevel(stdFinding.actionLevel === 'I' ? 1 : stdFinding.actionLevel === 'II' ? 2 : 3);
      }
    } else {
      // Clear auto-filled fields when "Custom Finding" is selected
      setNewFindingCode('');
      setNewFindingDesc('');
      setNewFindingFollowUp('');
    }
  };

  // Handle category change - auto-generate finding code
  const handleCategoryChange = (cat: string) => {
    setNewFindingCat(cat);
    setSelectedStdFindingId(null);
    setNewFindingDesc('');
    setNewFindingFollowUp('');
    
    // Auto-generate finding code based on category
    if (cat) {
      const codeMap: Record<string, string> = {
        'Fire Safety': 'FS',
        'BioSafety': 'BS',
        'Chemical Safety': 'CS',
        'Air Ventilation': 'AV',
        'Electrical Safety': 'ES',
        'Radiation Safety': 'RS',
        'General Housekeeping': 'GH',
        'PPE Compliance': 'PP',
        'Emergency Preparedness': 'EP',
        'Hazardous Materials': 'HM'
      };
      const prefix = codeMap[cat] || cat.substring(0, 2).toUpperCase();
      // Count existing findings in this category in the current report
      const countInCategory = (selectedInspection?.findings || []).filter(f => f.category === cat).length;
      setNewFindingCode(`${prefix}-${String(countInCategory + 1).padStart(3, '0')}`);
    } else {
      setNewFindingCode('');
    }
  };

  // --- Data computations ---
  // Get current user's assigned departments (from Person record as FTM)
  const currentPerson = persons.find(p => p.name === currentUser.name || p.id === currentUser.id);
  const assignedDepartments = currentPerson?.assignedDepartments || [];

  // All departments (fallback if user has no assigned departments)
  const allDepartments = Array.from(new Set(locations.map(l => l.department))).filter(Boolean).sort();
  const myDepartments = assignedDepartments.length > 0 ? assignedDepartments : allDepartments;

  // Department progress computation
  const deptProgress = React.useMemo(() => {
    return myDepartments.map(dept => {
      const deptLocations = locations.filter(l => l.department === dept);
      const totalRequired = deptLocations.reduce((sum, l) => sum + getRequiredInspections(l), 0);
      const yearInspections = inspections.filter(i => {
        const loc = locations.find(l => l.id === i.locationId);
        return loc?.department === dept && i.date?.startsWith(CURRENT_YEAR) && i.inspectionType !== 'night';
      });
      const completed = yearInspections.filter(i => i.status === 'completed' || i.inspectionStatus === 'closed' || i.inspectionStatus === 'issued').length;
      const scheduled = yearInspections.filter(isActiveInspection).length;
      const nightCount = inspections.filter(i => {
        const loc = locations.find(l => l.id === i.locationId);
        return loc?.department === dept && i.date?.startsWith(CURRENT_YEAR) && i.inspectionType === 'night';
      }).length;
      return { dept, locationCount: deptLocations.length, totalRequired, completed, scheduled, nightCount, yearInspections };
    });
  }, [myDepartments, locations, inspections]);

  // "Need Your Attention" items:
  //  1. Inspections due this month that have no proposed inspection date yet
  //  2. Inspections whose scheduled/due month has passed and none has been completed
  const reminders = React.useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const currentMonth = todayStr.slice(0, 7); // "2026-07"
    const items: { type: 'overdue' | 'unconfirmed' | 'upcoming'; message: string; locationId?: string; inspectionId?: string; dept: string; dueDate?: string }[] = [];

    // Only active locations can be inspected
    const myLocations = locations.filter(l => myDepartments.includes(l.department) && l.status === 'Active');

    for (const loc of myLocations) {
      const nextDue = getNextInspectionDue(loc, inspections);
      const locLabel = `${loc.building} Rm ${loc.roomNumber}`;

      if (!nextDue) {
        // Never inspected — treat as passed month
        items.push({ type: 'overdue', message: `${locLabel} has never been inspected — schedule now`, locationId: loc.id, dept: loc.department });
        continue;
      }

      // Is a proposed inspection date already on record for this location?
      const hasScheduled = inspections.some(i =>
        i.locationId === loc.id && isActiveInspection(i) && i.status !== 'completed'
      );

      const dueMonth = nextDue.slice(0, 7);

      if (dueMonth < currentMonth) {
        // Scheduled month has passed and nothing was done
        if (!hasScheduled) {
          items.push({ type: 'overdue', message: `${locLabel} — was due ${formatMonthYear(nextDue)}, still not inspected`, locationId: loc.id, dept: loc.department, dueDate: nextDue });
        }
      } else if (dueMonth === currentMonth && !hasScheduled) {
        // Due this month but no proposed date yet
        items.push({ type: 'upcoming', message: `${locLabel} — due this month (${formatMonthYear(nextDue)}), no inspection date proposed`, locationId: loc.id, dept: loc.department, dueDate: nextDue });
      }
    }

    // Scheduled inspections whose scheduled month has passed and are still not done
    for (const insp of inspections) {
      if (insp.inspectionStatus !== 'scheduled') continue;
      const loc = locations.find(l => l.id === insp.locationId);
      if (!loc || !myDepartments.includes(loc.department)) continue;
      const inspMonth = (insp.appointmentDate || insp.date || '').slice(0, 7);
      if (inspMonth && inspMonth < currentMonth) {
        const locLabel = `${loc.building} Rm ${loc.roomNumber}`;
        items.push({ type: 'unconfirmed', message: `${locLabel} — scheduled for ${insp.appointmentDate || insp.date}, month has passed and no inspection was recorded`, inspectionId: insp.id, dept: loc.department, dueDate: insp.appointmentDate || insp.date });
      }
    }

    // Sort: passed month first, then current-month items
    const order = { overdue: 0, unconfirmed: 0, upcoming: 1 };
    return items.sort((a, b) => order[a.type] - order[b.type]);
  }, [locations, inspections, myDepartments]);

  // Selected department data
  const deptLocations = locations.filter(l => l.department === selectedDept);
  const deptInspections = inspections.filter(i => {
    const loc = locations.find(l => l.id === i.locationId);
    return loc?.department === selectedDept;
  }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const selectedInspection = inspections.find(i => i.id === selectedInspectionId);
  const selectedLocation = locations.find(l => l.id === selectedInspection?.locationId);

  // ── Report workflow roles & queues ──
  const isEndorser = endorsers.includes(currentUser.id) || currentUser.role === 'superadmin';
  const canManageReport =
    currentUser.role === 'field_team_member' ||
    currentUser.role === 'superadmin' ||
    currentUser.role === 'admin';

  // Endorsers a field team member may send a report to (HSEO department only)
  const assignableEndorsers = allUsers.filter(u =>
    u.department === 'HSEO' && (endorsers.includes(u.id) || u.role === 'superadmin')
  );

  const openInspectionDetail = (insp: Inspection) => {
    const loc = locations.find(l => l.id === insp.locationId);
    if (loc) setSelectedDept(loc.department);
    setSelectedInspectionId(insp.id);
    setEndorsementText('');
    setRectificationReviewText('');
    setView('detail');
  };

  // Reports awaiting this endorser (unassigned legacy reports stay visible to all)
  const endorsementQueue = inspections.filter(i =>
    i.inspectionStatus === 'supervisor_review' &&
    (!i.assignedEndorserId || i.assignedEndorserId === currentUser.id)
  );

  // Reports needing the field team member's attention
  const myReportActions = inspections.filter(i => {
    if (!['revision_requested', 'approved', 'rectification_review'].includes(i.inspectionStatus || '')) return false;
    if (currentUser.role === 'superadmin' || currentUser.role === 'admin') return true;
    const dept = i.department || locations.find(l => l.id === i.locationId)?.department;
    return !!dept && myDepartments.includes(dept);
  });

  const latestRevisionComment = selectedInspection
    ? [...(selectedInspection.endorsementComments || [])].reverse().find(c => c.action === 'request_changes')
    : undefined;

  // --- Handlers ---
  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const locs = locations.filter(l => schedLocationIds.includes(l.id));
    if (locs.length === 0 || !schedDate) return;

    const timeSuffix = schedTime ? ` at ${schedTime}` : '';
    const newInspections: Inspection[] = locs.map((loc, idx) => ({
      id: `insp_${Date.now()}_${idx}`,
      title: `${loc.building} Rm ${loc.roomNumber} — ${schedType === 'night' ? 'Night' : 'Scheduled'} Inspection`,
      date: schedDate,
      inspectorId: currentUser.id,
      inspectorName: currentUser.name,
      ftmId: currentUser.id,
      status: 'pending',
      inspectionStatus: 'scheduled',
      inspectionType: schedType,
      department: loc.department,
      score: 100,
      findings: [],
      locationId: loc.id,
      scheduledMonth: `${new Date(schedDate).toLocaleString('en', { month: 'long' })} ${CURRENT_YEAR}`,
      appointmentDate: schedDate,
      appointmentTime: schedTime || undefined
    }));

    const roomList = locs.map(l => `${l.building} Rm ${l.roomNumber}`).join(', ');
    const contactNames = locs
      .map(l => persons.find(p => l.piDelegateIds?.includes(p.id))?.name)
      .filter(Boolean)
      .join(', ');
    const logDetails = locs.length === 1
      ? `Scheduled ${schedType} inspection for ${roomList} on ${schedDate}${timeSuffix}. Contact: ${contactNames || 'N/A'}`
      : `Scheduled ${schedType} inspections for ${locs.length} locations (${roomList}) on ${schedDate}${timeSuffix}. Contacts: ${contactNames || 'N/A'}`;

    onAddInspections(newInspections, logDetails);
    setIsScheduling(false);
    setSchedDate('');
    setSchedTime('');
    setSchedLocationIds([]);
    setSelectedOutstandingIds([]);
  };

  const openReschedule = () => {
    const selected = inspections.filter(i => selectedScheduledIds.includes(i.id));
    if (selected.length === 0) return;
    const dates = new Set(selected.map(i => i.appointmentDate || i.date));
    const times = new Set(selected.map(i => i.appointmentTime || ''));
    setReschedDate(dates.size === 1 ? [...dates][0] : '');
    setReschedTime(times.size === 1 ? [...times][0] : '');
    setIsRescheduling(true);
  };

  const handleRescheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targets = inspections.filter(i => selectedScheduledIds.includes(i.id));
    if (targets.length === 0 || !reschedDate) return;

    const updated = targets.map(i => ({
      ...i,
      date: reschedDate,
      appointmentDate: reschedDate,
      appointmentTime: reschedTime || undefined,
      scheduledMonth: `${new Date(reschedDate).toLocaleString('en', { month: 'long' })} ${CURRENT_YEAR}`
    }));

    const timeSuffix = reschedTime ? ` at ${reschedTime}` : '';
    const roomList = targets.map(i => {
      const loc = locations.find(l => l.id === i.locationId);
      return loc ? `${loc.building} Rm ${loc.roomNumber}` : i.title;
    }).join(', ');
    onUpdateInspections(
      updated,
      `Changed schedule for ${targets.length} inspection${targets.length > 1 ? 's' : ''} (${roomList}) to ${reschedDate}${timeSuffix}.`
    );

    setIsRescheduling(false);
    setReschedDate('');
    setReschedTime('');
    setSelectedScheduledIds([]);
  };

  const handleAddFinding = () => {
    if (!selectedInspection || !newFindingDesc.trim()) return;
    const newFinding: Finding = {
      id: 'finding_' + Date.now(),
      category: newFindingCat,
      findingCode: newFindingCode || undefined,
      description: newFindingDesc,
      status: 'open',
      severity: newFindingLevel === 3 ? 'high' : newFindingLevel === 2 ? 'medium' : 'low',
      actionLevel: newFindingLevel,
      followUpActions: newFindingFollowUp,
      photoUrl: newFindingPhoto || undefined
    };
    onUpdateInspection({
      ...selectedInspection,
      score: Math.max(0, selectedInspection.score - (newFindingLevel * 5)),
      findings: [...selectedInspection.findings, newFinding]
    });
    setIsDraftingFinding(false);
    setNewFindingDesc('');
    setNewFindingCode('');
    setNewFindingLevel(1);
    setNewFindingFollowUp('');
    setNewFindingPhoto(null);
    setSelectedStdFindingId(null);
  };

  const handleRectifyFinding = (findingId: string) => {
    if (!selectedInspection) return;
    const recText = rectificationInputs[findingId];
    if (!recText) return;
    const nextFindings = selectedInspection.findings.map(f =>
      f.id === findingId ? { ...f, status: 'resolved' as const, rectificationRecord: recText } : f
    );
    onUpdateInspection({ ...selectedInspection, findings: nextFindings });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width, height = img.height;
        if (width > 480) { height *= 480 / width; width = 480; }
        if (height > 960) { width *= 960 / height; height = 960; }
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
        setNewFindingPhoto(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadReport = () => {
    if (!selectedInspection) return;
    const doc = new jsPDF();
    let y = 20;
    doc.setFontSize(16);
    doc.text(`INSPECTION REPORT: ${selectedInspection.title}`, 14, y); y += 10;
    doc.setFontSize(12);
    doc.text(`Date: ${selectedInspection.date}`, 14, y); y += 7;
    doc.text(`Inspector: ${selectedInspection.inspectorName}`, 14, y); y += 7;
    doc.text(`Type: ${selectedInspection.inspectionType === 'night' ? 'Night Inspection' : 'Scheduled Inspection'}`, 14, y); y += 7;
    doc.text(`Status: ${STATUS_LABELS[selectedInspection.inspectionStatus || ''] || selectedInspection.status}`, 14, y); y += 15;
    doc.setFontSize(14);
    doc.text('FINDINGS:', 14, y); y += 10;
    doc.setFontSize(10);
    if (selectedInspection.findings.length === 0) {
      doc.text('No findings recorded.', 14, y);
    } else {
      selectedInspection.findings.forEach((f, idx) => {
        if (y > 270) { doc.addPage(); y = 20; }
        const codeStr = f.findingCode ? `[${f.findingCode}] ` : '';
        doc.text(`${idx + 1}. ${codeStr}[${f.category}] ${f.description} (Severity: ${f.severity})`, 14, y); y += 6;
        if (f.followUpActions) { doc.text(`   Follow-up: ${f.followUpActions}`, 14, y); y += 6; }
      });
    }
    doc.save(`Inspection_${selectedInspection.title.replace(/\s+/g, '_')}.pdf`);
  };

  // --- RENDER ---
  return (
    <div className="space-y-4">
      {/* Breadcrumb / Header */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <button onClick={() => { setView('dashboard'); setSelectedDept(''); setSelectedOutstandingIds([]); setSelectedScheduledIds([]); }}
          className="hover:text-slate-200 font-semibold transition flex items-center gap-1">
          <ClipboardCheck className="h-3.5 w-3.5 text-indigo-400" /> Inspection Dashboard
        </button>
        {view !== 'dashboard' && (
          <>
            <ChevronRight className="h-3 w-3" />
            <button onClick={() => { setView('department'); setSelectedInspectionId(null); }}
              className="hover:text-slate-200 font-semibold transition">{selectedDept}</button>
          </>
        )}
        {view === 'detail' && selectedInspection && (
          <>
            <ChevronRight className="h-3 w-3" />
            <span className="text-slate-300 font-semibold">{selectedInspection.title}</span>
          </>
        )}
      </div>

      {/* ===== DASHBOARD VIEW ===== */}
      {view === 'dashboard' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-slate-100">Inspection Dashboard</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                {assignedDepartments.length > 0
                  ? `Showing departments assigned to ${currentUser.name}.`
                  : `No departments assigned — showing all departments.`}
              </p>
            </div>
          </div>

          {/* HSEO endorsement queue */}
          {isEndorser && endorsementQueue.length > 0 && (
            <div className="bg-slate-900 border border-purple-800/40 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-purple-900/30 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-purple-300" />
                <span className="text-[10px] uppercase font-bold text-purple-300 tracking-wider">Reports Awaiting Endorsement ({endorsementQueue.length})</span>
              </div>
              <div className="divide-y divide-slate-800/60 max-h-56 overflow-y-auto">
                {endorsementQueue.map(insp => {
                  const loc = locations.find(l => l.id === insp.locationId);
                  const commentCount = (insp.endorsementComments || []).length;
                  return (
                    <button key={insp.id} onClick={() => openInspectionDetail(insp)}
                      className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-800/30 transition text-left">
                      <FileText className="h-3.5 w-3.5 text-purple-300 shrink-0" />
                      <div>
                        <span className="text-[11px] text-slate-200 block">{loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title} — submitted for endorsement</span>
                        <span className="text-[9px] text-slate-500 block">{loc?.department || insp.department || '—'}{commentCount > 0 ? ` · ${commentCount} comment${commentCount > 1 ? 's' : ''}` : ''}</span>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-600 ml-auto shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Field team action list */}
          {canManageReport && myReportActions.length > 0 && (
            <div className="bg-slate-900 border border-indigo-800/40 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-indigo-900/30 flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-300" />
                <span className="text-[10px] uppercase font-bold text-indigo-300 tracking-wider">Reports Needing Your Action ({myReportActions.length})</span>
              </div>
              <div className="divide-y divide-slate-800/60 max-h-56 overflow-y-auto">
                {myReportActions.map(insp => {
                  const loc = locations.find(l => l.id === insp.locationId);
                  const hint = insp.inspectionStatus === 'revision_requested'
                    ? 'Revision requested — edit and resubmit'
                    : insp.inspectionStatus === 'approved'
                      ? 'Endorsed — ready to issue'
                      : 'Rectification submitted — review';
                  return (
                    <button key={insp.id} onClick={() => openInspectionDetail(insp)}
                      className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-800/30 transition text-left">
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                        insp.inspectionStatus === 'revision_requested' ? 'bg-amber-400' :
                        insp.inspectionStatus === 'approved' ? 'bg-emerald-400' : 'bg-cyan-400'
                      }`} />
                      <div>
                        <span className="text-[11px] text-slate-200 block">{loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title}</span>
                        <span className="text-[9px] text-slate-500 block">{hint}</span>
                      </div>
                      <span className={`ml-auto inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 ${STATUS_COLORS[insp.inspectionStatus || ''] || ''}`}>
                        {STATUS_LABELS[insp.inspectionStatus || ''] || insp.inspectionStatus}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reminders / Outstanding Items */}
          {reminders.length > 0 && (
            <div className="bg-slate-900 border border-amber-800/40 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-amber-900/30 flex items-center gap-2">
                <Bell className="h-4 w-4 text-orange-300" />
                <span className="text-[10px] uppercase font-bold text-orange-300 tracking-wider">Need Your Attention ({reminders.length})</span>
              </div>
              <div className="divide-y divide-slate-800/60 max-h-56 overflow-y-auto">
                {reminders.map((r, idx) => (
                  <button key={idx}
                    onClick={() => {
                      setSelectedOutstandingIds([]);
                      setSelectedScheduledIds([]);
                      if (r.inspectionId) { setSelectedDept(r.dept); setSelectedInspectionId(r.inspectionId); setView('detail'); }
                      else if (r.locationId) { setSelectedDept(r.dept); setView('department'); }
                    }}
                    className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-800/30 transition text-left">
                    {r.type === 'overdue' && <AlertTriangle className="h-3.5 w-3.5 text-rose-300 shrink-0" />}
                    {r.type === 'unconfirmed' && <Clock className="h-3.5 w-3.5 text-orange-300 shrink-0" />}
                    {r.type === 'upcoming' && <Calendar className="h-3.5 w-3.5 text-sky-300 shrink-0" />}
                    <span className={`text-[11px] ${r.type === 'overdue' ? 'text-rose-300' : r.type === 'unconfirmed' ? 'text-orange-300' : 'text-sky-300'}`}>{r.message}</span>
                    <span className="ml-auto text-[9px] text-slate-600 font-mono shrink-0">{r.dept}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Department Progress Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {deptProgress.map(dp => {
              const pct = dp.totalRequired > 0 ? Math.round((dp.completed / dp.totalRequired) * 100) : 0;
              const barColor = pct >= 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
              return (
                <button key={dp.dept}
                  onClick={() => { setSelectedDept(dp.dept); setView('department'); setSelectedOutstandingIds([]); setSelectedScheduledIds([]); }}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-left hover:border-indigo-500/50 transition group">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-indigo-400" />
                      <span className="text-sm font-bold text-slate-200 group-hover:text-indigo-300 transition">{dp.dept}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-600 group-hover:text-indigo-400 transition" />
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-slate-400 mb-3">
                    <span>{dp.locationCount} locations</span>
                    <span>{dp.completed}/{dp.totalRequired} inspections done</span>
                    {dp.scheduled > 0 && <span className="text-sky-300">{dp.scheduled} scheduled</span>}
                    {dp.nightCount > 0 && <span className="text-purple-300">{dp.nightCount} night</span>}
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                  <div className="text-right text-[10px] text-slate-500 mt-1 font-mono">{pct}%</div>
                </button>
              );
            })}
          </div>

          {deptProgress.length === 0 && (
            <div className="text-center py-16 text-slate-500">
              <ClipboardCheck className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">No departments found. Assign departments via Field Team Assignment.</p>
            </div>
          )}
        </div>
      )}

      {/* ===== DEPARTMENT VIEW ===== */}
      {view === 'department' && (() => {
        const deptScheduled = deptInspections.filter(isActiveInspection);
        const deptWorkflow = deptInspections.filter(i =>
          ['supervisor_review', 'revision_requested', 'approved', 'pending_rectification', 'rectification_review'].includes(i.inspectionStatus || '')
        );
        const deptRecords = deptInspections.filter(i => {
          if (i.inspectionStatus !== 'closed' && i.inspectionStatus !== 'issued' && i.status !== 'completed') return false;
          if (!i.date) return false;
          if (activeDateRange.start && activeDateRange.end) return i.date >= activeDateRange.start && i.date <= activeDateRange.end;
          return true;
        });
        // Section 1: Outstanding inspections — due this month with no date proposed,
        // or past due and still not inspected
        const scheduledLocIds = new Set(deptScheduled.map(i => i.locationId));
        const currentMonth = new Date().toISOString().slice(0, 7); // "2026-11"
        const needsInspectionLocs = deptLocations.filter(l => {
          if (l.status !== 'Active') return false;
          // Already has a proposed inspection date
          if (scheduledLocIds.has(l.id)) return false;
          const nextDue = getNextInspectionDue(l, inspections);
          // Never inspected — still outstanding
          if (!nextDue) return true;
          // Due this month or earlier
          return nextDue.slice(0, 7) <= currentMonth;
        });
        const presetLabels: Record<Preset, string> = { thisFY: 'This FY', lastFY: 'Last FY', Q1: 'Q1', Q2: 'Q2', Q3: 'Q3', Q4: 'Q4', custom: 'Custom' };

        return (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={() => { setView('dashboard'); setSelectedOutstandingIds([]); setSelectedScheduledIds([]); }} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-base font-bold text-slate-100">{selectedDept}</h2>
                <p className="text-xs text-slate-400">{deptLocations.length} locations</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => { setIsScheduling(true); setSchedLocationIds(selectedOutstandingIds); setSchedDate(''); setSchedTime(''); }}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg transition">
                <Plus className="h-4 w-4" /> Schedule Inspection
              </button>
            </div>
          </div>

          {/* Date Range Filter Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Filter className="h-3.5 w-3.5 text-slate-500" />
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mr-1">Date Range</span>
              {(Object.keys(presetLabels) as Preset[]).map(p => (
                <button key={p} onClick={() => setDatePreset(p)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                    datePreset === p
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}>
                  {presetLabels[p]}
                </button>
              ))}
              {datePreset === 'custom' && (
                <div className="flex items-center gap-2 ml-2">
                  <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-slate-200 focus:border-indigo-500 focus:outline-none" />
                  <span className="text-slate-500 text-[10px]">to</span>
                  <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-slate-200 focus:border-indigo-500 focus:outline-none" />
                </div>
              )}
              {activeDateRange.start && activeDateRange.end && (
                <span className="text-[10px] text-slate-500 ml-auto font-mono">{activeDateRange.start} → {activeDateRange.end}</span>
              )}
            </div>
          </div>

          {/* ── Section 1: Outstanding ── */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <button onClick={() => toggleSection('needsInspection')} className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-800/30 transition">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-rose-400" />
                <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">Outstanding</span>
                <span className="text-[9px] font-mono text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{needsInspectionLocs.length}</span>
              </div>
              <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${sectionOpen.needsInspection ? 'rotate-180' : ''}`} />
            </button>
            {sectionOpen.needsInspection && (<>
            {needsInspectionLocs.length > 0 && (
              <div className="px-4 py-2 border-t border-slate-800 flex items-center justify-between gap-3">
                <span className="text-[10px] text-slate-400">
                  {selectedOutstandingIds.length > 0
                    ? `${selectedOutstandingIds.length} selected`
                    : 'Select rooms to schedule them together'}
                </span>
                {selectedOutstandingIds.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button onClick={() => setSelectedOutstandingIds([])}
                      className="text-[10px] font-semibold text-slate-400 hover:text-slate-200 transition">Clear</button>
                    <button onClick={() => { setIsScheduling(true); setSchedLocationIds(selectedOutstandingIds); setSchedDate(''); setSchedTime(''); }}
                      className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition">
                      <Plus className="h-3 w-3" /> Schedule Inspection
                    </button>
                  </div>
                )}
              </div>
            )}
            {needsInspectionLocs.filter(isUpcomingInspection).length > 0 && (
              <div className="px-4 py-2 border-t border-slate-800 flex items-center justify-end">
                <span className="flex items-center gap-1 text-[10px] text-orange-400">
                  <Bell className="h-3 w-3" />{needsInspectionLocs.filter(isUpcomingInspection).length} upcoming
                </span>
              </div>
            )}
            <div className="divide-y divide-slate-800/60">
              {needsInspectionLocs.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">No outstanding inspections for this department.</div>
              ) : needsInspectionLocs.map(loc => {
                const locInspections = deptInspections.filter(i => i.locationId === loc.id && i.date?.startsWith(CURRENT_YEAR) && i.inspectionType !== 'night');
                const required = getRequiredInspections(loc);
                const done = locInspections.filter(i => i.status === 'completed' || i.inspectionStatus === 'closed' || i.inspectionStatus === 'issued').length;
                const contact = persons.find(p => loc.piDelegateIds?.includes(p.id));
                const pis = loc.piIds.map(pid => persons.find(p => p.id === pid)).filter(Boolean);
                const nextDue = getNextInspectionDue(loc, inspections);
                const todayStr = new Date().toISOString().split('T')[0];
                const isOverdue = nextDue ? nextDue <= todayStr : true;
                const isActive = loc.status === 'Active';
                const isUpcoming = isUpcomingInspection(loc);
                const isSelected = selectedOutstandingIds.includes(loc.id);
                return (
                  <div key={loc.id} className={`px-4 py-3 flex items-center justify-between transition ${isSelected ? 'bg-indigo-950/20' : 'hover:bg-slate-800/20'} ${!isActive ? 'opacity-60' : ''}`}>
                    <div className="flex items-center gap-3">
                      <button type="button"
                        onClick={() => toggleOutstandingSelection(loc.id)}
                        aria-pressed={isSelected}
                        aria-label={`Select ${loc.building} Rm ${loc.roomNumber} for scheduling`}
                        title="Select for scheduling"
                        className="p-0.5 rounded-full transition">
                        {isSelected
                          ? <CheckCircle2 className="h-4 w-4 text-indigo-300" />
                          : <Circle className="h-4 w-4 text-slate-600 hover:text-slate-300" />}
                      </button>
                      <div>
                        <span className="text-xs font-semibold text-slate-200">{loc.building} Rm {loc.roomNumber}</span>
                        <span className="text-[10px] text-slate-500 ml-2">{loc.roomNature}</span>
                        {!isActive && <span className="text-[9px] font-bold uppercase text-rose-200 bg-rose-950/80 border border-rose-500/30 rounded px-1.5 py-0.5 ml-2">{loc.status}</span>}
                        {isUpcoming && <span className="text-[9px] font-bold uppercase text-orange-200 bg-amber-950/80 border border-amber-500/30 rounded px-1.5 py-0.5 ml-2">Starts {loc.inspectionStartMonth}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-[10px] text-slate-400">
                      <span className="font-mono">{done}/{required} done</span>
                      {nextDue && (
                        <span className={`font-mono px-1.5 py-0.5 rounded border ${isOverdue ? 'text-rose-300 border-rose-500/30 bg-slate-900/80' : 'text-slate-400 border-slate-700/40 bg-slate-900/80'}`}>
                          Next: {formatMonthYear(nextDue)}{isOverdue ? ' (overdue)' : ''}
                        </span>
                      )}
                      {!nextDue && <span className="text-rose-300 font-mono">Never inspected</span>}
                      {contact && <span className="text-slate-500">Contact: {contact.name}</span>}
                      {pis.length > 0 && <span className="text-slate-500">PI: {pis.map(p => p!.name).join(', ')}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            </>)}
          </div>

          {/* ── Section 2: Scheduled Inspections ── */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <button onClick={() => toggleSection('scheduled')} className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-800/30 transition">
              <div className="flex items-center gap-2">
                <CalendarCheck className="h-4 w-4 text-sky-400" />
                <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">Scheduled Inspections</span>
                <span className="text-[9px] font-mono text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{deptScheduled.length}</span>
              </div>
              <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${sectionOpen.scheduled ? 'rotate-180' : ''}`} />
            </button>
            {sectionOpen.scheduled && (<>
              {deptScheduled.length > 0 && (
                <div className="px-4 py-2 border-t border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-[10px] text-slate-400">
                    {selectedScheduledIds.length > 0
                      ? `${selectedScheduledIds.length} selected`
                      : 'Select inspections to change their schedule together'}
                  </span>
                  {selectedScheduledIds.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button onClick={() => setSelectedScheduledIds([])}
                        className="text-[10px] font-semibold text-slate-400 hover:text-slate-200 transition">Clear</button>
                      <button onClick={openReschedule}
                        className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition">
                        <Calendar className="h-3 w-3" /> Change Schedule
                      </button>
                    </div>
                  )}
                </div>
              )}
              {deptScheduled.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">No inspections currently scheduled.</div>
              ) : (
                <div className="divide-y divide-slate-800/60">
                  {deptScheduled.sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(insp => {
                    const loc = locations.find(l => l.id === insp.locationId);
                    const contact = loc ? persons.find(p => loc.piDelegateIds?.includes(p.id)) : null;
                    const roomLabel = loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title;
                    const isSelected = selectedScheduledIds.includes(insp.id);
                    return (
                      <div key={insp.id}
                        className={`px-4 py-3 flex items-center justify-between transition ${isSelected ? 'bg-indigo-950/20' : 'hover:bg-slate-800/20'}`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <button type="button"
                            onClick={() => toggleScheduledSelection(insp.id)}
                            aria-pressed={isSelected}
                            aria-label={`Select ${roomLabel} for schedule change`}
                            title="Select for schedule change"
                            className="p-0.5 rounded-full transition shrink-0">
                            {isSelected
                              ? <CheckCircle2 className="h-4 w-4 text-indigo-300" />
                              : <Circle className="h-4 w-4 text-slate-600 hover:text-slate-300" />}
                          </button>
                          <button onClick={() => { setSelectedInspectionId(insp.id); setView('detail'); }}
                            className="flex items-center gap-3 text-left min-w-0">
                            {insp.inspectionType === 'night' ? <Moon className="h-3.5 w-3.5 text-purple-400 shrink-0" /> : <Sun className="h-3.5 w-3.5 text-orange-300 shrink-0" />}
                            <div>
                              <span className="text-xs font-semibold text-slate-200">{roomLabel}</span>
                              <span className="text-[10px] text-slate-500 block">{insp.date}{insp.appointmentTime ? ` at ${insp.appointmentTime}` : ''} — {insp.inspectorName}{contact ? ` · Contact: ${contact.name}` : ''}</span>
                            </div>
                          </button>
                        </div>
                        <span className={`inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 ${STATUS_COLORS[insp.inspectionStatus || ''] || 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                          {STATUS_LABELS[insp.inspectionStatus || ''] || insp.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>)}
          </div>

          {/* ── Section 2b: Report Workflow ── */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <button onClick={() => toggleSection('workflow')} className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-800/30 transition">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-400" />
                <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">Report Workflow</span>
                <span className="text-[9px] font-mono text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{deptWorkflow.length}</span>
              </div>
              <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${sectionOpen.workflow ? 'rotate-180' : ''}`} />
            </button>
            {sectionOpen.workflow && (
              deptWorkflow.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">No reports in endorsement or rectification.</div>
              ) : (
                <div className="divide-y divide-slate-800/60">
                  {deptWorkflow.map(insp => {
                    const loc = locations.find(l => l.id === insp.locationId);
                    return (
                      <button key={insp.id} onClick={() => openInspectionDetail(insp)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/20 transition text-left">
                        <div className="flex items-center gap-3">
                          <FileText className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                          <div>
                            <span className="text-xs font-semibold text-slate-200">{loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title}</span>
                            <span className="text-[10px] text-slate-500 block">
                              {insp.date}{insp.appointmentTime ? ` at ${insp.appointmentTime}` : ''} — {insp.inspectorName}
                              {insp.inspectionStatus === 'supervisor_review' && insp.assignedEndorserName
                                ? ` · with ${insp.assignedEndorserName}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <span className={`inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 ${STATUS_COLORS[insp.inspectionStatus || ''] || 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                          {STATUS_LABELS[insp.inspectionStatus || ''] || insp.status}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            )}
          </div>

          {/* ── Section 3: Inspection Records ── */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <button onClick={() => toggleSection('records')} className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-800/30 transition">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-400" />
                <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">Inspection Records</span>
                <span className="text-[9px] font-mono text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{deptRecords.length}</span>
              </div>
              <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${sectionOpen.records ? 'rotate-180' : ''}`} />
            </button>
            {sectionOpen.records && (
              deptRecords.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">No inspection records in the selected date range.</div>
              ) : (
                <div className="divide-y divide-slate-800/60">
                  {deptRecords.sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(insp => {
                    const loc = locations.find(l => l.id === insp.locationId);
                    return (
                      <button key={insp.id}
                        onClick={() => { setSelectedInspectionId(insp.id); setView('detail'); }}
                        className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-800/20 transition text-left">
                        <div className="flex items-center gap-3">
                          {insp.inspectionType === 'night' ? <Moon className="h-3.5 w-3.5 text-purple-400" /> : <Sun className="h-3.5 w-3.5 text-orange-300" />}
                          <div>
                            <span className="text-xs font-semibold text-slate-200">{loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title}</span>
                            <span className="text-[10px] text-slate-500 block">{insp.date} — {insp.inspectorName}</span>
                          </div>
                        </div>
                        <span className={`inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${STATUS_COLORS[insp.inspectionStatus || ''] || 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                          {STATUS_LABELS[insp.inspectionStatus || ''] || insp.status}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>
        );
      })()}

      {/* ===== DETAIL VIEW ===== */}
      {view === 'detail' && selectedInspection && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={() => { setView('department'); setSelectedInspectionId(null); }} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-base font-bold text-slate-100">{selectedInspection.title}</h2>
                <p className="text-xs text-slate-400">{selectedInspection.date} — {selectedInspection.inspectorName}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handleDownloadReport}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg transition">
                <Download className="h-3.5 w-3.5 text-indigo-400" /> Report
              </button>
            </div>
          </div>

          {/* Status + Type + Score */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Status</span>
              <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${STATUS_COLORS[selectedInspection.inspectionStatus || ''] || ''}`}>
                {STATUS_LABELS[selectedInspection.inspectionStatus || ''] || selectedInspection.status}
              </span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Type</span>
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                {selectedInspection.inspectionType === 'night' ? <Moon className="h-3.5 w-3.5 text-purple-400" /> : <Sun className="h-3.5 w-3.5 text-orange-300" />}
                {selectedInspection.inspectionType === 'night' ? 'Night Inspection' : 'Scheduled Inspection'}
              </span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Score</span>
              <span className={`text-lg font-bold ${selectedInspection.score >= 80 ? 'text-emerald-300' : selectedInspection.score >= 60 ? 'text-orange-300' : 'text-rose-300'}`}>
                {selectedInspection.score}%
              </span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Location</span>
              <span className="text-xs font-semibold text-slate-200">{selectedLocation ? `${selectedLocation.building} Rm ${selectedLocation.roomNumber}` : '—'}</span>
              {selectedLocation && <span className="text-[10px] text-slate-500 block">{selectedLocation.spaceID}</span>}
            </div>
          </div>

          {/* Status workflow — read-only; driven by the inspection process */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[10px] text-slate-500 uppercase font-bold block mb-2">Status Workflow</span>
            <div className="flex flex-wrap gap-2">
              {(['scheduled', 'drafting_report', 'report_due', 'supervisor_review', 'revision_requested', 'approved', 'issued', 'pending_rectification', 'rectification_review', 'closed'] as const).map(s => (
                <span key={s}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                    selectedInspection.inspectionStatus === s
                      ? STATUS_COLORS[s]
                      : 'bg-slate-800/40 text-slate-600 border-slate-700/50'
                  }`}>
                  {STATUS_LABELS[s]}
                </span>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              Status advances automatically with the inspection workflow and the action buttons below — it cannot be set manually.
            </p>
          </div>

          {/* Report endorsement workflow */}
          {(() => {
            const st = selectedInspection.inspectionStatus;
            const assignedToMe =
              !selectedInspection.assignedEndorserId ||
              selectedInspection.assignedEndorserId === currentUser.id;
            const showSend = canManageReport && (st === 'drafting_report' || st === 'report_due' || st === 'revision_requested');
            const showEndorse = st === 'supervisor_review' && isEndorser && assignedToMe;
            const showAwaiting = st === 'supervisor_review' && (!isEndorser || !assignedToMe);
            const endorserSelection =
              endorserDraft[selectedInspection.id] ?? selectedInspection.assignedEndorserId ?? '';
            const chosenEndorser = assignableEndorsers.find(u => u.id === endorserSelection);
            const showApproved = st === 'approved';
            if (!showSend && !showEndorse && !showAwaiting && !showApproved && st !== 'issued' && st !== 'pending_rectification') return null;
            return (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-indigo-400" />
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Report Endorsement</span>
                  <span className={`ml-auto inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${STATUS_COLORS[st || ''] || ''}`}>
                    {STATUS_LABELS[st || ''] || st}
                  </span>
                </div>

                {st === 'revision_requested' && latestRevisionComment && (
                  <div className="bg-amber-950/30 border border-amber-800/40 rounded-lg p-3">
                    <span className="text-[9px] uppercase font-bold text-orange-300 block">Revision requested by {latestRevisionComment.authorName}</span>
                    <p className="text-xs text-orange-100 mt-1">{latestRevisionComment.text}</p>
                  </div>
                )}

                {showEndorse && (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-300">Review the report and findings. Add a comment if changes are required.</p>
                    <textarea value={endorsementText} onChange={e => setEndorsementText(e.target.value)} rows={2}
                      placeholder="Comment to the field team member (required when requesting changes)..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none resize-none" />
                    <div className="flex flex-wrap justify-end gap-2">
                      <button onClick={() => { onEndorseInspection(selectedInspection.id, 'request_changes', endorsementText); setEndorsementText(''); }}
                        disabled={!endorsementText.trim()}
                        className="flex items-center gap-1.5 bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-600/40 text-orange-200 text-xs font-bold px-3 py-2 rounded-lg transition">
                        <RotateCcw className="h-3.5 w-3.5" /> Request Changes
                      </button>
                      <button onClick={() => { onEndorseInspection(selectedInspection.id, 'approve', endorsementText); setEndorsementText(''); }}
                        className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-2 rounded-lg transition">
                        <Check className="h-3.5 w-3.5" /> Approve Report
                      </button>
                    </div>
                  </div>
                )}

                {showAwaiting && (
                  <div className="flex items-center gap-2 text-xs text-purple-200 bg-purple-950/30 border border-purple-800/40 rounded-lg p-3">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    Awaiting endorsement by {selectedInspection.assignedEndorserName || 'an HSEO endorser'}.
                  </div>
                )}

                {showSend && (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-300">
                      {st === 'revision_requested'
                        ? 'Updated the report? Choose the endorser and send it back for endorsement.'
                        : 'Draft finished? Choose an endorser to review the report. Findings are optional.'}
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                      <label className="flex-1 min-w-0">
                        <span className="text-[9px] uppercase font-bold text-slate-500 block mb-1">Endorser</span>
                        <select
                          value={endorserSelection}
                          onChange={e => setEndorserDraft(prev => ({ ...prev, [selectedInspection.id]: e.target.value }))}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer">
                          <option value="">Select an HSEO endorser…</option>
                          {assignableEndorsers.map(u => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        onClick={() => {
                          if (!chosenEndorser) return;
                          onUpdateInspection({
                            ...selectedInspection,
                            inspectionStatus: 'supervisor_review',
                            assignedEndorserId: chosenEndorser.id,
                            assignedEndorserName: chosenEndorser.name
                          });
                        }}
                        disabled={!chosenEndorser}
                        className="flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold px-4 py-2 rounded-lg transition shrink-0">
                        <Send className="h-3.5 w-3.5" /> {st === 'revision_requested' ? 'Resubmit for Endorsement' : 'Send for Endorsement'}
                      </button>
                    </div>
                    {assignableEndorsers.length === 0 && (
                      <p className="text-[10px] text-rose-300">
                        No HSEO endorsers are designated. A Superuser can add one in User Role Permission.
                      </p>
                    )}
                  </div>
                )}

                {showApproved && (
                  <div className="space-y-2">
                    <p className="text-xs text-emerald-200 bg-emerald-950/30 border border-emerald-800/40 rounded-lg p-3">
                      Endorsed{selectedInspection.endorsedBy ? ` by ${selectedInspection.endorsedBy}` : ''}{selectedInspection.endorsedAt ? ` on ${new Date(selectedInspection.endorsedAt).toLocaleDateString()}` : ''}. Ready to issue the report to the department.
                    </p>
                    {canManageReport && (
                      <div className="flex justify-end">
                        <button onClick={() => onIssueReport(selectedInspection.id)}
                          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition">
                          <FileText className="h-3.5 w-3.5" /> Issue Report
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {st === 'issued' && (
                  <p className="text-xs text-indigo-200 bg-indigo-950/30 border border-indigo-800/40 rounded-lg p-3">
                    Issued{selectedInspection.reportIssuedDate ? ` on ${selectedInspection.reportIssuedDate}` : ''}{selectedInspection.issuedBy ? ` by ${selectedInspection.issuedBy}` : ''} — awaiting department rectification.
                  </p>
                )}

                {st === 'pending_rectification' && (
                  <p className="text-xs text-orange-200 bg-amber-950/30 border border-amber-800/40 rounded-lg p-3">
                    Returned to the department for more rectification work{selectedInspection.rectificationReviewNote ? `: ${selectedInspection.rectificationReviewNote}` : '.'}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Rectification review */}
          {(selectedInspection.inspectionStatus === 'rectification_review' || selectedInspection.inspectionStatus === 'closed') && (
            <div className="bg-slate-900 border border-cyan-800/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-cyan-300" />
                <span className="text-[10px] text-slate-500 uppercase font-bold">Department Rectification</span>
              </div>

              {selectedInspection.inspectionStatus === 'closed' ? (
                <p className="text-xs text-emerald-200 bg-emerald-950/30 border border-emerald-800/40 rounded-lg p-3">
                  Rectification accepted{selectedInspection.rectificationReviewedBy ? ` by ${selectedInspection.rectificationReviewedBy}` : ''}{selectedInspection.rectificationReviewNote ? ` — ${selectedInspection.rectificationReviewNote}` : '.'} Inspection closed.
                </p>
              ) : (
                <>
                  <p className="text-xs text-slate-300">The department submitted rectification details. Review the evidence before closing the report.</p>
                  {selectedInspection.findings.length === 0 && (
                    <p className="text-[10px] text-slate-500">No findings were recorded for this inspection.</p>
                  )}
                  {selectedInspection.findings.map(f => (
                    <div key={f.id} className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                      <span className="text-[9px] font-bold uppercase text-slate-400">{f.findingCode ? `[${f.findingCode}] ` : ''}{f.category}</span>
                      <p className="text-[11px] text-slate-300">{f.description}</p>
                      <p className="text-[11px] text-emerald-200 mt-1">Rectified: {f.rectificationRecord || '—'}</p>
                      {f.rectificationPhotoUrl && (
                        <img src={f.rectificationPhotoUrl} alt="Rectification evidence" className="mt-2 rounded border border-slate-700 max-h-28" />
                      )}
                      {f.rectificationBy && <p className="text-[9px] text-slate-500 mt-1">Submitted by {f.rectificationBy}</p>}
                    </div>
                  ))}
                  {canManageReport && (
                    <>
                      <textarea value={rectificationReviewText} onChange={e => setRectificationReviewText(e.target.value)} rows={2}
                        placeholder="Review note (optional for acceptance, recommended when returning for rework)..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none resize-none" />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button onClick={() => { onReviewRectification(selectedInspection.id, 'rework', rectificationReviewText); setRectificationReviewText(''); }}
                          className="flex items-center gap-1.5 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-600/40 text-orange-200 text-xs font-bold px-3 py-2 rounded-lg transition">
                          <RotateCcw className="h-3.5 w-3.5" /> Request More Work
                        </button>
                        <button onClick={() => { onReviewRectification(selectedInspection.id, 'accept', rectificationReviewText); setRectificationReviewText(''); }}
                          className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-2 rounded-lg transition">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Accept & Close
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* Endorsement history */}
          {(selectedInspection.endorsementComments || []).length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 mb-1">
                <MessageSquare className="h-3.5 w-3.5 text-purple-300" />
                <span className="text-[10px] text-slate-500 uppercase font-bold">Endorsement History</span>
              </div>
              {(selectedInspection.endorsementComments || []).map(c => (
                <div key={c.id} className="flex items-start gap-2 text-[10px]">
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 mt-1.5 ${c.action === 'approve' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  <div>
                    <span className="text-slate-300 font-semibold">{c.authorName}</span>
                    <span className="text-slate-500"> · {c.action === 'approve' ? 'approved the report' : c.action === 'request_changes' ? 'requested changes' : 'commented'} · {new Date(c.createdAt).toLocaleString()}</span>
                    {c.text && <p className="text-slate-400">{c.text}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Findings */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-500 uppercase font-bold">Findings ({selectedInspection.findings.length})</span>
              <button onClick={() => setIsDraftingFinding(true)}
                className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 transition">
                <Plus className="h-3 w-3" /> Add Finding
              </button>
            </div>

            {selectedInspection.findings.length === 0 && !isDraftingFinding && (
              <p className="text-xs text-slate-500 py-4 text-center">No findings recorded.</p>
            )}

            {selectedInspection.findings.map(f => (
              <div key={f.id} className={`p-3 rounded-lg border ${f.status === 'resolved' ? 'bg-emerald-950/20 border-emerald-900/30' : 'bg-slate-800/40 border-slate-800'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                      f.severity === 'high' ? 'bg-slate-900/80 text-rose-300 border-rose-500/30' :
                      f.severity === 'medium' ? 'bg-slate-900/80 text-orange-300 border-amber-500/30' :
                      'bg-slate-800 text-slate-400 border-slate-700'
                    }`}>
                      {f.findingCode && <span className="font-mono mr-1">[{f.findingCode}]</span>}
                      {f.category} — L{f.actionLevel}
                    </span>
                    <p className="text-xs text-slate-300 mt-1.5">{f.description}</p>
                    {f.followUpActions && <p className="text-[10px] text-slate-500 mt-1">Follow-up: {f.followUpActions}</p>}
                    {f.rectificationRecord && <p className="text-[10px] text-emerald-300 mt-1">Rectified: {f.rectificationRecord}</p>}
                  </div>
                  {f.status === 'resolved' ? (
                    <Check className="h-4 w-4 text-emerald-300 shrink-0" />
                  ) : (
                    <div className="flex gap-1 shrink-0">
                      <input value={rectificationInputs[f.id] || ''} onChange={e => setRectificationInputs({ ...rectificationInputs, [f.id]: e.target.value })}
                        placeholder="Rectification note..." className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-200 w-32 focus:border-emerald-500 focus:outline-none" />
                      <button onClick={() => handleRectifyFinding(f.id)} className="p-1 text-emerald-300 hover:bg-emerald-950/40 rounded transition">
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                {f.photoUrl && <img src={f.photoUrl} alt="Finding" className="mt-2 rounded-lg border border-slate-700 max-h-40" />}
              </div>
            ))}

            {/* Add finding form */}
            {isDraftingFinding && (
              <div className="border border-indigo-500/30 rounded-lg p-4 bg-indigo-950/10 space-y-3">
                {/* Category and Finding Code row */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Category</label>
                    <select value={newFindingCat} onChange={e => handleCategoryChange(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none">
                      {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Finding Code (Auto)</label>
                    <input value={newFindingCode} readOnly
                      placeholder="Auto-generated from category"
                      className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-400 focus:border-indigo-500 focus:outline-none font-mono cursor-not-allowed" />
                  </div>
                </div>

                {/* Short Observation selector */}
                {stdFindingsForCategory.length > 0 && (
                  <div>
                    <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Short Observation</label>
                    <select value={selectedStdFindingId || ''} onChange={e => handleStdFindingSelect(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none">
                      <option value="">-- Custom Finding --</option>
                      {stdFindingsForCategory.map(f => (
                        <option key={f.id} value={f.id}>{f.shortObservation || `${f.findingCode}: ${f.description.substring(0, 50)}`}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Action Level */}
                <div>
                  <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Action Level</label>
                  <select value={newFindingLevel} onChange={e => setNewFindingLevel(Number(e.target.value) as 1|2|3)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none">
                    <option value={1}>Level I (Low)</option>
                    <option value={2}>Level II (Medium)</option>
                    <option value={3}>Level III (High)</option>
                  </select>
                </div>

                {/* Finding Description */}
                <div>
                  <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Finding Description</label>
                  <textarea value={newFindingDesc} onChange={e => setNewFindingDesc(e.target.value)} rows={2} placeholder="Describe the finding..."
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none resize-none" />
                </div>

                {/* Follow-up Action */}
                <div>
                  <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Follow-up Action</label>
                  <textarea value={newFindingFollowUp} onChange={e => setNewFindingFollowUp(e.target.value)} rows={2} placeholder="Required follow-up actions..."
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none resize-none" />
                </div>

                {/* Photo and buttons */}
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
                    <Camera className="h-3.5 w-3.5" /> Photo
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  {newFindingPhoto && <ImageIcon className="h-3.5 w-3.5 text-emerald-300" />}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setIsDraftingFinding(false)} className="px-3 py-1.5 bg-slate-800 text-slate-300 text-xs rounded-lg font-semibold hover:bg-slate-700 transition">Cancel</button>
                  <button onClick={handleAddFinding} className="px-3 py-1.5 bg-indigo-600 text-white text-xs rounded-lg font-bold hover:bg-indigo-500 transition">Add Finding</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== SCHEDULE MODAL ===== */}
      {isScheduling && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setIsScheduling(false)}>
          <div className="bg-slate-900 border border-indigo-600/30 rounded-xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-100">Schedule Inspection — {selectedDept}</h3>
              </div>
              <button onClick={() => setIsScheduling(false)} className="text-slate-500 hover:text-slate-300"><X className="h-4 w-4" /></button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] text-slate-400 uppercase font-bold">Locations</label>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setSchedLocationIds(deptLocations.map(l => l.id))}
                      className="text-[10px] font-semibold text-indigo-300 hover:text-indigo-200 transition">Select all</button>
                    {schedLocationIds.length > 0 && (
                      <button type="button" onClick={() => setSchedLocationIds([])}
                        className="text-[10px] font-semibold text-slate-400 hover:text-slate-200 transition">Clear</button>
                    )}
                    <span className="text-[10px] text-indigo-300 font-semibold">{schedLocationIds.length} selected</span>
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded max-h-52 overflow-y-auto divide-y divide-slate-800/60">
                  {deptLocations.map(l => {
                    const checked = schedLocationIds.includes(l.id);
                    const contact = persons.find(p => l.piDelegateIds?.includes(p.id));
                    const scheduledInsp = inspections.find(i =>
                      i.locationId === l.id && i.status !== 'completed' && !['issued', 'closed'].includes(i.inspectionStatus || '')
                    );
                    const statusConfig = l.status !== 'Active'
                      ? { label: l.status, className: 'text-rose-300 border-rose-500/30 bg-rose-950/40' }
                      : scheduledInsp
                        ? {
                            label: STATUS_LABELS[scheduledInsp.inspectionStatus || ''] || 'Scheduled',
                            className: STATUS_COLORS[scheduledInsp.inspectionStatus || ''] || 'text-sky-300 border-sky-500/30 bg-sky-950/40'
                          }
                        : { label: 'Not scheduled', className: 'text-slate-400 border-slate-700 bg-slate-900' };

                    const dueDate = scheduledInsp
                      ? (scheduledInsp.appointmentDate || scheduledInsp.date)
                      : getNextInspectionDue(l, inspections);
                    const currentMonth = new Date().toISOString().slice(0, 7);
                    let dueLabel: string;
                    let dueClass: string;
                    if (scheduledInsp) {
                      dueLabel = `Inspection: ${formatMonthYear(dueDate)}`;
                      dueClass = 'text-sky-300';
                    } else if (!dueDate) {
                      dueLabel = 'Never inspected';
                      dueClass = 'text-rose-300';
                    } else {
                      const m = dueDate.slice(0, 7);
                      dueLabel = `Due: ${formatMonthYear(dueDate)}${m < currentMonth ? ' (overdue)' : m === currentMonth ? ' (this month)' : ''}`;
                      dueClass = m < currentMonth ? 'text-rose-300' : m === currentMonth ? 'text-orange-300' : 'text-slate-400';
                    }

                    return (
                      <label key={l.id} className="flex items-start gap-2 px-3 py-2 cursor-pointer hover:bg-slate-900/70 transition">
                        <input type="checkbox" checked={checked}
                          onChange={() => setSchedLocationIds(prev => prev.includes(l.id) ? prev.filter(id => id !== l.id) : [...prev, l.id])}
                          className="h-3.5 w-3.5 shrink-0 accent-indigo-500 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">{l.building} Rm {l.roomNumber}</span>
                            <span className="text-[10px] text-slate-500 truncate">{l.roomNature}</span>
                            <span className={`ml-auto text-[9px] font-bold uppercase rounded px-1.5 py-0.5 border whitespace-nowrap ${statusConfig.className}`}>{statusConfig.label}</span>
                          </div>
                          <div className="text-[9px] mt-0.5 flex items-center gap-2">
                            <span className="text-slate-500 truncate">Contact: {contact?.name || 'Not assigned'}</span>
                            <span className={`ml-auto font-semibold whitespace-nowrap ${dueClass}`}>{dueLabel}</span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Inspection Date</label>
                  <input type="date" value={schedDate} onChange={e => setSchedDate(e.target.value)} required
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Time (optional)</label>
                  <input type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Inspection Type</label>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setSchedType('scheduled')}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                      schedType === 'scheduled' ? 'bg-amber-600 text-white border-amber-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'}`}>
                    <Sun className="h-3.5 w-3.5" /> Scheduled
                  </button>
                  <button type="button" onClick={() => setSchedType('night')}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                      schedType === 'night' ? 'bg-purple-600 text-white border-purple-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'}`}>
                    <Moon className="h-3.5 w-3.5" /> Night
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setIsScheduling(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold py-2 rounded-lg transition">Cancel</button>
                <button type="submit" disabled={schedLocationIds.length === 0}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed">
                  Confirm Schedule{schedLocationIds.length > 1 ? ` (${schedLocationIds.length} rooms)` : ''}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== CHANGE SCHEDULE MODAL ===== */}
      {isRescheduling && (() => {
        const selected = inspections.filter(i => selectedScheduledIds.includes(i.id));
        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setIsRescheduling(false)}>
            <div className="bg-slate-900 border border-indigo-600/30 rounded-xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-slate-100">Change Schedule — {selectedDept}</h3>
                </div>
                <button onClick={() => setIsRescheduling(false)} className="text-slate-500 hover:text-slate-300"><X className="h-4 w-4" /></button>
              </div>

              <form onSubmit={handleRescheduleSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[10px] text-slate-400 uppercase font-bold">Inspections</label>
                    <span className="text-[10px] text-indigo-300 font-semibold">{selected.length} selected</span>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded max-h-40 overflow-y-auto divide-y divide-slate-800/60">
                    {selected.map(insp => {
                      const loc = locations.find(l => l.id === insp.locationId);
                      return (
                        <div key={insp.id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">{loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title}</span>
                          <span className="text-[10px] text-slate-500 font-mono whitespace-nowrap">Currently: {insp.appointmentDate || insp.date}{insp.appointmentTime ? ` at ${insp.appointmentTime}` : ''}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">New Date</label>
                    <input type="date" value={reschedDate} onChange={e => setReschedDate(e.target.value)} required
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Time (optional)</label>
                    <input type="time" value={reschedTime} onChange={e => setReschedTime(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none" />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => setIsRescheduling(false)}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold py-2 rounded-lg transition">Cancel</button>
                  <button type="submit" disabled={selected.length === 0}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed">
                    Confirm Change{selected.length > 1 ? ` (${selected.length} rooms)` : ''}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

    </div>
  );
}
