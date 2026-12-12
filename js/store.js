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
const CACHE_PREFIX = 'nexus_sched_cache_';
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
const LUNCH_SLOT = '12:00-13:00';
const DEFAULT_SLOTS = ['09:00-10:00', '10:00-11:00', '11:00-12:00', '13:00-14:00', '14:00-15:00', '15:00-16:00'];
const DISPLAY_SLOTS = ['09:00-10:00', '10:00-11:00', '11:00-12:00', LUNCH_SLOT, '13:00-14:00', '14:00-15:00', '15:00-16:00'];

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
let syncMode = 'connecting'; // 'connecting' | 'firestore' | 'local-cache'
let warnedOffline = false;

function saveToLocalCache(entity, list) {
  try {
    localStorage.setItem(CACHE_PREFIX + entity, JSON.stringify(list));
  } catch (err) {
    console.warn(`Local cache write skipped for "${entity}":`, err);
  }
}

function loadFromLocalCache() {
  let loadedAny = false;
  ENTITIES.forEach(entity => {
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + entity);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state[entity] = parsed;
          if (parsed.length > 0) loadedAny = true;
        }
      }
    } catch (err) {
      console.warn(`Local cache read failed for "${entity}":`, err);
    }
  });
  return loadedAny;
}

function getSyncStatus() {
  return syncMode;
}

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
  saveToLocalCache(entity, normalized);

  try {
    const ref = doc(db, COLLECTION_NAME, entity);
    return setDoc(ref, {
      items: normalized,
      updatedAt: serverTimestamp()
    }).then(() => {
      syncMode = 'firestore';
    }).catch(err => {
      console.warn(`Firestore write fallback to local cache for "${entity}":`, err);
      syncMode = 'local-cache';
      notifyListeners({ hasPendingWrites: false, fromCache: true, syncMode, entity });
      if (!warnedOffline && window.UI) {
        warnedOffline = true;
        window.UI.toast(`Saved locally (Firestore unavailable: ${err.message})`, 'warning');
      }
    });
  } catch (err) {
    console.warn(`Firestore unavailable for "${entity}", saved to local cache:`, err);
    syncMode = 'local-cache';
    notifyListeners({ hasPendingWrites: false, fromCache: true, syncMode, entity });
    return Promise.resolve();
  }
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

