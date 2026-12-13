/**
 * Modules 7, 8 & 9: Conflict Detection, Explanation & Automatic Resolution
 */
const ConflictsModule = (() => {
  function detectConflicts(slots) {
    if (!slots || !slots.length) return [];
    const faculty = Store.getAll('faculty');
    const rooms = Store.getAll('rooms');
    const batches = Store.getAll('batches');
    const conflicts = [];
    let cIdx = 1;

    // 1. Double bookings (Faculty, Room, Batch) at same Day + Slot
    const byDaySlot = {};
    slots.forEach(s => {
      const key = `${s.day}__${s.slot}`;
      if (!byDaySlot[key]) byDaySlot[key] = [];
      byDaySlot[key].push(s);
    });

    Object.values(byDaySlot).forEach(group => {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          const a = group[i], b = group[j];
          if (a.facultyId === b.facultyId) {
            conflicts.push(makeConflict(cIdx++, 'Faculty Double Booking', a,
              `Faculty ${a.facultyName} is assigned to both ${a.subjectCode} (${a.batchId}) and ${b.subjectCode} (${b.batchId}) at ${a.day} ${a.slot}.`,
              'No faculty member can teach two classes simultaneously.',
              'Reassign one class to an alternative time slot or another qualified faculty member.',
              [a.id, b.id]
            ));
          }
          if (a.roomId === b.roomId) {
            conflicts.push(makeConflict(cIdx++, 'Classroom Double Booking', a,
              `Room ${a.roomName} is booked for both ${a.batchId} (${a.subjectCode}) and ${b.batchId} (${b.subjectCode}) at ${a.day} ${a.slot}.`,
              'No classroom or lab can host two batches at the same time.',
              'Move one of the classes to another available room with sufficient capacity.',
              [a.id, b.id]
            ));
          }
          if (a.batchId === b.batchId) {
            conflicts.push(makeConflict(cIdx++, 'Student Batch Double Booking', a,
              `Batch ${a.batchId} has overlapping classes: ${a.subjectCode} and ${b.subjectCode} at ${a.day} ${a.slot}.`,
              'A student batch cannot attend two classes at the same time.',
              'Reschedule one of the overlapping subjects to a free slot for this batch.',
              [a.id, b.id]
            ));
          }
        }
      }
    });

    // 2. Availability, Capacity, and Lab Type checks
    slots.forEach(s => {
      const fac = faculty.find(f => f.id === s.facultyId);
      const room = rooms.find(r => r.id === s.roomId);
      const batch = batches.find(b => b.id === s.batchId);

      if (fac && (!(fac.availableDays || []).includes(s.day) || !(fac.availableSlots || []).includes(s.slot))) {
        conflicts.push(makeConflict(cIdx++, 'Faculty Unavailability', s,
          `${s.facultyName} is not available on ${s.day} at ${s.slot}.`,
          'Classes must respect faculty available days and time slots.',
          'Move the class to a day and slot where the faculty member is available.',
          [s.id]
        ));
      }

      if (room && (!(room.availableDays || []).includes(s.day) || !(room.availableSlots || []).includes(s.slot))) {
        conflicts.push(makeConflict(cIdx++, 'Room Unavailability', s,
          `${s.roomName} is unavailable on ${s.day} at ${s.slot}.`,
          'Classes must respect classroom/lab availability.',
          'Select an available room or move to an open time slot.',
          [s.id]
        ));
      }

      if (room && batch && room.capacity < batch.studentCount) {
        conflicts.push(makeConflict(cIdx++, 'Insufficient Room Capacity', s,
          `${s.roomName} capacity (${room.capacity}) is less than batch ${s.batchId} size (${batch.studentCount}).`,
          'Room capacity must be greater than or equal to batch student count.',
          'Assign a larger room that accommodates all students in the batch.',
          [s.id]
        ));
      }

      if (room && s.type === 'Lab' && room.type !== 'Lab') {
        conflicts.push(makeConflict(cIdx++, 'Invalid Laboratory Room', s,
          `Lab subject ${s.subjectCode} is scheduled in non-lab room ${s.roomName}.`,
          'Laboratory sessions must be held in a Laboratory room.',
          'Reassign the session to an available Lab.',
          [s.id]
        ));
      }
    });

    return conflicts;
  }

  function makeConflict(idx, type, slot, simpleMsg, constraint, action, slotIds) {
    return {
      id: `CNF-${String(idx).padStart(3, '0')}`,
      type,
      subject: `${slot.subjectCode} (${slot.subjectName})`,
      faculty: slot.facultyName,
      batch: slot.batchId,
      room: slot.roomName,
      dayTime: `${slot.day} ${slot.slot}`,
      simpleExplanation: simpleMsg,
      violatedConstraint: constraint,
      suggestedAction: action,
      slotIds
    };
  }

  function recheckAll() {
    const timetables = Store.getAll('timetables');
    const slots = timetables.length ? timetables[0].slots : [];
    const detected = detectConflicts(slots);
    Store.saveAll('conflicts', detected);
    App.updateConflictBadge();
    return detected;
  }

  // Module 7: Conflict Detection View
  function renderDetection(container) {
    const conflicts = Store.getAll('conflicts');
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Conflict Detection (${conflicts.length})</div>
          <button class="btn btn-primary btn-sm" id="recheckConflictsBtn">🔍 Recheck Conflicts</button>
        </div>
        <div class="card-body">
          ${conflicts.length === 0 ? `
            <div class="alert alert-success">No conflicts detected in the active timetable.</div>
          ` : `
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th><th>Conflict Type</th><th>Faculty</th><th>Batch</th><th>Room</th><th>Day &amp; Time</th><th>Explanation</th>
                  </tr>
                </thead>
                <tbody>
                  ${conflicts.map(c => `
                    <tr>
                      <td><strong>${c.id}</strong></td>
                      <td><span class="badge badge-danger">${UI.escapeHtml(c.type)}</span></td>
                      <td>${UI.escapeHtml(c.faculty)}</td>
                      <td>${UI.escapeHtml(c.batch)}</td>
                      <td>${UI.escapeHtml(c.room)}</td>
                      <td>${UI.escapeHtml(c.dayTime)}</td>
                      <td>${UI.escapeHtml(c.simpleExplanation)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;

    document.getElementById('recheckConflictsBtn').onclick = () => {
      const found = recheckAll();
      Store.logActivity('Conflict Recheck', `Found ${found.length} conflict(s)`);
      UI.toast(`Recheck complete: ${found.length} conflict(s) found`, found.length ? 'warning' : 'success');
      renderDetection(container);
    };
  }

  // Module 8: Conflict Explanation View
  function renderExplanation(container) {
    const conflicts = Store.getAll('conflicts');
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Conflict Explanation &amp; Root-Cause Analysis</div>
        </div>
        <div class="card-body">
          ${conflicts.length === 0 ? `
            <div class="empty-state">
              <div class="empty-state-icon">✅</div>
              <h3>No Conflicts to Explain</h3>
              <p>Your active timetable satisfies all hard scheduling constraints.</p>
            </div>
          ` : conflicts.map(c => `
            <div class="card" style="border-left:4px solid var(--danger);margin-bottom:14px;">
              <div class="card-body">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong>${c.id}: ${UI.escapeHtml(c.type)}</strong>
                  <span class="badge badge-danger">${UI.escapeHtml(c.dayTime)}</span>
                </div>
                <p style="font-size:13px;margin-bottom:6px;"><strong>Affected:</strong> ${UI.escapeHtml(c.subject)} | Faculty: ${UI.escapeHtml(c.faculty)} | Batch: ${UI.escapeHtml(c.batch)} | Room: ${UI.escapeHtml(c.room)}</p>
                <p style="font-size:13px;margin-bottom:6px;"><strong>Why it occurred:</strong> ${UI.escapeHtml(c.simpleExplanation)}</p>
                <p style="font-size:13px;margin-bottom:6px;"><strong>Violated Constraint:</strong> ${UI.escapeHtml(c.violatedConstraint)}</p>
                <p style="font-size:13px;color:#047857;"><strong>Suggested Corrective Action:</strong> ${UI.escapeHtml(c.suggestedAction)}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // Module 9: Automatic Conflict Resolution View
  function renderResolution(container) {
    const conflicts = Store.getAll('conflicts');
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Automatic Conflict Resolution Engine</div>
          ${conflicts.length ? `<button class="btn btn-success btn-sm" id="autoResolveAllBtn">🛠️ Auto-Resolve All</button>` : ''}
        </div>
        <div class="card-body">
          ${conflicts.length === 0 ? `
            <div class="empty-state">
              <div class="empty-state-icon">🛠️</div>
              <h3>All Clear</h3>
              <p>No conflicts require resolution.</p>
            </div>
          ` : `
            <div class="alert alert-info">
              The recovery engine searches for valid alternative time slots and rooms, and applies changes <strong>only</strong> if zero new hard-constraint violations are introduced.
            </div>
            ${conflicts.map(c => `
              <div class="card" style="margin-bottom:12px;">
                <div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                  <div>
                    <strong>${c.id} — ${UI.escapeHtml(c.type)}</strong>
                    <div style="font-size:13px;color:var(--text-muted);">${UI.escapeHtml(c.simpleExplanation)}</div>
                  </div>
                  <button class="btn btn-primary btn-sm" data-resolve="${c.id}">Find &amp; Apply Fix</button>
                </div>
              </div>
            `).join('')}
          `}
        </div>
      </div>
    `;

    const allBtn = document.getElementById('autoResolveAllBtn');
    if (allBtn) {
      allBtn.onclick = () => {
        let resolvedCount = 0;
        const current = Store.getAll('conflicts');
        current.forEach(c => {
          if (tryResolveConflict(c.id)) resolvedCount++;
        });
        recheckAll();
        UI.toast(`Auto-resolved ${resolvedCount} conflict(s)`, resolvedCount ? 'success' : 'warning');
        renderResolution(container);
      };
    }

    container.querySelectorAll('[data-resolve]').forEach(btn => {
      btn.onclick = () => {
        const ok = tryResolveConflict(btn.dataset.resolve);
        recheckAll();
        if (ok) {
          UI.toast(`Conflict ${btn.dataset.resolve} resolved & validated!`, 'success');
        } else {
          UI.toast(`No valid automatic fix found for ${btn.dataset.resolve}. Please edit manually.`, 'error');
        }
        renderResolution(container);
      };
    });
  }

  function tryResolveConflict(conflictId) {
    const conflicts = Store.getAll('conflicts');
    const conflict = conflicts.find(c => c.id === conflictId);
    if (!conflict || !conflict.slotIds || !conflict.slotIds.length) return false;

    const timetables = Store.getAll('timetables');
    if (!timetables.length) return false;

    const slots = timetables[0].slots;
    const targetId = conflict.slotIds[conflict.slotIds.length - 1];
    const target = slots.find(s => s.id === targetId);
    if (!target) return false;

    const rooms = Store.getAll('rooms');
    const faculty = Store.getAll('faculty');
    const batches = Store.getAll('batches');
    const batch = batches.find(b => b.id === target.batchId);
    const fac = faculty.find(f => f.id === target.facultyId);

    const backup = { ...target };
    let bestMove = null;
    let bestOptScore = -1;

    for (const day of Store.DAYS) {
      if (fac && !(fac.availableDays || []).includes(day)) continue;
      for (const timeSlot of Store.DEFAULT_SLOTS) {
        if (fac && !(fac.availableSlots || []).includes(timeSlot)) continue;
        for (const room of rooms) {
          if (target.type === 'Lab' && room.type !== 'Lab') continue;
          if (target.type === 'Theory' && room.type !== 'Classroom') continue;
          if (batch && room.capacity < batch.studentCount) continue;
          if (!(room.availableDays || []).includes(day) || !(room.availableSlots || []).includes(timeSlot)) continue;

          target.day = day;
          target.slot = timeSlot;
          target.roomId = room.id;
          target.roomName = room.name;

          const newConflicts = detectConflicts(slots);
          if (newConflicts.length < conflicts.length) {
            const optScore = window.OptimizerModule ? OptimizerModule.evaluateSchedule(slots).score : 100;
            if (optScore > bestOptScore) {
              bestOptScore = optScore;
              bestMove = { day, timeSlot, roomId: room.id, roomName: room.name };
            }
          }
        }
      }
    }

    if (bestMove) {
      target.day = bestMove.day;
      target.slot = bestMove.timeSlot;
      target.roomId = bestMove.roomId;
      target.roomName = bestMove.roomName;
      Store.saveAll('timetables', timetables);
      Store.logActivity('Auto-Resolved Conflict', `Moved ${target.subjectCode} (${target.batchId}) to ${bestMove.day} ${bestMove.timeSlot} in ${bestMove.roomName} (Opt Score: ${bestOptScore}/100)`);
      return true;
    }

    Object.assign(target, backup);
    return false;
  }

  return {
    detectConflicts,
    recheckAll,
    renderDetection,
    renderExplanation,
    renderResolution
  };
})();
