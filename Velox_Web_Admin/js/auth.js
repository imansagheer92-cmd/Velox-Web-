// ══════════════════════════════════════
// AUTH — login, logout, claim + role check
// ══════════════════════════════════════

import { state }                    from './state.js';
import { showSection, showToast, applyRoleToUI } from './navigation.js';
import {
  signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import {
  doc, getDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

export async function checkAdminClaim(user) {
  const result = await user.getIdTokenResult();
  return result.claims.admin === true;
}

export async function fetchAdminRole(uid) {
  const snap = await getDoc(doc(window.db, 'admins', uid));
  if (!snap.exists()) throw new Error('admin-profile-not-found');
  return snap.data().role;
}

export async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const pass  = document.getElementById('loginPass').value;
  const errEl = document.getElementById('loginError');
  const btn   = document.getElementById('loginBtn');

  errEl.classList.remove('show');
  if (!email || !pass) { showError('Please enter email and password.'); return; }

  btn.disabled = true;
  btn.textContent = 'Signing in…';

  try {
    const cred = await signInWithEmailAndPassword(window.auth, email, pass);

    // Force token refresh so custom claims are up-to-date
    await cred.user.getIdToken(true);

    const isAdmin = await checkAdminClaim(cred.user);
    if (!isAdmin) {
      await signOut(window.auth);
      showError('Unauthorised access. This account does not have admin privileges.');
      return;
    }

    const role = await fetchAdminRole(cred.user.uid);

    state.adminUser.uid   = cred.user.uid;
    state.adminUser.email = cred.user.email;
    state.adminUser.role  = role;

    applyRoleToUI(role);

    const emailEl = document.getElementById('sidebarEmail');
    if (emailEl) emailEl.textContent = cred.user.email;

    document.getElementById('app-shell').style.display = 'grid';
    document.getElementById('login').style.display     = 'none';

    showSection('dashboard');
    window.loadDashboard?.();

  } catch (err) {
    if (err.message === 'admin-profile-not-found') {
      showError('Admin profile not found. Contact your system administrator.');
    } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
      showError('Incorrect email or password.');
    } else if (err.code === 'auth/network-request-failed') {
      showError('No internet connection. Please try again.');
    } else {
      showError('Sign in failed: ' + (err.code || err.message));
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In';
  }
}

export async function doLogout() {
  if (!confirm('Are you sure you want to sign out?')) return;
  await signOut(window.auth);
  state.adminUser = { uid: '', email: '', role: '' };
  document.getElementById('app-shell').style.display = 'none';
  document.getElementById('login').style.display     = 'flex';
  document.getElementById('loginEmail').value = '';
  document.getElementById('loginPass').value  = '';
  document.getElementById('loginError').classList.remove('show');
}

function showError(msg) {
  const el = document.getElementById('loginError');
  el.textContent = msg;
  el.classList.add('show');
}

window.doLogin  = doLogin;
window.doLogout = doLogout;
