// ══════════════════════════════════════
// STATE — single source of truth
// ══════════════════════════════════════

export const state = {
  user: {
    firstName: '',
    lastName:  '',
    phone:     '',
    email:     '',
    pin:       null   // null = not set, '' would be falsy and skip verification
  },
  balance:        0,
  cards:          null,
  pendingAction:  null,
  pendingAmount:  0,
  pendingMsg:     '',
  pendingDetails: null,
  currentOTP:     ''
};

export const savingsState = {
  balance:  0,
  profit:   0,
  autoSave: false
};

export let isRegistering = false;