function buildDemoTimetable(faculty, subjects, batches, rooms) {
  const slots = [];
  const isBusy = (day, slot, facId, roomId, batchId) =>
    slots.some(a =>
      a.day === day &&
      a.slot === slot &&
      (a.facultyId === facId || a.roomId === roomId || a.batchId === batchId)
    );

  const exceedsSpacing = (day, needed, facId, batchId) => {
    const check = (field, val) => {
      const occ = new Set(slots.filter(x => x.day === day && x[field] === val).map(x => x.slot));
      needed.forEach(s => occ.add(s));
      const morning = ['09:00-10:00', '10:00-11:00', '11:00-12:00'];
      const afternoon = ['13:00-14:00', '14:00-15:00', '15:00-16:00'];
      return morning.every(s => occ.has(s)) || afternoon.every(s => occ.has(s));
    };
    return check('batchId', batchId) || check('facultyId', facId);
  };

  batches.forEach(batch => {
    const batchSubjects = subjects.filter(
      s => s.department === batch.department && String(s.semester) === String(batch.semester)
    );

    batchSubjects.forEach(subj => {
      const fac = faculty.find(f => f.id === subj.facultyId);
      if (!fac) return;
      const validRooms = rooms.filter(r =>
        (subj.type === 'Lab' ? r.type === 'Lab' : r.type === 'Classroom') &&
        r.capacity >= batch.studentCount
      );
      if (!validRooms.length) return;

      const sessionsNeeded = subj.type === 'Lab'
        ? Math.max(1, Math.floor((subj.weeklyHours || 2) / 2))
        : (subj.weeklyHours || 3);
      const durationSlots = subj.type === 'Lab' ? 2 : 1;

      for (let i = 0; i < sessionsNeeded; i++) {
        // Order days to spread subjects across the week and balance daily load (target 3-4 classes/day)
        const orderedDays = [...DAYS]
          .filter(d => (fac.availableDays || DAYS).includes(d))
          .sort((a, b) => {
            const aSame = slots.filter(x => x.batchId === batch.id && x.day === a && x.subjectCode === subj.code).length;
            const bSame = slots.filter(x => x.batchId === batch.id && x.day === b && x.subjectCode === subj.code).length;
            if (aSame !== bSame) return aSame - bSame;
            const aCount = slots.filter(x => x.batchId === batch.id && x.day === a).length;
            const bCount = slots.filter(x => x.batchId === batch.id && x.day === b).length;
            return aCount - bCount;
          });

        let placed = false;
        for (const enforceGap of [true, false]) {
          for (const day of orderedDays) {
            // Order slot indices to prefer leaving a 1-hour gap from existing classes on that day
            const candidateIndices = [];
            for (let sIdx = 0; sIdx <= DEFAULT_SLOTS.length - durationSlots; sIdx++) {
              candidateIndices.push(sIdx);
            }
            candidateIndices.sort((ia, ib) => {
              const adj = idx => {
                const prev = DEFAULT_SLOTS[idx - 1];
                const next = DEFAULT_SLOTS[idx + durationSlots];
                return slots.some(x => x.batchId === batch.id && x.day === day && (x.slot === prev || x.slot === next)) ? 1 : 0;
              };
              return adj(ia) - adj(ib);
            });

            for (const sIdx of candidateIndices) {
              const needed = DEFAULT_SLOTS.slice(sIdx, sIdx + durationSlots);
              // Prevent 2-hour labs from spanning across the 12:00-13:00 Lunch Break
              if (durationSlots === 2 && needed[0].split('-')[1] !== needed[1].split('-')[0]) continue;
              if (enforceGap && exceedsSpacing(day, needed, fac.id, batch.id)) continue;

              for (const room of validRooms) {
                if (needed.every(sl => !isBusy(day, sl, fac.id, room.id, batch.id))) {
                  needed.forEach((slotLabel, offset) => {
                    slots.push({
                      id: `${batch.id}_${subj.code}_${i + 1}_${offset}`,
                      day,
                      slot: slotLabel,
                      subjectCode: subj.code,
                      subjectName: subj.name,
                      type: subj.type,
                      facultyId: fac.id,
                      facultyName: fac.name,
                      facultyEmail: fac.email || '',
                      batchId: batch.id,
                      department: batch.department,
                      roomId: room.id,
                      roomName: room.name
                    });
                  });
                  placed = true;
                  break;
                }
              }
              if (placed) break;
            }
            if (placed) break;
          }
          if (placed) break;
        }
      }
    });
  });

  return [{
    id: 'TT-DEMO-2026',
    department: 'ALL',
    semester: '3',
    createdAt: new Date().toISOString(),
    slots,
    unscheduled: []
  }];
}

