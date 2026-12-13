/**
 * Module 6: Interactive Multi-View Timetable
 * Views: Department-wise, Batch-wise, Faculty-wise, Room-wise
 */
const TimetableModule = (() => {
  let viewMode = 'batch';
  let filterVal = '';
  let searchQuery = '';
  let dayFilterMode = 'all'; // 'all' | 'selected'

  function render(container) {
    const timetables = Store.getAll('timetables');
    if (!timetables.length) {
      container.innerHTML = `
        <div class="card">
          <div class="card-body empty-state">
            <div class="empty-state-icon">📅</div>
            <h3>No Timetable Generated Yet</h3>
            <p style="margin:8px 0 16px;">Run the Automated CSP Timetable Engine to generate a conflict-free schedule.</p>
            <button class="btn btn-primary" onclick="App.navigate('generate')">⚡ Generate Timetable</button>
          </div>
        </div>
      `;
      return;
    }

    const activeTT = timetables[0];
    const slots = activeTT.slots || [];
    const conflicts = Store.getAll('conflicts');
    const conflictSlotIds = new Set(conflicts.flatMap(c => c.slotIds || []));

    const options = getFilterOptions(viewMode, slots);
    if (!filterVal || !options.includes(filterVal)) {
      filterVal = options[0] || '';
    }

    const filteredSlots = slots.filter(s => {
      const matchView =
        (viewMode === 'department' && s.department === filterVal) ||
        (viewMode === 'batch' && s.batchId === filterVal) ||
        (viewMode === 'faculty' && s.facultyId === filterVal) ||
        (viewMode === 'room' && s.roomId === filterVal);

      const matchSearch = !searchQuery ||
        `${s.subjectCode} ${s.subjectName} ${s.facultyName} ${s.roomName} ${s.batchId}`.toLowerCase().includes(searchQuery.toLowerCase());

      return matchView && matchSearch;
    });

    const selectedDay = Store.getSelectedDay ? Store.getSelectedDay() : Store.DAYS[0];
    const visibleDays = dayFilterMode === 'selected' ? [selectedDay] : Store.DAYS;
    const optReport = window.OptimizerModule
      ? OptimizerModule.evaluateSchedule(slots)
      : { score: 100, studentGapCount: 0, facultyFatigueCount: 0, warnedSlotIds: new Set(), warnedGapKeys: new Set() };

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="card-title">Interactive Timetable (${activeTT.id})</div>
            <button type="button" class="badge ${optReport.score >= 85 ? 'badge-success' : 'badge-warning'}" id="ttOptScoreBtn" style="border:none;cursor:pointer;" title="Click to view Student Idle Gaps &amp; Faculty Fatigue breakdown">
              Optimization Score: ${optReport.score}/100
            </button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button class="btn btn-sm ${viewMode === 'department' ? 'btn-primary' : 'btn-outline'}" data-vmode="department">Department-wise</button>
            <button class="btn btn-sm ${viewMode === 'batch' ? 'btn-primary' : 'btn-outline'}" data-vmode="batch">Batch-wise</button>
            <button class="btn btn-sm ${viewMode === 'faculty' ? 'btn-primary' : 'btn-outline'}" data-vmode="faculty">Faculty-wise</button>
            <button class="btn btn-sm ${viewMode === 'room' ? 'btn-primary' : 'btn-outline'}" data-vmode="room">Room-wise</button>
            <div class="export-btn-group">
              <button type="button" class="btn btn-outline btn-sm" id="ttExportPdfBtn"><span class="material-symbols-outlined" style="font-size:16px;">picture_as_pdf</span> Export PDF</button>
              <button type="button" class="btn btn-outline btn-sm" id="ttExportIcsBtn"><span class="material-symbols-outlined" style="font-size:16px;">event</span> Export .ICS</button>
            </div>
          </div>
        </div>
        <div class="card-body">
          <div class="toolbar">
            <div class="toolbar-left">
              <select class="form-control" id="ttFilterSelect">
                ${options.map(o => `<option value="${UI.escapeHtml(o)}" ${filterVal === o ? 'selected' : ''}>${UI.escapeHtml(o)}</option>`).join('')}
              </select>
              <select class="form-control" id="ttDaySelect">
                <option value="all" ${dayFilterMode === 'all' ? 'selected' : ''}>All Days (Highlight ${UI.escapeHtml(selectedDay)})</option>
                ${Store.DAYS.map(d => `<option value="${d}" ${dayFilterMode === 'selected' && d === selectedDay ? 'selected' : ''}>${d} Only</option>`).join('')}
              </select>
              <input type="text" class="form-control" id="ttSearchInput" placeholder="Search subject, faculty, room..." value="${UI.escapeHtml(searchQuery)}" />
            </div>
            <div>
              <span class="badge badge-info">Click any class to view or edit</span>
            </div>
          </div>

          <div class="tt-grid-wrap">
            <table class="tt-grid">
              <thead>
                <tr>
                  <th class="tt-time-col">Time Slot</th>
                  ${visibleDays.map(d => `<th class="${d === selectedDay ? 'tt-active-day' : ''}">${d}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${(Store.DISPLAY_SLOTS || Store.DEFAULT_SLOTS).map(timeSlot => {
                  if (timeSlot === (Store.LUNCH_SLOT || '12:00-13:00')) {
                    return `
                      <tr class="tt-lunch-row">
                        <td class="tt-time-col">${timeSlot}</td>
                        <td colspan="${visibleDays.length}" class="tt-lunch-banner">
                          🍽️ LUNCH BREAK (12:00 PM – 1:00 PM)
                        </td>
                      </tr>
                    `;
                  }
                  return `
                  <tr>
                    <td class="tt-time-col">${timeSlot}</td>
                    ${visibleDays.map(day => {
                      const cellSlots = filteredSlots.filter(s => s.day === day && s.slot === timeSlot);
                      const isBatchGapWarn = viewMode === 'batch' && optReport.warnedGapKeys.has(`${filterVal}__${day}__${timeSlot}`);
                      return `<td class="${day === selectedDay ? 'tt-active-day' : ''}">
                        ${cellSlots.length ? cellSlots.map(cs => {
                          const hasSoftWarn = optReport.warnedSlotIds.has(cs.id);
                          return `
                          <div class="tt-slot-card ${cs.type === 'Lab' ? 'lab' : ''} ${conflictSlotIds.has(cs.id) ? 'conflict' : ''} ${hasSoftWarn ? 'soft-warn' : ''}" data-slot-id="${UI.escapeHtml(cs.id)}">
                            ${hasSoftWarn ? '<span class="soft-warn-tag" title="Faculty consecutive / back-to-back fatigue warning">⚠ Fatigue</span>' : ''}
                            <div class="tt-slot-title">${UI.escapeHtml(cs.subjectCode)} — ${UI.escapeHtml(cs.subjectName)}</div>
                            <div class="tt-slot-meta">${UI.escapeHtml(cs.facultyName)}</div>
                            <div class="tt-slot-meta">${UI.escapeHtml(cs.roomName)} • ${UI.escapeHtml(cs.batchId)}</div>
                          </div>
                        `;
                        }).join('') : `<div class="tt-free-slot ${isBatchGapWarn ? 'soft-gap-warn' : ''}" title="${isBatchGapWarn ? 'Student Idle Gap: sandwiched between two scheduled classes' : ''}">${isBatchGapWarn ? '⚠ Student Idle Gap' : 'Free / Self-Study Slot'}</div>`}
                      </td>`;
                    }).join('')}
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-vmode]').forEach(btn => {
      btn.onclick = () => {
        viewMode = btn.dataset.vmode;
        filterVal = '';
        render(container);
      };
    });

    document.getElementById('ttFilterSelect').onchange = e => {
      filterVal = e.target.value;
      render(container);
    };

    document.getElementById('ttDaySelect').onchange = e => {
      if (e.target.value === 'all') {
        dayFilterMode = 'all';
      } else {
        dayFilterMode = 'selected';
        if (Store.setSelectedDay) Store.setSelectedDay(e.target.value);
      }
      render(container);
    };

    document.getElementById('ttSearchInput').oninput = e => {
      searchQuery = e.target.value;
      render(container);
    };

    const adminScope = `${viewMode.toUpperCase()}: ${filterVal || 'ALL'}${dayFilterMode === 'selected' ? ` (${selectedDay})` : ''}`;
    const exportTargetSlots = dayFilterMode === 'selected'
      ? filteredSlots.filter(s => s.day === selectedDay)
      : filteredSlots;

    document.getElementById('ttExportPdfBtn').onclick = () => {
      ExportModule.exportTimetablePDF(exportTargetSlots, {
        role: 'admin',
        scope: adminScope
      });
    };
    document.getElementById('ttExportIcsBtn').onclick = () => {
      ExportModule.exportTimetableICS(exportTargetSlots, {
        role: 'admin',
        scope: filterVal || 'Master'
      });
    };

    const ttOptScoreBtn = document.getElementById('ttOptScoreBtn');
    if (ttOptScoreBtn) {
      ttOptScoreBtn.onclick = () => {
        if (window.OptimizerModule) OptimizerModule.openBreakdownModal(slots);
      };
    }

    container.querySelectorAll('[data-slot-id]').forEach(card => {
      card.onclick = () => openSlotModal(container, activeTT, card.dataset.slotId);
    });
  }

  function getFilterOptions(mode, slots) {
    const set = new Set();
    slots.forEach(s => {
      if (mode === 'department') set.add(s.department);
      if (mode === 'batch') set.add(s.batchId);
      if (mode === 'faculty') set.add(s.facultyId);
      if (mode === 'room') set.add(s.roomId);
    });
    return Array.from(set);
  }

  function openSlotModal(container, activeTT, slotId) {
    const slot = activeTT.slots.find(s => s.id === slotId);
    if (!slot) return;
    const rooms = Store.getAll('rooms');
    const faculty = Store.getAll('faculty');

    UI.openModal(
      `Class Details: ${slot.subjectCode}`,
      `
        <form id="editSlotForm">
          <div class="form-group">
            <label class="form-label">Subject</label>
            <input class="form-control" value="${UI.escapeHtml(slot.subjectName)} (${UI.escapeHtml(slot.type)})" readonly />
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">Day</label>
              <select class="form-control" id="editDay">
                ${Store.DAYS.map(d => `<option value="${d}" ${slot.day === d ? 'selected' : ''}>${d}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Time Slot</label>
              <select class="form-control" id="editTime">
                ${(Store.DISPLAY_SLOTS || Store.DEFAULT_SLOTS).map(t => `<option value="${t}" ${slot.slot === t ? 'selected' : ''}>${t === (Store.LUNCH_SLOT || '12:00-13:00') ? `${t} (LUNCH BREAK)` : t}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Room</label>
              <select class="form-control" id="editRoom">
                ${rooms.map(r => `<option value="${r.id}" ${slot.roomId === r.id ? 'selected' : ''}>${UI.escapeHtml(r.name)} (${r.type}, Cap ${r.capacity})</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Faculty</label>
              <select class="form-control" id="editFaculty">
                ${faculty.map(f => `<option value="${f.id}" ${slot.facultyId === f.id ? 'selected' : ''}>${UI.escapeHtml(f.name)}</option>`).join('')}
              </select>
            </div>
          </div>
        </form>
      `,
      `<button class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
       <button class="btn btn-primary" id="saveSlotEditBtn">Save &amp; Revalidate</button>`
    );

    document.getElementById('saveSlotEditBtn').onclick = () => {
      const newDay = document.getElementById('editDay').value;
      const newTime = document.getElementById('editTime').value;
      if (newTime === (Store.LUNCH_SLOT || '12:00-13:00')) {
        UI.toast('Lunch Break (12:00 PM - 1:00 PM) is reserved and cannot be scheduled.', 'error');
        return;
      }
      const newRoomId = document.getElementById('editRoom').value;
      const newFacId = document.getElementById('editFaculty').value;

      const roomObj = rooms.find(r => r.id === newRoomId);
      const facObj = faculty.find(f => f.id === newFacId);

      slot.day = newDay;
      slot.slot = newTime;
      slot.roomId = newRoomId;
      slot.roomName = roomObj ? roomObj.name : newRoomId;
      slot.facultyId = newFacId;
      slot.facultyName = facObj ? facObj.name : newFacId;

      const timetables = Store.getAll('timetables');
      timetables[0] = activeTT;
      Store.saveAll('timetables', timetables);

      const conflicts = ConflictsModule.detectConflicts(activeTT.slots);
      Store.saveAll('conflicts', conflicts);
      Store.logActivity('Manual Timetable Edit', `Updated ${slot.subjectCode} for ${slot.batchId} (${conflicts.length} conflicts)`);

      UI.closeModal();
      if (conflicts.length) {
        UI.toast(`Saved, but ${conflicts.length} conflict(s) detected!`, 'warning');
      } else {
        UI.toast('Class updated & validated with 0 conflicts', 'success');
      }
      App.updateConflictBadge();
      render(container);
    };
  }

  return { render };
})();
