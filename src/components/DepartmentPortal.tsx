import React, { useState } from 'react';
import {
  ShieldCheck, LogOut, ArrowLeft, Building2, Calendar, Clock,
  ClipboardList, Camera, Check, X, AlertTriangle, Upload
} from 'lucide-react';
import { Finding, Inspection, Location, Person, User } from '../types';

interface DepartmentPortalProps {
  currentUser: User;
  inspections: Inspection[];
  locations: Location[];
  persons: Person[];
  onSubmitRectification: (inspectionId: string, findings: Finding[]) => void;
  onExit: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  issued: 'Awaiting Rectification',
  pending_rectification: 'Rectification Requested',
  rectification_review: 'Submitted for Review',
  closed: 'Closed'
};

const STATUS_COLORS: Record<string, string> = {
  issued: 'bg-sky-950/60 text-sky-300 border-sky-500/30',
  pending_rectification: 'bg-amber-950/60 text-orange-300 border-amber-500/30',
  rectification_review: 'bg-indigo-950/60 text-indigo-300 border-indigo-500/30',
  closed: 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
};

interface DraftEntry {
  note: string;
  photo?: string;
}

export default function DepartmentPortal({
  currentUser,
  inspections,
  locations,
  persons,
  onSubmitRectification,
  onExit
}: DepartmentPortalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, DraftEntry>>({});
  const [photoError, setPhotoError] = useState<string | null>(null);

  const person = persons.find(p => p.email === currentUser.email) || persons.find(p => p.name === currentUser.name);
  const department = person?.department;

  const myInspections = inspections.filter(i => {
    const loc = locations.find(l => l.id === i.locationId);
    const dept = i.department || loc?.department;
    if (dept !== department) return false;
    return ['issued', 'pending_rectification', 'rectification_review', 'closed'].includes(i.inspectionStatus || '');
  }).sort((a, b) => (b.reportIssuedDate || b.date || '').localeCompare(a.reportIssuedDate || a.date || ''));

  const selected = myInspections.find(i => i.id === selectedId);
  const selectedLocation = selected ? locations.find(l => l.id === selected.locationId) : undefined;
  const isEditable = selected?.inspectionStatus === 'issued' || selected?.inspectionStatus === 'pending_rectification';

  const openInspection = (insp: Inspection) => {
    const nextDraft: Record<string, DraftEntry> = {};
    insp.findings.forEach(f => {
      nextDraft[f.id] = { note: f.rectificationRecord || '', photo: f.rectificationPhotoUrl };
    });
    setDraft(nextDraft);
    setPhotoError(null);
    setSelectedId(insp.id);
  };

  const handlePhotoUpload = (findingId: string, file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose an image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setPhotoError('Photo must be 4 MB or smaller.');
      return;
    }
    setPhotoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setDraft(prev => ({
        ...prev,
        [findingId]: { ...(prev[findingId] || { note: '' }), photo: reader.result as string }
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (insp: Inspection) => {
    const updated: Finding[] = insp.findings.map(f => ({
      ...f,
      rectificationRecord: draft[f.id]?.note?.trim() || f.rectificationRecord || '',
      rectificationPhotoUrl: draft[f.id]?.photo || f.rectificationPhotoUrl,
      rectificationBy: currentUser.name,
      rectificationAt: new Date().toISOString()
    }));
    onSubmitRectification(insp.id, updated);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased">
      <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-emerald-600 flex items-center justify-center">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold tracking-tight">HSEO Department Portal</h1>
            <p className="text-[10px] text-slate-500">{department || 'Department'} — rectification workspace</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right hidden sm:block">
            <span className="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">{currentUser.role === 'PI' ? 'PI' : 'Department Contact'}</span>
            <span className="text-xs font-bold text-indigo-400 block mt-0.5">{currentUser.name}</span>
          </div>
          <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${currentUser.avatarColor}`}>
            {currentUser.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
          </div>
          <button onClick={onExit} title="Exit to landing page"
            className="p-2 bg-slate-800/60 hover:bg-rose-950/40 border border-slate-700/60 hover:border-rose-900/40 text-slate-400 hover:text-rose-300 rounded-lg transition">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
        {selected ? (
          <>
            <div className="flex items-center gap-3">
              <button onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-base font-bold text-slate-100">{selectedLocation ? `${selectedLocation.building} Rm ${selectedLocation.roomNumber}` : selected.title}</h2>
                <p className="text-xs text-slate-400">Inspection report issued for rectification</p>
              </div>
              <span className={`ml-auto inline-flex px-2.5 py-1 rounded text-[9px] font-bold uppercase border ${STATUS_COLORS[selected.inspectionStatus || ''] || ''}`}>
                {STATUS_LABELS[selected.inspectionStatus || ''] || selected.inspectionStatus}
              </span>
            </div>

            {/* Only the permitted context fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Inspection Date / Time</span>
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                  {selected.appointmentDate || selected.date}
                </span>
                <span className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-1">
                  <Clock className="h-3 w-3" />{selected.appointmentTime || 'Time not specified'}
                </span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Department</span>
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-indigo-400" />{department || '—'}
                </span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Location</span>
                <span className="text-xs font-semibold text-slate-200">{selectedLocation ? `${selectedLocation.building} Rm ${selectedLocation.roomNumber}` : '—'}</span>
                {selectedLocation && <span className="text-[10px] text-slate-500 block">{selectedLocation.spaceID}</span>}
              </div>
            </div>

            {selected.rectificationReviewNote && (selected.inspectionStatus === 'pending_rectification') && (
              <div className="bg-amber-950/30 border border-amber-800/40 rounded-xl p-4 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-orange-300 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[10px] uppercase font-bold text-orange-300 block">HSEO requested more work</span>
                  <p className="text-xs text-orange-100 mt-1">{selected.rectificationReviewNote}</p>
                  {selected.rectificationReviewedBy && (
                    <p className="text-[10px] text-orange-300/70 mt-1">— {selected.rectificationReviewedBy}</p>
                  )}
                </div>
              </div>
            )}

            {selected.inspectionStatus === 'rectification_review' && (
              <div className="bg-indigo-950/30 border border-indigo-800/40 rounded-xl p-4 flex items-center gap-2">
                <Check className="h-4 w-4 text-indigo-300" />
                <span className="text-xs text-indigo-100">
                  Submitted to HSEO{selected.rectificationSubmittedBy ? ` by ${selected.rectificationSubmittedBy}` : ''} — awaiting review.
                </span>
              </div>
            )}

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-indigo-400" />
                <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">Findings ({selected.findings.length})</span>
              </div>

              {selected.findings.length === 0 && (
                <p className="text-xs text-slate-500 py-4 text-center">No findings were recorded for this inspection.</p>
              )}

              {selected.findings.map(f => {
                const entry = draft[f.id] || { note: f.rectificationRecord || '', photo: f.rectificationPhotoUrl };
                return (
                  <div key={f.id} className="p-3 rounded-lg border border-slate-800 bg-slate-800/30 space-y-2">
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
                      </div>
                      {f.status === 'resolved' && <Check className="h-4 w-4 text-emerald-300 shrink-0" />}
                    </div>

                    <div>
                      <label className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Rectification Done</label>
                      {isEditable ? (
                        <textarea
                          value={entry.note}
                          onChange={e => setDraft(prev => ({
                            ...prev,
                            [f.id]: { ...(prev[f.id] || { photo: entry.photo }), note: e.target.value }
                          }))}
                          rows={2}
                          placeholder="Describe the rectification work carried out..."
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none resize-none"
                        />
                      ) : (
                        <p className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 min-h-[2.25rem]">
                          {f.rectificationRecord || '—'}
                        </p>
                      )}
                    </div>

                    <div>
                      <span className="block text-[9px] text-slate-500 uppercase font-bold mb-1">Photo Evidence</span>
                      {(entry.photo || f.rectificationPhotoUrl) ? (
                        <div className="relative inline-block">
                          <img src={entry.photo || f.rectificationPhotoUrl} alt="Rectification evidence" className="rounded-lg border border-slate-700 max-h-36" />
                          {isEditable && (
                            <button
                              onClick={() => setDraft(prev => ({
                                ...prev,
                                [f.id]: { ...(prev[f.id] || { note: entry.note }), photo: undefined }
                              }))}
                              className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                              title="Remove photo">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-600">No photo uploaded.</span>
                      )}
                      {isEditable && (
                        <label className="mt-2 inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer transition">
                          <Camera className="h-3.5 w-3.5 text-indigo-400" /> Upload photo
                          <input type="file" accept="image/*" className="hidden"
                            onChange={e => { handlePhotoUpload(f.id, e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}

              {photoError && <p className="text-[10px] text-rose-400">{photoError}</p>}

              {isEditable && (
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  {selected.findings.some(f => !(draft[f.id]?.note || '').trim()) && selected.findings.length > 0 && (
                    <span className="text-[10px] text-orange-300">Enter the rectification carried out for each finding before submitting.</span>
                  )}
                  <button onClick={() => handleSubmit(selected)}
                    disabled={selected.findings.some(f => !(draft[f.id]?.note || '').trim())}
                    className="ml-auto flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold px-4 py-2 rounded-lg transition">
                    <Upload className="h-3.5 w-3.5" /> Submit Rectification to HSEO
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="text-base font-bold text-slate-100">My Inspection Rectifications</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {department ? `Issued reports for ${department}.` : 'No department is linked to your account.'}
              </p>
            </div>

            {myInspections.length === 0 ? (
              <div className="text-center py-20 text-slate-500 bg-slate-900 border border-slate-800 rounded-xl">
                <ClipboardList className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <p className="text-sm">No issued inspection reports awaiting rectification.</p>
              </div>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800/60">
                {myInspections.map(insp => {
                  const loc = locations.find(l => l.id === insp.locationId);
                  return (
                    <button key={insp.id} onClick={() => openInspection(insp)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/30 transition text-left">
                      <div>
                        <span className="text-xs font-semibold text-slate-200 block">{loc ? `${loc.building} Rm ${loc.roomNumber}` : insp.title}</span>
                        <span className="text-[10px] text-slate-500 block">
                          {insp.appointmentDate || insp.date}{insp.appointmentTime ? ` at ${insp.appointmentTime}` : ''} · {insp.findings.length} finding{insp.findings.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <span className={`inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 ${STATUS_COLORS[insp.inspectionStatus || ''] || 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                        {STATUS_LABELS[insp.inspectionStatus || ''] || insp.inspectionStatus}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
