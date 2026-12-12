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

  function navigate(page) {
    const main = document.getElementById('mainContent');
    const [title, sub] = PAGE_META[page] || ['Dashboard', ''];
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSubtitle').textContent = sub;

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.page === page);
    });

    document.getElementById('sidebar').classList.remove('open');

    switch (page) {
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

  function init() {
    Store.seedDemoData(false);

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.onclick = () => navigate(btn.dataset.page);
    });

    document.getElementById('openSidebarBtn').onclick = () => document.getElementById('sidebar').classList.add('open');
    document.getElementById('closeSidebarBtn').onclick = () => document.getElementById('sidebar').classList.remove('open');
    document.getElementById('modalCloseBtn').onclick = UI.closeModal;
    document.getElementById('quickGenerateBtn').onclick = () => navigate('generate');

    document.getElementById('resetDemoBtn').onclick = () => {
      UI.confirmDialog('Reset Demo Data', 'This will restore all datasets to the default demo data and clear generated timetables. Continue?', () => {
        Store.seedDemoData(true);
        UI.toast('Demo data restored', 'success');
        navigate('dashboard');
      });
    };

    navigate('dashboard');
  }

  document.addEventListener('DOMContentLoaded', init);

  return { navigate, updateConflictBadge };
})();
