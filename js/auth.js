/**
 * Non-Blocking Authentication & Session Module (Firebase Auth + Guest/Demo Mode)
 * Never locks the user out of the workspace, even if Auth is disabled or offline.
 */
import {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from './firebase.js';

const GUEST_MODE_KEY = 'nexus_sched_guest_mode';
const AUTH_DISMISSED_KEY = 'nexus_sched_auth_dismissed';

let currentUser = null;
let authReady = false;
let authUnavailableReason = '';
let unsubscribeAuth = null;
const authListeners = new Set();

function isGuestMode() {
  return !currentUser;
}

function shouldShowInitialPrompt() {
  if (currentUser) return false;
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

function getCurrentUser() {
  return currentUser;
}

function subscribe(callback) {
  authListeners.add(callback);
  return () => authListeners.delete(callback);
}

function notifyAuthListeners() {
  updateAuthUI();
  authListeners.forEach(cb => {
    try {
      cb({ user: currentUser, isGuest: isGuestMode(), authUnavailableReason });
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  });
}

function mapAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. You can continue as Guest / Demo Scheduler with full access.';
    case 'auth/network-request-failed':
      return 'Network unavailable for authentication. You can continue as Guest / Demo Scheduler.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please try again or continue as Guest.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment or continue as Guest.';
    default:
      return err?.message || 'Authentication unavailable. Continuing in Guest mode.';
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

    // Never block app boot waiting on Auth network checks
    const fallbackTimer = setTimeout(finish, 1200);

    try {
      unsubscribeAuth = onAuthStateChanged(
        auth,
        user => {
          clearTimeout(fallbackTimer);
          currentUser = user || null;
          if (currentUser) {
            try { localStorage.removeItem(GUEST_MODE_KEY); } catch (_) {}
          }
          notifyAuthListeners();
          finish();
        },
        err => {
          clearTimeout(fallbackTimer);
          console.warn('onAuthStateChanged error (non-blocking):', err);
          authUnavailableReason = mapAuthError(err);
          currentUser = null;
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
  const pillBtn = document.getElementById('authStatusBtn');
  const sidebarBtn = document.getElementById('sidebarAuthBtn');

  if (currentUser) {
    const label = currentUser.email || 'Signed In';
    if (pillBtn) {
      pillBtn.textContent = label;
      pillBtn.title = `Signed in as ${label} — click to manage account`;
      pillBtn.classList.add('signed-in');
    }
    if (sidebarBtn) {
      sidebarBtn.textContent = `Account: ${label.split('@')[0]}`;
    }
  } else {
    if (pillBtn) {
      pillBtn.textContent = 'Guest • Sign In';
      pillBtn.title = 'Running as Guest / Demo Scheduler — click to Sign In or Register';
      pillBtn.classList.remove('signed-in');
    }
    if (sidebarBtn) {
      sidebarBtn.textContent = 'Sign In / Switch Account';
    }
  }
}

async function signIn(email, password) {
  if (!auth) {
    throw new Error('Firebase Auth is unavailable. You can continue as Guest / Demo Scheduler.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    currentUser = cred.user;
    try { localStorage.removeItem(GUEST_MODE_KEY); } catch (_) {}
    notifyAuthListeners();
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

async function register(email, password) {
  if (!auth) {
    throw new Error('Firebase Auth is unavailable. You can continue as Guest / Demo Scheduler.');
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    currentUser = cred.user;
    try { localStorage.removeItem(GUEST_MODE_KEY); } catch (_) {}
    notifyAuthListeners();
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

async function signOutUser() {
  if (auth && currentUser) {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Firebase signOut error (non-blocking):', err);
    }
  }
  currentUser = null;
  continueAsGuest(false);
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
      window.UI.toast('Entered as Guest / Demo Scheduler', 'success');
    }
  }
}

function openModal(initialMode = 'signin') {
  if (!window.UI) return;

  if (currentUser) {
    const email = window.UI.escapeHtml(currentUser.email || 'Authenticated User');
    const uid = window.UI.escapeHtml(currentUser.uid || '');
    window.UI.openModal(
      'Account & Session',
      `
        <div class="auth-account-card">
          <div class="auth-avatar">${email.charAt(0).toUpperCase()}</div>
          <div>
            <div style="font-weight:700;font-size:15px;">${email}</div>
            <div style="font-size:12px;color:var(--text-muted);">Firebase UID: ${uid}</div>
            <span class="badge badge-success" style="margin-top:6px;">Signed In • Firestore Sync Active</span>
          </div>
        </div>
        <p style="font-size:13px;color:var(--text-muted);margin-top:14px;">
          You can continue working or switch to Guest / Demo Scheduler mode at any time without losing workspace access.
        </p>
      `,
      `
        <button type="button" class="btn btn-outline" id="authSignOutBtn">Sign Out (Use Guest Mode)</button>
        <button type="button" class="btn btn-primary" id="authDoneBtn">Continue to App</button>
      `
    );

    document.getElementById('authDoneBtn').onclick = () => window.UI.closeModal();
    document.getElementById('authSignOutBtn').onclick = async () => {
      await signOutUser();
      window.UI.toast('Switched to Guest / Demo Scheduler mode', 'success');
    };
    return;
  }

  let mode = initialMode === 'signup' ? 'signup' : 'signin';

  function renderAuthForm() {
    const isSignUp = mode === 'signup';
    const infoBanner = authUnavailableReason
      ? `<div class="alert alert-warning" style="margin-bottom:14px;">${window.UI.escapeHtml(authUnavailableReason)}</div>`
      : '';

    window.UI.openModal(
      isSignUp ? 'Create NexusSched Account' : 'Sign In to NexusSched',
      `
        <div class="auth-tabs">
          <button type="button" class="auth-tab ${!isSignUp ? 'active' : ''}" id="authTabSignIn">Sign In</button>
          <button type="button" class="auth-tab ${isSignUp ? 'active' : ''}" id="authTabSignUp">Sign Up / Register</button>
        </div>

        ${infoBanner}
        <div id="authModalAlert" class="alert alert-danger" style="display:none;margin-bottom:14px;"></div>

        <form id="authForm">
          <div class="form-group">
            <label class="form-label" for="authEmail">Email Address</label>
            <input type="email" id="authEmail" class="form-control" placeholder="scheduler@university.edu" required autocomplete="email" />
          </div>
          <div class="form-group">
            <label class="form-label" for="authPassword">Password</label>
            <input type="password" id="authPassword" class="form-control" placeholder="Minimum 6 characters" required autocomplete="${isSignUp ? 'new-password' : 'current-password'}" />
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="authSubmitBtn">
            ${isSignUp ? 'Create Account &amp; Sign In' : 'Sign In with Email'}
          </button>
        </form>

        <div class="auth-divider"><span>or enter immediately without an account</span></div>

        <button type="button" class="btn btn-success btn-block" id="authGuestBtn">
          Continue as Guest / Demo Scheduler
        </button>
      `,
      `
        <button type="button" class="btn btn-outline btn-sm" id="authSkipBtn">Skip / Open App</button>
      `
    );

    document.getElementById('authTabSignIn').onclick = () => {
      mode = 'signin';
      renderAuthForm();
    };
    document.getElementById('authTabSignUp').onclick = () => {
      mode = 'signup';
      renderAuthForm();
    };
    document.getElementById('authGuestBtn').onclick = () => continueAsGuest(true);
    document.getElementById('authSkipBtn').onclick = () => continueAsGuest(false);

    const form = document.getElementById('authForm');
    form.onsubmit = async e => {
      e.preventDefault();
      const email = document.getElementById('authEmail').value;
      const password = document.getElementById('authPassword').value;
      const submitBtn = document.getElementById('authSubmitBtn');
      const alertEl = document.getElementById('authModalAlert');

      alertEl.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = isSignUp ? 'Creating Account...' : 'Signing In...';

      try {
        const user = isSignUp ? await register(email, password) : await signIn(email, password);
        window.UI.closeModal();
        window.UI.toast(`Signed in as ${user.email}`, 'success');
      } catch (err) {
        alertEl.textContent = err.message;
        alertEl.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.textContent = isSignUp ? 'Create Account & Sign In' : 'Sign In with Email';
      }
    };
  }

  renderAuthForm();
}

const AuthModule = {
  init,
  openModal,
  signIn,
  register,
  signOut: signOutUser,
  continueAsGuest,
  getCurrentUser,
  isGuestMode,
  shouldShowInitialPrompt,
  markPromptDismissed,
  subscribe,
  updateAuthUI
};

window.AuthModule = AuthModule;
export default AuthModule;