function buildDemoDatasets() {
  const departments = [
    { id: 'DEPT-CS', name: 'Computer Science & Engineering', code: 'CSE' },
    { id: 'DEPT-EC', name: 'Electronics & Communication', code: 'ECE' },
    { id: 'DEPT-ME', name: 'Mechanical Engineering', code: 'ME' }
  ];

  const allDays = [...DAYS];

  const faculty = [
    { id: 'FAC-101', name: 'Dr. Ananya Sharma', department: 'CSE', specialization: 'AI & ML', email: 'ananya.sharma@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-102', name: 'Prof. Rajesh Kulkarni', department: 'CSE', specialization: 'Data Structures & Algorithms', email: 'rajesh.kulkarni@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-103', name: 'Dr. Meera Nair', department: 'CSE', specialization: 'Database Management Systems', email: 'meera.nair@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-104', name: 'Prof. Vikram Deshmukh', department: 'CSE', specialization: 'Operating Systems & Networks', email: 'vikram.deshmukh@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-105', name: 'Dr. Priya Menon', department: 'CSE', specialization: 'Software Engineering', email: 'priya.menon@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-109', name: 'Prof. Abhishek', department: 'CSE', specialization: 'Cloud & Distributed Systems', email: 'abhishek@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-106', name: 'Prof. Sneha Iyer', department: 'ECE', specialization: 'Digital Signal Processing', email: 'sneha.iyer@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'FAC-107', name: 'Dr. Vikram Patel', department: 'ME', specialization: 'Thermodynamics', email: 'vikram.patel@university.edu', availableDays: allDays, availableSlots: DEFAULT_SLOTS }
  ];

  const subjects = [
    { code: 'CS301', name: 'Data Structures & Algorithms', department: 'CSE', semester: '3', facultyId: 'FAC-102', weeklyHours: 3, type: 'Theory' },
    { code: 'CS302', name: 'Database Management Systems', department: 'CSE', semester: '3', facultyId: 'FAC-103', weeklyHours: 3, type: 'Theory' },
    { code: 'CS303', name: 'Operating Systems & Networks', department: 'CSE', semester: '3', facultyId: 'FAC-104', weeklyHours: 3, type: 'Theory' },
    { code: 'CS304', name: 'Software Engineering', department: 'CSE', semester: '3', facultyId: 'FAC-105', weeklyHours: 2, type: 'Theory' },
    { code: 'CS305', name: 'AI & Machine Learning', department: 'CSE', semester: '3', facultyId: 'FAC-101', weeklyHours: 3, type: 'Theory' },
    { code: 'CS307', name: 'Cloud & Distributed Systems', department: 'CSE', semester: '3', facultyId: 'FAC-109', weeklyHours: 2, type: 'Theory' },
    { code: 'CS306L', name: 'Algorithms & DBMS Lab', department: 'CSE', semester: '3', facultyId: 'FAC-105', weeklyHours: 2, type: 'Lab' },
    { code: 'EC301', name: 'Digital Signal Processing', department: 'ECE', semester: '3', facultyId: 'FAC-106', weeklyHours: 3, type: 'Theory' },
    { code: 'ME301', name: 'Thermodynamics', department: 'ME', semester: '3', facultyId: 'FAC-107', weeklyHours: 3, type: 'Theory' }
  ];

  const batches = [
    { id: 'BAT-CS3C', department: 'CSE', semester: '3', section: 'C', studentCount: 52 },
    { id: 'BAT-CS3A', department: 'CSE', semester: '3', section: 'A', studentCount: 55 },
    { id: 'BAT-CS3B', department: 'CSE', semester: '3', section: 'B', studentCount: 50 },
    { id: 'BAT-EC3B', department: 'ECE', semester: '3', section: 'B', studentCount: 45 }
  ];

  const rooms = [
    { id: 'RM-101', name: 'Lecture Hall 101', type: 'Classroom', capacity: 70, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'RM-102', name: 'Lecture Hall 102', type: 'Classroom', capacity: 60, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'RM-103', name: 'Seminar Room 103', type: 'Classroom', capacity: 55, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'RM-104', name: 'Lecture Hall 104', type: 'Classroom', capacity: 60, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'LAB-201', name: 'Computing Lab 201', type: 'Lab', capacity: 60, availableDays: allDays, availableSlots: DEFAULT_SLOTS },
    { id: 'LAB-202', name: 'Systems Lab 202', type: 'Lab', capacity: 55, availableDays: allDays, availableSlots: DEFAULT_SLOTS }
  ];

  const timetables = buildDemoTimetable(faculty, subjects, batches, rooms);

  const activities = [
    {
      id: 'ACT-INIT',
      action: 'Demo Data Initialized',
      detail: `Loaded ${faculty.length} faculty, ${batches.length} batches, and ${timetables[0].slots.length} synced class slots across Mon–Sat.`,
      timestamp: new Date().toISOString()
    }
  ];

  return {
    departments,
    faculty,
    subjects,
    batches,
    rooms,
    timetables,
    conflicts: [],
    activities
  };
}

async function seedDemoData(force = false) {
  const hasExistingData = ENTITIES.some(entity => state[entity].length > 0);
  if (!force && hasExistingData) return;

  const datasets = buildDemoDatasets();
  ENTITIES.forEach(entity => {
    state[entity] = datasets[entity];
    saveToLocalCache(entity, datasets[entity]);
  });

  try {
    const batch = writeBatch(db);
    ENTITIES.forEach(entity => {
      const ref = doc(db, COLLECTION_NAME, entity);
      batch.set(ref, {
        items: datasets[entity],
        updatedAt: serverTimestamp()
      });
    });
    await batch.commit();
    syncMode = 'firestore';
  } catch (err) {
    console.warn('Firestore seedDemoData fell back to local cache:', err);
    syncMode = 'local-cache';
    if (!warnedOffline && window.UI) {
      warnedOffline = true;
      window.UI.toast('Loaded demo data into local cache (Firestore sync pending)', 'warning');
    }
  }
}

function init() {
  if (initPromise) return initPromise;

  const hasLocalCache = loadFromLocalCache();

  initPromise = new Promise(resolve => {
    let resolved = false;
    const finishInit = () => {
      if (!resolved) {
        resolved = true;
        isReady = true;
        resolve();
      }
    };

    // Never block app boot if Firestore is slow or unreachable
    const bootTimeout = setTimeout(async () => {
      if (!resolved) {
        syncMode = 'local-cache';
        if (!hasLocalCache) {
          await seedDemoData(false);
        }
        finishInit();
      }
    }, 2500);

    try {
      const colRef = collection(db, COLLECTION_NAME);

      unsubscribeSnapshot = onSnapshot(
        colRef,
        async snapshot => {
          clearTimeout(bootTimeout);

          if (!snapshot.empty) {
            snapshot.docs.forEach(docSnap => {
              if (ENTITIES.includes(docSnap.id)) {
                const data = docSnap.data();
                const items = Array.isArray(data?.items) ? data.items : [];
                state[docSnap.id] = items;
                saveToLocalCache(docSnap.id, items);
              }
            });
            syncMode = snapshot.metadata.fromCache ? 'local-cache' : 'firestore';
          } else if (!hasLocalCache) {
            await seedDemoData(false);
          }

          if (!isReady) {
            finishInit();
            return;
          }

          notifyListeners({
            hasPendingWrites: snapshot.metadata.hasPendingWrites,
            fromCache: snapshot.metadata.fromCache,
            syncMode
          });
        },
        async err => {
          clearTimeout(bootTimeout);
          console.warn('Firestore real-time listener fallback to local cache:', err);
          syncMode = 'local-cache';
          if (!hasLocalCache && !ENTITIES.some(e => state[e].length > 0)) {
            await seedDemoData(false);
          }
          if (!warnedOffline && window.UI) {
            warnedOffline = true;
            window.UI.toast('Firestore sync unavailable — using local cache fallback', 'warning');
          }
          finishInit();
        }
      );
    } catch (err) {
      clearTimeout(bootTimeout);
      console.warn('Firestore init failed, using local cache fallback:', err);
      syncMode = 'local-cache';
      Promise.resolve(!hasLocalCache ? seedDemoData(false) : null).then(finishInit);
    }
  });

  return initPromise;
}

function getTodayDayName(date = new Date()) {
  const weekDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const name = weekDays[date.getDay()];
  return DAYS.includes(name) ? name : DAYS[0];
}

let selectedDay = getTodayDayName();

function getSelectedDay() {
  if (!DAYS.includes(selectedDay)) {
    selectedDay = getTodayDayName();
  }
  return selectedDay;
}

function setSelectedDay(dayName, notify = false) {
  if (!DAYS.includes(dayName)) return selectedDay;
  selectedDay = dayName;
  if (notify) {
    notifyListeners({ selectedDayChanged: true, selectedDay });
  }
  return selectedDay;
}

const Store = {
  DAYS,
  LUNCH_SLOT,
  DEFAULT_SLOTS,
  DISPLAY_SLOTS,
  init,
  subscribe,
  getAll,
  saveAll,
  logActivity,
  seedDemoData,
  getSyncStatus,
  getTodayDayName,
  getSelectedDay,
  setSelectedDay
};

window.Store = Store;
export default Store;
