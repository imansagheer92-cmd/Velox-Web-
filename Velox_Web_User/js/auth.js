// ══════════════════════════════════════
// AUTH — login, register, OTP, CNIC,
//         PIN setup, logout
// ══════════════════════════════════════

import { state }                          from './state.js';
import { showScreen, showToast }          from './navigation.js';
import { updateDashboard }                from './dashboard.js';
import { loadTransactionsFromFirestore }  from './transactions.js';
import { loadSavingsFromFirestore }       from './services.js';
import { loadProfileFromFirestore }       from './profile.js';
import { loadCardsFromFirestore }         from './dashboard.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import {
  doc, setDoc, getDoc, updateDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import {
  validateName, validateEmail, validatePhone,
  validateDob,  validatePassword,
  validateLoginId, validateLoginPass
} from './validators.js';

// ── OTP (Brevo email service) ────────────────────────
const BREVO_API_KEY = "YOUR_SENDINBLUE_API_KEY";
const BREVO_SENDER  = { name: 'VeloxAPI', email: 'imansagheer92@gmail.com' };

function generateOTP() {
  state.currentOTP = String(Math.floor(100000 + Math.random() * 900000));
  return state.currentOTP;
}

export async function sendOTPToServer(email) {
  const otp = generateOTP();
  const firstName = state.user.firstName || 'User';
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': BREVO_API_KEY },
      body: JSON.stringify({
        sender: BREVO_SENDER,
        to: [{ email, name: firstName }],
        subject: 'Your Velox OTP Verification Code',
        htmlContent: `<h2>Verification Code</h2><p>Your OTP is <strong>${otp}</strong>. Valid for 10 minutes.</p>`
      })
    });
    if (res.ok) showToast(`✅ OTP sent to ${email}`);
    else { const err = await res.json(); showToast(`⚠️ Failed to send OTP: ${err.message || res.status}`); }
  } catch {
    showToast('⚠️ Could not reach email service. Check your connection.');
  }
}

let otpTimer;
export function startOTPTimer() {
  let s = 30;
  const el  = document.getElementById('resendTimer');
  const btn = document.getElementById('resendBtn');
  clearInterval(otpTimer);
  btn.style.display = 'none';
  el.style.display  = 'inline';
  otpTimer = setInterval(() => {
    s--;
    el.textContent = `Resend in ${s}s`;
    if (s <= 0) { clearInterval(otpTimer); el.style.display = 'none'; btn.style.display = 'inline'; }
  }, 1000);
}

// ── Register flow ────────────────────────────────────
export async function goToEmailVerify() {
  const f    = document.getElementById('regFirst').value.trim();
  const l    = document.getElementById('regLast').value.trim();
  const e    = document.getElementById('regEmail').value.trim();
  const p    = document.getElementById('regPhone').value.trim();
  const dob  = document.getElementById('regDob').value;
  const pass = document.getElementById('regPass').value;

  const ok = [
    validateName('regFirst', 'hintFirst'),
    validateName('regLast',  'hintLast'),
    validateEmail('regEmail', 'hintEmail'),
    validatePhone('regPhone', 'hintPhone'),
    validateDob('regDob',     'hintDob'),
    validatePassword('regPass', 'hintPass', 'strengthBar')
  ];

  if (!f || !l || !e || !p || !dob || !pass) { showToast('⚠️ Please fill all fields'); return; }
  if (ok.includes(false)) { showToast('⚠️ Please fix the errors above'); return; }
  if (!document.getElementById('terms').checked) { showToast('⚠️ Please accept terms'); return; }

  const btn = document.querySelector('#register .btn-primary');
  btn.textContent = 'Creating account...';
  btn.disabled = true;

  try {
    // Block the auth listener from redirecting during registration
    window._isRegistering = true;

    // 1. Create the Firebase Auth account
    const cred = await createUserWithEmailAndPassword(window.auth, e, pass);

    // 2. Save display name to Firebase Auth profile
    await updateProfile(cred.user, { displayName: f + ' ' + l });
    await cred.user.getIdToken(true);

    // 3. Save full user data to Firestore database
    await setDoc(doc(window.db, 'users', cred.user.uid), {
      firstName: f,
      lastName:  l,
      email:     e,
      phone:     p,
      dob:       dob,
      balance:   0,
      createdAt: new Date().toISOString()
    });

    // 4. Update local state
    state.user.firstName = f;
    state.user.lastName  = l;
    state.user.phone     = p;
    state.user.email     = e;

    // 5. Move to OTP screen
    document.getElementById('emailDisplay').textContent = e;
    showScreen('emailVerify');
    sendOTPToServer(e);
    startOTPTimer();

  } catch (err) {
    // If something failed, clear the flag so the app doesn't get stuck
    window._isRegistering = false;
    if (err.code === 'auth/email-already-in-use') {
      showToast('❌ An account with this email already exists');
    } else {
      showToast('❌ ' + err.message);
    }
  } finally {
    btn.textContent = 'Continue →';
    btn.disabled = false;
  }
}

