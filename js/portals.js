/**
 * Role-Specific Portals: Student Portal (Smart Free-Time & Opportunity Finder) & Faculty Portal
 */
const PortalModule = (() => {
  let studentSelectedDay = null;
  let studentActiveTab = 'overview'; // 'overview' | 'planner' | 'project' | 'events' | 'weekly'
  let eventCategoryFilter = 'All';
  let plannerPreviewSlotId = null;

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
            ${(Store.DISPLAY_SLOTS || Store.DEFAULT_SLOTS).map(timeSlot => {
              if (timeSlot === (Store.LUNCH_SLOT || '12:00-13:00')) {
                return `
                  <tr class="tt-lunch-row">
                    <td class="tt-time-col">${timeSlot}</td>
                    <td colspan="${Store.DAYS.length}" class="tt-lunch-banner">
                      🍽️ LUNCH BREAK (12:00 PM – 1:00 PM)
                    </td>
                  </tr>
                `;
              }
              return `
              <tr>
                <td class="tt-time-col">${timeSlot}</td>
                ${Store.DAYS.map(day => {
                  const cellSlots = slots.filter(s => s.day === day && s.slot === timeSlot);
                  return `<td>
                    ${cellSlots.length ? cellSlots.map(cs => `
                      <div class="tt-slot-card ${cs.type === 'Lab' ? 'lab' : ''}" data-portal-slot-id="${UI.escapeHtml(cs.id)}">
                        <div class="tt-slot-title">${UI.escapeHtml(cs.subjectCode)} — ${UI.escapeHtml(cs.subjectName)}</div>
                        <div class="tt-slot-meta">${UI.escapeHtml(cs.facultyName)}</div>
                        <div class="tt-slot-meta">${UI.escapeHtml(cs.roomName)} • ${UI.escapeHtml(cs.batchId)}</div>
                      </div>
                    `).join('') : '<div class="tt-free-slot">Free / Self-Study Slot</div>'}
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

  function bindSlotClicks(container, slots) {
    container.querySelectorAll('[data-portal-slot-id]').forEach(card => {
      card.onclick = () => {
        const slot = slots.find(s => s.id === card.dataset.portalSlotId);
        openReadOnlySlotModal(slot);
      };
    });
  }

  function statusBadgeClass(status) {
    switch (status) {
      case 'Completed': return 'badge-success';
      case 'Ongoing': return 'badge-info';
      case 'Cancelled': return 'badge-danger';
      default: return 'badge-primary';
    }
  }

  function priorityBadgeClass(priority) {
    if (priority === 'High') return 'badge-danger';
    if (priority === 'Medium') return 'badge-warning';
    return 'badge-info';
  }

  function renderStudent(container) {
    const profile = window.AuthModule ? window.AuthModule.getProfile() : null;
    const planner = window.AuthModule ? window.AuthModule.getStudentPlanner() : {
      completed: {},
      dismissed: {},
      activeId: null,
      interests: [],
      project: null,
      savedEvents: {},
      registeredEvents: {},
      acceptedPlans: {},
      demoActive: false
    };

    const demoActive = Boolean(planner.demoActive);
    const demoData = demoActive ? FreeTimeFinder.getDemoDataset() : null;

    const studentName = demoActive ? demoData.student.name : (profile?.name || 'Student');
    const studentEmail = profile?.email || '';
    const allBatches = Store.getAll('batches');
    const fallbackBatch = allBatches.find(b => b.id === 'BAT-CS3C')?.id || allBatches[0]?.id || 'BAT-CS3C';
    const batchId = demoActive ? demoData.student.batch : (profile?.batch || fallbackBatch);
    const deptLabel = demoActive ? `${demoData.student.department} • Sem ${demoData.student.semester}` : '';
    const now = new Date();

    if (!Store.DAYS.includes(studentSelectedDay)) {
      studentSelectedDay = Store.getSelectedDay();
    }
    studentSelectedDay = Store.getSelectedDay();

    const todayFormatted = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
    const greeting = FreeTimeFinder.getGreeting(now);

    const analysis = FreeTimeFinder.analyzeDay({ batchId, dayName: studentSelectedDay, now, demoActive });
    const oppResult = FreeTimeFinder.generateOpportunities({ analysis, planner, demoActive });
    const { recommendations, byFreePeriod, events, project, interests } = oppResult;
    const notifications = FreeTimeFinder.buildNotifications({ project, events, planner, demoActive });

    const pendingTasks = (project?.tasks || []).filter(t => !t.done);
    const activeOpportunitiesCount = recommendations.filter(r => !r.completed).length;

    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const weeklyBatchSlots = (activeTT?.slots || []).filter(
      s => batchId && (s.batchId || '').toLowerCase() === batchId.toLowerCase()
    );
    const dayIdx = Store.DAYS.indexOf(studentSelectedDay);

    const updatePlanner = async mutator => {
      const nextPlanner = {
        completed: { ...(planner.completed || {}) },
        dismissed: { ...(planner.dismissed || {}) },
        activeId: planner.activeId || null,
        interests: [...(planner.interests || [])],
        project: planner.project ? JSON.parse(JSON.stringify(planner.project)) : null,
        savedEvents: { ...(planner.savedEvents || {}) },
        registeredEvents: { ...(planner.registeredEvents || {}) },
        acceptedPlans: JSON.parse(JSON.stringify(planner.acceptedPlans || {})),
        demoActive: Boolean(planner.demoActive)
      };
      mutator(nextPlanner);
      if (window.AuthModule) {
        await window.AuthModule.saveStudentPlanner(nextPlanner);
      }
      renderStudent(container);
    };

    const ensureEditableProject = nextPlanner => {
      if (!nextPlanner.project) {
        nextPlanner.project = demoActive
          ? JSON.parse(JSON.stringify(FreeTimeFinder.getDemoDataset().project))
          : {
              isDemo: false,
              title: 'Academic Project',
              guide: 'Project Guide',
              nextReview: 'TBD',
              lastMeeting: 'Not recorded',
              tasks: [],
              notes: [],
              reminders: []
            };
      }
      return nextPlanner.project;
    };

    const renderFreeDurationPills = () => {
      if (!analysis.freePeriods.length) {
        return '<span class="smart-muted">No free periods detected</span>';
      }
      return analysis.freePeriods
        .map(fp => `<span class="smart-dur-pill">${UI.escapeHtml(fp.startLabel)} – ${UI.escapeHtml(fp.endLabel)} (${FreeTimeFinder.formatDuration(fp.durationMins)})</span>`)
        .join('');
    };

    const renderOverviewTab = () => `
      <!-- 4 Summary Cards -->
      <div class="smart-kpi-4">
        <div class="card smart-summary-card">
          <div class="card-body">
            <div class="smart-summary-label">${analysis.isToday ? 'Classes Today' : `Classes on ${UI.escapeHtml(studentSelectedDay)}`}</div>
            <div class="smart-summary-value">${analysis.summary.totalClasses}</div>
            <div class="smart-summary-stats">
              <span class="badge badge-success">${analysis.summary.completedClasses} Completed</span>
              <span class="badge badge-primary">${analysis.summary.upcomingClasses} Upcoming</span>
            </div>
          </div>
        </div>

        <div class="card smart-summary-card">
          <div class="card-body">
            <div class="smart-summary-label">${analysis.isToday ? 'Total Free Time Today' : `Total Free Time (${UI.escapeHtml(studentSelectedDay)})`}</div>
            <div class="smart-summary-value">${FreeTimeFinder.formatDuration(analysis.summary.totalFreeMins)}</div>
            <div class="smart-summary-stats">
              <span class="badge badge-info">${analysis.summary.freePeriodCount} Free Period${analysis.summary.freePeriodCount === 1 ? '' : 's'}</span>
            </div>
            <div class="smart-dur-pills">${renderFreeDurationPills()}</div>
          </div>
        </div>

        <div class="card smart-summary-card">
          <div class="card-body">
            <div class="smart-summary-label">Upcoming Opportunities</div>
            <div class="smart-summary-value">${activeOpportunitiesCount}</div>
            <div class="smart-summary-stats">
              <span class="badge badge-info">${events.length} Campus Event${events.length === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>

        <div class="card smart-summary-card">
          <div class="card-body">
            <div class="smart-summary-label">Pending Project Tasks</div>
            <div class="smart-summary-value">${pendingTasks.length}</div>
            <div class="smart-summary-stats">
              ${project
                ? `<span class="badge badge-warning">Review: ${UI.escapeHtml(project.nextReview)}</span>`
                : '<span class="smart-muted">No active project</span>'}
            </div>
          </div>
        </div>
      </div>

      ${notifications.length ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">🔔 Smart Reminders &amp; Notifications</div>
            <span class="badge badge-info">${notifications.length} Active</span>
          </div>
          <div class="card-body smart-notif-list">
            ${notifications.map(n => `
              <div class="alert alert-${n.type}" style="margin-bottom:0;">
                <strong>${UI.escapeHtml(n.title)}:</strong> ${UI.escapeHtml(n.detail)}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Daily Timetable Timeline -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daily Timetable Timeline — ${UI.escapeHtml(studentSelectedDay)}${demoActive ? ' (Demo • CSE A)' : ''}</div>
          <span class="badge badge-info">Auto Free-Period Detection</span>
        </div>
        <div class="card-body">
          ${!analysis.hasTimetable ? `
            <div class="empty-state">
              <div class="empty-state-icon">📅</div>
              <h3>No Timetable Published Yet</h3>
              <p>Once an administrator generates a timetable for <strong>${UI.escapeHtml(batchId || 'your batch')}</strong>, your schedule and opportunities will appear here — or click <strong>Load Demo Data</strong> above to preview the full hackathon journey.</p>
            </div>
          ` : !analysis.timeline.length ? `
            <div class="empty-state">
              <div class="empty-state-icon">✨</div>
              <h3>No Classes Scheduled on ${UI.escapeHtml(studentSelectedDay)}</h3>
              <p>Switch days or explore campus opportunities in the tabs above.</p>
            </div>
          ` : `
            <div class="smart-timeline">
              ${analysis.timeline.map(item => {
                if (item.kind === 'break') {
                  return `
                    <div class="smart-timeline-item is-break">
                      <div class="smart-time-col">
                        <div class="smart-time-range">${UI.escapeHtml(item.startLabel)} – ${UI.escapeHtml(item.endLabel)}</div>
                        <div class="smart-time-dur">${FreeTimeFinder.formatDuration(item.durationMins)}</div>
                      </div>
                      <div class="smart-item-body">
                        <div class="smart-item-top">
                          <div class="smart-item-title">🍽️ ${UI.escapeHtml(item.title)}</div>
                          <span class="badge badge-warning">Institutional Break</span>
                        </div>
                      </div>
                    </div>
                  `;
                }
                if (item.kind === 'class') {
                  const isCancelled = item.status === 'Cancelled';
                  return `
                    <div class="smart-timeline-item ${isCancelled ? 'is-cancelled' : 'is-class'}">
                      <div class="smart-time-col">
                        <div class="smart-time-range">${UI.escapeHtml(item.startLabel)} – ${UI.escapeHtml(item.endLabel)}</div>
                        <div class="smart-time-dur">${FreeTimeFinder.formatDuration(item.durationMins)}</div>
                      </div>
                      <div class="smart-item-body">
                        <div class="smart-item-top">
                          <div class="smart-item-title">${UI.escapeHtml(item.subjectCode)} — ${UI.escapeHtml(item.subjectName)}</div>
                          <span class="badge ${statusBadgeClass(item.status)}">${UI.escapeHtml(item.status)}</span>
                        </div>
                        <div class="smart-item-meta">
                          ${item.facultyName ? `<span>👩‍🏫 ${UI.escapeHtml(item.facultyName)}</span>` : ''}
                          <span>🏫 ${UI.escapeHtml(item.roomName)}</span>
                          <span>🎓 ${UI.escapeHtml(item.batchId)}</span>
                        </div>
                      </div>
                    </div>
                  `;
                }
                const topRec = (byFreePeriod[item.id] || []).find(r => !r.completed) || (byFreePeriod[item.id] || [])[0];
                return `
                  <div class="smart-timeline-item is-free">
                    <div class="smart-time-col">
                      <div class="smart-time-range">${UI.escapeHtml(item.startLabel)} – ${UI.escapeHtml(item.endLabel)}</div>
                      <div class="smart-time-dur">${FreeTimeFinder.formatDuration(item.durationMins)}</div>
                    </div>
                    <div class="smart-item-body">
                      <div class="smart-item-top">
                        <div class="smart-item-title">FREE PERIOD</div>
                        <span class="badge badge-info">Opportunity</span>
                      </div>
                      <div class="smart-suggestion-line">
                        ${topRec
                          ? `💡 <strong>Suggested:</strong> ${UI.escapeHtml(topRec.title)} (${FreeTimeFinder.formatDuration(topRec.durationMins)}) — ${UI.escapeHtml(topRec.reason)}`
                          : '💡 Open window available for self-study, campus activities, or a recharge break.'}
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>

      <!-- Opportunities For You -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Opportunities For You</div>
          <span class="badge badge-primary">${activeOpportunitiesCount} Active Across All Categories</span>
        </div>
        <div class="card-body">
          ${!recommendations.length ? `
            <div class="empty-state" style="padding:24px;">
              <p>No active opportunities for ${UI.escapeHtml(studentSelectedDay)}. Load Demo Data or switch to a day with free periods.</p>
            </div>
          ` : `
            <div class="smart-rec-grid">
              ${recommendations.map(rec => {
                const isActive = planner.activeId === rec.id && !rec.completed;
                return `
                  <div class="smart-rec-card ${rec.completed ? 'is-completed' : ''} ${isActive ? 'is-active' : ''}">
                    <div class="smart-rec-header">
                      <span class="badge badge-primary">${rec.icon || '✨'} ${UI.escapeHtml(rec.category)}</span>
                      <div style="display:flex;gap:4px;align-items:center;">
                        ${rec.isDemo ? '<span class="badge badge-warning">DEMO DATA</span>' : ''}
                        <span class="badge ${priorityBadgeClass(rec.priority)}">${UI.escapeHtml(rec.priority)}</span>
                      </div>
                    </div>
                    <h4 class="smart-rec-title">${UI.escapeHtml(rec.title)}</h4>
                    <p class="smart-rec-reason">${UI.escapeHtml(rec.reason)}</p>
                    <div class="smart-rec-meta">
                      <span>⏱️ ${FreeTimeFinder.formatDuration(rec.durationMins)}</span>
                      <span>🕒 ${UI.escapeHtml(rec.timeWindow || rec.suggestedStart)}</span>
                      ${rec.venue ? `<span>📍 ${UI.escapeHtml(rec.venue)}</span>` : ''}
                    </div>
                    <div class="smart-rec-actions">
                      ${rec.completed ? `
                        <span class="badge badge-success">✓ Completed</span>
                      ` : `
                        <button type="button" class="btn btn-primary btn-xs" data-opp-action="${UI.escapeHtml(rec.id)}" data-target-tab="${UI.escapeHtml(rec.targetTab || '')}">
                          ${isActive ? '● In Progress' : UI.escapeHtml(rec.actionLabel || 'Start Activity')}
                        </button>
                        <button type="button" class="btn btn-success btn-xs" data-rec-complete="${UI.escapeHtml(rec.id)}">✓ Complete</button>
                      `}
                      <button type="button" class="btn btn-outline btn-xs" data-rec-dismiss="${UI.escapeHtml(rec.id)}">Skip</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    const renderPlannerTab = () => `
      <div class="card">
        <div class="card-header">
          <div class="card-title">My Free-Time Planner</div>
          <span class="badge badge-info">Balanced Multi-Category Scheduling</span>
        </div>
        <div class="card-body">
          ${!analysis.freePeriods.length ? `
            <div class="empty-state">
              <p>No free periods detected on ${UI.escapeHtml(studentSelectedDay)}.</p>
            </div>
          ` : `
            <div class="smart-utilizer-list">
              ${analysis.freePeriods.map(fp => {
                const slotRecs = byFreePeriod[fp.id] || [];
                const acceptedList = (planner.acceptedPlans || {})[fp.id] || [];
                const showPreview = plannerPreviewSlotId === fp.id;
                const suggestedPlan = showPreview ? FreeTimeFinder.buildSlotPlan(fp, slotRecs) : [];
                const fittingEvents = events.filter(ev =>
                  ev.durationMins <= fp.durationMins &&
                  (typeof ev.startMin !== 'number' || (ev.startMin >= fp.startMin && ev.endMin <= fp.endMin))
                );

                return `
                  <div class="smart-planner-block">
                    <div class="smart-utilizer-item">
                      <div class="smart-utilizer-main">
                        <div class="smart-utilizer-time">
                          <strong>${UI.escapeHtml(fp.startLabel)} – ${UI.escapeHtml(fp.endLabel)}</strong>
                          <span class="badge badge-info">${FreeTimeFinder.formatDuration(fp.durationMins)}</span>
                          ${fittingEvents.length ? `<span class="badge badge-success">${fittingEvents.length} Event(s) Fit</span>` : ''}
                        </div>
                        <div class="smart-utilizer-details">
                          ${slotRecs.length
                            ? `Available options: ${slotRecs.slice(0, 3).map(r => `<strong>${UI.escapeHtml(r.title)}</strong> (${r.durationMins}m)`).join(' • ')}`
                            : 'Open window available'}
                        </div>
                      </div>
                      <button type="button" class="btn btn-primary btn-sm" data-find-plan="${UI.escapeHtml(fp.id)}">
                        ✨ Find Best Opportunities
                      </button>
                    </div>

                    ${showPreview ? `
                      <div class="smart-plan-preview">
                        <div class="smart-plan-preview-header">
                          <strong>Suggested Plan for ${UI.escapeHtml(fp.startLabel)} – ${UI.escapeHtml(fp.endLabel)}</strong>
                          <button type="button" class="btn btn-success btn-xs" data-save-plan="${UI.escapeHtml(fp.id)}">Save Entire Plan</button>
                        </div>
                        <div class="smart-plan-steps">
                          ${suggestedPlan.map(step => `
                            <div class="smart-plan-step">
                              <div>
                                <div class="smart-time-range">${UI.escapeHtml(step.startLabel)} – ${UI.escapeHtml(step.endLabel)} (${step.durationMins}m)</div>
                                <div><strong>${UI.escapeHtml(step.title)}</strong> <span class="badge badge-primary">${UI.escapeHtml(step.category)}</span></div>
                                <div class="smart-muted">${UI.escapeHtml(step.reason)}</div>
                              </div>
                              <button type="button" class="btn btn-outline btn-xs" data-accept-step="${UI.escapeHtml(fp.id)}::${UI.escapeHtml(step.id)}">Accept Activity</button>
                            </div>
                          `).join('')}
                        </div>
                      </div>
                    ` : ''}

                    ${acceptedList.length ? `
                      <div class="smart-accepted-plan">
                        <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">✓ Saved Personal Plan:</div>
                        ${acceptedList.map(item => `
                          <div class="smart-plan-step ${item.completed ? 'is-completed' : ''}">
                            <div>
                              <span class="smart-time-range">${UI.escapeHtml(item.startLabel)} – ${UI.escapeHtml(item.endLabel)}</span> •
                              <strong>${UI.escapeHtml(item.title)}</strong>
                            </div>
                            <div style="display:flex;gap:6px;">
                              ${item.completed
                                ? '<span class="badge badge-success">Completed</span>'
                                : `<button type="button" class="btn btn-success btn-xs" data-complete-plan-item="${UI.escapeHtml(fp.id)}::${UI.escapeHtml(item.id)}">Mark Completed</button>`}
                              <button type="button" class="btn btn-outline btn-xs" data-remove-plan-item="${UI.escapeHtml(fp.id)}::${UI.escapeHtml(item.id)}">Remove</button>
                            </div>
                          </div>
                        `).join('')}
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    const renderProjectTab = () => {
      const activeProj = project || {
        isDemo: false,
        title: 'No Project Configured Yet',
        guide: 'Not assigned',
        nextReview: 'TBD',
        lastMeeting: 'Not recorded',
        tasks: [],
        notes: [],
        reminders: []
      };
      const doneCount = (activeProj.tasks || []).filter(t => t.done).length;
      const totalProjTasks = (activeProj.tasks || []).length;

      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">My Project Progress — ${UI.escapeHtml(activeProj.title)}</div>
              <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
                Guide: <strong>${UI.escapeHtml(activeProj.guide)}</strong> • Next Review: <strong>${UI.escapeHtml(activeProj.nextReview)}</strong> • Last Meeting: <strong>${UI.escapeHtml(activeProj.lastMeeting)}</strong>
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              ${activeProj.isDemo ? '<span class="badge badge-warning">DEMO DATA</span>' : ''}
              <span class="badge badge-primary">${doneCount}/${totalProjTasks} Tasks Completed</span>
            </div>
          </div>
          <div class="card-body">
            ${analysis.freePeriods.length && pendingTasks.length ? `
              <div class="alert alert-info">
                <strong>💡 Free-Time Project Tip:</strong> Your project review (${UI.escapeHtml(activeProj.nextReview)}) is approaching. You have a <strong>${FreeTimeFinder.formatDuration(analysis.freePeriods[0].durationMins)}</strong> free period at <strong>${UI.escapeHtml(analysis.freePeriods[0].startLabel)}</strong> — use 30 mins to tackle <em>"${UI.escapeHtml(pendingTasks[0].text)}"</em> and prepare a guide check-in.
              </div>
            ` : ''}

            <div class="grid-2">
              <div>
                <h4 style="margin-bottom:10px;">Pending &amp; Completed Tasks</h4>
                <form id="projAddTaskForm" style="display:flex;gap:8px;margin-bottom:12px;">
                  <input type="text" id="projNewTaskInput" class="form-control" placeholder="Add a new project task..." required />
                  <button type="submit" class="btn btn-primary btn-sm">Add</button>
                </form>
                ${totalProjTasks ? `
                  <div class="smart-task-list">
                    ${activeProj.tasks.map(t => `
                      <label class="smart-task-row ${t.done ? 'is-done' : ''}">
                        <input type="checkbox" data-proj-task="${UI.escapeHtml(t.id)}" ${t.done ? 'checked' : ''} />
                        <span>${UI.escapeHtml(t.text)}</span>
                      </label>
                    `).join('')}
                  </div>
                ` : '<p class="smart-muted">No project tasks yet. Add your first milestone above or load Demo Data.</p>'}
              </div>

              <div>
                <h4 style="margin-bottom:10px;">Guide Follow-Up Reminders &amp; Meeting Notes</h4>
                <form id="projReminderForm" style="display:flex;gap:8px;margin-bottom:12px;">
                  <input type="text" id="projReminderInput" class="form-control" placeholder="Set guide follow-up reminder..." required />
                  <button type="submit" class="btn btn-outline btn-sm">Remind</button>
                </form>
                <form id="projNoteForm" style="display:flex;gap:8px;margin-bottom:12px;">
                  <input type="text" id="projNoteInput" class="form-control" placeholder="Record guide meeting note..." required />
                  <button type="submit" class="btn btn-outline btn-sm">Save Note</button>
                </form>
                <div class="smart-notes-box">
                  ${(activeProj.reminders || []).map(r => `
                    <div class="smart-note-item">🔔 <strong>${UI.escapeHtml(r.date || 'Reminder')}:</strong> ${UI.escapeHtml(r.text)}</div>
                  `).join('')}
                  ${(activeProj.notes || []).map(n => `
                    <div class="smart-note-item">📝 <strong>${UI.escapeHtml(n.date || 'Note')}:</strong> ${UI.escapeHtml(n.text)}</div>
                  `).join('')}
                  ${!(activeProj.reminders || []).length && !(activeProj.notes || []).length
                    ? '<p class="smart-muted">No guide reminders or meeting notes recorded yet.</p>'
                    : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    };

    const renderEventsTab = () => {
      const filteredEvents = events.filter(ev =>
        eventCategoryFilter === 'All' ||
        ev.category === eventCategoryFilter ||
        (ev.tags || []).includes(eventCategoryFilter)
      );

      return `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Explore Campus Opportunities</div>
            ${demoActive ? '<span class="badge badge-warning">DEMO DATA</span>' : '<span class="badge badge-info">Institutional Feed</span>'}
          </div>
          <div class="card-body">
            <div class="smart-filter-pills">
              ${FreeTimeFinder.EVENT_FILTERS.map(cat => `
                <button type="button" class="btn btn-xs ${eventCategoryFilter === cat ? 'btn-primary' : 'btn-outline'}" data-evt-filter="${UI.escapeHtml(cat)}">
                  ${UI.escapeHtml(cat)}
                </button>
              `).join('')}
            </div>

            ${!filteredEvents.length ? `
              <div class="empty-state">
                <div class="empty-state-icon">🎪</div>
                <h3>No Campus Events Available</h3>
                <p>No institutional events are published right now. Click <strong>Load Demo Data</strong> in the header to explore sample workshops, competitions, clubs, and sports sessions.</p>
              </div>
            ` : `
              <div class="smart-rec-grid">
                ${filteredEvents.map(ev => {
                  const isSaved = Boolean((planner.savedEvents || {})[ev.id]);
                  const isRegistered = Boolean((planner.registeredEvents || {})[ev.id]);
                  return `
                    <div class="smart-rec-card">
                      <div class="smart-rec-header">
                        <span class="badge badge-info">${UI.escapeHtml(ev.category)}</span>
                        <div style="display:flex;gap:4px;">
                          ${ev.isDemo ? '<span class="badge badge-warning">DEMO DATA</span>' : ''}
                          <span class="badge ${isRegistered ? 'badge-success' : 'badge-primary'}">${isRegistered ? 'Registered' : UI.escapeHtml(ev.status || 'Open')}</span>
                        </div>
                      </div>
                      <h4 class="smart-rec-title">${UI.escapeHtml(ev.title)}</h4>
                      <p class="smart-rec-reason">${UI.escapeHtml(ev.description)}</p>
                      <div class="smart-event-meta">
                        <div>📅 <strong>${UI.escapeHtml(ev.date)}</strong> • ${UI.escapeHtml(ev.time)} (${FreeTimeFinder.formatDuration(ev.durationMins)})</div>
                        <div>📍 ${UI.escapeHtml(ev.venue)}</div>
                        <div>⏳ Deadline: ${UI.escapeHtml(ev.deadline)}</div>
                        <div>🎓 Eligibility: ${UI.escapeHtml(ev.eligibility)}${ev.seats ? ` • ${UI.escapeHtml(ev.seats)}` : ''}</div>
                      </div>
                      <div class="smart-rec-actions">
                        <button type="button" class="btn ${isRegistered ? 'btn-success' : 'btn-primary'} btn-xs" data-evt-register="${UI.escapeHtml(ev.id)}">
                          ${isRegistered ? '✓ Registered' : 'Register'}
                        </button>
                        <button type="button" class="btn ${isSaved ? 'btn-warning' : 'btn-outline'} btn-xs" data-evt-save="${UI.escapeHtml(ev.id)}">
                          ${isSaved ? '★ Saved' : '☆ Save'}
                        </button>
                        <button type="button" class="btn btn-outline btn-xs" data-evt-plan="${UI.escapeHtml(ev.id)}">+ Add to Planner</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>
      `;
    };

    const renderWeeklyAndInterestsTab = () => `
      <div class="card">
        <div class="card-header">
          <div class="card-title">My Interests (Optional Personalization)</div>
          <span class="badge badge-info">${interests.length} Selected</span>
        </div>
        <div class="card-body">
          <p class="smart-muted" style="margin-bottom:12px;">Select topics and campus activities you enjoy to personalize your opportunity recommendations.</p>
          <div class="smart-interest-grid">
            ${FreeTimeFinder.INTEREST_OPTIONS.map(opt => {
              const selected = interests.includes(opt.id);
              return `
                <button type="button" class="smart-interest-chip ${selected ? 'active' : ''}" data-interest-id="${opt.id}">
                  <span>${opt.icon}</span>
                  <span>${UI.escapeHtml(opt.label)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Weekly Class Timetable — ${UI.escapeHtml(batchId || 'No Batch Assigned')}</div>
          <span class="badge badge-info">Read-Only Weekly View</span>
        </div>
        <div class="card-body">
          ${renderScheduleGrid(
            weeklyBatchSlots,
            activeTT
              ? `No classes are scheduled yet for batch ${batchId || 'your batch'}.`
              : 'No timetable has been published by the Admin yet.'
          )}
        </div>
      </div>
    `;

    container.innerHTML = `
      <!-- Top Personalized Header -->
      <div class="card smart-hero-card">
        <div class="card-body smart-hero-body">
          <div>
            <div class="smart-brand-row">
              <span class="smart-brand-tag">My SmartSched</span>
              <span class="badge badge-success">Student View</span>
              ${demoActive ? '<span class="badge badge-warning">DEMO MODE</span>' : ''}
              <span class="smart-date-text">${UI.escapeHtml(todayFormatted)}</span>
            </div>
            <h2 class="smart-greeting">${UI.escapeHtml(greeting)}, ${UI.escapeHtml(studentName)}!</h2>
            <p class="smart-profile-line">
              Let's make your free time count. • Batch: <strong>${UI.escapeHtml(batchId || 'Not Assigned')}</strong>
              ${deptLabel ? ` • ${UI.escapeHtml(deptLabel)}` : ''}
              ${studentEmail && !demoActive ? ` • ${UI.escapeHtml(studentEmail)}` : ''}
            </p>
          </div>

          <div class="smart-nav-controls">
            <div class="smart-day-nav">
              <button type="button" class="btn btn-sm ${demoActive ? 'btn-warning' : 'btn-primary'}" id="smartToggleDemoBtn">
                ${demoActive ? 'Exit Demo Mode' : '✨ Load Demo Data'}
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="smartPrevDayBtn" ${dayIdx <= 0 ? 'disabled' : ''}>← Prev</button>
              <select class="form-control form-control-sm" id="smartDaySelect">
                ${Store.DAYS.map(d => `<option value="${d}" ${d === studentSelectedDay ? 'selected' : ''}>${d}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="smartTodayBtn">Today</button>
              <button type="button" class="btn btn-outline btn-sm" id="smartNextDayBtn" ${dayIdx >= Store.DAYS.length - 1 ? 'disabled' : ''}>Next →</button>
              <div class="export-btn-group">
                <button type="button" class="btn btn-outline btn-sm" id="stuExportPdfBtn"><span class="material-symbols-outlined" style="font-size:16px;">picture_as_pdf</span> Export PDF</button>
                <button type="button" class="btn btn-outline btn-sm" id="stuExportIcsBtn"><span class="material-symbols-outlined" style="font-size:16px;">event</span> Export .ICS</button>
              </div>
            </div>
          </div>
        </div>

        <div class="smart-subnav">
          <button type="button" class="smart-subnav-btn ${studentActiveTab === 'overview' ? 'active' : ''}" data-smart-tab="overview"><span class="material-symbols-outlined" style="font-size:17px;">today</span> Overview &amp; Finder</button>
          <button type="button" class="smart-subnav-btn ${studentActiveTab === 'planner' ? 'active' : ''}" data-smart-tab="planner"><span class="material-symbols-outlined" style="font-size:17px;">schedule</span> My Free-Time Planner</button>
          <button type="button" class="smart-subnav-btn ${studentActiveTab === 'project' ? 'active' : ''}" data-smart-tab="project"><span class="material-symbols-outlined" style="font-size:17px;">task_alt</span> My Project Progress</button>
          <button type="button" class="smart-subnav-btn ${studentActiveTab === 'events' ? 'active' : ''}" data-smart-tab="events"><span class="material-symbols-outlined" style="font-size:17px;">explore</span> Explore Campus Opportunities</button>
          <button type="button" class="smart-subnav-btn ${studentActiveTab === 'weekly' ? 'active' : ''}" data-smart-tab="weekly"><span class="material-symbols-outlined" style="font-size:17px;">calendar_view_week</span> Weekly &amp; Interests</button>
        </div>
      </div>

      ${studentActiveTab === 'overview' ? renderOverviewTab() : ''}
      ${studentActiveTab === 'planner' ? renderPlannerTab() : ''}
      ${studentActiveTab === 'project' ? renderProjectTab() : ''}
      ${studentActiveTab === 'events' ? renderEventsTab() : ''}
      ${studentActiveTab === 'weekly' ? renderWeeklyAndInterestsTab() : ''}
    `;

    // Sub-nav & Demo Mode bindings
    document.getElementById('smartToggleDemoBtn').onclick = () => {
      updatePlanner(p => {
        p.demoActive = !p.demoActive;
        if (p.demoActive) {
          const demo = FreeTimeFinder.getDemoDataset();
          if (!p.interests.length) p.interests = [...demo.interests];
          if (!p.project) p.project = JSON.parse(JSON.stringify(demo.project));
        }
      });
      UI.toast(demoActive ? 'Exited Demo Mode — showing live student data' : 'Demo Mode loaded (Rahul • CSE A) — real records untouched', 'success');
    };

    container.querySelectorAll('[data-smart-tab]').forEach(btn => {
      btn.onclick = () => {
        studentActiveTab = btn.dataset.smartTab;
        renderStudent(container);
      };
    });

    document.getElementById('smartPrevDayBtn').onclick = () => {
      if (dayIdx > 0) {
        studentSelectedDay = Store.setSelectedDay(Store.DAYS[dayIdx - 1]);
        renderStudent(container);
      }
    };
    document.getElementById('smartNextDayBtn').onclick = () => {
      if (dayIdx < Store.DAYS.length - 1) {
        studentSelectedDay = Store.setSelectedDay(Store.DAYS[dayIdx + 1]);
        renderStudent(container);
      }
    };
    document.getElementById('smartTodayBtn').onclick = () => {
      studentSelectedDay = Store.setSelectedDay(Store.getTodayDayName());
      renderStudent(container);
    };
    document.getElementById('smartDaySelect').onchange = e => {
      studentSelectedDay = Store.setSelectedDay(e.target.value);
      renderStudent(container);
    };

    const getStudentExportSlots = () => {
      if (demoActive && demoData?.classesByDay) {
        return Store.DAYS.flatMap(day => (demoData.classesByDay[day] || []).map(c => ({ ...c, day })));
      }
      return weeklyBatchSlots;
    };
    document.getElementById('stuExportPdfBtn').onclick = () => {
      ExportModule.exportTimetablePDF(getStudentExportSlots(), {
        role: 'student',
        name: studentName,
        batch: batchId
      });
    };
    document.getElementById('stuExportIcsBtn').onclick = () => {
      ExportModule.exportTimetableICS(getStudentExportSlots(), {
        role: 'student',
        name: studentName,
        batch: batchId
      });
    };

    // Overview opportunity card actions
    container.querySelectorAll('[data-opp-action]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.oppAction;
        const targetTab = btn.dataset.targetTab;
        if (targetTab && ['project', 'events', 'planner'].includes(targetTab)) {
          studentActiveTab = targetTab;
          renderStudent(container);
          return;
        }
        updatePlanner(p => { p.activeId = id; });
        UI.toast('Activity started!', 'success');
      };
    });

    container.querySelectorAll('[data-rec-complete]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.recComplete;
        updatePlanner(p => {
          p.completed[id] = true;
          if (p.activeId === id) p.activeId = null;
        });
        UI.toast('Activity marked as completed!', 'success');
      };
    });

    container.querySelectorAll('[data-rec-dismiss]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.recDismiss;
        updatePlanner(p => {
          p.dismissed[id] = true;
          if (p.activeId === id) p.activeId = null;
        });
        UI.toast('Recommendation skipped', 'success');
      };
    });

    // Planner actions
    container.querySelectorAll('[data-find-plan]').forEach(btn => {
      btn.onclick = () => {
        plannerPreviewSlotId = plannerPreviewSlotId === btn.dataset.findPlan ? null : btn.dataset.findPlan;
        renderStudent(container);
      };
    });

    container.querySelectorAll('[data-save-plan]').forEach(btn => {
      btn.onclick = () => {
        const fpId = btn.dataset.savePlan;
        const fp = analysis.freePeriods.find(f => f.id === fpId);
        if (!fp) return;
        const steps = FreeTimeFinder.buildSlotPlan(fp, byFreePeriod[fpId] || []);
        updatePlanner(p => {
          p.acceptedPlans[fpId] = steps;
        });
        plannerPreviewSlotId = null;
        UI.toast('Free-time plan saved!', 'success');
      };
    });

    container.querySelectorAll('[data-accept-step]').forEach(btn => {
      btn.onclick = () => {
        const [fpId, stepId] = btn.dataset.acceptStep.split('::');
        const fp = analysis.freePeriods.find(f => f.id === fpId);
        if (!fp) return;
        const steps = FreeTimeFinder.buildSlotPlan(fp, byFreePeriod[fpId] || []);
        const step = steps.find(s => s.id === stepId);
        if (!step) return;
        updatePlanner(p => {
          const list = p.acceptedPlans[fpId] || [];
          if (!list.some(x => x.id === step.id)) list.push(step);
          p.acceptedPlans[fpId] = list;
        });
        UI.toast(`Added "${step.title}" to your plan`, 'success');
      };
    });

    container.querySelectorAll('[data-complete-plan-item]').forEach(btn => {
      btn.onclick = () => {
        const [fpId, itemId] = btn.dataset.completePlanItem.split('::');
        updatePlanner(p => {
          const list = p.acceptedPlans[fpId] || [];
          const item = list.find(x => x.id === itemId);
          if (item) {
            item.completed = true;
            if (item.recId) p.completed[item.recId] = true;
          }
        });
        UI.toast('Planned activity completed!', 'success');
      };
    });

    container.querySelectorAll('[data-remove-plan-item]').forEach(btn => {
      btn.onclick = () => {
        const [fpId, itemId] = btn.dataset.removePlanItem.split('::');
        updatePlanner(p => {
          p.acceptedPlans[fpId] = (p.acceptedPlans[fpId] || []).filter(x => x.id !== itemId);
        });
      };
    });

    // Project Progress actions
    const addTaskForm = document.getElementById('projAddTaskForm');
    if (addTaskForm) {
      addTaskForm.onsubmit = e => {
        e.preventDefault();
        const text = document.getElementById('projNewTaskInput').value.trim();
        if (!text) return;
        updatePlanner(p => {
          const proj = ensureEditableProject(p);
          proj.tasks.push({ id: 'PT-' + Date.now(), text, done: false });
        });
        UI.toast('Project task added', 'success');
      };
    }

    container.querySelectorAll('[data-proj-task]').forEach(cb => {
      cb.onchange = () => {
        const taskId = cb.dataset.projTask;
        updatePlanner(p => {
          const proj = ensureEditableProject(p);
          const task = proj.tasks.find(t => t.id === taskId);
          if (task) task.done = cb.checked;
        });
      };
    });

    const remForm = document.getElementById('projReminderForm');
    if (remForm) {
      remForm.onsubmit = e => {
        e.preventDefault();
        const text = document.getElementById('projReminderInput').value.trim();
        if (!text) return;
        updatePlanner(p => {
          const proj = ensureEditableProject(p);
          proj.reminders = proj.reminders || [];
          proj.reminders.unshift({ id: 'PR-' + Date.now(), text, date: 'Upcoming' });
        });
        UI.toast('Guide reminder saved', 'success');
      };
    }

    const noteForm = document.getElementById('projNoteForm');
    if (noteForm) {
      noteForm.onsubmit = e => {
        e.preventDefault();
        const text = document.getElementById('projNoteInput').value.trim();
        if (!text) return;
        updatePlanner(p => {
          const proj = ensureEditableProject(p);
          proj.notes = proj.notes || [];
          proj.notes.unshift({ id: 'PN-' + Date.now(), text, date: new Date().toLocaleDateString() });
        });
        UI.toast('Meeting note saved', 'success');
      };
    }

    // Events Discovery actions
    container.querySelectorAll('[data-evt-filter]').forEach(btn => {
      btn.onclick = () => {
        eventCategoryFilter = btn.dataset.evtFilter;
        renderStudent(container);
      };
    });

    container.querySelectorAll('[data-evt-save]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.evtSave;
        updatePlanner(p => {
          p.savedEvents[id] = !p.savedEvents[id];
        });
        UI.toast('Updated saved opportunities', 'success');
      };
    });

    container.querySelectorAll('[data-evt-register]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.evtRegister;
        updatePlanner(p => {
          p.registeredEvents[id] = true;
          p.savedEvents[id] = true;
        });
        UI.toast('Event registration recorded!', 'success');
      };
    });

    container.querySelectorAll('[data-evt-plan]').forEach(btn => {
      btn.onclick = () => {
        const ev = events.find(x => x.id === btn.dataset.evtPlan);
        if (!ev) return;
        const fittingFp = analysis.freePeriods.find(fp =>
          ev.durationMins <= fp.durationMins &&
          (typeof ev.startMin !== 'number' || (ev.startMin >= fp.startMin && ev.endMin <= fp.endMin))
        );
        if (!fittingFp) {
          UI.toast('This event does not fit into a free period on the selected day.', 'warning');
          return;
        }
        updatePlanner(p => {
          const list = p.acceptedPlans[fittingFp.id] || [];
          if (!list.some(x => x.id === `EVT_${ev.id}`)) {
            list.push({
              id: `EVT_${ev.id}`,
              recId: null,
              startLabel: ev.startMin ? FreeTimeFinder.formatTime12(ev.startMin) : fittingFp.startLabel,
              endLabel: ev.endMin ? FreeTimeFinder.formatTime12(ev.endMin) : fittingFp.endLabel,
              durationMins: ev.durationMins,
              title: ev.title,
              category: ev.category,
              completed: false
            });
          }
          p.acceptedPlans[fittingFp.id] = list;
        });
        UI.toast(`Added "${ev.title}" to your ${fittingFp.startLabel} free period`, 'success');
      };
    });

    // Interests & Weekly
    container.querySelectorAll('[data-interest-id]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.interestId;
        updatePlanner(p => {
          const base = p.interests.length ? [...p.interests] : [...interests];
          const idx = base.indexOf(key);
          if (idx >= 0) base.splice(idx, 1);
          else base.push(key);
          p.interests = base;
        });
      };
    });

    if (studentActiveTab === 'weekly') {
      bindSlotClicks(container, weeklyBatchSlots);
    }
  }

  function renderFaculty(container) {
    const profile = window.AuthModule ? window.AuthModule.getProfile() : null;
    const facName = profile?.facultyName || profile?.name || 'Faculty';
    const facId = profile?.facultyId || '';
    const facEmail = profile?.email || '';
    const dept = profile?.department || '';
    const selectedDay = Store.getSelectedDay();
    const dayIdx = Store.DAYS.indexOf(selectedDay);

    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const allSlots = activeTT?.slots || [];
    const allFaculty = Store.getAll('faculty');
    const cleanId = facId.trim().toLowerCase();
    const cleanEmail = facEmail.trim().toLowerCase();
    const cleanName = facName.trim().toLowerCase();

    const facultySlots = allSlots.filter(s => {
      if (cleanId && (s.facultyId || '').trim().toLowerCase() === cleanId) return true;
      if (cleanEmail) {
        const slotEmail = (s.facultyEmail || '').trim().toLowerCase();
        if (slotEmail && slotEmail === cleanEmail) return true;
        const facRec = allFaculty.find(f => f.id === s.facultyId);
        if (facRec && (facRec.email || '').trim().toLowerCase() === cleanEmail) return true;
      }
      return Boolean(cleanName) && (s.facultyName || '').trim().toLowerCase() === cleanName;
    });

    const dayAnalysis = FreeTimeFinder.analyzeFacultyDay({
      facultyId: facId,
      facultyName: facName,
      facultyEmail: facEmail,
      dayName: selectedDay,
      now: new Date()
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
      <div class="card">
        <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:18px;font-weight:700;">${UI.escapeHtml(facName)}</div>
            <div style="font-size:13px;color:var(--text-muted);">${UI.escapeHtml([dept, facId].filter(Boolean).join(' • ') || 'Faculty Portal')}</div>
          </div>
          <div class="day-selector-bar">
            <button type="button" class="btn btn-outline btn-sm" id="facPrevDayBtn" ${dayIdx <= 0 ? 'disabled' : ''}>← Prev</button>
            <select class="form-control form-control-sm" id="facDaySelect">
              ${Store.DAYS.map(d => `<option value="${d}" ${d === selectedDay ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="facTodayBtn">Today</button>
            <button type="button" class="btn btn-outline btn-sm" id="facNextDayBtn" ${dayIdx >= Store.DAYS.length - 1 ? 'disabled' : ''}>Next →</button>
            <div class="export-btn-group">
              <button type="button" class="btn btn-outline btn-sm" id="facExportPdfBtn"><span class="material-symbols-outlined" style="font-size:16px;">picture_as_pdf</span> Export PDF</button>
              <button type="button" class="btn btn-outline btn-sm" id="facExportIcsBtn"><span class="material-symbols-outlined" style="font-size:16px;">event</span> Export .ICS</button>
            </div>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div>
            <div class="kpi-label">${dayAnalysis.isToday ? 'Classes Today' : `Classes on ${UI.escapeHtml(selectedDay)}`}</div>
            <div class="kpi-value">${dayAnalysis.summary.totalClasses}</div>
            <div class="smart-summary-stats" style="margin-top:6px;">
              <span class="badge badge-success">${dayAnalysis.summary.completedClasses} Completed</span>
              <span class="badge badge-primary">${dayAnalysis.summary.upcomingClasses} Upcoming</span>
            </div>
          </div>
          <div class="kpi-icon"><span class="material-symbols-outlined">badge</span></div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">${dayAnalysis.isToday ? 'Free Time Today' : `Free Time (${UI.escapeHtml(selectedDay)})`}</div>
            <div class="kpi-value">${FreeTimeFinder.formatDuration(dayAnalysis.summary.totalFreeMins)}</div>
            <div class="smart-summary-stats" style="margin-top:6px;">
              <span class="badge badge-info">${dayAnalysis.summary.freePeriodCount} Free Window(s)</span>
            </div>
          </div>
          <div class="kpi-icon"><span class="material-symbols-outlined">schedule</span></div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Teaching Hours / Week</div>
            <div class="kpi-value">${facultySlots.length}</div>
          </div>
          <div class="kpi-icon"><span class="material-symbols-outlined">calendar_view_week</span></div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">Assigned Batches</div>
            <div class="kpi-value">${uniqueBatches.size}</div>
          </div>
          <div class="kpi-icon"><span class="material-symbols-outlined">groups</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Daily Classes — ${UI.escapeHtml(selectedDay)}</div>
          <span class="badge badge-info">${dayAnalysis.classes.length} Session(s)</span>
        </div>
        <div class="card-body">
          ${dayAnalysis.classes.length ? `
            <div class="smart-timeline">
              ${dayAnalysis.classes.map(c => `
                <div class="smart-timeline-item is-class">
                  <div class="smart-time-col">
                    <div class="smart-time-range">${UI.escapeHtml(c.startLabel)} – ${UI.escapeHtml(c.endLabel)}</div>
                    <div class="smart-time-dur">${FreeTimeFinder.formatDuration(c.durationMins)}</div>
                  </div>
                  <div class="smart-item-body">
                    <div class="smart-item-top">
                      <div class="smart-item-title">${UI.escapeHtml(c.subjectCode)} — ${UI.escapeHtml(c.subjectName)}</div>
                      <span class="badge ${statusBadgeClass(c.status)}">${UI.escapeHtml(c.status)}</span>
                    </div>
                    <div class="smart-item-meta">
                      <span>🏫 ${UI.escapeHtml(c.roomName)}</span>
                      <span>🎓 ${UI.escapeHtml(c.batchId)}</span>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `<p class="smart-muted">No classes assigned on ${UI.escapeHtml(selectedDay)}.</p>`}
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

    document.getElementById('facPrevDayBtn').onclick = () => {
      if (dayIdx > 0) {
        Store.setSelectedDay(Store.DAYS[dayIdx - 1]);
        renderFaculty(container);
      }
    };
    document.getElementById('facNextDayBtn').onclick = () => {
      if (dayIdx < Store.DAYS.length - 1) {
        Store.setSelectedDay(Store.DAYS[dayIdx + 1]);
        renderFaculty(container);
      }
    };
    document.getElementById('facTodayBtn').onclick = () => {
      Store.setSelectedDay(Store.getTodayDayName());
      renderFaculty(container);
    };
    document.getElementById('facDaySelect').onchange = e => {
      Store.setSelectedDay(e.target.value);
      renderFaculty(container);
    };
    document.getElementById('facExportPdfBtn').onclick = () => {
      ExportModule.exportTimetablePDF(facultySlots, {
        role: 'faculty',
        name: facName,
        facultyId: facId,
        department: dept
      });
    };
    document.getElementById('facExportIcsBtn').onclick = () => {
      ExportModule.exportTimetableICS(facultySlots, {
        role: 'faculty',
        name: facName,
        facultyId: facId,
        department: dept
      });
    };

    bindSlotClicks(container, facultySlots);
  }

  return { renderStudent, renderFaculty };
})();
window.PortalModule = PortalModule;
