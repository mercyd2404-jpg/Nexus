/**
 * Smart Free-Time & Opportunity Finder Engine
 * Analyzes a student's daily timetable, detects free periods (respecting institutional breaks),
 * matches opportunities across 6 categories, and builds balanced free-time plans.
 */
const FreeTimeFinder = (() => {
  const WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const INTEREST_OPTIONS = [
    { id: 'coding', label: 'Coding & Technology', icon: '💻' },
    { id: 'sports', label: 'Sports & Fitness', icon: '⚽' },
    { id: 'arts', label: 'Arts & Culture', icon: '🎨' },
    { id: 'music', label: 'Music & Dance', icon: '🎵' },
    { id: 'entrepreneurship', label: 'Entrepreneurship', icon: '🚀' },
    { id: 'research', label: 'Research & Innovation', icon: '🔬' },
    { id: 'speaking', label: 'Public Speaking & Debate', icon: '🎤' },
    { id: 'volunteering', label: 'Volunteering & Social Service', icon: '🤝' },
    { id: 'photography', label: 'Photography & Media', icon: '📸' },
    { id: 'robotics', label: 'Robotics & Electronics', icon: '🤖' },
    { id: 'literature', label: 'Literature & Reading', icon: '📖' },
    { id: 'leadership', label: 'Leadership & Management', icon: '🧭' }
  ];

  const EVENT_FILTERS = [
    'All',
    'Technical',
    'Cultural',
    'Sports',
    'Workshops',
    'Competitions',
    'Volunteering',
    'Clubs',
    'Career events'
  ];

  function getDemoDataset() {
    return {
      isDemo: true,
      student: {
        name: 'Rahul',
        department: 'Computer Science',
        semester: '5',
        batch: 'CSE A'
      },
      interests: ['coding', 'robotics', 'photography', 'entrepreneurship'],
      slotOrder: ['09:00-10:00', '10:00-11:00', '11:00-12:00', '13:00-14:00', '14:00-15:00', '15:00-16:00'],
      lunchBreak: { startMin: 12 * 60, endMin: 13 * 60, label: '12:00 PM – 1:00 PM', title: 'Lunch Break' },
      classesByDay: {
        Monday: [
          {
            id: 'DEMO_MON_1', slot: '09:00-10:00', subjectCode: 'CS501', subjectName: 'Data Structures',
            facultyName: 'Dr. Aarav Sharma', roomName: 'Room 101', roomId: 'RM-101', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_MON_2', slot: '11:00-12:00', subjectCode: 'CS502', subjectName: 'Java Programming',
            facultyName: 'Prof. Priya Nair', roomName: 'Room 102', roomId: 'RM-102', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_MON_3', slot: '13:00-14:00', subjectCode: 'MA501', subjectName: 'Mathematics',
            facultyName: 'Dr. Rohan Verma', roomName: 'Room 103', roomId: 'RM-103', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          }
        ],
        Tuesday: [
          {
            id: 'DEMO_TUE_1', slot: '09:00-10:00', subjectCode: 'CS503', subjectName: 'Operating Systems',
            facultyName: 'Dr. Rohan Verma', roomName: 'Room 101', roomId: 'RM-101', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_TUE_2', slot: '10:00-11:00', subjectCode: 'CS504', subjectName: 'Database Management Systems',
            facultyName: 'Prof. Priya Nair', roomName: 'Room 102', roomId: 'RM-102', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_TUE_3', slot: '13:00-14:00', subjectCode: 'CS505L', subjectName: 'Algorithms & DBMS Lab',
            facultyName: 'Dr. Aarav Sharma', roomName: 'Computing Lab 201', roomId: 'LAB-201', batchId: 'CSE A', department: 'Computer Science', type: 'Lab'
          },
          {
            id: 'DEMO_TUE_4', slot: '14:00-15:00', subjectCode: 'CS505L', subjectName: 'Algorithms & DBMS Lab',
            facultyName: 'Dr. Aarav Sharma', roomName: 'Computing Lab 201', roomId: 'LAB-201', batchId: 'CSE A', department: 'Computer Science', type: 'Lab'
          }
        ],
        Wednesday: [
          {
            id: 'DEMO_WED_1', slot: '10:00-11:00', subjectCode: 'CS506', subjectName: 'Computer Networks',
            facultyName: 'Prof. Sneha Iyer', roomName: 'Room 104', roomId: 'RM-104', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_WED_2', slot: '14:00-15:00', subjectCode: 'CS507', subjectName: 'Software Engineering',
            facultyName: 'Dr. Ananya', roomName: 'Room 102', roomId: 'RM-102', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          }
        ],
        Thursday: [
          {
            id: 'DEMO_THU_1', slot: '09:00-10:00', subjectCode: 'CS501', subjectName: 'Data Structures',
            facultyName: 'Dr. Aarav Sharma', roomName: 'Room 101', roomId: 'RM-101', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_THU_2', slot: '11:00-12:00', subjectCode: 'CS506', subjectName: 'Computer Networks',
            facultyName: 'Prof. Sneha Iyer', roomName: 'Room 104', roomId: 'RM-104', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_THU_3', slot: '13:00-14:00', subjectCode: 'MA501', subjectName: 'Mathematics',
            facultyName: 'Dr. Rohan Verma', roomName: 'Room 103', roomId: 'RM-103', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          },
          {
            id: 'DEMO_THU_4', slot: '14:00-15:00', subjectCode: 'CS504', subjectName: 'Database Management Systems',
            facultyName: 'Prof. Priya Nair', roomName: 'Room 102', roomId: 'RM-102', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          }
        ],
        Friday: [
          {
            id: 'DEMO_FRI_1', slot: '09:00-10:00', subjectCode: 'CS502L', subjectName: 'Java Programming Lab',
            facultyName: 'Prof. Priya Nair', roomName: 'Systems Lab 202', roomId: 'LAB-202', batchId: 'CSE A', department: 'Computer Science', type: 'Lab'
          },
          {
            id: 'DEMO_FRI_2', slot: '10:00-11:00', subjectCode: 'CS502L', subjectName: 'Java Programming Lab',
            facultyName: 'Prof. Priya Nair', roomName: 'Systems Lab 202', roomId: 'LAB-202', batchId: 'CSE A', department: 'Computer Science', type: 'Lab'
          },
          {
            id: 'DEMO_FRI_3', slot: '13:00-14:00', subjectCode: 'CS503', subjectName: 'Operating Systems',
            facultyName: 'Dr. Rohan Verma', roomName: 'Room 101', roomId: 'RM-101', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          }
        ],
        Saturday: [
          {
            id: 'DEMO_SAT_1', slot: '10:00-11:00', subjectCode: 'CS599', subjectName: 'Project Seminar & Review',
            facultyName: 'Dr. Ananya', roomName: 'Seminar Hall', roomId: 'RM-105', batchId: 'CSE A', department: 'Computer Science', type: 'Theory'
          }
        ]
      },
      project: {
        isDemo: true,
        title: 'Smart Attendance System',
        guide: 'Dr. Ananya',
        nextReview: 'Friday',
        lastMeeting: 'Last Tuesday',
        tasks: [
          { id: 'PT-1', text: 'Complete database integration', done: false },
          { id: 'PT-2', text: 'Test backend APIs', done: false },
          { id: 'PT-3', text: 'Prepare architecture documentation', done: false },
          { id: 'PT-4', text: 'Prepare project progress presentation', done: false }
        ],
        notes: [
          { id: 'PN-1', text: 'Dr. Ananya suggested adding automated attendance export before Friday review.', date: 'Last Tuesday' }
        ],
        reminders: [
          { id: 'PR-1', text: 'Schedule 15-min progress check-in with Dr. Ananya before Friday review', date: 'Thursday' }
        ]
      },
      events: [
        {
          id: 'EVT-DEMO-1',
          isDemo: true,
          title: 'Web Development Workshop',
          category: 'Technical',
          tags: ['Technical', 'Workshops'],
          interestKeys: ['coding'],
          date: 'Today',
          time: '2:00 PM – 3:00 PM',
          startMin: 14 * 60,
          endMin: 15 * 60,
          durationMins: 60,
          venue: 'Seminar Hall',
          deadline: 'Open until 1:45 PM today',
          eligibility: 'All Engineering Students',
          seats: '18 seats left',
          status: 'Open',
          description: 'Hands-on session on modern full-stack APIs and responsive UI patterns.'
        },
        {
          id: 'EVT-DEMO-2',
          isDemo: true,
          title: 'Inter-College Coding Competition',
          category: 'Competitions',
          tags: ['Technical', 'Competitions'],
          interestKeys: ['coding', 'research'],
          date: 'Tomorrow',
          time: '10:00 AM – 12:00 PM',
          startMin: null,
          endMin: null,
          durationMins: 45,
          venue: 'Main Auditorium & Online',
          deadline: 'Tonight, 11:59 PM',
          eligibility: 'CSE / ECE (Sem 3–8)',
          seats: '42 teams registered',
          status: 'Open',
          description: 'Algorithmic problem-solving contest; use a 45-min free slot today to register and warm up.'
        },
        {
          id: 'EVT-DEMO-3',
          isDemo: true,
          title: 'Photography Club Meetup',
          category: 'Clubs',
          tags: ['Cultural', 'Clubs'],
          interestKeys: ['photography', 'arts'],
          date: 'Today',
          time: '3:00 PM – 3:45 PM',
          startMin: 15 * 60,
          endMin: 15 * 60 + 45,
          durationMins: 45,
          venue: 'College Campus',
          deadline: 'Walk-in / Open',
          eligibility: 'All Students',
          seats: 'Open',
          status: 'Open',
          description: 'Golden-hour campus photo walk and composition critique with club mentors.'
        },
        {
          id: 'EVT-DEMO-4',
          isDemo: true,
          title: 'College Cultural Fest Volunteer Registration',
          category: 'Volunteering',
          tags: ['Cultural', 'Volunteering'],
          interestKeys: ['volunteering', 'leadership'],
          date: 'This Week',
          time: 'Flexible (30 mins)',
          startMin: null,
          endMin: null,
          durationMins: 30,
          venue: 'Student Activity Center',
          deadline: 'Friday, 5:00 PM',
          eligibility: 'All Undergraduate Batches',
          seats: '25 volunteer slots',
          status: 'Open',
          description: 'Join hospitality, stage coordination, or media coverage teams for the annual fest.'
        },
        {
          id: 'EVT-DEMO-5',
          isDemo: true,
          title: 'Robotics Club Activity',
          category: 'Clubs',
          tags: ['Technical', 'Clubs'],
          interestKeys: ['robotics', 'coding'],
          date: 'Today',
          time: '2:30 PM – 3:30 PM',
          startMin: 14 * 60 + 30,
          endMin: 15 * 60 + 30,
          durationMins: 60,
          venue: 'Robotics Lab',
          deadline: 'Open today',
          eligibility: 'All Tech Enthusiasts',
          seats: '12 kits available',
          status: 'Open',
          description: 'Build and test autonomous line-follower sensor calibration with club leads.'
        },
        {
          id: 'EVT-DEMO-6',
          isDemo: true,
          title: 'Sports and Fitness Session',
          category: 'Sports',
          tags: ['Sports'],
          interestKeys: ['sports'],
          date: 'Today',
          time: '3:15 PM – 4:00 PM',
          startMin: 15 * 60 + 15,
          endMin: 16 * 60,
          durationMins: 45,
          venue: 'Main Sports Ground',
          deadline: 'No registration needed',
          eligibility: 'All Students',
          seats: 'Open',
          status: 'Open',
          description: 'Outdoor badminton, track warm-ups, and team fitness drills to recharge.'
        },
        {
          id: 'EVT-DEMO-7',
          isDemo: true,
          title: 'Entrepreneurship Seminar',
          category: 'Career events',
          tags: ['Career events', 'Technical'],
          interestKeys: ['entrepreneurship', 'leadership'],
          date: 'Today',
          time: '10:00 AM – 10:45 AM',
          startMin: 10 * 60,
          endMin: 10 * 60 + 45,
          durationMins: 45,
          venue: 'Innovation Hub',
          deadline: 'Open until 9:55 AM',
          eligibility: 'All Departments',
          seats: '24 seats left',
          status: 'Open',
          description: 'From campus prototype to MVP: alumni founders share pitch and validation lessons.'
        },
        {
          id: 'EVT-DEMO-8',
          isDemo: true,
          title: 'Technical Paper Presentation',
          category: 'Competitions',
          tags: ['Technical', 'Competitions'],
          interestKeys: ['research', 'speaking', 'coding'],
          date: 'Saturday',
          time: '10:00 AM – 1:00 PM',
          startMin: null,
          endMin: null,
          durationMins: 30,
          venue: 'Conference Hall B',
          deadline: 'Thursday, 6:00 PM',
          eligibility: 'Sem 3–8 Students',
          seats: '10 abstract slots left',
          status: 'Open',
          description: 'Submit an abstract on AI, IoT, or Systems; use 30 mins today to draft your outline.'
        }
      ]
    };
  }

  function parseSlotRange(slotStr) {
    const parts = String(slotStr || '').split('-');
    if (parts.length !== 2) return null;
    const toMins = hhmm => {
      const [h, m] = hhmm.trim().split(':').map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) return null;
      return h * 60 + m;
    };
    const startMin = toMins(parts[0]);
    const endMin = toMins(parts[1]);
    if (startMin === null || endMin === null || endMin <= startMin) return null;
    return { startMin, endMin };
  }

  function formatTime12(mins) {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  }

  function formatDuration(mins) {
    if (mins < 60) return `${mins} mins`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem === 0 ? `${hrs} hr${hrs > 1 ? 's' : ''}` : `${hrs}h ${rem}m`;
  }

  function getGreeting(date = new Date()) {
    const hr = date.getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  }

  function getTodayDayName(date = new Date()) {
    const name = WEEK_DAYS[date.getDay()];
    return Store.DAYS.includes(name) ? name : Store.DAYS[0];
  }

  function getDayRelation(dayName, now = new Date()) {
    const todayName = WEEK_DAYS[now.getDay()];
    const todayIdx = Store.DAYS.indexOf(todayName);
    const targetIdx = Store.DAYS.indexOf(dayName);
    if (todayIdx === -1 || targetIdx === -1) {
      return todayName === 'Sunday' ? 'future' : 'today';
    }
    if (targetIdx < todayIdx) return 'past';
    if (targetIdx > todayIdx) return 'future';
    return 'today';
  }

  function getClassStatus(slotItem, dayRelation, nowMins) {
    if (slotItem.cancelled || String(slotItem.status || '').toLowerCase() === 'cancelled') {
      return 'Cancelled';
    }
    if (dayRelation === 'past') return 'Completed';
    if (dayRelation === 'future') return 'Upcoming';
    if (nowMins >= slotItem.endMin) return 'Completed';
    if (nowMins >= slotItem.startMin && nowMins < slotItem.endMin) return 'Ongoing';
    return 'Upcoming';
  }

  /**
   * Build chronological daily schedule and detect free periods.
   * Supports both real Firestore timetables and non-destructive Demo Mode.
   */
  function analyzeDay({ batchId, dayName, now = new Date(), demoActive = false }) {
    const demo = demoActive ? getDemoDataset() : null;
    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const allSlots = activeTT?.slots || [];

    const daySlots = demo
      ? (demo.classesByDay[dayName] || [])
      : (batchId
          ? allSlots.filter(s => (s.batchId || '').toLowerCase() === batchId.toLowerCase() && s.day === dayName)
          : []);

    const dayRelation = getDayRelation(dayName, now);
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const slotOrder = demo ? [...demo.slotOrder] : [...Store.DEFAULT_SLOTS];
    daySlots.forEach(s => {
      if (s.slot && !slotOrder.includes(s.slot)) {
        slotOrder.push(s.slot);
      }
    });

    const parsedSlots = slotOrder
      .map(label => {
        const range = parseSlotRange(label);
        return range ? { label, ...range } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.startMin - b.startMin);

    const timeline = [];
    const classes = [];
    const freePeriods = [];

    const allBatches = Store.getAll('batches');
    const studentBatchObj = allBatches.find(b => (b.id || '').toLowerCase() === (batchId || '').toLowerCase());
    const peerBatches = (!demo && studentBatchObj)
      ? allBatches.filter(b =>
          b.id !== studentBatchObj.id &&
          b.department === studentBatchObj.department &&
          String(b.semester) === String(studentBatchObj.semester)
        )
      : [];

    function getFreePeerBatches(slotLabel) {
      if (!peerBatches.length) return [];
      return peerBatches
        .filter(peer => !allSlots.some(s =>
          s.day === dayName &&
          s.slot === slotLabel &&
          s.batchId === peer.id &&
          !s.cancelled &&
          String(s.status || '').toLowerCase() !== 'cancelled'
        ))
        .map(p => p.id);
    }

    let pendingFree = null;
    let lunchInserted = false;

    const flushPendingFree = () => {
      if (!pendingFree) return;
      freePeriods.push(pendingFree);
      timeline.push({ kind: 'free', ...pendingFree });
      pendingFree = null;
    };

    parsedSlots.forEach(slotMeta => {
      // Always insert explicit Lunch Break (12:00 PM – 1:00 PM) and never count it as free study time
      if (!lunchInserted && slotMeta.startMin >= 13 * 60) {
        flushPendingFree();
        lunchInserted = true;
        timeline.push({
          kind: 'break',
          title: 'Lunch Break',
          startLabel: formatTime12(12 * 60),
          endLabel: formatTime12(13 * 60),
          durationMins: 60
        });
      }
      if (slotMeta.startMin >= 12 * 60 && slotMeta.endMin <= 13 * 60) {
        flushPendingFree();
        if (!lunchInserted) {
          lunchInserted = true;
          timeline.push({
            kind: 'break',
            title: 'Lunch Break',
            startLabel: formatTime12(12 * 60),
            endLabel: formatTime12(13 * 60),
            durationMins: 60
          });
        }
        return;
      }

      const matching = daySlots.filter(s => s.slot === slotMeta.label);
      const activeClass = matching.find(
        s => !s.cancelled && String(s.status || '').toLowerCase() !== 'cancelled'
      );
      const cancelledClass = !activeClass ? matching[0] : null;

      if (activeClass) {
        flushPendingFree();
        const status = getClassStatus({ ...activeClass, ...slotMeta }, dayRelation, nowMins);
        const classEntry = {
          kind: 'class',
          ...activeClass,
          ...slotMeta,
          startLabel: formatTime12(slotMeta.startMin),
          endLabel: formatTime12(slotMeta.endMin),
          durationMins: slotMeta.endMin - slotMeta.startMin,
          status
        };
        classes.push(classEntry);
        timeline.push(classEntry);
      } else {
        if (cancelledClass) {
          const cancelledEntry = {
            kind: 'class',
            ...cancelledClass,
            ...slotMeta,
            startLabel: formatTime12(slotMeta.startMin),
            endLabel: formatTime12(slotMeta.endMin),
            durationMins: slotMeta.endMin - slotMeta.startMin,
            status: 'Cancelled'
          };
          classes.push(cancelledEntry);
          timeline.push(cancelledEntry);
        }

        const freePeers = getFreePeerBatches(slotMeta.label);
        if (pendingFree && pendingFree.endMin === slotMeta.startMin) {
          pendingFree.endMin = slotMeta.endMin;
          pendingFree.endLabel = formatTime12(slotMeta.endMin);
          pendingFree.durationMins = pendingFree.endMin - pendingFree.startMin;
          pendingFree.slotLabels.push(slotMeta.label);
          pendingFree.peerBatches = pendingFree.peerBatches.filter(p => freePeers.includes(p));
        } else {
          flushPendingFree();
          pendingFree = {
            id: `FREE_${demo ? 'DEMO' : dayName}_${slotMeta.label}`,
            day: dayName,
            startMin: slotMeta.startMin,
            endMin: slotMeta.endMin,
            startLabel: formatTime12(slotMeta.startMin),
            endLabel: formatTime12(slotMeta.endMin),
            durationMins: slotMeta.endMin - slotMeta.startMin,
            slotLabels: [slotMeta.label],
            fromCancelled: Boolean(cancelledClass),
            peerBatches: freePeers
          };
        }
      }
    });

    flushPendingFree();

    const completedCount = classes.filter(c => c.status === 'Completed').length;
    const upcomingCount = classes.filter(c => c.status === 'Upcoming' || c.status === 'Ongoing').length;
    const cancelledCount = classes.filter(c => c.status === 'Cancelled').length;
    const totalFreeMins = freePeriods.reduce((sum, fp) => sum + fp.durationMins, 0);

    return {
      isDemo: Boolean(demo),
      isToday: dayRelation === 'today',
      hasTimetable: Boolean(demo || activeTT),
      timetableId: demo ? 'DEMO-TT' : (activeTT?.id || null),
      dayName,
      dayRelation,
      classes,
      freePeriods,
      timeline,
      summary: {
        totalClasses: classes.length - cancelledCount,
        completedClasses: completedCount,
        upcomingClasses: upcomingCount,
        cancelledClasses: cancelledCount,
        freePeriodCount: freePeriods.length,
        totalFreeMins
      }
    };
  }

  function analyzeFacultyDay({ facultyId, facultyName, facultyEmail, dayName, now = new Date() }) {
    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const allSlots = activeTT?.slots || [];
    const allFaculty = Store.getAll('faculty');
    const cleanId = (facultyId || '').trim().toLowerCase();
    const cleanName = (facultyName || '').trim().toLowerCase();
    const cleanEmail = (facultyEmail || '').trim().toLowerCase();

    const facultySlots = allSlots.filter(s => {
      if (s.day !== dayName) return false;
      if (cleanId && (s.facultyId || '').trim().toLowerCase() === cleanId) return true;
      if (cleanEmail) {
        const slotEmail = (s.facultyEmail || '').trim().toLowerCase();
        if (slotEmail && slotEmail === cleanEmail) return true;
        const facRec = allFaculty.find(f => f.id === s.facultyId);
        if (facRec && (facRec.email || '').trim().toLowerCase() === cleanEmail) return true;
      }
      return Boolean(cleanName) && (s.facultyName || '').trim().toLowerCase() === cleanName;
    });

    const dayRelation = getDayRelation(dayName, now);
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const slotOrder = [...Store.DEFAULT_SLOTS];
    facultySlots.forEach(s => {
      if (s.slot && !slotOrder.includes(s.slot)) slotOrder.push(s.slot);
    });

    const parsedSlots = slotOrder
      .map(label => {
        const range = parseSlotRange(label);
        return range ? { label, ...range } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.startMin - b.startMin);

    const classes = [];
    const freePeriods = [];
    let pendingFree = null;

    const flushFree = () => {
      if (!pendingFree) return;
      freePeriods.push(pendingFree);
      pendingFree = null;
    };

    parsedSlots.forEach(slotMeta => {
      const match = facultySlots.find(s => s.slot === slotMeta.label && !s.cancelled);
      if (match) {
        flushFree();
        classes.push({
          ...match,
          ...slotMeta,
          startLabel: formatTime12(slotMeta.startMin),
          endLabel: formatTime12(slotMeta.endMin),
          durationMins: slotMeta.endMin - slotMeta.startMin,
          status: getClassStatus({ ...match, ...slotMeta }, dayRelation, nowMins)
        });
      } else if (pendingFree && pendingFree.endMin === slotMeta.startMin) {
        pendingFree.endMin = slotMeta.endMin;
        pendingFree.endLabel = formatTime12(slotMeta.endMin);
        pendingFree.durationMins = pendingFree.endMin - pendingFree.startMin;
      } else {
        flushFree();
        pendingFree = {
          id: `FAC_FREE_${dayName}_${slotMeta.label}`,
          startMin: slotMeta.startMin,
          endMin: slotMeta.endMin,
          startLabel: formatTime12(slotMeta.startMin),
          endLabel: formatTime12(slotMeta.endMin),
          durationMins: slotMeta.endMin - slotMeta.startMin
        };
      }
    });
    flushFree();

    return {
      isToday: dayRelation === 'today',
      dayName,
      classes,
      freePeriods,
      summary: {
        totalClasses: classes.length,
        completedClasses: classes.filter(c => c.status === 'Completed').length,
        upcomingClasses: classes.filter(c => c.status === 'Upcoming' || c.status === 'Ongoing').length,
        freePeriodCount: freePeriods.length,
        totalFreeMins: freePeriods.reduce((acc, f) => acc + f.durationMins, 0)
      }
    };
  }

  function analyzeAdminDay({ dayName, now = new Date() }) {
    const timetables = Store.getAll('timetables');
    const activeTT = timetables[0] || null;
    const allSlots = activeTT?.slots || [];
    const daySlots = allSlots.filter(s => s.day === dayName && !s.cancelled);
    const dayRelation = getDayRelation(dayName, now);
    const nowMins = now.getHours() * 60 + now.getMinutes();

    let completed = 0;
    let upcoming = 0;
    daySlots.forEach(s => {
      const range = parseSlotRange(s.slot);
      const status = range ? getClassStatus({ ...s, ...range }, dayRelation, nowMins) : 'Upcoming';
      if (status === 'Completed') completed++;
      else upcoming++;
    });

    return {
      isToday: dayRelation === 'today',
      dayName,
      totalClasses: daySlots.length,
      completedClasses: completed,
      upcomingClasses: upcoming
    };
  }

  function getCampusEvents({ demoActive = false }) {
    const realEvents = Store.getAll('opportunities');
    if (realEvents.length) {
      return realEvents.map(e => ({ ...e, isDemo: false }));
    }
    if (demoActive) {
      return getDemoDataset().events;
    }
    return [];
  }

  function eventFitsInFreePeriod(ev, fp) {
    if (ev.durationMins > fp.durationMins) return false;
    if (typeof ev.startMin === 'number' && typeof ev.endMin === 'number') {
      return ev.startMin >= fp.startMin && ev.endMin <= fp.endMin;
    }
    return true;
  }

  /**
   * 6-Category Smart Opportunity Matching Engine
   * Never recommends activities overlapping official classes or exceeding free period duration.
   * Distributes recommendations across academic, technical, project, extracurricular, events, and well-being.
   */
  function generateOpportunities({ analysis, planner = {}, demoActive = false }) {
    const completedMap = planner.completed || {};
    const dismissedMap = planner.dismissed || {};
    const interests = Array.isArray(planner.interests) && planner.interests.length
      ? planner.interests
      : (demoActive ? getDemoDataset().interests : []);

    const project = planner.project || (demoActive ? getDemoDataset().project : null);
    const pendingProjectTasks = (project?.tasks || []).filter(t => !t.done);
    const events = getCampusEvents({ demoActive });
    const allSubjects = Store.getAll('subjects');

    const recommendations = [];
    const byFreePeriod = {};

    analysis.freePeriods.forEach(fp => {
      const candidates = [];
      const prevClasses = analysis.classes.filter(c => c.status !== 'Cancelled' && c.endMin <= fp.startMin);
      const nextClasses = analysis.classes.filter(c => c.status !== 'Cancelled' && c.startMin >= fp.endMin);
      const lastClass = prevClasses[prevClasses.length - 1] || null;
      const nextClass = nextClasses[0] || null;

      // 1. Project & Guide Follow-up (Category C)
      if (project && pendingProjectTasks.length && fp.durationMins >= 30) {
        const topTask = pendingProjectTasks[0];
        candidates.push({
          id: `OPP_${fp.id}_PROJ`,
          freePeriodId: fp.id,
          category: 'Project Development',
          bucket: 'project',
          icon: '🛠️',
          title: `Prepare for Project Guide Meeting (${project.guide})`,
          reason: `Review "${project.nextReview}" approaching — work on "${topTask.text}" before meeting ${project.guide}.`,
          durationMins: Math.min(30, fp.durationMins),
          priority: 'High',
          suggestedStart: fp.startLabel,
          actionLabel: 'Prepare Now',
          targetTab: 'project',
          isDemo: Boolean(project.isDemo || demoActive)
        });
      }

      // 2. Technical & Professional / Events & Competitions (Categories B & E)
      const matchingEvents = events
        .filter(ev => eventFitsInFreePeriod(ev, fp))
        .sort((a, b) => {
          const aMatch = (a.interestKeys || []).some(k => interests.includes(k)) ? 0 : 1;
          const bMatch = (b.interestKeys || []).some(k => interests.includes(k)) ? 0 : 1;
          return aMatch - bMatch;
        });

      const techEvent = matchingEvents.find(ev =>
        ev.category === 'Technical' || ev.category === 'Competitions' || ev.category === 'Career events'
      );
      if (techEvent) {
        candidates.push({
          id: `OPP_${fp.id}_EVT_${techEvent.id}`,
          freePeriodId: fp.id,
          category: 'Technical Opportunity',
          bucket: 'technical',
          icon: '⚡',
          title: techEvent.title,
          reason: `${techEvent.venue} • ${techEvent.description}`,
          durationMins: techEvent.durationMins,
          priority: 'High',
          suggestedStart: techEvent.startMin ? formatTime12(techEvent.startMin) : fp.startLabel,
          timeWindow: techEvent.time,
          venue: techEvent.venue,
          eventId: techEvent.id,
          actionLabel: 'View Event',
          targetTab: 'events',
          isDemo: Boolean(techEvent.isDemo)
        });
      }

      // 3. Extracurricular & Campus Activities (Category D)
      const extraEvent = matchingEvents.find(ev =>
        ev.category === 'Clubs' || ev.category === 'Volunteering' || ev.category === 'Sports'
      );
      if (extraEvent) {
        candidates.push({
          id: `OPP_${fp.id}_EXT_${extraEvent.id}`,
          freePeriodId: fp.id,
          category: 'Extracurricular',
          bucket: 'extracurricular',
          icon: extraEvent.category === 'Sports' ? '⚽' : '📸',
          title: extraEvent.title,
          reason: `${extraEvent.venue} • ${extraEvent.description}`,
          durationMins: extraEvent.durationMins,
          priority: 'Medium',
          suggestedStart: extraEvent.startMin ? formatTime12(extraEvent.startMin) : fp.startLabel,
          timeWindow: extraEvent.time,
          venue: extraEvent.venue,
          eventId: extraEvent.id,
          actionLabel: 'Join Activity',
          targetTab: 'events',
          isDemo: Boolean(extraEvent.isDemo)
        });
      }

      // 4. Academic Opportunities (Category A)
      if (lastClass) {
        candidates.push({
          id: `OPP_${fp.id}_ACAD_${lastClass.subjectCode}`,
          freePeriodId: fp.id,
          category: 'Academic',
          bucket: 'academic',
          icon: '📚',
          title: `Revise ${lastClass.subjectName}`,
          reason: `Reinforce concepts from your ${lastClass.startLabel} class for upcoming assessments.`,
          durationMins: Math.min(30, fp.durationMins),
          priority: 'High',
          suggestedStart: fp.startLabel,
          actionLabel: 'Start Revision',
          isDemo: Boolean(demoActive)
        });
      } else if (nextClass) {
        candidates.push({
          id: `OPP_${fp.id}_PREP_${nextClass.subjectCode}`,
          freePeriodId: fp.id,
          category: 'Academic',
          bucket: 'academic',
          icon: '📚',
          title: `Preview ${nextClass.subjectName}`,
          reason: `Prepare ahead of your ${nextClass.startLabel} class in ${nextClass.roomName}.`,
          durationMins: Math.min(30, fp.durationMins),
          priority: 'Medium',
          suggestedStart: fp.startLabel,
          actionLabel: 'Start Revision',
          isDemo: Boolean(demoActive)
        });
      } else if (allSubjects.length) {
        const s = allSubjects[0];
        candidates.push({
          id: `OPP_${fp.id}_ACAD_GEN`,
          freePeriodId: fp.id,
          category: 'Academic',
          bucket: 'academic',
          icon: '📚',
          title: `Review ${s.name} Notes`,
          reason: `Use this open slot to consolidate ${s.code} lecture notes.`,
          durationMins: Math.min(30, fp.durationMins),
          priority: 'Medium',
          suggestedStart: fp.startLabel,
          actionLabel: 'Start Revision',
          isDemo: false
        });
      }

      // 5. Personal Development & Well-being (Category F)
      const wantsSpeaking = interests.includes('speaking') || interests.includes('leadership');
      const wantsSports = interests.includes('sports');
      candidates.push({
        id: `OPP_${fp.id}_WELL`,
        freePeriodId: fp.id,
        category: 'Personal Development',
        bucket: 'wellbeing',
        icon: wantsSports ? '🏃' : (wantsSpeaking ? '🎤' : '🌿'),
        title: wantsSpeaking
          ? 'Public Speaking & Pitch Practice'
          : (wantsSports ? 'Campus Walk & Fitness Recharge' : 'Mindful Break & Skill Reading'),
        reason: 'Maintain healthy academic balance and build communication or physical well-being.',
        durationMins: Math.min(30, fp.durationMins),
        priority: 'Low',
        suggestedStart: fp.durationMins >= 90 ? formatTime12(fp.endMin - 30) : fp.startLabel,
        actionLabel: 'Start Activity',
        isDemo: Boolean(demoActive)
      });

      const activeList = candidates
        .filter(c => !dismissedMap[c.id])
        .map(c => ({ ...c, completed: Boolean(completedMap[c.id]) }));

      byFreePeriod[fp.id] = activeList;
      activeList.forEach(item => recommendations.push(item));
    });

    // Deduplicate by title across the day to avoid repetitive cards while keeping variety
    const seenTitles = new Set();
    const balanced = [];
    recommendations.forEach(rec => {
      if (!seenTitles.has(rec.title)) {
        seenTitles.add(rec.title);
        balanced.push(rec);
      }
    });

    return {
      recommendations: balanced,
      byFreePeriod,
      events,
      project,
      interests
    };
  }

  /**
   * Build a time-sliced suggested plan for a specific free period ("Find Best Opportunities").
   * Balances across Project, Technical/Event, Academic, and Personal Development/Break.
   */
  function buildSlotPlan(fp, slotRecs = []) {
    const plan = [];
    let cursor = fp.startMin;
    const remaining = () => fp.endMin - cursor;

    const bucketsOrder = ['project', 'technical', 'extracurricular', 'academic', 'wellbeing'];
    const pickedIds = new Set();

    // First try matching distinct categories that fit inside remaining time
    bucketsOrder.forEach(bucket => {
      if (remaining() < 15) return;
      const match = slotRecs.find(r => r.bucket === bucket && !pickedIds.has(r.id) && r.durationMins <= remaining());
      if (match) {
        pickedIds.add(match.id);
        const startMin = cursor;
        const endMin = cursor + match.durationMins;
        cursor = endMin;
        plan.push({
          id: `PLAN_${fp.id}_${match.id}`,
          recId: match.id,
          startLabel: formatTime12(startMin),
          endLabel: formatTime12(endMin),
          durationMins: match.durationMins,
          title: match.title,
          category: match.category,
          reason: match.reason,
          completed: Boolean(match.completed)
        });
      }
    });

    if (remaining() >= 15) {
      plan.push({
        id: `PLAN_${fp.id}_REST`,
        recId: null,
        startLabel: formatTime12(cursor),
        endLabel: formatTime12(fp.endMin),
        durationMins: remaining(),
        title: 'Take a break or prepare for next class',
        category: 'Well-being',
        reason: 'Buffer time to transition smoothly into your next scheduled session.',
        completed: false
      });
    }

    return plan;
  }

  function buildNotifications({ project, events, planner, demoActive }) {
    const notes = [];
    const pendingCount = (project?.tasks || []).filter(t => !t.done).length;
    if (project && pendingCount > 0) {
      notes.push({
        id: 'N-PROJ',
        type: 'warning',
        title: `Project Review (${project.nextReview})`,
        detail: `${pendingCount} pending task(s) for "${project.title}" with ${project.guide}.`
      });
    }

    const savedIds = Object.keys(planner?.savedEvents || {}).filter(k => planner.savedEvents[k]);
    if (savedIds.length) {
      notes.push({
        id: 'N-SAVED',
        type: 'info',
        title: `${savedIds.length} Saved Campus Opportunit${savedIds.length === 1 ? 'y' : 'ies'}`,
        detail: 'Check deadlines and add them to your Free-Time Planner.'
      });
    }

    const urgentEvent = events.find(e => String(e.deadline || '').toLowerCase().includes('tonight') || String(e.deadline || '').toLowerCase().includes('today'));
    if (urgentEvent) {
      notes.push({
        id: 'N-DEADLINE',
        type: 'primary',
        title: `Deadline Approaching: ${urgentEvent.title}`,
        detail: `Registration deadline: ${urgentEvent.deadline}${urgentEvent.isDemo || demoActive ? ' (DEMO DATA)' : ''}`
      });
    }

    return notes.slice(0, 4);
  }

  return {
    INTEREST_OPTIONS,
    EVENT_FILTERS,
    getDemoDataset,
    parseSlotRange,
    formatTime12,
    formatDuration,
    getGreeting,
    getTodayDayName,
    analyzeDay,
    analyzeFacultyDay,
    analyzeAdminDay,
    generateOpportunities,
    buildSlotPlan,
    buildNotifications
  };
})();
window.FreeTimeFinder = FreeTimeFinder;
