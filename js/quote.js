/* =============================================================================
   quote.js — quote.html only
   -----------------------------------------------------------------------------
   Instant price estimate.

   Data flow
     EJ.cart (localStorage)  ->  line items
     options (localStorage)  ->  postcode, urgency, VAT display, reference
     calculateQuote()        ->  pure function, returns all totals
     render()                ->  updates the DOM from the result

   calculateQuote() has no DOM access, so it could be moved into its own file
   and unit tested (e.g. with Jest) without changes.

   "Send to Electrical J" stores a snapshot of the quote and opens the contact
   page, which pre-fills the message (see contact.js).
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const els = {
    addForm: document.getElementById('add-line-form'),
    addService: document.getElementById('add-service'),
    addQty: document.getElementById('add-qty'),
    addQtyLabel: document.getElementById('add-qty-label'),
    lines: document.getElementById('quote-lines'),
    empty: document.getElementById('quote-empty'),
    postcode: document.getElementById('quote-postcode'),
    zoneHint: document.getElementById('quote-zone'),
    urgency: document.getElementById('urgency-options'),
    vat: document.getElementById('quote-vat'),
    ref: document.getElementById('quote-ref'),
    rows: document.getElementById('summary-rows'),
    total: document.getElementById('summary-total'),
    totalLabel: document.getElementById('summary-total-label'),
    send: document.getElementById('send-quote'),
    print: document.getElementById('print-quote'),
    clear: document.getElementById('clear-quote')
  };

  if (!els.addForm) return;

  /* ---------------------------------------------------------------------------
     Options (persisted so the page remembers them between visits)
     ------------------------------------------------------------------------ */
  const defaultOptions = { postcode: '', urgency: 'standard', showVat: true, ref: EJ.makeRef('Q') };
  const options = Object.assign({}, defaultOptions, EJ.store.get(EJ.KEYS.quoteOptions, {}));

  // A postcode passed from the homepage area checker takes priority.
  const urlPostcode = new URLSearchParams(window.location.search).get('postcode');
  if (urlPostcode) options.postcode = urlPostcode.toUpperCase();

  const saveOptions = () => EJ.store.set(EJ.KEYS.quoteOptions, options);
  saveOptions();

  /* ---------------------------------------------------------------------------
     Pure calculation
     Order of operations:
       subtotal  = sum of price x qty
       surcharge = subtotal x urgency rate (weekend / emergency)
       travel    = zone fee from the postcode
       top-up    = brings the net total up to the minimum charge
       VAT       = net x 20%
     ------------------------------------------------------------------------ */
  function calculateQuote(items, opts) {
    const pricing = EJ.pricing;

    const lines = items.map((item) => {
      const service = EJ.getService(item.id);
      return {
        id: item.id,
        name: service.name,
        icon: service.icon,
        unit: service.unit,
        unitPrice: service.price,
        qty: item.qty,
        total: EJ.round2(service.price * item.qty)
      };
    });

    const subtotal = EJ.round2(lines.reduce((sum, l) => sum + l.total, 0));
    const urgency = pricing.surcharges[opts.urgency] || pricing.surcharges.standard;
    const surcharge = EJ.round2(subtotal * urgency.rate);

    const zone = EJ.lookupZone(opts.postcode);
    const travel = lines.length && zone && zone.zone ? zone.fee : 0;

    let net = subtotal + surcharge + travel;
    const minimumTopUp = net > 0 && net < pricing.minimumCharge
      ? EJ.round2(pricing.minimumCharge - net)
      : 0;
    net = EJ.round2(net + minimumTopUp);

    const vat = EJ.round2(net * pricing.vatRate);

    return {
      lines,
      subtotal,
      urgency,
      surcharge,
      zone,
      travel,
      minimumTopUp,
      net,
      vat,
      gross: EJ.round2(net + vat)
    };
  }

  /* ---------------------------------------------------------------------------
     One-time UI setup
     ------------------------------------------------------------------------ */

  // Service <select>, grouped by category with <optgroup>.
  els.addService.innerHTML = '<option value="">Select a service…</option>' +
    EJ.categories.map((cat) => {
      const opts = EJ.services
        .filter((s) => s.category === cat.id)
        .map((s) => `<option value="${s.id}">${s.name} — ${EJ.formatMoney(s.price)} ${EJ.units[s.unit].label}</option>`)
        .join('');
      return `<optgroup label="${cat.name}">${opts}</optgroup>`;
    }).join('');

  // Change the quantity label to match the unit (hours, m², items...).
  els.addService.addEventListener('change', () => {
    const service = EJ.getService(els.addService.value);
    const labels = { hour: 'Hours', m2: 'Area (m²)', item: 'Quantity', job: 'Quantity' };
    els.addQtyLabel.textContent = service ? labels[service.unit] : 'Quantity';
  });

  // Urgency radios from the pricing rules.
  els.urgency.innerHTML = Object.keys(EJ.pricing.surcharges).map((key) => {
    const s = EJ.pricing.surcharges[key];
    const extra = s.rate ? `+${Math.round(s.rate * 100)}% on labour` : 'No surcharge';
    return `
      <label class="radio-card">
        <input type="radio" name="urgency" value="${key}" ${options.urgency === key ? 'checked' : ''}>
        <div><strong>${s.label.split(' (')[0]}</strong><span>${extra}</span></div>
      </label>
    `;
  }).join('');

  els.postcode.value = options.postcode;
  els.vat.checked = options.showVat;

  /* ---------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */
  function renderLines(result) {
    els.empty.hidden = result.lines.length > 0;

    els.lines.innerHTML = result.lines.map((line) => `
      <li class="quote-line" data-id="${line.id}">
        <span class="quote-line__icon" aria-hidden="true"><i class="fa-solid ${line.icon}"></i></span>
        <div class="quote-line__info">
          <div class="quote-line__name">${line.name}</div>
          <div class="quote-line__unit">${EJ.formatMoney(line.unitPrice)} ${EJ.units[line.unit].label}</div>
        </div>
        <div class="stepper">
          <button type="button" data-action="dec" aria-label="Decrease quantity of ${line.name}">
            <i class="fa-solid fa-minus" aria-hidden="true"></i>
          </button>
          <input type="number" min="1" max="999" value="${line.qty}" data-action="qty" aria-label="Quantity of ${line.name}">
          <button type="button" data-action="inc" aria-label="Increase quantity of ${line.name}">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
          </button>
        </div>
        <span class="quote-line__total">${EJ.formatMoney(line.total)}</span>
        <button type="button" class="remove-btn" data-action="remove" aria-label="Remove ${line.name}">
          <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
        </button>
      </li>
    `).join('');
  }

  function renderZoneHint(result) {
    const hint = els.zoneHint;
    hint.classList.remove('is-ok', 'is-error');

    if (!options.postcode) {
      hint.textContent = 'Used to work out the travel and parking fee.';
    } else if (!result.zone) {
      hint.textContent = 'Enter a valid UK postcode to include the travel fee.';
      hint.classList.add('is-error');
    } else if (!result.zone.zone) {
      hint.textContent = 'This postcode is outside our usual London area. Contact us to check.';
      hint.classList.add('is-error');
    } else {
      hint.textContent = `${result.zone.label}: travel fee ${EJ.formatMoney(result.zone.fee)}.`;
      hint.classList.add('is-ok');
    }
  }

  function renderSummary(result) {
    const row = (label, value, modifier = '') =>
      `<div class="summary-row ${modifier}"><dt>${label}</dt><dd>${value}</dd></div>`;

    let html = row(`Labour (${result.lines.length} ${result.lines.length === 1 ? 'job' : 'jobs'})`, EJ.formatMoney(result.subtotal));

    if (result.surcharge > 0) {
      html += row(`${result.urgency.label.split(' (')[0]} surcharge`, EJ.formatMoney(result.surcharge));
    }
    if (result.zone && result.zone.zone) {
      html += row(`Travel (${result.zone.label})`, EJ.formatMoney(result.travel));
    }
    if (result.minimumTopUp > 0) {
      html += row(`Minimum charge top-up`, EJ.formatMoney(result.minimumTopUp), 'summary-row--discount');
    }
    if (options.showVat) {
      html += row('Net', EJ.formatMoney(result.net));
      html += row(`VAT (${Math.round(EJ.pricing.vatRate * 100)}%)`, EJ.formatMoney(result.vat));
    }

    els.rows.innerHTML = html;
    els.total.textContent = EJ.formatMoney(options.showVat ? result.gross : result.net);
    els.totalLabel.textContent = options.showVat ? 'Total inc VAT' : 'Total ex VAT';
    els.ref.textContent = options.ref;

    const hasLines = result.lines.length > 0;
    els.send.disabled = !hasLines;
    els.print.disabled = !hasLines;
  }

  let lastResult = null;

  function render() {
    lastResult = calculateQuote(EJ.cart.items(), options);
    renderLines(lastResult);
    renderZoneHint(lastResult);
    renderSummary(lastResult);
  }

  /* ---------------------------------------------------------------------------
     Events
     ------------------------------------------------------------------------ */

  // Add a line.
  els.addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = els.addService.value;
    const qty = Math.max(1, Math.min(999, parseInt(els.addQty.value, 10) || 1));

    if (!id) {
      EJ.toast('Please choose a service first.', 'error');
      els.addService.focus();
      return;
    }

    EJ.cart.add(id, qty);
    els.addQty.value = 1;
    // render() is triggered by the ej:cart-change event below.
  });

  // Line controls via event delegation (lines are re-rendered constantly,
  // so binding to each button would leak listeners).
  els.lines.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.dataset.action === 'qty') return;

    const id = btn.closest('.quote-line').dataset.id;
    const item = EJ.cart.items().find((i) => i.id === id);
    if (!item) return;

    if (btn.dataset.action === 'inc') EJ.cart.setQty(id, item.qty + 1);
    if (btn.dataset.action === 'dec') EJ.cart.setQty(id, Math.max(1, item.qty - 1));
    if (btn.dataset.action === 'remove') {
      EJ.cart.remove(id);
      EJ.toast(`${EJ.getService(id).name} removed`, 'info');
    }
  });

  // Typed quantities: commit on change (blur / Enter), not on every key.
  els.lines.addEventListener('change', (e) => {
    if (e.target.dataset.action !== 'qty') return;
    const id = e.target.closest('.quote-line').dataset.id;
    const qty = parseInt(e.target.value, 10);
    EJ.cart.setQty(id, Number.isFinite(qty) && qty > 0 ? qty : 1);
  });

  // Postcode: recalculate while typing (debounced).
  let postcodeTimer = null;
  els.postcode.addEventListener('input', () => {
    clearTimeout(postcodeTimer);
    postcodeTimer = setTimeout(() => {
      options.postcode = els.postcode.value.trim().toUpperCase();
      saveOptions();
      render();
    }, 300);
  });

  els.urgency.addEventListener('change', (e) => {
    if (e.target.name !== 'urgency') return;
    options.urgency = e.target.value;
    saveOptions();
    render();
  });

  els.vat.addEventListener('change', () => {
    options.showVat = els.vat.checked;
    saveOptions();
    render();
  });

  els.print.addEventListener('click', () => window.print());

  els.clear.addEventListener('click', () => {
    if (!EJ.cart.count()) return;
    EJ.cart.clear();
    options.ref = EJ.makeRef('Q');
    saveOptions();
    EJ.toast('Quote cleared', 'info');
  });

  // Snapshot the quote for the contact form, then go there.
  els.send.addEventListener('click', () => {
    if (!lastResult || !lastResult.lines.length) return;

    EJ.store.set(EJ.KEYS.quoteDraft, {
      ref: options.ref,
      postcode: options.postcode,
      urgency: lastResult.urgency.label,
      lines: lastResult.lines.map((l) => ({
        name: l.name,
        qty: l.qty,
        unit: EJ.units[l.unit].short,
        total: l.total
      })),
      net: lastResult.net,
      gross: lastResult.gross,
      createdAt: new Date().toISOString()
    });

    window.location.href = 'contact.html?from=quote';
  });

  // Any change to the basket (here, or "Add to quote" elsewhere) re-renders.
  document.addEventListener('ej:cart-change', render);
  // Basket changed in another tab.
  window.addEventListener('storage', (e) => {
    if (e.key === EJ.KEYS.cart) render();
  });

  render();
});
