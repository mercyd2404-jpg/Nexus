/**
 * NexusSched Data Store (localStorage-backed, structured for future Node.js / Supabase migration)
 * Datasets: departments, faculty, subjects, batches, rooms, timetables, conflicts, activities
 */
const Store = (() => {
  const KEYS = {
    departments: 'nexus_departments',
    faculty: 'nexus_faculty',
    subjects: 'nexus_subjects',
    batches: 'nexus_batches',
    rooms: 'nexus_rooms',
    timetables: 'nexus_timetables',
    conflicts: 'nexus_conflicts',
    activities: 'nexus_activities',
    seeded: 'nexus_seeded_v1'
  };

  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DEFAULT_SLOTS = ['09:00-10:00', '10:00-11:00', '11:15-12:15', '12:15-13:15', '14:00-15:00', '15:00-16:00'];

  function safeGet(key, fallback = []) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error('Storage write failed:', err);
    }
  }

  function getAll(entity) {
    return safeGet(KEYS[entity], []);
  }

  function saveAll(entity, list) {
    safeSet(KEYS[entity], list);
  }

  function logActivity(action, detail) {
    const activities = getAll('activities');
    activities.unshift({
      id: 'ACT-' + Date.now(),
      action,
      detail,
      timestamp: new Date().toISOString()
    });
    saveAll('activities', activities.slice(0, 30));
  }

  function seedDemoData(force = false) {
    if (!force && localStorage.getItem(KEYS.seeded)) return;

    const departments = [
      { id: 'DEPT-CS', name: 'Computer Science & Engineering', code: 'CSE' },
      { id: 'DEPT-EC', name: 'Electronics & Communication', code: 'ECE' },
      { id: 'DEPT-ME', name: 'Mechanical Engineering', code: 'ME' }
    ];

    const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const faculty = [
      { id: 'FAC-101', name: 'Dr. Aarav Sharma', department: 'CSE', email: 'aarav.sharma@nexus.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'FAC-102', name: 'Prof. Priya Nair', department: 'CSE', email: 'priya.nair@nexus.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'FAC-103', name: 'Dr. Rohan Verma', department: 'CSE', email: 'rohan.verma@nexus.edu', availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], availableSlots: DEFAULT_SLOTS },
      { id: 'FAC-104', name: 'Prof. Sneha Iyer', department: 'ECE', email: 'sneha.iyer@nexus.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'FAC-105', name: 'Dr. Vikram Patel', department: 'ME', email: 'vikram.patel@nexus.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS }
    ];

    const subjects = [
      { code: 'CS301', name: 'Data Structures & Algorithms', department: 'CSE', semester: '3', facultyId: 'FAC-101', weeklyHours: 3, type: 'Theory' },
      { code: 'CS302', name: 'Database Management Systems', department: 'CSE', semester: '3', facultyId: 'FAC-102', weeklyHours: 3, type: 'Theory' },
      { code: 'CS303', name: 'Operating Systems', department: 'CSE', semester: '3', facultyId: 'FAC-103', weeklyHours: 3, type: 'Theory' },
      { code: 'CS304L', name: 'Algorithms & DBMS Lab', department: 'CSE', semester: '3', facultyId: 'FAC-101', weeklyHours: 2, type: 'Lab' },
      { code: 'EC301', name: 'Digital Signal Processing', department: 'ECE', semester: '3', facultyId: 'FAC-104', weeklyHours: 3, type: 'Theory' },
      { code: 'ME301', name: 'Thermodynamics', department: 'ME', semester: '3', facultyId: 'FAC-105', weeklyHours: 3, type: 'Theory' }
    ];

    const batches = [
      { id: 'BAT-CSE3A', department: 'CSE', semester: '3', section: 'A', studentCount: 55 },
      { id: 'BAT-CSE3B', department: 'CSE', semester: '3', section: 'B', studentCount: 50 },
      { id: 'BAT-ECE3A', department: 'ECE', semester: '3', section: 'A', studentCount: 45 }
    ];

    const rooms = [
      { id: 'RM-101', name: 'Lecture Hall 101', type: 'Classroom', capacity: 70, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'RM-102', name: 'Lecture Hall 102', type: 'Classroom', capacity: 60, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'RM-103', name: 'Seminar Room 103', type: 'Classroom', capacity: 48, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'LAB-201', name: 'Computing Lab 201', type: 'Lab', capacity: 60, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
      { id: 'LAB-202', name: 'Systems Lab 202', type: 'Lab', capacity: 55, availableDays: allDays, availableSlots: DEFAULT_SLOTS }
    ];

    saveAll('departments', departments);
    saveAll('faculty', faculty);
    saveAll('subjects', subjects);
    saveAll('batches', batches);
    saveAll('rooms', rooms);
    saveAll('timetables', []);
    saveAll('conflicts', []);
    saveAll('activities', [{
      id: 'ACT-INIT',
      action: 'Demo Data Initialized',
      detail: 'Loaded sample departments, faculty, subjects, batches, and rooms.',
      timestamp: new Date().toISOString()
    }]);
    localStorage.setItem(KEYS.seeded, 'true');
  }

  return {
    DAYS,
    DEFAULT_SLOTS,
    getAll,
    saveAll,
    logActivity,
    seedDemoData
  };
})();
