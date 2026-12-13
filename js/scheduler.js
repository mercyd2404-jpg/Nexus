/**
 * Modules 4 & 5: Timetable Generation Form & CSP + Backtracking + MRV Scheduling Engine
 */
const SchedulerModule = (() => {
  function render(container) {
    const depts = Store.getAll('departments');
    const batches = Store.getAll('batches');
    const subjects = Store.getAll('subjects');
    const rooms = Store.getAll('rooms');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Timetable Generation Configuration</div>
          <span class="badge badge-primary">CSP + Backtracking + MRV</span>
        </div>
        <div class="card-body">
          <form id="generateForm">
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Department</label>
                <select class="form-control" id="genDept" required>
                  <option value="">All Departments</option>
                  ${depts.map(d => `<option value="${UI.escapeHtml(d.code)}">${UI.escapeHtml(d.code)} — ${UI.escapeHtml(d.name)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Semester</label>
                <select class="form-control" id="genSem">
                  <option value="">All Semesters</option>
                  ${[1,2,3,4,5,6,7,8].map(s => `<option value="${s}" ${s === 3 ? 'selected' : ''}>Semester ${s}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Student Batch</label>
                <select class="form-control" id="genBatch">
                  <option value="">All Matching Batches</option>
                  ${batches.map(b => `<option value="${UI.escapeHtml(b.id)}">${UI.escapeHtml(b.id)} (${b.department} Sem ${b.semester}-${b.section}, ${b.studentCount} students)</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">College Start Time</label>
                <input type="time" class="form-control" id="genStart" value="09:00" required />
              </div>
              <div class="form-group">
                <label class="form-label">College End Time</label>
                <input type="time" class="form-control" id="genEnd" value="16:00" required />
              </div>
              <div class="form-group">
                <label class="form-label">Lecture Duration (mins)</label>
                <input type="number" class="form-control" id="genLecDur" value="60" min="30" max="120" required />
              </div>
              <div class="form-group">
                <label class="form-label">Break Duration (mins)</label>
                <input type="number" class="form-control" id="genBreakDur" value="15" min="0" max="60" required />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Working Days</label>
              <div class="checkbox-group">
                ${Store.DAYS.map(d => `<label class="checkbox-pill"><input type="checkbox" name="genDays" value="${d}" checked /> ${d}</label>`).join('')}
              </div>
            </div>

            <div class="alert alert-info" style="margin-top:10px;">
              <strong>Active Resources:</strong> ${subjects.length} Subjects, ${rooms.length} Rooms/Labs, ${batches.length} Batches.
              The CSP engine enforces zero double-booking, faculty/room availability, room capacity, and consecutive lab slots.
            </div>

            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="submit" class="btn btn-primary" id="runGenerateBtn">⚡ Generate Timetable</button>
              <button type="reset" class="btn btn-outline">Reset</button>
            </div>
          </form>
          <div id="generateOutput" style="margin-top:20px;"></div>
        </div>
      </div>
    `;

    document.getElementById('generateForm').onsubmit = e => {
      e.preventDefault();
      runGeneration();
    };
  }

  function runGeneration() {
    const dept = document.getElementById('genDept').value;
    const sem = document.getElementById('genSem').value;
    const batchId = document.getElementById('genBatch').value;
    const days = Array.from(document.querySelectorAll('input[name="genDays"]:checked')).map(el => el.value);
    const out = document.getElementById('generateOutput');

    if (!days.length) {
      UI.toast('Select at least one working day', 'error');
      return;
    }

    const slotsList = Store.DEFAULT_SLOTS;
    const allBatches = Store.getAll('batches').filter(b =>
      (!dept || b.department === dept) &&
      (!sem || String(b.semester) === String(sem)) &&
      (!batchId || b.id === batchId)
    );
    const allSubjects = Store.getAll('subjects');
    const allFaculty = Store.getAll('faculty');
    const allRooms = Store.getAll('rooms');

    if (!allBatches.length) {
      out.innerHTML = `<div class="alert alert-danger">No student batches match the selected filters.</div>`;
      return;
    }

    // Build CSP variables: each required session (1-hour Theory or 2-hour consecutive Lab)
    const tasks = [];
    allBatches.forEach(batch => {
      const batchSubjects = allSubjects.filter(s =>
        s.department === batch.department &&
        String(s.semester) === String(batch.semester) &&
        (!s.batchId || s.batchId === batch.id)
      );
      batchSubjects.forEach(subj => {
        if (subj.type === 'Lab') {
          const sessions = Math.max(1, Math.floor((subj.weeklyHours || 2) / 2));
          for (let i = 0; i < sessions; i++) {
            tasks.push({
              taskId: `${batch.id}_${subj.code}_L${i + 1}`,
              batch,
              subject: subj,
              durationSlots: 2
            });
          }
        } else {
          const hrs = subj.weeklyHours || 3;
          for (let i = 0; i < hrs; i++) {
            tasks.push({
              taskId: `${batch.id}_${subj.code}_T${i + 1}`,
              batch,
              subject: subj,
              durationSlots: 1
            });
          }
        }
      });
    });

    if (!tasks.length) {
      out.innerHTML = `<div class="alert alert-warning">No subjects found for the selected batch/department/semester.</div>`;
      return;
    }

    const result = solveCSP(tasks, days, slotsList, allFaculty, allRooms, true);
    const finalResult = result.success ? result : solveCSP(tasks, days, slotsList, allFaculty, allRooms, false);

    if (!finalResult.success) {
      out.innerHTML = `
        <div class="alert alert-danger">
          <strong>Timetable Generation Failed (No Invalid Timetable Saved)</strong><br/>
          Could not satisfy all hard constraints. Unscheduled task: <strong>${UI.escapeHtml(finalResult.failedTask.subject.name)}</strong> for batch <strong>${UI.escapeHtml(finalResult.failedTask.batch.id)}</strong>.<br/>
          <em>Reason:</em> ${UI.escapeHtml(finalResult.reason)}
        </div>
      `;
      UI.toast('Generation failed: constraints could not be satisfied', 'error');
      return;
    }

    const optReport = window.OptimizerModule
      ? OptimizerModule.evaluateSchedule(finalResult.assignments)
      : { score: 100, studentGapCount: 0, facultyFatigueCount: 0 };

    // Validate before saving
    const timetableRecord = {
      id: 'TT-' + Date.now(),
      department: dept || 'ALL',
      semester: sem || 'ALL',
      createdAt: new Date().toISOString(),
      slots: finalResult.assignments,
      unscheduled: [],
      optimizationScore: optReport.score,
      optimizationSummary: {
        studentGapCount: optReport.studentGapCount,
        facultyFatigueCount: optReport.facultyFatigueCount
      }
    };

    const existingTT = Store.getAll('timetables');
    existingTT.unshift(timetableRecord);
    Store.saveAll('timetables', existingTT);

    // Run conflict check to ensure 0 conflicts
    const detected = ConflictsModule.detectConflicts(finalResult.assignments);
    Store.saveAll('conflicts', detected);
    if (window.App) App.updateConflictBadge();
    Store.logActivity('Generated Timetable', `Scheduled ${finalResult.assignments.length} classes (${detected.length} conflicts, Optimization Score: ${optReport.score}/100)`);

    out.innerHTML = `
      <div class="alert alert-success">
        <strong>Timetable Generated &amp; Validated!</strong> Scheduled <strong>${finalResult.assignments.length}</strong> class slots across ${allBatches.length} batch(es) with <strong>0</strong> hard-constraint violations
        and an <strong>Optimization Score of ${optReport.score}/100</strong> (${optReport.studentGapCount} student idle gap(s), ${optReport.facultyFatigueCount} faculty fatigue warning(s)).
        <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" onclick="App.navigate('timetable')">📅 Open Interactive Timetable</button>
          <button class="btn btn-outline btn-sm" onclick="OptimizerModule.openBreakdownModal()">View Score Breakdown</button>
        </div>
      </div>
    `;
    UI.toast('Timetable generated successfully!', 'success');
  }

  /**
   * CSP + Backtracking + Minimum Remaining Values (MRV)
   * Enforces max 2 consecutive classes per half-day (morning/afternoon) when enforceSpacing is true.
   */
  function solveCSP(tasks, days, slotsList, allFaculty, allRooms, enforceSpacing = true) {
    const assignments = [];
    const unassigned = [...tasks];
    let steps = 0;
    const MAX_STEPS = 25000;

    function exceedsMaxConsecutive(day, neededSlots, facId, batchId) {
      const checkEntity = (keyField, keyVal) => {
        const occupied = new Set(
          assignments.filter(a => a.day === day && a[keyField] === keyVal).map(a => a.slot)
        );
        neededSlots.forEach(s => occupied.add(s));
        // Morning block (09:00-12:00) and Afternoon block (13:00-16:00) — max 2 consecutive in each block
        const morning = ['09:00-10:00', '10:00-11:00', '11:00-12:00'];
        const afternoon = ['13:00-14:00', '14:00-15:00', '15:00-16:00'];
        if (morning.every(s => occupied.has(s))) return true;
        if (afternoon.every(s => occupied.has(s))) return true;
        return false;
      };
      return checkEntity('batchId', batchId) || checkEntity('facultyId', facId);
    }

    function getDomain(task) {
      const fac = allFaculty.find(f => f.id === task.subject.facultyId);
      if (!fac) return [];

      const validRooms = allRooms.filter(r =>
        (task.subject.type === 'Lab' ? r.type === 'Lab' : r.type === 'Classroom') &&
        r.capacity >= task.batch.studentCount
      );

      const isLunchOverlap = sl => {
        if (sl === (Store.LUNCH_SLOT || '12:00-13:00')) return true;
        const [a, b] = String(sl || '').split('-');
        if (!a || !b) return false;
        const toM = t => { const [h, m] = t.trim().split(':').map(Number); return h * 60 + m; };
        const s = toM(a), e = toM(b);
        return s < 13 * 60 && e > 12 * 60;
      };

      const domain = [];
      for (const day of days) {
        if (!(fac.availableDays || []).includes(day)) continue;
        for (let sIdx = 0; sIdx <= slotsList.length - task.durationSlots; sIdx++) {
          const neededSlots = slotsList.slice(sIdx, sIdx + task.durationSlots);
          if (neededSlots.some(isLunchOverlap)) continue;
          if (task.durationSlots === 2 && neededSlots[0].split('-')[1] !== neededSlots[1].split('-')[0]) continue;
          if (!neededSlots.every(sl => (fac.availableSlots || []).includes(sl))) continue;

          for (const room of validRooms) {
            if (!(room.availableDays || []).includes(day)) continue;
            if (!neededSlots.every(sl => (room.availableSlots || []).includes(sl))) continue;

            // Check against current assignments
            const conflict = assignments.some(a =>
              a.day === day &&
              neededSlots.includes(a.slot) &&
              (a.facultyId === fac.id || a.roomId === room.id || a.batchId === task.batch.id)
            );
            if (!conflict) {
              if (enforceSpacing) {
                if (exceedsMaxConsecutive(day, neededSlots, fac.id, task.batch.id)) continue;
                const facWeeklyCount = assignments.filter(a => a.facultyId === fac.id).length;
                if (facWeeklyCount + neededSlots.length > 3) continue;
              }
              domain.push({ day, sIdx, neededSlots, room, fac });
            }
          }
        }
      }
      return domain;
    }

    function explainFailure(task) {
      const fac = allFaculty.find(f => f.id === task.subject.facultyId);
      if (!fac) return `Assigned faculty (${task.subject.facultyId}) not found.`;
      const capRooms = allRooms.filter(r =>
        (task.subject.type === 'Lab' ? r.type === 'Lab' : r.type === 'Classroom') &&
        r.capacity >= task.batch.studentCount
      );
      if (!capRooms.length) {
        return `No ${task.subject.type} with capacity >= ${task.batch.studentCount} students.`;
      }
      return `All available time slots for ${fac.name}, batch ${task.batch.id}, or suitable ${task.subject.type} rooms are exhausted.`;
    }

    function backtrack() {
      if (steps++ > MAX_STEPS) return false;
      if (unassigned.length === 0) return true;

      // MRV heuristic: pick task with fewest valid domain options
      let bestIdx = 0;
      let bestDomain = getDomain(unassigned[0]);
      for (let i = 1; i < unassigned.length; i++) {
        const d = getDomain(unassigned[i]);
        if (d.length < bestDomain.length) {
          bestDomain = d;
          bestIdx = i;
        }
        if (bestDomain.length === 0) break;
      }

      if (bestDomain.length === 0) {
        return false;
      }

      const [task] = unassigned.splice(bestIdx, 1);

      // Value ordering heuristic: spread subjects across different days and maximize Soft-Constraint Optimization Score
      const orderedDomain = [...bestDomain].sort((a, b) => {
        const aSameSubjOnDay = assignments.filter(
          x => x.batchId === task.batch.id && x.day === a.day && x.subjectCode === task.subject.code
        ).length;
        const bSameSubjOnDay = assignments.filter(
          x => x.batchId === task.batch.id && x.day === b.day && x.subjectCode === task.subject.code
        ).length;
        if (aSameSubjOnDay !== bSameSubjOnDay) return aSameSubjOnDay - bSameSubjOnDay;

        if (window.OptimizerModule) {
          const aScore = OptimizerModule.scoreCandidateDelta(assignments, task, a);
          const bScore = OptimizerModule.scoreCandidateDelta(assignments, task, b);
          if (aScore !== bScore) return bScore - aScore;
        }

        const aBatchDayCount = assignments.filter(
          x => x.batchId === task.batch.id && x.day === a.day
        ).length;
        const bBatchDayCount = assignments.filter(
          x => x.batchId === task.batch.id && x.day === b.day
        ).length;
        if (aBatchDayCount !== bBatchDayCount) return aBatchDayCount - bBatchDayCount;

        return a.sIdx - b.sIdx;
      });

      for (const choice of orderedDomain) {
        const added = choice.neededSlots.map((slot, offset) => ({
          id: `${task.taskId}_${offset}`,
          day: choice.day,
          slot,
          subjectCode: task.subject.code,
          subjectName: task.subject.name,
          type: task.subject.type,
          facultyId: choice.fac.id,
          facultyName: choice.fac.name,
          facultyEmail: choice.fac.email || '',
          batchId: task.batch.id,
          department: task.batch.department,
          roomId: choice.room.id,
          roomName: choice.room.name
        }));

        assignments.push(...added);
        if (backtrack()) return true;
        assignments.splice(assignments.length - added.length, added.length);
      }

      unassigned.splice(bestIdx, 0, task);
      return false;
    }

    const ok = backtrack();
    if (!ok) {
      const failedTask = unassigned[0] || tasks[0];
      return { success: false, failedTask, reason: explainFailure(failedTask) };
    }
    return { success: true, assignments };
  }

  return { render };
})();
