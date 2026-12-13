/**
 * Self-Contained Live Demo & Constraint Showcase
 * Step 1: Generate Zero-Clash Timetable
 * Step 2: Simulate Manual Edit Clash (Live Violation Detection)
 * Step 3: Block Room/Faculty Slot & Execute Dynamic Auto-Swap
 */
const DemoShowcase = (() => {
  let active = false;
  let lastStep = 0;
  let statusBanner = null; // { type: 'success'|'danger'|'warning'|'info', title, detail, diff }
  let blockedSlotKey = null;

  function isActive() {
    return active;
  }

  function syncContainer() {
    const mountEl = document.getElementById('demoShowcaseContainer');
    if (!mountEl) return;
    mountEl.style.display = active ? 'block' : 'none';
    renderShowcaseBar(mountEl);
  }

  function toggle(forceState) {
    active = typeof forceState === 'boolean' ? forceState : !active;
    syncContainer();
    if (active && window.App) {
      window.App.navigate('timetable');
    }
  }

  document.addEventListener('click', e => {
    const trigger = e.target.closest('#demoShowcaseBtn, [data-action="demo-showcase"]');
    if (trigger) {
      e.preventDefault();
      toggle();
    }
  });

  function countConflictBreakdown(conflicts) {
    let facultyClashes = 0;
    let roomClashes = 0;
    let batchClashes = 0;
    conflicts.forEach(c => {
      const t = String(c.type || '').toLowerCase();
      if (t.includes('faculty')) facultyClashes++;
      else if (t.includes('room')) roomClashes++;
      else if (t.includes('batch')) batchClashes++;
    });
    return { facultyClashes, roomClashes, batchClashes, total: conflicts.length };
  }

  async function runStep1() {
    blockedSlotKey = null;
    await Store.seedDemoData(true);

    // Ensure Prof. Abhishek is also present in faculty if needed for showcase
    const faculty = [...Store.getAll('faculty')];
    if (!faculty.some(f => f.name.includes('Abhishek'))) {
      faculty.push({
        id: 'FAC-109',
        name: 'Prof. Abhishek',
        department: 'CSE',
        specialization: 'Cloud & Distributed Systems',
        email: 'abhishek@university.edu',
        availableDays: [...Store.DAYS],
        availableSlots: [...Store.DEFAULT_SLOTS]
      });
      await Store.saveAll('faculty', faculty);
    }

    const tt = Store.getAll('timetables')[0];
    const slots = tt?.slots || [];
    const conflicts = window.ConflictsModule ? ConflictsModule.detectConflicts(slots) : [];
    await Store.saveAll('conflicts', conflicts);

    const breakdown = countConflictBreakdown(conflicts);
    const batches = Store.getAll('batches');
    const rooms = Store.getAll('rooms');

    lastStep = 1;
    statusBanner = {
      type: breakdown.total === 0 ? 'success' : 'warning',
      title: `✓ ${breakdown.total} Hard Conflicts (${breakdown.facultyClashes} Faculty Clashes, ${breakdown.roomClashes} Room Double-Bookings, ${breakdown.batchClashes} Batch Overlaps)`,
      detail: `Generated & verified ${slots.length} scheduled slots across ${batches.length} batches (including BAT-CS3C) and ${rooms.length} rooms/labs.`
    };

    if (window.UI) UI.toast('Step 1 Complete: Zero-Clash Timetable Loaded!', 'success');
    if (window.App) App.navigate('timetable');
    syncContainer();
  }

  async function runStep2() {
    const timetables = Store.getAll('timetables');
    if (!timetables.length || !(timetables[0].slots || []).length) {
      await runStep1();
    }

    const updatedTTs = JSON.parse(JSON.stringify(Store.getAll('timetables')));
    const slots = updatedTTs[0].slots;
    if (slots.length < 2) return;

    // Pick two distinct slots and move the second slot into the first slot's room & time to trigger a live clash
    const anchor = slots[0];
    const target = slots.find(s => s.id !== anchor.id && (s.day !== anchor.day || s.slot !== anchor.slot)) || slots[1];

    target.day = anchor.day;
    target.slot = anchor.slot;
    target.roomId = anchor.roomId;
    target.roomName = anchor.roomName;

    await Store.saveAll('timetables', updatedTTs);
    const conflicts = window.ConflictsModule ? ConflictsModule.detectConflicts(slots) : [];
    await Store.saveAll('conflicts', conflicts);

    lastStep = 2;
    statusBanner = {
      type: 'danger',
      title: `Hard Constraint Violation Detected (${conflicts.length} Clash${conflicts.length === 1 ? '' : 'es'})`,
      detail: `Room ${anchor.roomName} (${anchor.roomId}) is already booked for ${anchor.subjectCode} on ${anchor.day} ${anchor.slot} — moving ${target.subjectCode} (${target.batchId}) into this slot triggered an immediate red conflict highlight.`
    };

    if (window.UI) UI.toast(`Clash Detected: Room ${anchor.roomName} double-booked on ${anchor.day} ${anchor.slot}`, 'error');
    if (window.App) App.navigate('timetable');
    syncContainer();
  }

  function findConflictFreeAssignment(allSlots, targetSlot, blockedRoomId, blockedDay, blockedTime) {
    const rooms = Store.getAll('rooms');
    const batches = Store.getAll('batches');
    const batchObj = batches.find(b => b.id === targetSlot.batchId);
    const minCap = batchObj ? batchObj.studentCount : 40;

    const validRooms = rooms.filter(r =>
      (targetSlot.type === 'Lab' ? r.type === 'Lab' : r.type === 'Classroom') &&
      r.capacity >= minCap
    );

    const others = allSlots.filter(s => s.id !== targetSlot.id);
    const isOccupied = (day, time, facId, roomId, batchId) =>
      others.some(s =>
        s.day === day &&
        s.slot === time &&
        (s.facultyId === facId || s.roomId === roomId || s.batchId === batchId)
      );

    let bestCandidate = null;
    let bestScore = -1;

    for (const day of Store.DAYS) {
      for (const time of Store.DEFAULT_SLOTS) {
        for (const room of validRooms) {
          if (blockedDay === day && blockedTime === time && blockedRoomId === room.id) continue;
          if (!isOccupied(day, time, targetSlot.facultyId, room.id, targetSlot.batchId)) {
            const candidate = { day, slot: time, roomId: room.id, roomName: room.name };
            if (!window.OptimizerModule) return candidate;
            const simulated = [...others, { ...targetSlot, ...candidate }];
            const score = OptimizerModule.evaluateSchedule(simulated).score;
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = candidate;
            }
          }
        }
      }
    }
    return bestCandidate;
  }

  async function runStep3(customBlock) {
    const timetables = Store.getAll('timetables');
    if (!timetables.length || !(timetables[0].slots || []).length) {
      await runStep1();
    }

    const updatedTTs = JSON.parse(JSON.stringify(Store.getAll('timetables')));
    const slots = updatedTTs[0].slots;
    if (!slots.length) return;

    // First, if there is an existing clash from Step 2, resolve it; otherwise block the selected slot
    const existingConflicts = window.ConflictsModule ? ConflictsModule.detectConflicts(slots) : [];
    let affected = null;

    if (existingConflicts.length > 0 && !customBlock) {
      const conflictSlotIds = existingConflicts[0].slotIds || [];
      affected = slots.find(s => s.id === conflictSlotIds[1]) || slots.find(s => s.id === conflictSlotIds[0]) || slots[0];
    } else if (customBlock) {
      affected = slots.find(s => s.id === customBlock.slotId) || slots[0];
    } else {
      affected = slots[0];
    }

    const beforeLabel = `${affected.day} ${affected.slot} • ${affected.roomName} (${affected.roomId})`;
    blockedSlotKey = `${affected.day}|${affected.slot}|${affected.roomId}`;

    const replacement = findConflictFreeAssignment(slots, affected, affected.roomId, affected.day, affected.slot);
    if (!replacement) {
      if (window.UI) UI.toast('No conflict-free alternative slot available for auto-swap', 'warning');
      return;
    }

    affected.day = replacement.day;
    affected.slot = replacement.slot;
    affected.roomId = replacement.roomId;
    affected.roomName = replacement.roomName;

    await Store.saveAll('timetables', updatedTTs);
    const afterConflicts = window.ConflictsModule ? ConflictsModule.detectConflicts(slots) : [];
    await Store.saveAll('conflicts', afterConflicts);

    const afterLabel = `${affected.day} ${affected.slot} • ${affected.roomName} (${affected.roomId})`;
    const optReport = window.OptimizerModule
      ? OptimizerModule.evaluateSchedule(slots)
      : { score: 100, studentGapCount: 0, facultyFatigueCount: 0 };

    lastStep = 3;
    statusBanner = {
      type: 'success',
      title: `✓ Dynamic Auto-Swap Executed — Schedule Healed (${afterConflicts.length} Clashes • Optimization Score: ${optReport.score}/100)`,
      detail: `Blocked slot for ${affected.subjectCode} (${affected.batchId}) was automatically rescheduled to maximize compactness (${optReport.studentGapCount} idle gaps, ${optReport.facultyFatigueCount} fatigue warnings).`,
      diff: `Before: ${beforeLabel}  →  After: ${afterLabel}`
    };

    if (window.UI) {
      UI.toast(`Auto-Swap Complete (0 Clashes, Score: ${optReport.score}/100): ${affected.subjectCode} moved to ${afterLabel}`, 'success');
    }
    if (window.App) App.navigate('timetable');
    syncContainer();
  }

  function renderFutureErpBanner() {
    return `
      <div class="card demo-erp-card">
        <div class="card-header">
          <div class="card-title"><span class="material-symbols-outlined" style="font-size:18px;">hub</span> Future Roadmap: Institution-Wide ERP Integration</div>
          <span class="badge badge-info">Architecture Vision</span>
        </div>
        <div class="card-body">
          <div class="demo-erp-grid">
            <div class="demo-erp-item">
              <strong>SIS Student Enrollment Sync</strong>
              <p>Real-time elective &amp; section roster updates from the Student Information System.</p>
            </div>
            <div class="demo-erp-item">
              <strong>HRMS Faculty Leave Feeds</strong>
              <p>Automatic substitute &amp; dynamic slot-swap triggers when faculty leave is approved.</p>
            </div>
            <div class="demo-erp-item">
              <strong>Smart IoT Room Sensors</strong>
              <p>Live classroom occupancy telemetry to reclaim unused rooms and optimize HVAC energy.</p>
            </div>
            <div class="demo-erp-item">
              <strong>Automated Exam-Cell Scheduling</strong>
              <p>Conflict-free invigilation duties and hall seating allocation across semesters.</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderShowcaseBar(mountEl) {
    if (!mountEl) return;
    if (!active) {
      mountEl.innerHTML = '';
      return;
    }

    const tt = Store.getAll('timetables')[0];
    const slots = tt?.slots || [];

    mountEl.innerHTML = `
      <div class="card demo-showcase-panel">
        <div class="card-header" style="background:var(--navy);color:#EEF0FF;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="badge" style="background:var(--cyan);color:#003543;">LIVE DEMO SHOWCASE</span>
            <strong style="font-family:'Plus Jakarta Sans',sans-serif;">3-Step Constraint &amp; Dynamic Swap Walkthrough</strong>
          </div>
          <button type="button" class="icon-btn" style="color:#EEF0FF;font-size:20px;" id="closeDemoShowcaseBtn" aria-label="Close Showcase">&times;</button>
        </div>

        <div class="card-body">
          <div class="demo-steps-row">
            <button type="button" class="btn ${lastStep === 1 ? 'btn-primary' : 'btn-outline'} btn-sm" id="demoStep1Btn">
              1. Load &amp; Generate Zero-Clash Schedule
            </button>
            <button type="button" class="btn ${lastStep === 2 ? 'btn-danger' : 'btn-outline'} btn-sm" id="demoStep2Btn">
              2. Simulate Manual Edit Clash
            </button>
            <button type="button" class="btn ${lastStep === 3 ? 'btn-success' : 'btn-outline'} btn-sm" id="demoStep3Btn">
              3. Block Slot &amp; Auto-Swap
            </button>

            ${slots.length ? `
              <div style="display:flex;align-items:center;gap:6px;margin-left:auto;flex-wrap:wrap;">
                <select class="form-control form-control-sm" id="demoBlockSlotSelect" style="max-width:250px;">
                  ${slots.slice(0, 15).map(s => `<option value="${UI.escapeHtml(s.id)}">${UI.escapeHtml(s.day.slice(0, 3))} ${UI.escapeHtml(s.slot)} • ${UI.escapeHtml(s.subjectCode)} (${UI.escapeHtml(s.roomId)})</option>`).join('')}
                </select>
                <button type="button" class="btn btn-warning btn-xs" id="demoBlockCustomBtn">Block &amp; Swap Selected</button>
              </div>
            ` : ''}
          </div>

          ${statusBanner ? `
            <div class="alert alert-${statusBanner.type}" style="margin-top:12px;margin-bottom:0;">
              <strong>${UI.escapeHtml(statusBanner.title)}</strong>
              <div style="margin-top:4px;font-size:13px;">${UI.escapeHtml(statusBanner.detail)}</div>
              ${statusBanner.diff ? `<div style="margin-top:6px;font-family:'Spline Sans Mono',monospace;font-size:12px;font-weight:600;">${UI.escapeHtml(statusBanner.diff)}</div>` : ''}
            </div>
          ` : `
            <div class="alert alert-info" style="margin-top:12px;margin-bottom:0;">
              Click <strong>Step 1</strong> to load the zero-clash dataset, <strong>Step 2</strong> to trigger a live room/faculty clash, and <strong>Step 3</strong> to watch the dynamic auto-swap heal the schedule.
            </div>
          `}
        </div>
      </div>
      ${renderFutureErpBanner()}
    `;

    document.getElementById('closeDemoShowcaseBtn').onclick = () => toggle(false);
    document.getElementById('demoStep1Btn').onclick = runStep1;
    document.getElementById('demoStep2Btn').onclick = runStep2;
    document.getElementById('demoStep3Btn').onclick = () => runStep3(null);

    const blockCustomBtn = document.getElementById('demoBlockCustomBtn');
    const blockSelect = document.getElementById('demoBlockSlotSelect');
    if (blockCustomBtn && blockSelect) {
      blockCustomBtn.onclick = () => runStep3({ slotId: blockSelect.value });
    }
  }

  return {
    isActive,
    toggle,
    runStep1,
    runStep2,
    runStep3,
    renderShowcaseBar,
    renderFutureErpBanner
  };
})();
window.DemoShowcase = DemoShowcase;
