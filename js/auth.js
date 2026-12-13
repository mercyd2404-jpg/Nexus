/**
 * Role-Based Authentication & Session Module (Student, Faculty, Admin + Demo Guest)
 * Persists session via Firebase onAuthStateChanged + Firestore users/{uid} profile.
 */
import {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from './firebase.js';

const ADMIN_ACCESS_CODE = 'NEXUSADMIN';
const GUEST_MODE_KEY = 'nexus_sched_guest_mode';
const AUTH_DISMISSED_KEY = 'nexus_sched_auth_dismissed';
const PROFILE_CACHE_PREFIX = 'nexus_sched_profile_';

const ROLE_LABELS = {
  admin: 'Admin',
  faculty: 'Faculty',
  student: 'Student',
  guest: 'Demo Guest'
};

let currentUser = null;
let currentProfile = null;
let authReady = false;
let authUnavailableReason = '';
let unsubscribeAuth = null;
const authListeners = new Set();

function getRole() {
  return currentProfile?.role || 'guest';
}

function getProfile() {
  return currentProfile;
}

function getStudentPlanner() {
  const uid = currentUser?.uid || 'guest';
  const defaults = {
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
  if (currentProfile?.smartFinder) {
    return { ...defaults, ...currentProfile.smartFinder };
  }
  try {
    const raw = localStorage.getItem(`nexus_sched_finder_${uid}`);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch (_) {}
  return defaults;
}

async function saveStudentPlanner(smartFinder) {
  const uid = currentUser?.uid || 'guest';
  const payload = {
    completed: smartFinder?.completed || {},
    dismissed: smartFinder?.dismissed || {},
    activeId: smartFinder?.activeId || null,
    interests: Array.isArray(smartFinder?.interests) ? smartFinder.interests : [],
    project: smartFinder?.project || null,
    savedEvents: smartFinder?.savedEvents || {},
    registeredEvents: smartFinder?.registeredEvents || {},
    acceptedPlans: smartFinder?.acceptedPlans || {},
    demoActive: Boolean(smartFinder?.demoActive),
    updatedAt: new Date().toISOString()
  };

  try {
    localStorage.setItem(`nexus_sched_finder_${uid}`, JSON.stringify(payload));
  } catch (_) {}

  if (currentProfile) {
    currentProfile.smartFinder = payload;
    cacheProfileLocally(uid, currentProfile);
  }

  if (currentUser && db) {
    try {
      await setDoc(doc(db, 'users', currentUser.uid), { smartFinder: payload }, { merge: true });
    } catch (err) {
      console.warn('Firestore smartFinder sync failed, saved locally:', err);
    }
  }
  return payload;
}

function getCurrentUser() {
  return currentUser;
}

function isGuestMode() {
  return !currentUser || !currentProfile;
}

function isReadOnly() {
  const role = getRole();
  return role === 'student' || role === 'faculty' || role === 'guest';
}

function shouldShowInitialPrompt() {
  if (currentUser && currentProfile) return false;
  try {
    return sessionStorage.getItem(AUTH_DISMISSED_KEY) !== '1';
  } catch (_) {
    return true;
  }
}

function markPromptDismissed() {
  try {
    sessionStorage.setItem(AUTH_DISMISSED_KEY, '1');
  } catch (_) {}
}

function subscribe(callback) {
  authListeners.add(callback);
  return () => authListeners.delete(callback);
}

function notifyAuthListeners() {
  updateAuthUI();
  authListeners.forEach(cb => {
    try {
      cb({
        user: currentUser,
        profile: currentProfile,
        role: getRole(),
        isGuest: isGuestMode(),
        authUnavailableReason
      });
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  });
}

function cacheProfileLocally(uid, profile) {
  try {
    localStorage.setItem(PROFILE_CACHE_PREFIX + uid, JSON.stringify(profile));
  } catch (_) {}
}

function loadCachedProfile(uid) {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_PREFIX + uid);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

async function fetchUserProfile(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      cacheProfileLocally(uid, data);
      return data;
    }
  } catch (err) {
    console.warn('Firestore profile fetch failed, checking local cache:', err);
  }
  return loadCachedProfile(uid);
}

function mapAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. You can use Demo / Guest Mode in the meantime.';
    case 'auth/network-request-failed':
      return 'Network unavailable for authentication. Please check your connection or use Demo / Guest Mode.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please switch to Sign In.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

function init() {
  if (authReady) return Promise.resolve();

  return new Promise(resolve => {
    if (!auth) {
      authUnavailableReason = 'Firebase Auth is not initialized.';
      authReady = true;
      updateAuthUI();
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        authReady = true;
        updateAuthUI();
        resolve();
      }
    };

    const fallbackTimer = setTimeout(finish, 2000);

    try {
      unsubscribeAuth = onAuthStateChanged(
        auth,
        async user => {
          clearTimeout(fallbackTimer);
          if (user) {
            currentUser = user;
            const profile = await fetchUserProfile(user.uid);
            if (profile) {
              currentProfile = profile;
              try { localStorage.removeItem(GUEST_MODE_KEY); } catch (_) {}
            } else {
              currentProfile = null;
            }
          } else {
            currentUser = null;
            currentProfile = null;
          }
          notifyAuthListeners();
          finish();
        },
        err => {
          clearTimeout(fallbackTimer);
          console.warn('onAuthStateChanged error (non-blocking):', err);
          authUnavailableReason = mapAuthError(err);
          currentUser = null;
          currentProfile = null;
          notifyAuthListeners();
          finish();
        }
      );
    } catch (err) {
      clearTimeout(fallbackTimer);
      console.warn('Failed to attach auth listener (non-blocking):', err);
      authUnavailableReason = mapAuthError(err);
      finish();
    }
  });
}

function updateAuthUI() {
  const role = getRole();
  const roleLabel = ROLE_LABELS[role] || 'Demo Guest';
  const displayName = currentProfile?.name || currentUser?.email || 'Guest User';

  const topNameEl = document.getElementById('authUserName');
  const topBadgeEl = document.getElementById('authRoleBadge');
  const topSignInBtn = document.getElementById('authStatusBtn');
  const topSignOutBtn = document.getElementById('authSignOutTopBtn');

  if (topNameEl) topNameEl.textContent = currentProfile ? displayName : 'Guest';
  if (topBadgeEl) {
    topBadgeEl.textContent = roleLabel;
    topBadgeEl.className = `role-badge role-${role}`;
  }
  if (topSignInBtn) {
    topSignInBtn.textContent = currentProfile ? 'Switch Portal' : 'Sign In';
    topSignInBtn.style.display = currentProfile ? 'none' : 'inline-flex';
  }
  if (topSignOutBtn) {
    topSignOutBtn.style.display = currentProfile ? 'inline-flex' : 'none';
  }

  const sideNameEl = document.getElementById('sidebarUserName');
  const sideBadgeEl = document.getElementById('sidebarRoleBadge');
  const sideAuthBtn = document.getElementById('sidebarAuthBtn');
  const sideSignOutBtn = document.getElementById('sidebarSignOutBtn');

  if (sideNameEl) sideNameEl.textContent = currentProfile ? displayName : 'Demo Guest';
  if (sideBadgeEl) {
    sideBadgeEl.textContent = roleLabel;
    sideBadgeEl.className = `role-badge role-${role}`;
  }
  if (sideAuthBtn) {
    sideAuthBtn.textContent = currentProfile ? 'Switch Account' : 'Sign In / Register';
  }
  if (sideSignOutBtn) {
    sideSignOutBtn.style.display = currentProfile ? 'block' : 'none';
  }
}

async function signInWithRole({ email, password, expectedRole }) {
  if (!auth) {
    throw new Error('Firebase Auth is unavailable. Please use Demo / Guest Mode.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await fetchUserProfile(cred.user.uid);

    if (!profile || !profile.role) {
      await signOut(auth);
      throw new Error('Account profile not found in Firestore. Please register a new account for this portal.');
    }

    if (profile.role !== expectedRole) {
      await signOut(auth);
      const actualLabel = ROLE_LABELS[profile.role] || profile.role;
      throw new Error(`This account is registered as a ${actualLabel}. Please use the ${actualLabel} login tab.`);
    }

    if (profile.role === 'student' && !profile.batch) {
      const batches = window.Store ? window.Store.getAll('batches') : [];
      profile.batch = batches.find(b => b.id === 'BAT-CS3C')?.id || batches[0]?.id || 'BAT-CS3C';
    }

    currentUser = cred.user;
    currentProfile = profile;
    try { localStorage.removeItem(GUEST_MODE_KEY); } catch (_) {}
    markPromptDismissed();
    notifyAuthListeners();
    return profile;
  } catch (err) {
    if (err.message && (err.message.includes('registered as a') || err.message.includes('profile not found'))) {
      throw err;
    }
    throw new Error(mapAuthError(err));
  }
}

async function registerWithRole({ name, email, password, role, batch, facultyId, facultyName, department, adminCode }) {
  if (!auth) {
    throw new Error('Firebase Auth is unavailable. Please use Demo / Guest Mode.');
  }

  const cleanName = (name || '').trim();
  if (!cleanName) {
    throw new Error('Please enter your Full Name.');
  }

  let resolvedBatch = (batch || '').trim();
  if (role === 'student' && !resolvedBatch) {
    const batches = window.Store ? window.Store.getAll('batches') : [];
    resolvedBatch = batches.find(b => b.id === 'BAT-CS3C')?.id || batches[0]?.id || 'BAT-CS3C';
  }

  if (role === 'faculty' && !(facultyName || '').trim()) {
    throw new Error('Please select or enter your Faculty Name.');
  }

  let resolvedFacultyId = (facultyId || '').trim();
  if (role === 'faculty' && !resolvedFacultyId && window.Store) {
    const facList = window.Store.getAll('faculty');
    const matched = facList.find(
      f => (f.email || '').toLowerCase() === email.trim().toLowerCase() ||
           (f.name || '').toLowerCase() === (facultyName || cleanName).trim().toLowerCase()
    );
    if (matched) resolvedFacultyId = matched.id;
  }

  if (role === 'admin') {
    if ((adminCode || '').trim() !== ADMIN_ACCESS_CODE) {
      throw new Error('Invalid Admin Access Code. Please enter the authorized admin code.');
    }
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const profile = {
      uid: cred.user.uid,
      name: cleanName,
      email: email.trim(),
      role,
      batch: role === 'student' ? resolvedBatch : '',
      facultyId: role === 'faculty' ? resolvedFacultyId : '',
      facultyName: role === 'faculty' ? (facultyName || cleanName).trim() : '',
      department: role === 'faculty' ? (department || '').trim() : '',
      createdAt: new Date().toISOString()
    };

    cacheProfileLocally(cred.user.uid, profile);
    try {
      await setDoc(doc(db, 'users', cred.user.uid), {
        ...profile,
        createdAt: serverTimestamp()
      });
    } catch (fsErr) {
      console.warn('Firestore users/{uid} write failed, saved locally:', fsErr);
    }

    currentUser = cred.user;
    currentProfile = profile;
    try { localStorage.removeItem(GUEST_MODE_KEY); } catch (_) {}
    markPromptDismissed();
    notifyAuthListeners();
    return profile;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

async function signOutUser(showToast = true) {
  if (auth && currentUser && !currentUser.isDemoSession) {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Firebase signOut error (non-blocking):', err);
    }
  }
  currentUser = null;
  currentProfile = null;
  notifyAuthListeners();
  if (window.UI && showToast) {
    window.UI.toast('Signed out successfully', 'success');
  }
}

function enterDemoRole(role, demoProfile) {
  currentUser = {
    uid: `demo_${role}_${demoProfile.facultyId || demoProfile.batch || 'user'}`,
    email: demoProfile.email,
    isDemoSession: true
  };
  currentProfile = { ...demoProfile, role };
  markPromptDismissed();
  notifyAuthListeners();
  if (window.UI) {
    window.UI.closeModal();
    window.UI.toast(`Signed in as ${demoProfile.name} (${ROLE_LABELS[role]})`, 'success');
  }
}

function continueAsGuest(showToast = true) {
  try {
    localStorage.setItem(GUEST_MODE_KEY, '1');
  } catch (_) {}
  markPromptDismissed();
  notifyAuthListeners();
  if (window.UI) {
    window.UI.closeModal();
    if (showToast) {
      window.UI.toast('Entered Demo / Guest Mode (Read-Only)', 'success');
    }
  }
}

function openModal(initialRole = 'student', initialMode = 'signin') {
  if (!window.UI) return;

  let selectedRole = ['student', 'faculty', 'admin'].includes(initialRole) ? initialRole : 'student';
  let mode = initialMode === 'signup' ? 'signup' : 'signin';

  function renderRoleFields() {
    if (mode !== 'signup') return '';

    const batches = window.Store ? window.Store.getAll('batches') : [];
    const facultyList = window.Store ? window.Store.getAll('faculty') : [];
    const departments = window.Store ? window.Store.getAll('departments') : [];

    if (selectedRole === 'student') {
      return `
        <div class="form-group">
          <label class="form-label" for="authBatchSelect">Student Batch</label>
          ${batches.length ? `
            <select id="authBatchSelect" class="form-control">
              ${batches.map(b => `<option value="${window.UI.escapeHtml(b.id)}">${window.UI.escapeHtml(b.id)} (${window.UI.escapeHtml(b.department)} Sem ${window.UI.escapeHtml(b.semester)}-${window.UI.escapeHtml(b.section)})</option>`).join('')}
              <option value="__custom__">Other (Enter manually)</option>
            </select>
            <input type="text" id="authBatchCustom" class="form-control" placeholder="e.g. BAT-CSE3A" style="display:none;margin-top:8px;" />
          ` : `
            <input type="text" id="authBatchCustom" class="form-control" placeholder="e.g. BAT-CSE3A" required />
          `}
        </div>
      `;
    }

    if (selectedRole === 'faculty') {
      return `
        <div class="form-group">
          <label class="form-label" for="authFacultySelect">Faculty Profile</label>
          ${facultyList.length ? `
            <select id="authFacultySelect" class="form-control">
              <option value="">-- Select Faculty or Enter Below --</option>
              ${facultyList.map(f => `<option value="${window.UI.escapeHtml(f.id)}" data-name="${window.UI.escapeHtml(f.name)}" data-dept="${window.UI.escapeHtml(f.department)}">${window.UI.escapeHtml(f.id)} — ${window.UI.escapeHtml(f.name)} (${window.UI.escapeHtml(f.department)})</option>`).join('')}
            </select>
          ` : ''}
        </div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr;gap:10px;">
          <div class="form-group">
            <label class="form-label" for="authFacultyName">Faculty Name</label>
            <input type="text" id="authFacultyName" class="form-control" placeholder="Dr. Aarav Sharma" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="authFacultyId">Faculty ID (Optional)</label>
            <input type="text" id="authFacultyId" class="form-control" placeholder="FAC-101" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="authDepartment">Department</label>
          ${departments.length ? `
            <select id="authDepartment" class="form-control">
              ${departments.map(d => `<option value="${window.UI.escapeHtml(d.code)}">${window.UI.escapeHtml(d.code)} — ${window.UI.escapeHtml(d.name)}</option>`).join('')}
            </select>
          ` : `
            <input type="text" id="authDepartment" class="form-control" placeholder="e.g. CSE" required />
          `}
        </div>
      `;
    }

    if (selectedRole === 'admin') {
      return `
        <div class="form-group">
          <label class="form-label" for="authAdminCode">Admin Access Code</label>
          <input type="password" id="authAdminCode" class="form-control" placeholder="Enter admin access code (e.g. NEXUSADMIN)" required />
        </div>
      `;
    }

    return '';
  }

  function renderModal() {
    const isSignUp = mode === 'signup';
    const infoBanner = authUnavailableReason
      ? `<div class="alert alert-warning" style="margin-bottom:12px;">${window.UI.escapeHtml(authUnavailableReason)}</div>`
      : '';

    window.UI.openModal(
      `${ROLE_LABELS[selectedRole]} Portal — ${isSignUp ? 'Register' : 'Sign In'}`,
      `
        <div class="auth-split-shell">
          <div class="auth-split-aside">
            <div>
              <div class="brand">
                <div class="brand-icon"><span class="material-symbols-outlined">calendar_month</span></div>
                <div>
                  <div class="brand-name">NexusSched</div>
                  <div class="brand-sub">Academic Timetable Engine</div>
                </div>
              </div>

              <div class="auth-split-pill" style="margin-top:20px;">
                <span class="auth-split-dot"></span>
                <span>CSP Engine v2.4 Ready</span>
              </div>

              <h2 class="auth-split-headline">Intelligent Academic Scheduling, Zero Conflicts.</h2>
              <p class="auth-split-sub">
                Automated timetable synthesis, real-time room &amp; faculty conflict diagnostics, and personalized student free-time planning in one unified platform.
              </p>

              <div class="auth-split-features">
                <div class="auth-split-feature">
                  <div class="auth-split-feature-icon"><span class="material-symbols-outlined">auto_awesome</span></div>
                  <div>
                    <div style="font-weight:600;font-size:13px;">Automated CSP Optimization</div>
                    <div style="font-size:12px;color:rgba(238,240,255,0.72);">Generates clash-free schedules across departments and rooms in seconds.</div>
                  </div>
                </div>
                <div class="auth-split-feature">
                  <div class="auth-split-feature-icon"><span class="material-symbols-outlined">auto_fix_high</span></div>
                  <div>
                    <div style="font-weight:600;font-size:13px;">Explainable Conflict Resolution</div>
                    <div style="font-size:12px;color:rgba(238,240,255,0.72);">Pinpoints invalid allocations and previews verified slot fixes.</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="auth-split-footer">
              <span>Fall 2026–27 Academic Cycle</span>
              <span style="font-family:'Spline Sans Mono',monospace;color:var(--cyan);">99.4% Uptime</span>
            </div>
          </div>

          <div class="auth-split-main">
            <button type="button" class="icon-btn auth-split-close" id="authSplitCloseBtn" aria-label="Close">&times;</button>
            <div style="margin-bottom:14px;">
              <h3 style="font-size:20px;font-weight:700;color:var(--text);">${ROLE_LABELS[selectedRole]} Portal — ${isSignUp ? 'Register' : 'Sign In'}</h3>
              <p style="font-size:13px;color:var(--text-muted);">Select your institutional role to access your workspace.</p>
            </div>

            <div class="portal-tabs" role="tablist">
              <button type="button" class="portal-tab ${selectedRole === 'student' ? 'active' : ''}" data-role="student">
                <span class="material-symbols-outlined" style="font-size:17px;">school</span> Student
              </button>
              <button type="button" class="portal-tab ${selectedRole === 'faculty' ? 'active' : ''}" data-role="faculty">
                <span class="material-symbols-outlined" style="font-size:17px;">badge</span> Faculty
              </button>
              <button type="button" class="portal-tab ${selectedRole === 'admin' ? 'active' : ''}" data-role="admin">
                <span class="material-symbols-outlined" style="font-size:17px;">shield_person</span> Admin
              </button>
            </div>

            <div class="auth-tabs">
              <button type="button" class="auth-tab ${!isSignUp ? 'active' : ''}" id="authTabSignIn">Sign In</button>
              <button type="button" class="auth-tab ${isSignUp ? 'active' : ''}" id="authTabSignUp">Sign Up / Register</button>
            </div>

            ${infoBanner}
            <div id="authModalAlert" class="alert alert-danger" style="display:none;margin-bottom:12px;"></div>

            <form id="authForm">
              ${isSignUp ? `
                <div class="form-group">
                  <label class="form-label" for="authName">Full Name</label>
                  <input type="text" id="authName" class="form-control" placeholder="Enter your full name" required autocomplete="name" />
                </div>
              ` : ''}

              <div class="form-group">
                <label class="form-label" for="authEmail">Email Address</label>
                <input type="email" id="authEmail" class="form-control" placeholder="${selectedRole}@university.edu" required autocomplete="email" />
              </div>

              <div class="form-group">
                <label class="form-label" for="authPassword">Password</label>
                <input type="password" id="authPassword" class="form-control" placeholder="Minimum 6 characters" required autocomplete="${isSignUp ? 'new-password' : 'current-password'}" />
              </div>

              ${renderRoleFields()}

              <button type="submit" class="btn btn-primary btn-block" id="authSubmitBtn">
                ${isSignUp ? `Register as ${ROLE_LABELS[selectedRole]}` : `Sign In to ${ROLE_LABELS[selectedRole]} Portal`}
              </button>
            </form>

            <div class="auth-divider"><span>or quick demo account (live synced schedule)</span></div>

            ${!isSignUp && selectedRole === 'faculty' ? `
              <div style="display:flex;gap:6px;margin-bottom:10px;">
                <select id="demoFacQuickSelect" class="form-control form-control-sm" style="flex:1;">
                  ${(window.Store ? window.Store.getAll('faculty') : []).map(f => `
                    <option value="${window.UI.escapeHtml(f.id)}">${window.UI.escapeHtml(f.name)} (${window.UI.escapeHtml(f.department)} • ${window.UI.escapeHtml(f.id)})</option>
                  `).join('')}
                </select>
                <button type="button" class="btn btn-outline btn-sm" id="demoFacQuickBtn">Demo Login</button>
              </div>
            ` : ''}

            ${!isSignUp && selectedRole === 'student' ? `
              <div style="display:flex;gap:6px;margin-bottom:10px;">
                <select id="demoStuQuickSelect" class="form-control form-control-sm" style="flex:1;">
                  ${(window.Store ? window.Store.getAll('batches') : []).map(b => `
                    <option value="${window.UI.escapeHtml(b.id)}">${window.UI.escapeHtml(b.id)} — ${window.UI.escapeHtml(b.department)} Sem ${window.UI.escapeHtml(b.semester)}</option>
                  `).join('')}
                </select>
                <button type="button" class="btn btn-outline btn-sm" id="demoStuQuickBtn">Demo Login</button>
              </div>
            ` : ''}

            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" style="flex:1;" id="authGuestBtn">
                Continue as Demo / Guest
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="authSkipBtn">Skip</button>
            </div>
          </div>
        </div>
      `,
      ''
    );

    const modalEl = document.querySelector('#modalBackdrop .modal');
    if (modalEl) modalEl.classList.add('modal-auth-split');
    const splitCloseBtn = document.getElementById('authSplitCloseBtn');
    if (splitCloseBtn) {
      splitCloseBtn.onclick = () => {
        markPromptDismissed();
        window.UI.closeModal();
      };
    }

    document.querySelectorAll('.portal-tab').forEach(btn => {
      btn.onclick = () => {
        selectedRole = btn.dataset.role;
        renderModal();
      };
    });

    document.getElementById('authTabSignIn').onclick = () => {
      mode = 'signin';
      renderModal();
    };
    document.getElementById('authTabSignUp').onclick = () => {
      mode = 'signup';
      renderModal();
    };

    const batchSelect = document.getElementById('authBatchSelect');
    const batchCustom = document.getElementById('authBatchCustom');
    if (batchSelect && batchCustom) {
      batchSelect.onchange = () => {
        batchCustom.style.display = batchSelect.value === '__custom__' ? 'block' : 'none';
      };
    }

    const facultySelect = document.getElementById('authFacultySelect');
    if (facultySelect) {
      facultySelect.onchange = () => {
        const opt = facultySelect.options[facultySelect.selectedIndex];
        if (!opt || !opt.value) return;
        const facIdEl = document.getElementById('authFacultyId');
        const facNameEl = document.getElementById('authFacultyName');
        const deptEl = document.getElementById('authDepartment');
        const nameEl = document.getElementById('authName');
        if (facIdEl) facIdEl.value = opt.value;
        if (facNameEl) facNameEl.value = opt.dataset.name || '';
        if (deptEl && opt.dataset.dept) deptEl.value = opt.dataset.dept;
        if (nameEl && !nameEl.value) nameEl.value = opt.dataset.name || '';
      };
    }

    document.getElementById('authGuestBtn').onclick = () => continueAsGuest(true);
    document.getElementById('authSkipBtn').onclick = () => continueAsGuest(false);

    const demoFacBtn = document.getElementById('demoFacQuickBtn');
    const demoFacSelect = document.getElementById('demoFacQuickSelect');
    if (demoFacBtn && demoFacSelect) {
      demoFacBtn.onclick = () => {
        const fac = (window.Store ? window.Store.getAll('faculty') : []).find(f => f.id === demoFacSelect.value);
        if (!fac) return;
        enterDemoRole('faculty', {
          name: fac.name,
          email: fac.email,
          facultyId: fac.id,
          facultyName: fac.name,
          department: fac.department
        });
      };
    }

    const demoStuBtn = document.getElementById('demoStuQuickBtn');
    const demoStuSelect = document.getElementById('demoStuQuickSelect');
    if (demoStuBtn && demoStuSelect) {
      demoStuBtn.onclick = () => {
        const batchId = demoStuSelect.value;
        enterDemoRole('student', {
          name: `Student (${batchId})`,
          email: `${batchId.toLowerCase()}@university.edu`,
          batch: batchId
        });
      };
    }

    const form = document.getElementById('authForm');
    form.onsubmit = async e => {
      e.preventDefault();
      const email = document.getElementById('authEmail').value;
      const password = document.getElementById('authPassword').value;
      const submitBtn = document.getElementById('authSubmitBtn');
      const alertEl = document.getElementById('authModalAlert');

      alertEl.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = isSignUp ? 'Creating Account...' : 'Verifying Portal Access...';

      try {
        let profile;
        if (isSignUp) {
          const name = document.getElementById('authName').value;
          const batch = batchSelect
            ? (batchSelect.value === '__custom__' ? batchCustom.value : batchSelect.value)
            : (batchCustom ? batchCustom.value : '');
          const facultyId = document.getElementById('authFacultyId')?.value || '';
          const facultyName = document.getElementById('authFacultyName')?.value || '';
          const department = document.getElementById('authDepartment')?.value || '';
          const adminCode = document.getElementById('authAdminCode')?.value || '';

          profile = await registerWithRole({
            name,
            email,
            password,
            role: selectedRole,
            batch,
            facultyId,
            facultyName,
            department,
            adminCode
          });
        } else {
          profile = await signInWithRole({
            email,
            password,
            expectedRole: selectedRole
          });
        }

        window.UI.closeModal();
        window.UI.toast(`Welcome, ${profile.name} (${ROLE_LABELS[profile.role]})`, 'success');
      } catch (err) {
        alertEl.textContent = err.message;
        alertEl.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.textContent = isSignUp
          ? `Register as ${ROLE_LABELS[selectedRole]}`
          : `Sign In to ${ROLE_LABELS[selectedRole]} Portal`;
      }
    };
  }

  renderModal();
}

const AuthModule = {
  init,
  openModal,
  signInWithRole,
  registerWithRole,
  signOut: signOutUser,
  continueAsGuest,
  getCurrentUser,
  getProfile,
  getStudentPlanner,
  saveStudentPlanner,
  getRole,
  isGuestMode,
  isReadOnly,
  shouldShowInitialPrompt,
  markPromptDismissed,
  subscribe,
  updateAuthUI
};

window.AuthModule = AuthModule;
export default AuthModule;