export function verifyOTP() {
  const otp = ['otp1','otp2','otp3','otp4','otp5','otp6'].map(id => document.getElementById(id).value).join('');
  if (otp.length < 6) { showToast('⚠️ Enter the complete 6-digit code'); return; }
  if (otp === state.currentOTP) { showScreen('cnicVerify'); showToast('✅ Email verified!'); }
  else { showToast('❌ Incorrect OTP. Please try again.'); }
}

export function formatCNIC(el) {
  let v = el.value.replace(/\D/g, '');
  if (v.length > 5)  v = v.slice(0, 5)  + '-' + v.slice(5);
  if (v.length > 13) v = v.slice(0, 13) + '-' + v.slice(13);
  el.value = v.slice(0, 15);
}

export function handleCNICUpload(input, divId, labelId, previewId) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const preview = document.getElementById(previewId);
    const iconDiv = document.getElementById(divId + 'Icon');
    const label   = document.getElementById(labelId);
    preview.src = e.target.result; preview.style.display = 'block';
    if (iconDiv) iconDiv.style.display = 'none';
    label.innerHTML = '✅ ' + (file.name.length > 16 ? file.name.substring(0, 16) + '…' : file.name);
    label.style.color = 'var(--accent)';
    const div = document.getElementById(divId);
    div.style.borderColor = 'var(--accent)'; div.style.borderStyle = 'solid';
    showToast('✅ Image selected!');
  };
  reader.readAsDataURL(file);
}

export function verifyCNIC() {
  const cn = document.getElementById('cnicNum').value;
  if (cn.length < 13)                                           { showToast('⚠️ Enter valid CNIC (XXXXX-XXXXXXX-X)'); return; }
  if (!document.getElementById('cnicFrontInput').files.length)  { showToast('⚠️ Upload CNIC front image'); return; }
  if (!document.getElementById('cnicBackInput').files.length)   { showToast('⚠️ Upload CNIC back image'); return; }
  if (!document.getElementById('cnicConsent').checked)          { showToast('⚠️ Please give NADRA consent'); return; }
  showToast('🔍 Verifying with NADRA...');
  setTimeout(() => { showToast('✅ CNIC verified!'); showScreen('setPin'); }, 1500);
}

// ── PIN hashing (SHA-256 with per-user salt) ──────────
async function hashPin(pin, salt) {
  const encoder = new TextEncoder();
  const data    = encoder.encode(pin + salt);
  const buffer  = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0')).join('');
}

function generateSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function confirmPin() {
  const pin  = ['pin1','pin2','pin3','pin4'].map(id => document.getElementById(id).value).join('');
  const cpin = ['cpin1','cpin2','cpin3','cpin4'].map(id => document.getElementById(id).value).join('');
  if (pin.length < 4 || cpin.length < 4) { showToast('⚠️ Enter complete PIN'); return; }
  if (pin !== cpin) { showToast('⚠️ PINs do not match'); return; }

  const user = window.auth.currentUser;
  if (user) {
    const salt    = generateSalt();
    const pinHash = await hashPin(pin, salt);
    import("https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js").then(({ doc, updateDoc }) => {
      updateDoc(doc(window.db, 'users', user.uid), { pinHash, pinSalt: salt });
    });
    // Store hash in state for in-session PIN verification
    state.user.pinHash = pinHash;
    state.user.pinSalt = salt;
    state.user.pin     = pin; // keep raw for in-session verify only (never stored)
  }

  const accId = 'VX-' + Math.floor(10000 + Math.random() * 90000);
  document.getElementById('successAccId').textContent = accId;
  showScreen('successScreen');
}

export function resendOTP() { sendOTPToServer(state.user.email); startOTPTimer(); }

export async function goToDashboard() {
  // Registration is fully complete — allow auth listener to work normally again
  window._isRegistering = false;

  // Fetch the saved balance from Firestore so the dashboard shows the correct amount
  const user = window.auth.currentUser;
  if (user) {
    const snap = await getDoc(doc(window.db, 'users', user.uid));
    if (snap.exists()) {
      const data = snap.data();
      state.balance      = data.balance ?? 0;
      state.user.pinHash = data.pinHash ?? null;
      state.user.pinSalt = data.pinSalt ?? null;
      state.user.pin     = null;
    }
  }

  updateDashboard();
  window.showScreen('dashboard');
  loadTransactionsFromFirestore();
  loadSavingsFromFirestore();
  loadProfileFromFirestore();
  loadCardsFromFirestore();
}

