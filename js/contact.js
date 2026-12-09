/* =============================================================================
   contact.js — contact.html only
   -----------------------------------------------------------------------------
   - Populates the subject <select>
   - Live character counter on the message
   - Inline validation via EJ.forms (rules declared in the HTML)
   - Pre-fills the form when arriving from the quote page (?from=quote)
   - Honeypot spam check
   - Simulated submission (saved to localStorage)

   Going live: replace sendMessage() with a real request, e.g.
     fetch('https://formspree.io/f/<form-id>', {
       method: 'POST',
       headers: { 'Accept': 'application/json' },
       body: new FormData(form)
     })
   or a call to EmailJS / a small Node/PHP endpoint. The rest of the code
   (validation, loading state, success panel) stays the same because
   sendMessage() already returns a Promise.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const form = document.getElementById('contact-form');
  if (!form) return;

  const els = {
    wrap: document.getElementById('contact-form-wrap'),
    subject: document.getElementById('c-subject'),
    message: document.getElementById('c-message'),
    counter: document.getElementById('c-counter'),
    honeypot: document.getElementById('c-website'),
    submit: document.getElementById('c-submit'),
    success: document.getElementById('contact-success'),
    successText: document.getElementById('contact-success-text'),
    again: document.getElementById('contact-again'),
    quoteNotice: document.getElementById('quote-attached'),
    quoteNoticeText: document.getElementById('quote-attached-text')
  };

  const MAX_LENGTH = Number(els.message.getAttribute('maxlength')) || 1000;
  let attachedQuote = null;

  /* ---------------------------------------------------------------------------
     Subject options
     ------------------------------------------------------------------------ */
  els.subject.innerHTML = [
    '<option value="">Select a subject…</option>',
    '<option value="quote">Quote request</option>',
    ...EJ.categories.map((c) => `<option value="${c.id}">${c.name}</option>`),
    '<option value="feedback">Feedback or suggestion</option>',
    '<option value="other">Something else</option>'
  ].join('');

  /* ---------------------------------------------------------------------------
     Character counter
     ------------------------------------------------------------------------ */
  function updateCounter() {
    const length = els.message.value.length;
    els.counter.textContent = `${length} / ${MAX_LENGTH}`;
    els.counter.classList.toggle('is-over', length > MAX_LENGTH * 0.9);
  }
  els.message.addEventListener('input', updateCounter);

  /* ---------------------------------------------------------------------------
     Pre-fill from the quote calculator
     quote.js stores a snapshot in localStorage and links to ?from=quote.
     ------------------------------------------------------------------------ */
  const params = new URLSearchParams(window.location.search);

  if (params.get('from') === 'quote') {
    attachedQuote = EJ.store.get(EJ.KEYS.quoteDraft, null);

    if (attachedQuote && attachedQuote.lines && attachedQuote.lines.length) {
      const lines = attachedQuote.lines
        .map((l) => `- ${l.qty} ${l.unit} x ${l.name} (${EJ.formatMoney(l.total)})`)
        .join('\n');

      els.subject.value = 'quote';
      els.message.value =
        `Hello, I'd like to go ahead with quote ${attachedQuote.ref}:\n` +
        `${lines}\n` +
        `Urgency: ${attachedQuote.urgency}\n` +
        `Estimated total: ${EJ.formatMoney(attachedQuote.gross)} inc VAT\n\n`;

      document.getElementById('c-postcode').value = attachedQuote.postcode || '';

      els.quoteNotice.hidden = false;
      els.quoteNoticeText.textContent =
        `Quote ${attachedQuote.ref} (${attachedQuote.lines.length} jobs, ${EJ.formatMoney(attachedQuote.gross)} inc VAT) has been added to your message.`;

      // Put the cursor at the end of the pre-filled text, ready to type.
      els.message.focus();
      els.message.setSelectionRange(els.message.value.length, els.message.value.length);
    }
  }
  updateCounter();

  /* ---------------------------------------------------------------------------
     Validation + submit
     ------------------------------------------------------------------------ */
  EJ.forms.bindLiveValidation(form);

  // Simulated network request: resolves after a short delay and stores the
  // message locally so the flow can be demoed without a backend.
  function sendMessage(payload) {
    return new Promise((resolve) => {
      setTimeout(() => {
        const messages = EJ.store.get(EJ.KEYS.messages, []);
        messages.push(payload);
        EJ.store.set(EJ.KEYS.messages, messages);
        resolve({ ok: true, ref: payload.ref });
      }, 900);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Honeypot filled in = almost certainly a bot. Pretend it worked.
    if (els.honeypot.value) {
      showSuccess({ ref: EJ.makeRef('M') }, '');
      return;
    }

    const firstInvalid = EJ.forms.validateForm(form);
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const data = new FormData(form);
    const payload = {
      ref: EJ.makeRef('M'),
      name: data.get('name').trim(),
      email: data.get('email').trim(),
      phone: data.get('phone').trim(),
      postcode: data.get('postcode').trim().toUpperCase(),
      subject: data.get('subject'),
      replyBy: data.get('replyBy'),
      message: data.get('message').trim(),
      quoteRef: attachedQuote ? attachedQuote.ref : null,
      sentAt: new Date().toISOString()
    };

    // Loading state: disables the button to prevent double submits.
    els.submit.classList.add('is-loading');
    els.submit.disabled = true;

    try {
      const response = await sendMessage(payload);
      if (!response.ok) throw new Error('Send failed');

      // The quote has been sent, so it no longer needs to be kept as a draft.
      if (attachedQuote) EJ.store.remove(EJ.KEYS.quoteDraft);

      showSuccess(response, payload.name.split(' ')[0], payload.replyBy);
    } catch (err) {
      EJ.toast('Sorry, your message could not be sent. Please call or email us instead.', 'error');
    } finally {
      els.submit.classList.remove('is-loading');
      els.submit.disabled = false;
    }
  });

  function showSuccess(response, firstName, replyBy) {
    const via = { email: 'by email', phone: 'by phone', whatsapp: 'on WhatsApp' }[replyBy] || '';
    els.successText.innerHTML = `
      Thanks${firstName ? `, <strong>${EJ.escapeHTML(firstName)}</strong>` : ''}. We'll get back to you ${via} shortly.<br>
      <span class="small muted">Reference ${response.ref}</span>
    `;
    els.wrap.hidden = true;
    els.success.hidden = false;
    els.success.focus();
  }

  els.again.addEventListener('click', () => {
    form.reset();
    EJ.forms.resetErrors(form);
    attachedQuote = null;
    els.quoteNotice.hidden = true;
    updateCounter();
    els.success.hidden = true;
    els.wrap.hidden = false;
    document.getElementById('c-name').focus();
  });
});
