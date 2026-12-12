/**
 * Shared Printable PDF & RFC 5545 Calendar (.ics) Export Module
 * Supports Student, Faculty, and Admin portals.
 */
const ExportModule = (() => {
  const DAY_TO_JS_INDEX = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6
  };

  const DAY_TO_ICS = {
    Monday: 'MO',
    Tuesday: 'TU',
    Wednesday: 'WE',
    Thursday: 'TH',
    Friday: 'FR',
    Saturday: 'SA',
    Sunday: 'SU'
  };

  function escapeICS(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function sanitizeFilenamePart(str) {
    return String(str ?? 'Schedule')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Schedule';
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function parseTimeParts(slotStr) {
    const parts = String(slotStr || '').split('-');
    if (parts.length !== 2) return null;
    const [sh, sm] = parts[0].trim().split(':').map(Number);
    const [eh, em] = parts[1].trim().split(':').map(Number);
    if ([sh, sm, eh, em].some(Number.isNaN)) return null;
    return { sh, sm, eh, em };
  }

  function getNextOccurrence(dayName, baseDate = new Date()) {
    const targetDay = DAY_TO_JS_INDEX[dayName];
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    if (typeof targetDay !== 'number') return d;
    const diff = (targetDay - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + diff);
    return d;
  }

  function formatICSLocalDateTime(dateObj, hh, mm) {
    return (
      dateObj.getFullYear() +
      pad2(dateObj.getMonth() + 1) +
      pad2(dateObj.getDate()) +
      'T' +
      pad2(hh) +
      pad2(mm) +
      '00'
    );
  }

  function formatICSUtcStamp(dateObj = new Date()) {
    return (
      dateObj.getUTCFullYear() +
      pad2(dateObj.getUTCMonth() + 1) +
      pad2(dateObj.getUTCDate()) +
      'T' +
      pad2(dateObj.getUTCHours()) +
      pad2(dateObj.getUTCMinutes()) +
      pad2(dateObj.getUTCSeconds()) +
      'Z'
    );
  }

  function buildRoleHeader(metaInfo = {}) {
    const role = (metaInfo.role || 'admin').toLowerCase();
    const timestamp = new Date().toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    if (role === 'student') {
      const details = [metaInfo.name, metaInfo.batch].filter(Boolean).join(' • ');
      return {
        title: 'NexusSched — Student Class Timetable',
        subtitle: details || 'Student Weekly Schedule',
        timestamp
      };
    }

    if (role === 'faculty') {
      const details = [metaInfo.name, metaInfo.department, metaInfo.facultyId].filter(Boolean).join(' • ');
      return {
        title: 'NexusSched — Faculty Teaching Schedule',
        subtitle: details || 'Faculty Weekly Teaching Schedule',
        timestamp
      };
    }

    return {
      title: 'NexusSched — Institutional Master Timetable',
      subtitle: metaInfo.scope || 'Full Institutional Schedule',
      timestamp
    };
  }

  function buildPrintableHtml(scheduleData, metaInfo = {}) {
    const header = buildRoleHeader(metaInfo);
    const days = (window.Store && Array.isArray(window.Store.DAYS))
      ? window.Store.DAYS
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const lunchSlot = (window.Store && window.Store.LUNCH_SLOT) ? window.Store.LUNCH_SLOT : '12:00-13:00';
    const slotSet = new Set(
      (window.Store && Array.isArray(window.Store.DISPLAY_SLOTS))
        ? window.Store.DISPLAY_SLOTS
        : (window.Store && Array.isArray(window.Store.DEFAULT_SLOTS) ? [...window.Store.DEFAULT_SLOTS, lunchSlot] : [lunchSlot])
    );
    scheduleData.forEach(s => {
      if (s.slot) slotSet.add(s.slot);
    });
    const slotsOrder = Array.from(slotSet).sort();

    return `
      <div class="print-doc">
        <div class="print-header">
          <div>
            <h1 class="print-title">${UI.escapeHtml(header.title)}</h1>
            <p class="print-subtitle">${UI.escapeHtml(header.subtitle)}</p>
          </div>
          <div class="print-meta">
            <div>Generated: ${UI.escapeHtml(header.timestamp)}</div>
            <div>Total Classes: ${scheduleData.length}</div>
          </div>
        </div>

        <table class="print-table">
          <thead>
            <tr>
              <th class="print-time-col">Time Slot</th>
              ${days.map(d => `<th>${UI.escapeHtml(d)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${slotsOrder.map(timeSlot => {
              if (timeSlot === lunchSlot) {
                return `
                  <tr class="print-lunch-row">
                    <td class="print-time-col">${UI.escapeHtml(timeSlot)}</td>
                    <td colspan="${days.length}" class="print-lunch-banner">LUNCH BREAK (12:00 PM – 1:00 PM)</td>
                  </tr>
                `;
              }
              return `
              <tr>
                <td class="print-time-col">${UI.escapeHtml(timeSlot)}</td>
                ${days.map(day => {
                  const cells = scheduleData.filter(s => s.day === day && s.slot === timeSlot && !s.cancelled);
                  return `<td>
                    ${cells.map(c => `
                      <div class="print-cell-card ${c.type === 'Lab' ? 'is-lab' : ''}">
                        <div class="print-cell-title">${UI.escapeHtml(c.subjectCode)} — ${UI.escapeHtml(c.subjectName)}</div>
                        <div class="print-cell-meta">${UI.escapeHtml(c.roomName || c.roomId || '')}</div>
                        <div class="print-cell-meta">${UI.escapeHtml(c.facultyName || '')}${c.batchId ? ` • ${UI.escapeHtml(c.batchId)}` : ''}</div>
                      </div>
                    `).join('')}
                  </td>`;
                }).join('')}
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function exportTimetablePDF(scheduleData, metaInfo = {}) {
    const activeClasses = Array.isArray(scheduleData)
      ? scheduleData.filter(s => !s.cancelled && String(s.status || '').toLowerCase() !== 'cancelled')
      : [];

    if (!activeClasses.length) {
      if (window.UI) window.UI.toast('No scheduled classes available to export', 'warning');
      return false;
    }

    const printArea = document.getElementById('printArea');
    if (!printArea) {
      if (window.UI) window.UI.toast('Printable container not found', 'error');
      return false;
    }

    printArea.innerHTML = buildPrintableHtml(activeClasses, metaInfo);
    if (typeof window.print === 'function') {
      window.print();
    }
    return true;
  }

  function buildICSContent(scheduleData, metaInfo = {}, baseDate = new Date()) {
    const activeClasses = Array.isArray(scheduleData)
      ? scheduleData.filter(s => !s.cancelled && String(s.status || '').toLowerCase() !== 'cancelled')
      : [];

    const role = (metaInfo.role || 'admin').toLowerCase();
    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);
    const dtStamp = formatICSUtcStamp(baseDate);

    const events = activeClasses
      .map((slot, idx) => {
        const times = parseTimeParts(slot.slot);
        const byDay = DAY_TO_ICS[slot.day];
        if (!times || !byDay) return null;
        const startMins = times.sh * 60 + times.sm;
        const endMins = times.eh * 60 + times.em;
        if (startMins < 13 * 60 && endMins > 12 * 60) return null;

        const occDate = getNextOccurrence(slot.day, baseDate);
        const dtStart = formatICSLocalDateTime(occDate, times.sh, times.sm);
        const dtEnd = formatICSLocalDateTime(occDate, times.eh, times.em);

        const summary = `${slot.subjectCode || ''} - ${slot.subjectName || 'Class'}`.trim();
        const location = slot.roomName
          ? `${slot.roomName}${slot.roomId ? ` (${slot.roomId})` : ''}`
          : (slot.roomId || 'Campus');
        const desc = [
          `Faculty: ${slot.facultyName || 'TBA'}`,
          `Batch: ${slot.batchId || 'N/A'}`,
          `Department: ${slot.department || 'N/A'}`,
          `Type: ${slot.type || 'Theory'}`,
          `Role Context: ${roleLabel}`
        ].join('\n');

        const uid = `${sanitizeFilenamePart(slot.id || `${slot.day}_${slot.slot}_${idx}`)}@nexussched`;

        return [
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART:${dtStart}`,
          `DTEND:${dtEnd}`,
          `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
          `SUMMARY:${escapeICS(summary)}`,
          `LOCATION:${escapeICS(location)}`,
          `DESCRIPTION:${escapeICS(desc)}`,
          'END:VEVENT'
        ].join('\r\n');
      })
      .filter(Boolean);

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//NexusSched//Academic Timetable Engine//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      ...events,
      'END:VCALENDAR',
      ''
    ].join('\r\n');
  }

  function exportTimetableICS(scheduleData, metaInfo = {}) {
    const activeClasses = Array.isArray(scheduleData)
      ? scheduleData.filter(s => !s.cancelled && String(s.status || '').toLowerCase() !== 'cancelled')
      : [];

    if (!activeClasses.length) {
      if (window.UI) window.UI.toast('No scheduled classes available to export', 'warning');
      return false;
    }

    const icsText = buildICSContent(activeClasses, metaInfo, new Date());
    const role = (metaInfo.role || 'Admin');
    const rolePart = role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
    const targetPart = sanitizeFilenamePart(metaInfo.batch || metaInfo.name || metaInfo.scope || 'Schedule');
    const filename = `NexusSched_${rolePart}_${targetPart}.ics`;

    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    if (window.UI) {
      window.UI.toast(`Downloaded ${filename}`, 'success');
    }
    return true;
  }

  return {
    exportTimetablePDF,
    exportTimetableICS,
    buildICSContent,
    buildPrintableHtml
  };
})();
window.ExportModule = ExportModule;