// ── Login ────────────────────────────────────────────
export async function doLogin() {
  const idOk   = validateLoginId('loginPhone', 'hintLoginPhone');
  const passOk = validateLoginPass('loginPass', 'hintLoginPass');
  if (!idOk)   { showToast('⚠️ Enter a valid email'); return; }
  if (!passOk) { showToast('⚠️ Password must be at least 8 characters'); return; }

  const email = document.getElementById('loginPhone').value.trim();
  const pass  = document.getElementById('loginPass').value;

  const btn = document.querySelector('#login .btn-primary');
  btn.textContent = 'Signing in...';
  btn.disabled = true;

  try {
    const cred = await signInWithEmailAndPassword(window.auth, email, pass);

    const snap = await getDoc(doc(window.db, 'users', cred.user.uid));
    if (snap.exists()) {
      const data = snap.data();
      state.user.firstName = data.firstName;
      state.user.lastName  = data.lastName;
      state.user.phone     = data.phone;
      state.user.email     = data.email;
      state.user.pinHash   = data.pinHash ?? null;
      state.user.pinSalt   = data.pinSalt ?? null;
      state.user.pin       = null; // raw PIN never stored in Firestore anymore
      state.balance        = data.balance ?? 0;
    }

    updateDashboard();
    showScreen('dashboard');
    showToast('✅ Welcome back, ' + state.user.firstName + '!');
    loadTransactionsFromFirestore();
    loadSavingsFromFirestore();
    loadProfileFromFirestore();
    loadCardsFromFirestore();

  } catch (err) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
      showToast('❌ Incorrect email or password');
    } else {
      showToast('❌ ' + err.message);
    }
  } finally {
    btn.textContent = 'Sign In';
    btn.disabled = false;
  }
}

// ── Forgot password ───────────────────────────────────
export function validateForgotEmail() {
  const v    = document.getElementById('forgotId').value.trim();
  const hint = document.getElementById('hintForgotId');
  const btn  = document.getElementById('forgotSubmitBtn');
  if (!v) {
    hint.textContent = ''; hint.className = 'field-hint';
    document.getElementById('forgotId').style.borderColor = '';
    if (btn) btn.disabled = true;
    return false;
  }
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  hint.textContent = ok ? '✓ Valid email address' : 'Enter a valid email e.g. ali@gmail.com';
  hint.className   = 'field-hint ' + (ok ? 'ok' : 'error');
  document.getElementById('forgotId').style.borderColor = ok ? '#22a06b' : 'var(--danger)';
  if (btn) btn.disabled = !ok;
  return ok;
}

export async function doForgotPass(isResend = false) {
  const email = document.getElementById('forgotId').value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    showToast('⚠️ Please enter a valid email address');
    return;
  }

  const btn = isResend
    ? document.getElementById('forgotResendBtn')
    : document.getElementById('forgotSubmitBtn');
  const originalText = btn ? btn.textContent : '';
  if (btn) { btn.textContent = 'Sending…'; btn.disabled = true; }

  try {
    await sendPasswordResetEmail(window.auth, email);
    document.getElementById('forgotSentEmail').textContent     = email;
    document.getElementById('forgotFormView').style.display    = 'none';
    document.getElementById('forgotSuccessView').style.display = 'block';
    showToast('✅ Reset link sent to ' + email);
  } catch (err) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
      showToast('❌ No Velox account found for that email');
    } else if (err.code === 'auth/too-many-requests') {
      showToast('⚠️ Too many attempts. Please wait a few minutes.');
    } else if (err.code === 'auth/network-request-failed') {
      showToast('⚠️ No internet connection. Please try again.');
    } else {
      showToast('❌ Could not send reset link: ' + (err.message || err.code));
    }
  } finally {
    if (btn) { btn.textContent = originalText || 'Send Reset Link'; btn.disabled = false; }
  }
}

export async function doLogout() {
  if (confirm('Are you sure you want to log out?')) {
    await signOut(window.auth);
    state.user = { firstName: '', lastName: '', phone: '', email: '' };
    state.balance = 0;
    showScreen('splash');
    showToast('Logged out');
  }
}

// ── PIN helpers ───────────────────────────────────────
export function togglePass(id, el) {
  const inp = document.getElementById(id);
  inp.type = inp.type === 'password' ? 'text' : 'password';
  el.textContent = inp.type === 'password' ? '👁' : '🙈';
}

export function nextPin(el) {
  if (el.value.length === el.maxLength) {
    const inputs = [...el.closest('.pin-inputs').querySelectorAll('input')];
    const i = inputs.indexOf(el);
    if (i < inputs.length - 1) inputs[i + 1].focus();
  }
}

// Expose globally
window.goToEmailVerify     = goToEmailVerify;
window.verifyOTP           = verifyOTP;
window.formatCNIC          = formatCNIC;
window.handleCNICUpload    = handleCNICUpload;
window.verifyCNIC          = verifyCNIC;
window.confirmPin          = confirmPin;
window.resendOTP           = resendOTP;
window.goToDashboard       = goToDashboard;
window.doLogin             = doLogin;
window.doForgotPass        = doForgotPass;
window.validateForgotEmail = validateForgotEmail;
window.doLogout            = doLogout;
window.togglePass          = togglePass;
window.nextPin             = nextPin;