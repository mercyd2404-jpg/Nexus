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
    'conflict-resolution': ['Conflict Resolution', 'Automatic validated conflict recovery engine']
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
    'conflict-resolution'
  ]);

  let currentPage = 'dashboard';

  function navigate(page) {
    currentPage = page || 'dashboard';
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
      default: DashboardModule.render(main);
    }
    updateConflictBadge();
  }

  function updateConflictBadge() {
    const count = Store.getAll('conflicts').length;
    const badge = document.getElementById('navConflictBadge');
    const pill = document.getElementById('engineStatusPill');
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

    const openAuthModal = () => {
      if (window.AuthModule) {
        window.AuthModule.openModal();
      }
    };
    const authStatusBtn = document.getElementById('authStatusBtn');
    const sidebarAuthBtn = document.getElementById('sidebarAuthBtn');
    if (authStatusBtn) authStatusBtn.onclick = openAuthModal;
    if (sidebarAuthBtn) sidebarAuthBtn.onclick = openAuthModal;

    document.getElementById('resetDemoBtn').onclick = () => {
      UI.confirmDialog('Reset Demo Data', 'This will restore all datasets in Firestore to the default demo data and clear generated timetables. Continue?', async () => {
        await Store.seedDemoData(true);
        UI.toast('Demo data restored in Firestore', 'success');
        navigate('dashboard');
      });
    };

    if (window.AuthModule) {
      await window.AuthModule.init();
    }

    await Store.init();

    Store.subscribe(meta => {
      updateConflictBadge();
      const modalOpen = document.getElementById('modalBackdrop').classList.contains('open');
      if (!meta.hasPendingWrites && !modalOpen && REALTIME_PAGES.has(currentPage)) {
        navigate(currentPage);
      }
    });

    navigate('dashboard');

    if (window.AuthModule && window.AuthModule.shouldShowInitialPrompt()) {
      window.AuthModule.openModal('signin');
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return { navigate, updateConflictBadge };
})();
