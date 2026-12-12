/**
 * NexusSched Data Store (Firebase Firestore-backed with real-time onSnapshot sync)
 * Collection: academic_timetable
 * Documents: departments, faculty, subjects, batches, rooms, timetables, conflicts, activities
 */
import {
  db,
  collection,
  doc,
  setDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp
} from './firebase.js';

const COLLECTION_NAME = 'academic_timetable';
const ENTITIES = [
  'departments',
  'faculty',
  'subjects',
  'batches',
  'rooms',
  'timetables',
  'conflicts',
  'activities'
];

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_SLOTS = ['09:00-10:00', '10:00-11:00', '11:15-12:15', '12:15-13:15', '14:00-15:00', '15:00-16:00'];

const state = {
  departments: [],
  faculty: [],
  subjects: [],
  batches: [],
  rooms: [],
  timetables: [],
  conflicts: [],
  activities: []
};

const listeners = new Set();
let unsubscribeSnapshot = null;
let initPromise = null;
let isReady = false;

function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function notifyListeners(meta = {}) {
  listeners.forEach(cb => {
    try {
      cb(meta);
    } catch (err) {
      console.error('Store subscriber error:', err);
    }
  });
}

function getAll(entity) {
  const list = state[entity];
  return Array.isArray(list) ? list : [];
}

function saveAll(entity, list) {
  const normalized = Array.isArray(list) ? list : [];
  state[entity] = normalized;

  const ref = doc(db, COLLECTION_NAME, entity);
  return setDoc(ref, {
    items: normalized,
    updatedAt: serverTimestamp()
  }).catch(err => {
    console.error(`Firestore write failed for "${entity}":`, err);
    if (window.UI) {
      window.UI.toast(`Failed to save ${entity} to Firestore: ${err.message}`, 'error');
    }
  });
}

function logActivity(action, detail) {
  const activities = [
    {
      id: 'ACT-' + Date.now(),
      action,
      detail,
      timestamp: new Date().toISOString()
    },
    ...getAll('activities')
  ].slice(0, 30);

  return saveAll('activities', activities);
}

function buildDemoDatasets() {
  const departments = [
    { id: 'DEPT-CS', name: 'Computer Science & Engineering', code: 'CSE' },
    { id: 'DEPT-EC', name: 'Electronics & Communication', code: 'ECE' },
    { id: 'DEPT-ME', name: 'Mechanical Engineering', code: 'ME' }
  ];

  const allDays = [...DAYS];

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

  const activities = [
    {
      id: 'ACT-INIT',
      action: 'Demo Data Initialized',
      detail: 'Loaded sample departments, faculty, subjects, batches, and rooms to Firestore.',
      timestamp: new Date().toISOString()
    }
  ];

  return {
    departments,
    faculty,
    subjects,
    batches,
    rooms,
    timetables: [],
    conflicts: [],
    activities
  };
}

async function seedDemoData(force = false) {
  const hasExistingData = ENTITIES.some(entity => state[entity].length > 0);
  if (!force && hasExistingData) return;

  const datasets = buildDemoDatasets();
  const batch = writeBatch(db);

  ENTITIES.forEach(entity => {
    state[entity] = datasets[entity];
    const ref = doc(db, COLLECTION_NAME, entity);
    batch.set(ref, {
      items: datasets[entity],
      updatedAt: serverTimestamp()
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    console.error('Firestore seedDemoData failed:', err);
    if (window.UI) {
      window.UI.toast(`Failed to seed Firestore demo data: ${err.message}`, 'error');
    }
  }
}

function init() {
  if (initPromise) return initPromise;

  initPromise = new Promise(resolve => {
    const colRef = collection(db, COLLECTION_NAME);

    unsubscribeSnapshot = onSnapshot(
      colRef,
      async snapshot => {
        snapshot.docs.forEach(docSnap => {
          if (ENTITIES.includes(docSnap.id)) {
            const data = docSnap.data();
            state[docSnap.id] = Array.isArray(data?.items) ? data.items : [];
          }
        });

        if (!isReady) {
          if (snapshot.empty) {
            await seedDemoData(false);
          }
          isReady = true;
          resolve();
          return;
        }

        notifyListeners({
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          fromCache: snapshot.metadata.fromCache
        });
      },
      err => {
        console.error('Firestore real-time listener error:', err);
        if (window.UI) {
          window.UI.toast(`Firestore sync error: ${err.message}`, 'error');
        }
        if (!isReady) {
          isReady = true;
          resolve();
        }
      }
    );
  });

  return initPromise;
}

const Store = {
  DAYS,
  DEFAULT_SLOTS,
  init,
  subscribe,
  getAll,
  saveAll,
  logActivity,
  seedDemoData
};

window.Store = Store;
export default Store;
