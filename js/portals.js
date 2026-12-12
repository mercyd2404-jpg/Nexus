/**
 * Role-Specific Portals: Student Portal & Faculty Portal (Read-Only Personalized Views)
 */
const PortalModule = (() => {
  function openReadOnlySlotModal(slot) {
    if (!slot || !window.UI) return;
    UI.openModal(
      `${slot.subjectCode} — ${slot.subjectName}`,
      `
        <div class="form-grid" style="grid-template-columns:1fr 1fr;">
          <div><strong>Day:</strong> ${UI.escapeHtml(slot.day)}</div>
          <div><strong>Time:</strong> ${UI.escapeHtml(slot.slot)}</div>
          <div><strong>Batch:</strong> ${UI.escapeHtml(slot.batchId)}</div>
          <div><strong>Department:</strong> ${UI.escapeHtml(slot.department)}</div>
          <div><strong>Faculty:</strong> ${UI.escapeHtml(slot.facultyName)}</div>
          <div><strong>Room:</strong> ${UI.escapeHtml(slot.roomName)} (${UI.escapeHtml(slot.roomId)})</div>
          <div><strong>Type:</strong> <span class="badge ${slot.type === 'Lab' ? 'badge-info' : 'badge-primary'}">${UI.escapeHtml(slot.type)}</span></div>
        </div>
      `,
      `<button type="button" class="btn btn-primary" onclick="UI.closeModal()">Close</button>`
    );
  }

  function renderScheduleGrid(slots, emptyMessage) {
    if (!slots.length) {
      return `
        <div class="empty-state">
          <div class="empty-state-icon">📅</div>
          <h3>No Scheduled Classes Found</h3>
          <p>${UI.escapeHtml(emptyMessage)}</p>
        </div>
      `;
    }

    return `
      <div class="tt-grid-wrap">
        <table class="tt-grid">
          <thead>
            <tr>
              <th class="tt-time-col">Time Slot</th>
              ${Store.DAYS.map(d => `<th>${d}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${Store.DEFAULT_SLOTS.map(timeSlot => `
              <tr>
                <td class="tt-time-col">${timeSlot}</td>
                ${Store.DAYS.map(day => {
                  const cellSlots = slots.filter(s => s.day === day && s.slot === timeSlot);
                  return `<td>
                    ${cellSlots.map(cs => `
                      <div class="tt-slot-card ${cs.type === 'Lab' ? 'lab' : ''}" data-portal-slot-id="${UI.escapeHtml(cs.id)}">
                        <div class="tt-slot-title">${UI.escapeHtml(cs.subjectCode)} — ${UI.escapeHtml(cs.subjectName)}</div>
                        <div class="tt-slot-meta">${UI.escapeHtml(cs.facultyName)}</div>
                        <div class="tt-slot-meta">${UI.escapeHtml(cs.roomName)} • ${UI.escapeHtml(cs.batchId)}</div>
                      </div>
                    `).join('')}
                  </td>`;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function bindSlotClicks(container, slots) {
    container.querySelectorAll('[data-portal-slot-id]').forEach(card => {
      card.onclick = () => {
        const slot = slots.find(s => s.id === card.dataset.portalSlotId);
        openReadOnlySlotModal(slot);
      };
    });
  }

  function renderStudent(container) {
    const profile = window.AuthModule ? window.AuthModule.getProfile() : null;
    const studentName = profile?.name || 'Student';
    const batchId = profile?.batch || '';

    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const allSlots = activeTT?.slots || [];
    const batchSlots = batchId
      ? allSlots.filter(s => (s.batchId || '').toLowerCase() === batchId.toLowerCase())
      : [];

    const uniqueSubjects = [];
    const seenCodes = new Set();
    batchSlots.forEach(s => {
      if (!seenCodes.has(s.subjectCode)) {
        seenCodes.add(s.subjectCode);
        uniqueSubjects.push(s);
      }
    });

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Student</div>
            <div class="kpi-value" style="font-size:18px;">${UI.escapeHtml(studentName)}</div>
          </div>
          <div class="kpi-icon">🎓</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Assigned Batch</div>
            <div class="kpi-value" style="font-size:20px;">${UI.escapeHtml(batchId || 'Not Set')}</div>
          </div>
          <div class="kpi-icon">🏫</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Weekly Classes</div>
            <div class="kpi-value">${batchSlots.length}</div>
          </div>
          <div class="kpi-icon">📅</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Enrolled Subjects</div>
            <div class="kpi-value">${uniqueSubjects.length}</div>
          </div>
          <div class="kpi-icon">📚</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">My Class Timetable — ${UI.escapeHtml(batchId || 'No Batch Assigned')}</div>
          <span class="badge badge-info">Student Read-Only View</span>
        </div>
        <div class="card-body">
          ${renderScheduleGrid(
            batchSlots,
            activeTT
              ? `No classes are scheduled yet for batch ${batchId || 'your batch'}.`
              : 'No timetable has been published by the Admin yet.'
          )}
        </div>
      </div>

      ${uniqueSubjects.length ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Subjects &amp; Faculty for ${UI.escapeHtml(batchId)}</div>
          </div>
          <div class="card-body table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject Code</th>
                  <th>Subject Name</th>
                  <th>Type</th>
                  <th>Faculty</th>
                  <th>Room</th>
                </tr>
              </thead>
              <tbody>
                ${uniqueSubjects.map(s => `
                  <tr>
                    <td><strong>${UI.escapeHtml(s.subjectCode)}</strong></td>
                    <td>${UI.escapeHtml(s.subjectName)}</td>
                    <td><span class="badge ${s.type === 'Lab' ? 'badge-info' : 'badge-primary'}">${UI.escapeHtml(s.type)}</span></td>
                    <td>${UI.escapeHtml(s.facultyName)}</td>
                    <td>${UI.escapeHtml(s.roomName)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    `;

    bindSlotClicks(container, batchSlots);
  }

  function renderFaculty(container) {
    const profile = window.AuthModule ? window.AuthModule.getProfile() : null;
    const facName = profile?.facultyName || profile?.name || 'Faculty';
    const facId = profile?.facultyId || '';
    const dept = profile?.department || '';

    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const allSlots = activeTT?.slots || [];

    const facultySlots = allSlots.filter(s => {
      if (facId && s.facultyId && s.facultyId.toLowerCase() === facId.toLowerCase()) return true;
      return (s.facultyName || '').toLowerCase() === facName.toLowerCase();
    });

    const assignedMap = new Map();
    facultySlots.forEach(s => {
      const key = `${s.subjectCode}__${s.batchId}`;
      if (!assignedMap.has(key)) {
        assignedMap.set(key, { ...s, hours: 1 });
      } else {
        assignedMap.get(key).hours += 1;
      }
    });
    const assignedRows = Array.from(assignedMap.values());
    const uniqueBatches = new Set(facultySlots.map(s => s.batchId));

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Faculty Member</div>
            <div class="kpi-value" style="font-size:18px;">${UI.escapeHtml(facName)}</div>
          </div>
          <div class="kpi-icon">👩‍🏫</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Department / ID</div>
            <div class="kpi-value" style="font-size:18px;">${UI.escapeHtml([dept, facId].filter(Boolean).join(' • ') || 'Assigned')}</div>
          </div>
          <div class="kpi-icon">🏛️</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Teaching Hours / Week</div>
            <div class="kpi-value">${facultySlots.length}</div>
          </div>
          <div class="kpi-icon">📅</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Assigned Batches</div>
            <div class="kpi-value">${uniqueBatches.size}</div>
          </div>
          <div class="kpi-icon">🎓</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">My Teaching Schedule — ${UI.escapeHtml(facName)}</div>
          <span class="badge badge-info">Faculty Portal (Read-Only)</span>
        </div>
        <div class="card-body">
          ${renderScheduleGrid(
            facultySlots,
            activeTT
              ? `No classes are currently assigned to ${facName}${facId ? ` (${facId})` : ''}.`
              : 'No timetable has been published by the Admin yet.'
          )}
        </div>
      </div>

      ${assignedRows.length ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Assigned Subjects, Batches &amp; Rooms</div>
          </div>
          <div class="card-body table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Type</th>
                  <th>Batch</th>
                  <th>Room</th>
                  <th>Weekly Hours</th>
                </tr>
              </thead>
              <tbody>
                ${assignedRows.map(r => `
                  <tr>
                    <td><strong>${UI.escapeHtml(r.subjectCode)}</strong> — ${UI.escapeHtml(r.subjectName)}</td>
                    <td><span class="badge ${r.type === 'Lab' ? 'badge-info' : 'badge-primary'}">${UI.escapeHtml(r.type)}</span></td>
                    <td>${UI.escapeHtml(r.batchId)}</td>
                    <td>${UI.escapeHtml(r.roomName)} (${UI.escapeHtml(r.roomId)})</td>
                    <td>${r.hours} hr(s)</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    `;

    bindSlotClicks(container, facultySlots);
  }

  return { renderStudent, renderFaculty };
})();
window.PortalModule = PortalModule;
