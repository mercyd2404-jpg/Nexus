/**
 * Soft-Constraint Optimization Scoring Engine (Additive Layer)
 * Evaluates clash-free schedules on a 0–100 scale based on:
 * 1. Student Idle Gap Penalty (mid-day gaps sandwiched between two scheduled classes; excludes end-of-day & 12:00-13:00 lunch)
 * 2. Faculty Consecutive Lecture Fatigue Penalty (back-to-back lectures & 3+ consecutive teaching hours)
 */
const OptimizerModule = (() => {
  const STUDENT_GAP_PENALTY = 5;
  const FACULTY_BACK_TO_BACK_PENALTY = 3;
  const FACULTY_FATIGUE_3PLUS_PENALTY = 10;

  function getSchedSlots() {
    return (window.Store && Array.isArray(window.Store.DEFAULT_SLOTS))
      ? window.Store.DEFAULT_SLOTS
      : ['09:00-10:00', '10:00-11:00', '11:00-12:00', '13:00-14:00', '14:00-15:00', '15:00-16:00'];
  }

  function getDays() {
    return (window.Store && Array.isArray(window.Store.DAYS))
      ? window.Store.DAYS
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  }

  function evaluateSchedule(slotsInput) {
    const slots = Array.isArray(slotsInput)
      ? slotsInput.filter(s => !s.cancelled && String(s.status || '').toLowerCase() !== 'cancelled')
      : [];

    const schedSlots = getSchedSlots();
    const days = getDays();

    if (!slots.length) {
      return {
        score: 100,
        grade: 'Ready',
        totalPenalty: 0,
        studentGapCount: 0,
        studentGapPenalty: 0,
        studentIdleGaps: [],
        facultyFatigueCount: 0,
        facultyFatiguePenalty: 0,
        facultyFatigueWarnings: [],
        warnedSlotIds: new Set(),
        warnedGapKeys: new Set()
      };
    }

    // 1. Student Idle Gap Detection (sandwiched between first and last class of that day for each batch)
    const studentIdleGaps = [];
    const warnedGapKeys = new Set();
    const batches = Array.from(new Set(slots.map(s => s.batchId).filter(Boolean)));

    batches.forEach(batchId => {
      days.forEach(day => {
        const daySlots = slots.filter(s => s.batchId === batchId && s.day === day);
        if (daySlots.length < 2) return;

        const indices = daySlots
          .map(s => schedSlots.indexOf(s.slot))
          .filter(idx => idx !== -1)
          .sort((a, b) => a - b);

        if (indices.length < 2) return;
        const minIdx = indices[0];
        const maxIdx = indices[indices.length - 1];
        const occupiedSet = new Set(indices);

        for (let idx = minIdx + 1; idx < maxIdx; idx++) {
          if (!occupiedSet.has(idx)) {
            const gapSlot = schedSlots[idx];
            studentIdleGaps.push({
              batchId,
              day,
              slot: gapSlot,
              prevSlot: schedSlots[idx - 1],
              nextSlot: schedSlots[idx + 1],
              penalty: STUDENT_GAP_PENALTY
            });
            warnedGapKeys.add(`${batchId}__${day}__${gapSlot}`);
            warnedGapKeys.add(`${day}__${gapSlot}`);
          }
        }
      });
    });

    // 2. Faculty Consecutive Lecture Fatigue Detection (broken by 12:00-13:00 lunch break)
    const facultyFatigueWarnings = [];
    const warnedSlotIds = new Set();
    const facultyIds = Array.from(new Set(slots.map(s => s.facultyId).filter(Boolean)));

    const splitBlocks = () => {
      const blocks = [];
      let current = [];
      schedSlots.forEach((sl, idx) => {
        if (idx === 0) {
          current.push(sl);
          return;
        }
        const prevEnd = schedSlots[idx - 1].split('-')[1];
        const curStart = sl.split('-')[0];
        if (prevEnd === curStart) {
          current.push(sl);
        } else {
          blocks.push(current);
          current = [sl];
        }
      });
      if (current.length) blocks.push(current);
      return blocks;
    };

    const contiguousBlocks = splitBlocks();

    facultyIds.forEach(facId => {
      days.forEach(day => {
        const facDaySlots = slots.filter(s => s.facultyId === facId && s.day === day);
        if (facDaySlots.length < 2) return;
        const facName = facDaySlots[0]?.facultyName || facId;

        contiguousBlocks.forEach(block => {
          let streak = [];
          const flushStreak = () => {
            if (streak.length >= 3) {
              streak.forEach(s => warnedSlotIds.add(s.id));
              facultyFatigueWarnings.push({
                facultyId: facId,
                facultyName: facName,
                day,
                slots: streak.map(s => s.slot),
                slotIds: streak.map(s => s.id),
                severity: 'High',
                reason: `${streak.length} consecutive teaching hours without a break (${streak[0].slot} – ${streak[streak.length - 1].slot}).`,
                penalty: FACULTY_FATIGUE_3PLUS_PENALTY
              });
            } else if (streak.length === 2) {
              // Exclude single 2-hour Lab sessions from back-to-back lecture fatigue
              const sameLabTask = streak[0].type === 'Lab' && streak[1].type === 'Lab' && streak[0].subjectCode === streak[1].subjectCode && streak[0].batchId === streak[1].batchId;
              if (!sameLabTask) {
                streak.forEach(s => warnedSlotIds.add(s.id));
                facultyFatigueWarnings.push({
                  facultyId: facId,
                  facultyName: facName,
                  day,
                  slots: streak.map(s => s.slot),
                  slotIds: streak.map(s => s.id),
                  severity: 'Medium',
                  reason: `Back-to-back lectures (${streak[0].slot} & ${streak[1].slot}) without a buffer gap.`,
                  penalty: FACULTY_BACK_TO_BACK_PENALTY
                });
              }
            }
            streak = [];
          };

          block.forEach(slotLabel => {
            const match = facDaySlots.find(s => s.slot === slotLabel);
            if (match) streak.push(match);
            else flushStreak();
          });
          flushStreak();
        });
      });
    });

    const studentGapPenalty = studentIdleGaps.reduce((sum, g) => sum + g.penalty, 0);
    const facultyFatiguePenalty = facultyFatigueWarnings.reduce((sum, w) => sum + w.penalty, 0);
    const totalPenalty = studentGapPenalty + facultyFatiguePenalty;
    const score = Math.max(0, Math.min(100, 100 - totalPenalty));

    let grade = 'Optimal';
    if (score < 65) grade = 'Needs Tuning';
    else if (score < 80) grade = 'Fair';
    else if (score < 92) grade = 'Good';

    return {
      score,
      grade,
      totalPenalty,
      studentGapCount: studentIdleGaps.length,
      studentGapPenalty,
      studentIdleGaps,
      facultyFatigueCount: facultyFatigueWarnings.length,
      facultyFatiguePenalty,
      facultyFatigueWarnings,
      warnedSlotIds,
      warnedGapKeys
    };
  }

  /**
   * Fast incremental score delta for candidate assignment evaluation during CSP solving.
   * Higher score is better.
   */
  function scoreCandidateDelta(currentAssignments, task, choice) {
    const schedSlots = getSchedSlots();
    const { day, sIdx, neededSlots, fac } = choice;
    let delta = 0;

    // 1. Student batch compactness vs mid-day idle gap check
    const batchDayIndices = currentAssignments
      .filter(a => a.batchId === task.batch.id && a.day === day)
      .map(a => schedSlots.indexOf(a.slot))
      .filter(i => i !== -1);

    if (batchDayIndices.length > 0) {
      const beforeMin = Math.min(...batchDayIndices);
      const beforeMax = Math.max(...batchDayIndices);
      const beforeOccupied = new Set(batchDayIndices);
      let gapsBefore = 0;
      for (let i = beforeMin + 1; i < beforeMax; i++) {
        if (!beforeOccupied.has(i)) gapsBefore++;
      }

      const afterOccupied = new Set(batchDayIndices);
      for (let k = 0; k < neededSlots.length; k++) {
        afterOccupied.add(sIdx + k);
      }
      const afterArr = Array.from(afterOccupied);
      const afterMin = Math.min(...afterArr);
      const afterMax = Math.max(...afterArr);
      let gapsAfter = 0;
      for (let i = afterMin + 1; i < afterMax; i++) {
        if (!afterOccupied.has(i)) gapsAfter++;
      }

      // Reward closing an idle gap or staying compact; penalize introducing a new mid-day gap
      delta += (gapsBefore - gapsAfter) * STUDENT_GAP_PENALTY * 2;
      if (gapsAfter === gapsBefore && (beforeOccupied.has(sIdx - 1) || beforeOccupied.has(sIdx + neededSlots.length))) {
        delta += 2;
      }
    }

    // 2. Faculty consecutive lecture fatigue check on the same day
    const facDayOccupied = new Set(
      currentAssignments
        .filter(a => a.facultyId === fac.id && a.day === day)
        .map(a => a.slot)
    );
    neededSlots.forEach(sl => facDayOccupied.add(sl));

    const prevSlot = schedSlots[sIdx - 1];
    const nextSlot = schedSlots[sIdx + neededSlots.length];
    const sameHalfPrev = prevSlot && prevSlot.split('-')[1] === neededSlots[0].split('-')[0];
    const sameHalfNext = nextSlot && neededSlots[neededSlots.length - 1].split('-')[1] === nextSlot.split('-')[0];

    const adjCount = (sameHalfPrev && facDayOccupied.has(prevSlot) ? 1 : 0) +
                     (sameHalfNext && facDayOccupied.has(nextSlot) ? 1 : 0);

    if (adjCount >= 2 || (adjCount === 1 && neededSlots.length >= 2)) {
      delta -= FACULTY_FATIGUE_3PLUS_PENALTY;
    } else if (adjCount === 1 && task.subject.type !== 'Lab') {
      delta -= FACULTY_BACK_TO_BACK_PENALTY;
    }

    return delta;
  }

  function openBreakdownModal(slotsInput) {
    if (!window.UI) return;
    const slots = Array.isArray(slotsInput)
      ? slotsInput
      : ((window.Store && Store.getAll('timetables')[0]?.slots) || []);
    const report = evaluateSchedule(slots);

    const badgeClass = report.score >= 85 ? 'badge-success' : (report.score >= 65 ? 'badge-warning' : 'badge-danger');

    UI.openModal(
      'Soft-Constraint Optimization Score Breakdown',
      `
        <div class="opt-score-hero">
          <div>
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:var(--text-muted);">Optimization Quality Score</div>
            <div style="font-size:32px;font-weight:700;font-family:'Plus Jakarta Sans',sans-serif;line-height:1.1;margin-top:4px;">
              ${report.score}<span style="font-size:16px;color:var(--text-muted);">/100</span>
            </div>
          </div>
          <span class="badge ${badgeClass}" style="font-size:13px;padding:6px 12px;">${UI.escapeHtml(report.grade)} • -${report.totalPenalty} Penalty Pts</span>
        </div>

        <div class="grid-2" style="margin-top:14px;margin-bottom:14px;">
          <div class="opt-metric-box">
            <div style="font-weight:700;font-size:13.5px;">Student Idle Gaps Detected</div>
            <div style="font-size:22px;font-weight:700;margin:4px 0;">${report.studentGapCount} <span style="font-size:12px;font-weight:500;color:var(--text-muted);">(-${report.studentGapPenalty} pts)</span></div>
            <div style="font-size:12px;color:var(--text-muted);">Mid-day free gaps sandwiched between two classes (excludes 12:00–13:00 lunch &amp; end-of-day).</div>
          </div>
          <div class="opt-metric-box">
            <div style="font-weight:700;font-size:13.5px;">Faculty Fatigue Warnings</div>
            <div style="font-size:22px;font-weight:700;margin:4px 0;">${report.facultyFatigueCount} <span style="font-size:12px;font-weight:500;color:var(--text-muted);">(-${report.facultyFatiguePenalty} pts)</span></div>
            <div style="font-size:12px;color:var(--text-muted);">Back-to-back lectures or 3+ consecutive teaching hours on the same day.</div>
          </div>
        </div>

        ${report.studentIdleGaps.length ? `
          <div style="margin-bottom:12px;">
            <strong style="font-size:13px;">Student Idle Gap Details:</strong>
            <ul style="margin:6px 0 0 18px;font-size:12.5px;color:var(--text-muted);">
              ${report.studentIdleGaps.slice(0, 8).map(g => `
                <li><strong>${UI.escapeHtml(g.batchId)}</strong> on ${UI.escapeHtml(g.day)} at <code>${UI.escapeHtml(g.slot)}</code> (between ${UI.escapeHtml(g.prevSlot)} and ${UI.escapeHtml(g.nextSlot)}) — -${g.penalty} pts</li>
              `).join('')}
            </ul>
          </div>
        ` : '<div class="alert alert-success" style="margin-bottom:10px;">✓ 0 Student Idle Gaps detected — daily schedules are compact around the 12:00–13:00 lunch break.</div>'}

        ${report.facultyFatigueWarnings.length ? `
          <div>
            <strong style="font-size:13px;">Faculty Consecutive Fatigue Details:</strong>
            <ul style="margin:6px 0 0 18px;font-size:12.5px;color:var(--text-muted);">
              ${report.facultyFatigueWarnings.slice(0, 8).map(w => `
                <li><strong>${UI.escapeHtml(w.facultyName)}</strong> (${UI.escapeHtml(w.day)}): ${UI.escapeHtml(w.reason)} — -${w.penalty} pts</li>
              `).join('')}
            </ul>
          </div>
        ` : '<div class="alert alert-success" style="margin-bottom:0;">✓ 0 Faculty Back-to-Back Fatigue warnings detected.</div>'}
      `,
      `<button type="button" class="btn btn-primary" onclick="UI.closeModal()">Close</button>`
    );
  }

  return {
    evaluateSchedule,
    scoreCandidateDelta,
    openBreakdownModal
  };
})();
window.OptimizerModule = OptimizerModule;
