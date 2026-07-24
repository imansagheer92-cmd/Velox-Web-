// ══════════════════════════════════════
// CHAT — live chat bot with keyword
//         matching replies
// ══════════════════════════════════════

const chatReplies = {
  'transaction failed': 'Failed transactions are automatically reversed within 2–4 hours. If the amount isn\'t refunded in 24 hours, please call our helpline at 0800-00835 📞',
  'forgot pin':         'Go to Profile → Security → Change Transaction PIN. If you\'ve completely forgotten it, our team can reset it after identity verification. 🔐',
  'increase limit':     'To increase your daily limit, complete Level 2 KYC. Go to Profile → tap the "KYC Level 1" badge and follow the steps to upgrade. 📊',
  'kyc status':         'Your current KYC level is Level 1 (Verified). Daily limit: PKR 50,000. Complete Level 2 to raise it to PKR 200,000. ✅',
  'default':            'Thanks for reaching out! A live agent will connect with you shortly. Estimated wait time: 2–3 minutes. ⏳\n\nIn the meantime, check our Help Center for instant answers.'
};

function addChatBubble(msg, fromUser) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;gap:.6rem;align-items:flex-end;' + (fromUser ? 'flex-direction:row-reverse;' : '');
  const icon   = fromUser ? '' : '<div style="width:30px;height:30px;background:linear-gradient(135deg,var(--accent),var(--accent-dark));border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:.8rem;flex-shrink:0;">🤖</div>';
  const bubble = `<div style="background:${fromUser ? 'linear-gradient(135deg,var(--accent),var(--accent-dark))' : 'var(--surface)'};color:${fromUser ? '#fff' : 'var(--text)'};border-radius:${fromUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px'};padding:.75rem 1rem;max-width:78%;font-size:.85rem;line-height:1.5;border:1px solid ${fromUser ? 'transparent' : 'var(--border)'};">${msg.replace(/\n/g, '<br>')}</div>`;
  wrap.innerHTML = icon + bubble;
  const box = document.getElementById('chatMessages');
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
}

function getBotReply(msg) {
  const key = Object.keys(chatReplies).find(k => msg.toLowerCase().includes(k));
  return chatReplies[key] || chatReplies['default'];
}

export function sendQuickReply(el) {
  const msg = el.textContent;
  el.closest('div').style.display = 'none';
  addChatBubble(msg, true);
  setTimeout(() => addChatBubble(getBotReply(msg), false), 700);
}

export function sendChatMsg() {
  const input = document.getElementById('chatInput');
  const msg   = input.value.trim();
  if (!msg) return;
  input.value = '';
  addChatBubble(msg, true);
  setTimeout(() => addChatBubble(getBotReply(msg), false), 800);
}

// Expose globally
window.sendQuickReply = sendQuickReply;
window.sendChatMsg    = sendChatMsg;
