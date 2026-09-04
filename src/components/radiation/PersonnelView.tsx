// Personnel tab — hierarchical Department → PI → Team view
import React, { useState } from 'react';
import type { Person, Location } from '../../types';
import type { IrpRua } from '../../types';

interface PersonnelViewProps {
  persons: Person[];
  locations: Location[];
  ruas: IrpRua[];
}

export function PersonnelView({ persons, locations, ruas }: PersonnelViewProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [expandedPi, setExpandedPi] = useState<string | null>(null);

  const q = search.toLowerCase().trim();

  // Get unique departments
  const depts = [...new Set([
    ...locations.map(l => l.department),
    ...ruas.map(u => u.department),
    ...persons.map(p => p.department)
  ])].filter(Boolean).sort();

  const filteredDepts = deptFilter ? depts.filter(d => d === deptFilter) : depts;

  return (
    <div className="grid gap-4">
      {/* toolbar */}
      <div className="flex flex-wrap gap-2">
        <input
          className="flex-1 min-w-[200px] bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500"
          placeholder="Search person, room, department…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select
          className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
          value={deptFilter}
          onChange={e => setDeptFilter(e.target.value)}
        >
          <option value="">All Departments</option>
          {depts.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      <h3 className="text-sm font-bold text-slate-200">
        👥 Personnel &amp; Room Relationships
      </h3>

      {filteredDepts.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <div className="text-4xl mb-2">👥</div>
          No departments found.
        </div>
      ) : (
        filteredDepts.map(dept => {
          // Filter departments by search
          if (q && !dept.toLowerCase().includes(q)) {
            const personMatch = persons.some(p => p.department === dept &&
              (p.name + ' ' + (p.title || '') + ' ' + (p.role || '')).toLowerCase().includes(q));
            const roomMatch = locations.some(l => l.department === dept &&
              ((l as any).spaceID + ' ' + (l.building || '') + ' ' + (l.roomNumber || '')).toLowerCase().includes(q));
            if (!personMatch && !roomMatch) return null;
          }

          const deptPersons = persons.filter(p => p.department === dept)
            .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
          const pis = deptPersons.filter(p => p.role === 'PI');

          // Collect all team members (people who appear in any PI's group)
          const teamMemberNames = new Set<string>();
          ruas.forEach(u => {
            if (u.department !== dept) return;
            (u.groups || []).forEach(g => {
              (g.users || []).forEach(user => {
                if (user.name) teamMemberNames.add(user.name);
              });
            });
          });

          // Non-PIs who are NOT team members under any PI
          const nonPis = deptPersons.filter(p => p.role !== 'PI' && !teamMemberNames.has(p.name));

          return (
            <div key={dept} className="bg-slate-800/40 rounded-lg p-4 border border-slate-700/50">
              <h4 className="text-sm font-bold text-slate-200 mb-3">
                🏢 {dept}
                <span className="text-slate-500 font-normal ml-2">
                  ({pis.length} PIs · {nonPis.length} other personnel)
                </span>
              </h4>

              {/* PIs section */}
              {pis.length > 0 && (
                <div className="mb-4">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    👨‍🔬 Principal Investigators
                  </div>
                  <div className="grid gap-2">
                    {pis.map(pi => {
                      if (q && !(pi.name + ' ' + (pi.title || '')).toLowerCase().includes(q)) return null;

                      // Find all RUA groups where this PI is the PI
                      const piGroups: { rua: IrpRua; group: any }[] = [];
                      ruas.forEach(u => {
                        if (u.department !== dept) return;
                        (u.groups || []).forEach(g => {
                          if (g.piName === pi.name) {
                            piGroups.push({ rua: u, group: g });
                          }
                        });
                      });

                      const rooms = [...new Set(piGroups.map(pg => pg.rua.spaceID))];
                      const teamMembers: { name: string; title?: string; role?: string }[] = [];
                      piGroups.forEach(pg => {
                        (pg.group.users || []).forEach((user: any) => {
                          if (!teamMembers.some(tm => tm.name === user.name)) {
                            teamMembers.push(user);
                          }
                        });
                      });

                      const expanded = expandedPi === pi.id;

                      return (
                        <div key={pi.id} className="bg-slate-900/50 rounded-lg border border-slate-700/50">
                          <div
                            className="p-3 cursor-pointer hover:bg-slate-800/50"
                            onClick={() => setExpandedPi(expanded ? null : pi.id)}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="font-semibold text-slate-200">{pi.name}</span>
                                {pi.title && <span className="text-slate-500 ml-2">({pi.title})</span>}
                              </div>
                              <span className="text-slate-500">{expanded ? '▾' : '▸'}</span>
                            </div>
                            <div className="text-xs text-slate-400 mt-1">
                              {rooms.length > 0 ? (
                                <>Rooms: {rooms.map(r => <span key={r} className="font-mono text-slate-300">{r}</span>).reduce((prev, curr) => [prev, ', ', curr])}</>
                              ) : (
                                <span className="text-slate-500">No rooms assigned</span>
                              )}
                              <span className="mx-2">·</span>
                              {teamMembers.length} team member{teamMembers.length !== 1 ? 's' : ''}
                            </div>
                          </div>

                          {expanded && (
                            <div className="px-3 pb-3">
                              <div className="bg-slate-800/60 rounded-lg p-3 border-l-4 border-amber-500">
                                {teamMembers.length > 0 ? (
                                  <>
                                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                                      Team Members
                                    </div>
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-xs">
                                        <thead>
                                          <tr className="text-left text-slate-500 border-b border-slate-700">
                                            <th className="pb-1.5 pr-3">Name</th>
                                            <th className="pb-1.5 pr-3">Role / Title</th>
                                            <th className="pb-1.5 pr-3">Rooms</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {teamMembers.map(tm => {
                                            const tmRooms = new Set<string>();
                                            ruas.forEach(u => {
                                              if (u.department !== dept) return;
                                              (u.groups || []).forEach(g => {
                                                if (g.piName === pi.name && (g.users || []).some((u: any) => u.name === tm.name)) {
                                                  tmRooms.add(u.spaceID);
                                                }
                                              });
                                            });
                                            const person = persons.find(p => p.name === tm.name);
                                            const title = person?.title || tm.title || '';
                                            const role = person?.role || tm.role || '—';
                                            const displayRole = title ? `${title} (${role})` : role;

                                            return (
                                              <tr key={tm.name} className="border-b border-slate-800/30">
                                                <td className="py-2 pr-3 font-semibold text-slate-200">{tm.name}</td>
                                                <td className="py-2 pr-3 text-slate-300">{displayRole}</td>
                                                <td className="py-2 pr-3">
                                                  {[...tmRooms].map(r => (
                                                    <span key={r} className="font-mono text-slate-300">{r}</span>
                                                  )).reduce((prev, curr, i) => i === 0 ? <>{prev}{curr}</> : <>{prev}, {curr}</>, <></>)}
                                                  {tmRooms.size === 0 && <span className="text-slate-500">—</span>}
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </>
                                ) : (
                                  <div className="text-slate-500 text-xs">No team members assigned</div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Non-PI people */}
              {nonPis.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    👤 Other Personnel
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-500 border-b border-slate-700">
                          <th className="pb-1.5 pr-3">Name</th>
                          <th className="pb-1.5 pr-3">Role</th>
                          <th className="pb-1.5 pr-3">Reports to</th>
                          <th className="pb-1.5 pr-3">Rooms</th>
                        </tr>
                      </thead>
                      <tbody>
                        {nonPis.map(p => {
                          if (q && !(p.name + ' ' + (p.title || '') + ' ' + (p.role || '')).toLowerCase().includes(q)) return null;

                          const reportsTo = new Set<string>();
                          const rooms = new Set<string>();
                          ruas.forEach(u => {
                            if (u.department !== dept) return;
                            (u.groups || []).forEach(g => {
                              if ((g.users || []).some((user: any) => user.name === p.name)) {
                                reportsTo.add(g.piName);
                                rooms.add(u.spaceID);
                              }
                            });
                          });

                          return (
                            <tr key={p.id} className="border-b border-slate-800/30">
                              <td className="py-2 pr-3">
                                <span className="font-semibold text-slate-200">{p.name}</span>
                                {p.title && <div className="text-slate-500">{p.title}</div>}
                              </td>
                              <td className="py-2 pr-3 text-slate-300">{p.role || '—'}</td>
                              <td className="py-2 pr-3 text-slate-300">
                                {reportsTo.size > 0 ? [...reportsTo].join(', ') : '—'}
                              </td>
                              <td className="py-2 pr-3">
                                {[...rooms].map(r => (
                                  <span key={r} className="font-mono text-slate-300">{r}</span>
                                )).reduce((prev, curr, i) => i === 0 ? <>{prev}{curr}</> : <>{prev}, {curr}</>, <></>)}
                                {rooms.size === 0 && <span className="text-slate-500">—</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
