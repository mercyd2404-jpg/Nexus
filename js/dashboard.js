/**
 * Module 1: Admin Dashboard
 */
const DashboardModule = (() => {
  function render(container) {
    const depts = Store.getAll('departments');
    const faculty = Store.getAll('faculty');
    const subjects = Store.getAll('subjects');
    const batches = Store.getAll('batches');
    const rooms = Store.getAll('rooms');
    const timetables = Store.getAll('timetables');
    const conflicts = Store.getAll('conflicts');
    const activities = Store.getAll('activities');

    const selectedDay = Store.getSelectedDay ? Store.getSelectedDay() : Store.DAYS[0];
    const dayIdx = Store.DAYS.indexOf(selectedDay);
    const adminDay = window.FreeTimeFinder
      ? FreeTimeFinder.analyzeAdminDay({ dayName: selectedDay, now: new Date() })
      : { isToday: false, dayName: selectedDay, totalClasses: 0, completedClasses: 0, upcomingClasses: 0 };

    let scheduledCount = 0;
    let unscheduledCount = 0;
    timetables.forEach(tt => {
      scheduledCount += (tt.slots || []).length;
      unscheduledCount += (tt.unscheduled || []).length;
    });

    const optReport = window.OptimizerModule
      ? OptimizerModule.evaluateSchedule(timetables[0]?.slots || [])
      : { score: 100, grade: 'Optimal', studentGapCount: 0, facultyFatigueCount: 0 };

    const kpis = [
      { label: adminDay.isToday ? 'Classes Today' : `Classes on ${selectedDay}`, value: adminDay.totalClasses, sub: `${adminDay.completedClasses} Completed • ${adminDay.upcomingClasses} Upcoming`, icon: '📅' },
      { label: 'Optimization Score', value: `${optReport.score}/100`, sub: `${optReport.studentGapCount} Idle Gaps • ${optReport.facultyFatigueCount} Fatigue Warn`, icon: '✨' },
      { label: 'Total Departments', value: depts.length, icon: '🏛️' },
      { label: 'Total Faculty', value: faculty.length, icon: '👩‍🏫' },
      { label: 'Total Subjects', value: subjects.length, icon: '📚' },
      { label: 'Student Batches', value: batches.length, icon: '🎓' },
      { label: 'Classrooms & Labs', value: rooms.length, icon: '🏫' },
      { label: 'Detected Conflicts', value: conflicts.length, icon: '⚠️' }
    ];

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 18px;">
          <div style="font-size:13.5px;font-weight:600;color:var(--text);">
            Daily Snapshot: <span style="color:var(--primary);">${UI.escapeHtml(selectedDay)}</span>
            <span class="badge badge-success" style="margin-left:8px;">${adminDay.completedClasses} Completed</span>
            <span class="badge badge-primary" style="margin-left:4px;">${adminDay.upcomingClasses} Upcoming</span>
          </div>
          <div class="day-selector-bar">
            <button type="button" class="btn btn-outline btn-xs" id="dashPrevDayBtn" ${dayIdx <= 0 ? 'disabled' : ''}>← Prev</button>
            <select class="form-control form-control-sm" id="dashDaySelect">
              ${Store.DAYS.map(d => `<option value="${d}" ${d === selectedDay ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline btn-xs" id="dashTodayBtn">Today</button>
            <button type="button" class="btn btn-outline btn-xs" id="dashNextDayBtn" ${dayIdx >= Store.DAYS.length - 1 ? 'disabled' : ''}>Next →</button>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        ${kpis.map(k => `
          <div class="kpi-card">
            <div>
              <div class="kpi-label">${k.label}</div>
              <div class="kpi-value">${k.value}</div>
              ${k.sub ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">${k.sub}</div>` : ''}
            </div>
            <div class="kpi-icon">${k.icon}</div>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Quick Actions</div>
        </div>
        <div class="card-body" style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="App.navigate('generate')">⚡ Generate Timetable</button>
          <button class="btn btn-outline" onclick="App.navigate('timetable')">📅 View Timetable</button>
          <button class="btn btn-outline" onclick="App.navigate('csv-upload')">📁 Upload CSV</button>
          <button class="btn btn-outline" onclick="App.navigate('conflict-detection')">🔍 Check Conflicts</button>
          <button class="btn btn-outline" onclick="App.navigate('conflict-resolution')">🛠️ Auto-Resolve Conflicts</button>
          <button class="btn btn-outline" id="dashExportPdfBtn"><span class="material-symbols-outlined" style="font-size:16px;">picture_as_pdf</span> Export PDF</button>
          <button class="btn btn-outline" id="dashExportIcsBtn"><span class="material-symbols-outlined" style="font-size:16px;">event</span> Export .ICS</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Department Statistics (Subjects &amp; Batches)</div>
          </div>
          <div class="card-body">
            <canvas id="deptChart" height="220"></canvas>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Weekly Timetable Overview (Classes per Day)</div>
          </div>
          <div class="card-body">
            <canvas id="weeklyChart" height="220"></canvas>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Scheduling &amp; Conflict Status</div>
          </div>
          <div class="card-body">
            <p style="margin-bottom:10px;">
              <strong>Active Timetables:</strong> ${timetables.length}
              <span class="badge ${timetables.length ? 'badge-success' : 'badge-warning'}" style="margin-left:8px;">
                ${timetables.length ? 'Validated' : 'Not Generated'}
              </span>
            </p>
            <p style="margin-bottom:10px;">
              <strong>Conflict Status:</strong>
              <span class="badge ${conflicts.length === 0 ? 'badge-success' : 'badge-danger'}" style="margin-left:8px;">
                ${conflicts.length === 0 ? '0 Conflicts (Healthy)' : `${conflicts.length} Conflict(s) Detected`}
              </span>
            </p>
            <p style="margin-bottom:10px;">
              <strong>Optimization Quality:</strong>
              <span class="badge ${optReport.score >= 85 ? 'badge-success' : 'badge-warning'}" style="margin-left:8px;">
                ${optReport.score}/100 (${UI.escapeHtml(optReport.grade)})
              </span>
              <button type="button" class="btn btn-outline btn-xs" style="margin-left:8px;" id="dashOptBreakdownBtn">View Breakdown</button>
            </p>
            <p style="color:var(--text-muted);font-size:13px;">
              Student Idle Gaps: <strong>${optReport.studentGapCount}</strong> • Faculty Fatigue Warnings: <strong>${optReport.facultyFatigueCount}</strong>
            </p>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Recent Activity</div>
          </div>
          <div class="card-body" style="max-height:220px;overflow-y:auto;">
            ${activities.length ? activities.slice(0, 6).map(a => `
              <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;">
                <strong>${UI.escapeHtml(a.action)}</strong>
                <div style="color:var(--text-muted);font-size:12px;">${UI.escapeHtml(a.detail)}</div>
              </div>
            `).join('') : '<div class="empty-state">No recent activity</div>'}
          </div>
        </div>
      </div>

      ${window.DemoShowcase ? DemoShowcase.renderFutureErpBanner() : ''}
    `;

    drawBarChart('deptChart', depts.map(d => d.code), [
      { label: 'Subjects', color: '#3563E9', data: depts.map(d => subjects.filter(s => s.department === d.code).length) },
      { label: 'Batches', color: '#006780', data: depts.map(d => batches.filter(b => b.department === d.code).length) }
    ]);

    const dayCounts = Store.DAYS.map(day => {
      let c = 0;
      timetables.forEach(tt => {
        c += (tt.slots || []).filter(s => s.day === day).length;
      });
      return c;
    });
    drawBarChart('weeklyChart', Store.DAYS.map(d => d.slice(0, 3)), [
      { label: 'Classes', color: '#0F766E', data: dayCounts }
    ]);

    document.getElementById('dashPrevDayBtn').onclick = () => {
      if (dayIdx > 0) {
        Store.setSelectedDay(Store.DAYS[dayIdx - 1]);
        render(container);
      }
    };
    document.getElementById('dashNextDayBtn').onclick = () => {
      if (dayIdx < Store.DAYS.length - 1) {
        Store.setSelectedDay(Store.DAYS[dayIdx + 1]);
        render(container);
      }
    };
    document.getElementById('dashTodayBtn').onclick = () => {
      Store.setSelectedDay(Store.getTodayDayName());
      render(container);
    };
    document.getElementById('dashDaySelect').onchange = e => {
      Store.setSelectedDay(e.target.value);
      render(container);
    };

    const masterSlots = timetables[0]?.slots || [];
    document.getElementById('dashExportPdfBtn').onclick = () => {
      ExportModule.exportTimetablePDF(masterSlots, {
        role: 'admin',
        scope: 'Institutional Master Schedule'
      });
    };
    document.getElementById('dashExportIcsBtn').onclick = () => {
      ExportModule.exportTimetableICS(masterSlots, {
        role: 'admin',
        scope: 'Institutional_Master'
      });
    };
    const dashOptBtn = document.getElementById('dashOptBreakdownBtn');
    if (dashOptBtn) {
      dashOptBtn.onclick = () => {
        if (window.OptimizerModule) OptimizerModule.openBreakdownModal(masterSlots);
      };
    }
  }

  function drawBarChart(canvasId, labels, series) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.parentElement.clientWidth - 10;
    const height = 210;
    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);
    if (!labels.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px Inter, sans-serif';
      ctx.fillText('No data available', 20, 40);
      return;
    }

    const pad = { top: 20, right: 16, bottom: 32, left: 32 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;
    const maxVal = Math.max(1, ...series.flatMap(s => s.data));

    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + chartH);
    ctx.lineTo(pad.left + chartW, pad.top + chartH);
    ctx.stroke();

    const groupW = chartW / labels.length;
    const barW = Math.min(28, (groupW - 14) / series.length);

    labels.forEach((lbl, i) => {
      const gx = pad.left + i * groupW + (groupW - barW * series.length) / 2;
      series.forEach((s, j) => {
        const val = s.data[i] || 0;
        const bh = (val / maxVal) * (chartH - 10);
        const x = gx + j * barW;
        const y = pad.top + chartH - bh;
        ctx.fillStyle = s.color;
        ctx.fillRect(x, y, barW - 2, bh);

        ctx.fillStyle = '#0f172a';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(val), x + (barW - 2) / 2, y - 4);
      });

      ctx.fillStyle = '#64748b';
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, pad.left + i * groupW + groupW / 2, height - 10);
    });
  }

  return { render };
})();
