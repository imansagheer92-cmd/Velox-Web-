// ══════════════════════════════════════
// VALIDATORS — real-time field validation
// ══════════════════════════════════════

function setHint(id, msg, ok) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = 'field-hint ' + (ok ? 'ok' : (msg ? 'error' : ''));
}

function setInputState(inputId, valid) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.style.borderColor = valid === null ? '' : (valid ? '#22a06b' : 'var(--danger)');
}

export function validateName(inputId, hintId) {
  const v = document.getElementById(inputId).value.trim();
  if (!v) { setHint(hintId, '', false); setInputState(inputId, null); return false; }
  if (/[^a-zA-Z\s\-']/.test(v)) { setHint(hintId, 'Only letters, spaces, hyphens allowed', false); setInputState(inputId, false); return false; }
  if (v.length < 2) { setHint(hintId, 'Too short (min 2 chars)', false); setInputState(inputId, false); return false; }
  setHint(hintId, '✓ Looks good', true); setInputState(inputId, true); return true;
}

export function validateEmail(inputId, hintId) {
  const v = document.getElementById(inputId).value.trim();
  if (!v) { setHint(hintId, '', false); setInputState(inputId, null); return false; }
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  setHint(hintId, ok ? '✓ Valid email' : 'Enter a valid email e.g. ali@gmail.com', ok);
  setInputState(inputId, ok); return ok;
}

export function validatePhone(inputId, hintId) {
  const v = document.getElementById(inputId).value.replace(/\D/g, '');
  document.getElementById(inputId).value = v.slice(0, 11);
  if (!v) { setHint(hintId, '', false); setInputState(inputId, null); return false; }
  if (!v.startsWith('03')) { setHint(hintId, 'Must start with 03 (e.g. 03001234567)', false); setInputState(inputId, false); return false; }
  if (v.length < 11) { setHint(hintId, `${11 - v.length} more digit(s) needed`, false); setInputState(inputId, false); return false; }
  setHint(hintId, '✓ Valid Pakistani number', true); setInputState(inputId, true); return true;
}

export function validateDob(inputId, hintId) {
  const v = document.getElementById(inputId).value;
  if (!v) { setHint(hintId, '', false); setInputState(inputId, null); return false; }
  const dob = new Date(v);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  if (age < 18) { setHint(hintId, `You must be at least 18 years old (you are ${age})`, false); setInputState(inputId, false); return false; }
  if (age > 100) { setHint(hintId, 'Please enter a valid date of birth', false); setInputState(inputId, false); return false; }
  setHint(hintId, `✓ Age: ${age}`, true); setInputState(inputId, true); return true;
}

export function validatePassword(inputId, hintId, barId) {
  const v = document.getElementById(inputId).value;
  if (!v) {
    setHint(hintId, '', false); setInputState(inputId, null);
    if (barId) { document.getElementById(barId).style.width = '0'; }
    return false;
  }
  const checks = {
    len:   v.length >= 8,
    upper: /[A-Z]/.test(v),
    lower: /[a-z]/.test(v),
    num:   /[0-9]/.test(v),
    sym:   /[^A-Za-z0-9]/.test(v)
  };
  const score = Object.values(checks).filter(Boolean).length;
  if (barId) {
    const bar = document.getElementById(barId);
    const widths = ['0%','20%','40%','65%','85%','100%'];
    const colors = ['','#E03050','#D97706','#D97706','#22a06b','#22a06b'];
    bar.style.width = widths[score]; bar.style.background = colors[score];
  }
  const missing = [];
  if (!checks.len)   missing.push('8+ chars');
  if (!checks.upper) missing.push('uppercase');
  if (!checks.lower) missing.push('lowercase');
  if (!checks.num)   missing.push('number');
  if (!checks.sym)   missing.push('symbol');
  if (missing.length) { setHint(hintId, 'Needs: ' + missing.join(', '), false); setInputState(inputId, false); return false; }
  setHint(hintId, '✓ Strong password', true); setInputState(inputId, true); return true;
}

export function validateLoginId(inputId, hintId) {
  const v = document.getElementById(inputId).value.trim();
  if (!v) { setHint(hintId, '', false); setInputState(inputId, null); return false; }
  const isPhone = /^03\d{9}$/.test(v.replace(/\s/g, ''));
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  if (isPhone) { setHint(hintId, '✓ Valid phone number', true); setInputState(inputId, true); return true; }
  if (isEmail) { setHint(hintId, '✓ Valid email address', true); setInputState(inputId, true); return true; }
  if (/^\d/.test(v)) {
    const digits = v.replace(/\D/g, '');
    if (!v.startsWith('03')) setHint(hintId, 'Phone must start with 03 (e.g. 03001234567)', false);
    else setHint(hintId, `${11 - digits.length} more digit(s) needed`, false);
  } else {
    setHint(hintId, 'Enter a valid email (e.g. ali@gmail.com)', false);
  }
  setInputState(inputId, false); return false;
}

export function validateLoginPass(inputId, hintId) {
  const v = document.getElementById(inputId).value;
  if (!v) { setHint(hintId, '', false); setInputState(inputId, null); return false; }
  if (v.length < 8) {
    setHint(hintId, `Password too short (${v.length}/8 chars min)`, false);
    setInputState(inputId, false); return false;
  }
  setHint(hintId, '✓ Password looks good', true);
  setInputState(inputId, true); return true;
}

// Expose globally for inline HTML onchange/oninput handlers
window.validateName      = validateName;
window.validateEmail     = validateEmail;
window.validatePhone     = validatePhone;
window.validateDob       = validateDob;
window.validatePassword  = validatePassword;
window.validateLoginId   = validateLoginId;
window.validateLoginPass = validateLoginPass;
