/**
 * Main Application Router & Initialization
 */
const App = (() => {
  const PAGE_META = {
    'dashboard': ['Dashboard', 'Overview of institutional data, scheduling status & analytics'],
    'departments': ['Departments', 'Manage academic departments'],
    'faculty': ['Faculty', 'Manage faculty profiles and availability'],
    'subjects': ['Subjects', 'Manage theory and laboratory courses'],
    'batches': ['Student Batches', 'Manage student sections and capacities'],
    'rooms': ['Rooms & Labs', 'Manage classrooms, laboratories, and availability'],
    'csv-upload': ['CSV Upload', 'Bulk import institutional datasets via CSV'],
    'generate': ['Generate Timetable', 'Configure and run the CSP + MRV scheduling engine'],
    'timetable': ['View Timetable', 'Interactive multi-view timetable with manual editing'],
    'conflict-detection': ['Conflict Detection', 'Scan timetable for hard-constraint violations'],
    'conflict-explanation': ['Conflict Explanation', 'Detailed root-cause analysis and corrective actions'],
    'conflict-resolution': ['Conflict Resolution', 'Automatic validated conflict recovery engine'],
    'student-portal': ['Student Portal', 'Personalized class timetable and enrolled subjects'],
    'faculty-portal': ['Faculty Portal', 'Personalized teaching schedule and assigned classes']
  };

  const ROLE_ALLOWED_PAGES = {
    admin: new Set([
      'dashboard', 'departments', 'faculty', 'subjects', 'batches', 'rooms',
      'csv-upload', 'generate', 'timetable', 'conflict-detection',
      'conflict-explanation', 'conflict-resolution'
    ]),
    faculty: new Set(['faculty-portal']),
    student: new Set(['student-portal']),
    guest: new Set(['dashboard', 'timetable'])
  };

  const REALTIME_PAGES = new Set([
    'dashboard',
    'departments',
    'faculty',
    'subjects',
    'batches',
    'rooms',
    'timetable',
    'conflict-detection',
    'conflict-explanation',
    'conflict-resolution',
    'student-portal',
    'faculty-portal'
  ]);

  let currentPage = 'dashboard';

  function getCurrentRole() {
    return window.AuthModule ? window.AuthModule.getRole() : 'guest';
  }

  function getDefaultPageForRole(role) {
    if (role === 'student') return 'student-portal';
    if (role === 'faculty') return 'faculty-portal';
    return 'dashboard';
  }

  function applyRoleUI(role) {
    const isAdmin = role === 'admin';
    document.querySelectorAll('#sidebarNav .nav-item').forEach(btn => {
      const allowed = (btn.dataset.roles || '').split(',').filter(Boolean);
      btn.style.display = allowed.includes(role) ? 'flex' : 'none';
    });
    document.querySelectorAll('#sidebarNav .nav-group-label').forEach(label => {
      const grp = label.dataset.roleGroup;
      if (grp === 'admin') {
        label.style.display = isAdmin ? 'block' : 'none';
      } else if (grp === 'scheduling') {
        label.style.display = (isAdmin || role === 'guest') ? 'block' : 'none';
      } else {
        label.style.display = 'block';
      }
    });

    const quickGen = document.getElementById('quickGenerateBtn');
    const demoBtn = document.getElementById('demoShowcaseBtn');
    const resetBtn = document.getElementById('resetDemoBtn');
    if (quickGen) quickGen.style.display = isAdmin ? 'inline-flex' : 'none';
    if (demoBtn) demoBtn.style.display = (isAdmin || role === 'guest') ? 'inline-flex' : 'none';
    if (resetBtn) resetBtn.style.display = isAdmin ? 'block' : 'none';
    if (!isAdmin && role !== 'guest' && window.DemoShowcase && window.DemoShowcase.isActive()) {
      window.DemoShowcase.toggle(false);
    }
  }

  function navigate(page) {
    const role = getCurrentRole();
    const allowedSet = ROLE_ALLOWED_PAGES[role] || ROLE_ALLOWED_PAGES.guest;
    const targetPage = allowedSet.has(page) ? page : getDefaultPageForRole(role);

    currentPage = targetPage;
    const main = document.getElementById('mainContent');
    const [title, sub] = PAGE_META[currentPage] || ['Dashboard', ''];
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSubtitle').textContent = sub;

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.page === currentPage);
    });

    document.getElementById('sidebar').classList.remove('open');

    switch (currentPage) {
      case 'dashboard': DashboardModule.render(main); break;
      case 'departments': CrudModule.render(main, 'departments'); break;
      case 'faculty': CrudModule.render(main, 'faculty'); break;
      case 'subjects': CrudModule.render(main, 'subjects'); break;
      case 'batches': CrudModule.render(main, 'batches'); break;
      case 'rooms': CrudModule.render(main, 'rooms'); break;
      case 'csv-upload': CsvModule.render(main); break;
      case 'generate': SchedulerModule.render(main); break;
      case 'timetable': TimetableModule.render(main); break;
      case 'conflict-detection': ConflictsModule.renderDetection(main); break;
      case 'conflict-explanation': ConflictsModule.renderExplanation(main); break;
      case 'conflict-resolution': ConflictsModule.renderResolution(main); break;
      case 'student-portal': PortalModule.renderStudent(main); break;
      case 'faculty-portal': PortalModule.renderFaculty(main); break;
      default: DashboardModule.render(main);
    }
    updateConflictBadge();
  }

  function updateConflictBadge() {
    const count = Store.getAll('conflicts').length;
    const badge = document.getElementById('navConflictBadge');
    const pill = document.getElementById('engineStatusPill');
    const optPill = document.getElementById('optimizationScorePill');

    if (count > 0) {
      badge.textContent = count;
      badge.style.display = 'inline-block';
      pill.textContent = `${count} Conflict(s)`;
      pill.classList.add('warn');
    } else {
      badge.style.display = 'none';
      pill.textContent = 'CSP Engine Ready';
      pill.classList.remove('warn');
    }

    if (optPill && window.OptimizerModule) {
      const slots = Store.getAll('timetables')[0]?.slots || [];
      const report = OptimizerModule.evaluateSchedule(slots);
      optPill.textContent = slots.length ? `Optimization: ${report.score}/100` : 'Optimization: --/100';
      optPill.title = slots.length
        ? `Optimization Score: ${report.score}/100 • Student Idle Gaps: ${report.studentGapCount} • Faculty Fatigue Warnings: ${report.facultyFatigueCount} (click for breakdown)`
        : 'Generate or load a timetable to view Optimization Score';
      optPill.classList.toggle('warn', slots.length > 0 && report.score < 75);
    }
  }

  async function init() {
    const main = document.getElementById('mainContent');
    const pill = document.getElementById('engineStatusPill');
    pill.textContent = 'Connecting to Firestore...';
    main.innerHTML = '<div class="card"><div class="card-body"><p style="color:var(--text-muted);">Syncing timetable data with Firebase Firestore...</p></div></div>';

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.onclick = () => navigate(btn.dataset.page);
    });

    document.getElementById('openSidebarBtn').onclick = () => document.getElementById('sidebar').classList.add('open');
    document.getElementById('closeSidebarBtn').onclick = () => document.getElementById('sidebar').classList.remove('open');
    document.getElementById('modalCloseBtn').onclick = () => {
      if (window.AuthModule) window.AuthModule.markPromptDismissed();
      UI.closeModal();
    };
    document.getElementById('modalBackdrop').onclick = e => {
      if (e.target && e.target.id === 'modalBackdrop') {
        if (window.AuthModule) window.AuthModule.markPromptDismissed();
        UI.closeModal();
      }
    };
    document.getElementById('quickGenerateBtn').onclick = () => navigate('generate');
    const optPillBtn = document.getElementById('optimizationScorePill');
    if (optPillBtn) {
      optPillBtn.onclick = () => {
        if (window.OptimizerModule) OptimizerModule.openBreakdownModal();
      };
    }

    const openAuthModal = () => {
      if (window.AuthModule) {
        window.AuthModule.openModal();
      }
    };
    const handleSignOut = async () => {
      if (window.AuthModule) {
        await window.AuthModule.signOut(true);
        window.AuthModule.openModal('student', 'signin');
      }
    };
    const authStatusBtn = document.getElementById('authStatusBtn');
    const sidebarAuthBtn = document.getElementById('sidebarAuthBtn');
    const authSignOutTopBtn = document.getElementById('authSignOutTopBtn');
    const sidebarSignOutBtn = document.getElementById('sidebarSignOutBtn');
    if (authStatusBtn) authStatusBtn.onclick = openAuthModal;
    if (sidebarAuthBtn) sidebarAuthBtn.onclick = openAuthModal;
    if (authSignOutTopBtn) authSignOutTopBtn.onclick = handleSignOut;
    if (sidebarSignOutBtn) sidebarSignOutBtn.onclick = handleSignOut;

    document.getElementById('resetDemoBtn').onclick = () => {
      UI.confirmDialog('Reset Demo Data', 'This will restore all datasets in Firestore to the default demo data and clear generated timetables. Continue?', async () => {
        await Store.seedDemoData(true);
        UI.toast('Demo data restored in Firestore', 'success');
        navigate('dashboard');
      });
    };

    if (window.AuthModule) {
      await window.AuthModule.init();
      window.AuthModule.subscribe(({ role }) => {
        applyRoleUI(role);
        navigate(getDefaultPageForRole(role));
      });
    }

    await Store.init();

    Store.subscribe(meta => {
      updateConflictBadge();
      const modalOpen = document.getElementById('modalBackdrop').classList.contains('open');
      if (!meta.hasPendingWrites && !modalOpen && REALTIME_PAGES.has(currentPage)) {
        navigate(currentPage);
      }
    });

    const initialRole = getCurrentRole();
    applyRoleUI(initialRole);
    navigate(getDefaultPageForRole(initialRole));

    if (window.AuthModule && window.AuthModule.shouldShowInitialPrompt()) {
      window.AuthModule.openModal('student', 'signin');
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return { navigate, updateConflictBadge };
})();
