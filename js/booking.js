/* =============================================================================
   booking.js — booking.html only
   -----------------------------------------------------------------------------
   Three-step booking flow: day -> time slot -> details.

   Availability simulation
     There is no server, so "busy" slots are generated with a seeded
     pseudo-random function: the same date + hour always gives the same answer,
     so availability looks stable across reloads. Slots the visitor has
     booked themselves (localStorage) are also marked as taken.
     To connect a real backend, replace isSlotTaken() with data from an API
     (e.g. GET /api/availability?from=...&to=...).

   Extras
     - Same-day slots need 2 hours' notice
     - "Your bookings" list with cancel
     - .ics calendar file download for any booking
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const DAYS_AHEAD = 21;          // how far ahead people can book
  const MIN_NOTICE_HOURS = 2;     // same-day lead time
  const BUSY_RATIO = 0.35;        // share of slots shown as already taken

  const els = {
    progress: EJ.qsa('#booking-progress li'),
    calendar: document.getElementById('booking-calendar'),
    slots: document.getElementById('booking-slots'),
    slotsHeading: document.getElementById('slots-heading'),
    selection: document.getElementById('booking-selection'),
    selectionText: document.getElementById('booking-selection-text'),
    form: document.getElementById('booking-form'),
    fieldset: document.getElementById('booking-fieldset'),
    type: document.getElementById('b-type'),
    attachField: document.getElementById('attach-quote-field'),
    attachCheckbox: document.getElementById('b-attach-quote'),
    attachText: document.getElementById('attach-quote-text'),
    confirmation: document.getElementById('booking-confirmation'),
    confirmationText: document.getElementById('confirmation-text'),
    confirmationIcs: document.getElementById('confirmation-ics'),
    list: document.getElementById('my-bookings'),
    noBookings: document.getElementById('no-bookings')
  };

  if (!els.calendar) return;

  const state = { date: null, hour: null };
  let lastBooking = null;

  /* ---------------------------------------------------------------------------
     Storage
     ------------------------------------------------------------------------ */
  const getBookings = () => EJ.store.get(EJ.KEYS.bookings, []);
  const saveBookings = (list) => EJ.store.set(EJ.KEYS.bookings, list);

  /* ---------------------------------------------------------------------------
     Availability helpers
     ------------------------------------------------------------------------ */

  // Simple string hash (djb2) mapped to 0..1. Deterministic, not secure.
  function seededRandom(seed) {
    let hash = 5381;
    for (let i = 0; i < seed.length; i++) {
      hash = ((hash << 5) + hash + seed.charCodeAt(i)) | 0;
    }
    return (Math.abs(hash) % 1000) / 1000;
  }

  function hoursFor(isoDate) {
    return EJ.hours[EJ.fromISODate(isoDate).getDay()];
  }

  // All one-hour arrival windows for a day (last arrival 1h before closing).
  function slotsFor(isoDate) {
    const h = hoursFor(isoDate);
    if (!h) return [];
    const slots = [];
    for (let hour = h.open; hour < h.close; hour++) slots.push(hour);
    return slots;
  }

  function isSlotTaken(isoDate, hour) {
    const booked = getBookings().some((b) => b.date === isoDate && b.hour === hour);
    return booked || seededRandom(`${isoDate}-${hour}`) < BUSY_RATIO;
  }

  function isSlotTooSoon(isoDate, hour) {
    const now = new Date();
    if (isoDate !== EJ.toISODate(now)) return false;
    return hour < now.getHours() + MIN_NOTICE_HOURS;
  }

  function freeSlotCount(isoDate) {
    return slotsFor(isoDate).filter((h) => !isSlotTaken(isoDate, h) && !isSlotTooSoon(isoDate, h)).length;
  }

  /* ---------------------------------------------------------------------------
     Step 1: calendar
     The grid always starts on a Monday, so blank cells are added before
     today to keep each weekday in its column.
     ------------------------------------------------------------------------ */
  function renderCalendar() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const headers = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      .map((d) => `<div class="calendar__head" aria-hidden="true">${d}</div>`)
      .join('');

    // getDay(): Sun = 0. Convert to Mon = 0 ... Sun = 6.
    const offset = (today.getDay() + 6) % 7;
    const blanks = '<div class="day day--blank" aria-hidden="true"></div>'.repeat(offset);

    let days = '';
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      const iso = EJ.toISODate(date);
      const free = freeSlotCount(iso);
      const closed = !hoursFor(iso);
      const disabled = closed || free === 0;
      const label = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
      const status = closed ? 'closed' : free === 0 ? 'fully booked' : `${free} slots free`;

      days += `
        <button type="button" class="day${state.date === iso ? ' is-selected' : ''}" data-date="${iso}"
                ${disabled ? 'disabled' : ''} aria-pressed="${state.date === iso}"
                aria-label="${label}, ${status}">
          <span class="day__num">${date.getDate()}</span>
          <span class="day__month">${date.toLocaleDateString('en-GB', { month: 'short' })}</span>
          <span class="day__free">${closed ? 'Closed' : free === 0 ? 'Full' : `${free} free`}</span>
        </button>
      `;
    }

    els.calendar.innerHTML = headers + blanks + days;
  }

  els.calendar.addEventListener('click', (e) => {
    const btn = e.target.closest('.day[data-date]');
    if (!btn || btn.disabled) return;
    state.date = btn.dataset.date;
    state.hour = null;
    renderAll();
    // Move keyboard/screen reader users to the next step.
    const firstSlot = els.slots.querySelector('.slot:not(:disabled)');
    if (firstSlot) firstSlot.focus({ preventScroll: true });
    els.slotsHeading.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  /* ---------------------------------------------------------------------------
     Step 2: time slots
     ------------------------------------------------------------------------ */
  function renderSlots() {
    if (!state.date) {
      els.slotsHeading.textContent = 'Select a day first.';
      els.slots.innerHTML = '';
      return;
    }

    els.slotsHeading.textContent = `Arrival windows on ${EJ.formatLongDate(EJ.fromISODate(state.date))}:`;

    els.slots.innerHTML = slotsFor(state.date).map((hour) => {
      const unavailable = isSlotTaken(state.date, hour) || isSlotTooSoon(state.date, hour);
      const selected = state.hour === hour;
      return `
        <button type="button" class="slot${selected ? ' is-selected' : ''}" data-hour="${hour}"
                ${unavailable ? 'disabled' : ''} aria-pressed="${selected}"
                aria-label="${EJ.formatHour(hour)} to ${EJ.formatHour(hour + 1)}${unavailable ? ', unavailable' : ''}">
          ${EJ.formatHour(hour)}
        </button>
      `;
    }).join('');
  }

  els.slots.addEventListener('click', (e) => {
    const btn = e.target.closest('.slot');
    if (!btn || btn.disabled) return;
    state.hour = Number(btn.dataset.hour);
    renderAll();
    document.getElementById('b-name').focus({ preventScroll: true });
    els.selection.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  /* ---------------------------------------------------------------------------
     Step 3: details form
     ------------------------------------------------------------------------ */
  els.type.innerHTML = '<option value="">Select…</option>' +
    EJ.categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join('') +
    '<option value="survey">Quote / survey visit</option>';

  function renderDetails() {
    const ready = state.date !== null && state.hour !== null;
    els.fieldset.disabled = !ready;
    els.selection.hidden = !ready;

    if (ready) {
      const dateText = EJ.formatLongDate(EJ.fromISODate(state.date));
      els.selectionText.textContent = `${dateText}, arriving between ${EJ.formatHour(state.hour)} and ${EJ.formatHour(state.hour + 1)}`;
    }

    // Offer to attach the quote basket if it has items.
    const count = EJ.cart.count();
    els.attachField.hidden = count === 0;
    els.attachText.textContent = `Attach my current quote (${count} ${count === 1 ? 'job' : 'jobs'})`;
  }

  EJ.forms.bindLiveValidation(els.form);

  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.date === null || state.hour === null) return;

    const firstInvalid = EJ.forms.validateForm(els.form);
    if (firstInvalid) {
      firstInvalid.focus();
      EJ.toast('Please check the highlighted fields.', 'error');
      return;
    }

    // Re-check in case the slot was booked in another tab meanwhile.
    if (isSlotTaken(state.date, state.hour)) {
      EJ.toast('Sorry, that slot has just been taken. Please choose another.', 'error');
      state.hour = null;
      renderAll();
      return;
    }

    const data = new FormData(els.form);
    const attachQuote = !els.attachField.hidden && els.attachCheckbox.checked;

    const booking = {
      id: EJ.makeRef('B'),
      date: state.date,
      hour: state.hour,
      name: data.get('name').trim(),
      phone: data.get('phone').trim(),
      email: data.get('email').trim(),
      postcode: data.get('postcode').trim().toUpperCase(),
      type: data.get('type'),
      notes: data.get('notes').trim(),
      quote: attachQuote ? EJ.cart.items() : [],
      createdAt: new Date().toISOString()
    };

    const bookings = getBookings();
    bookings.push(booking);
    saveBookings(bookings);
    lastBooking = booking;

    showConfirmation(booking);

    // Reset for a possible next booking.
    els.form.reset();
    EJ.forms.resetErrors(els.form);
    state.date = null;
    state.hour = null;
    renderAll();
  });

  function showConfirmation(booking) {
    const dateText = EJ.formatLongDate(EJ.fromISODate(booking.date));
    els.confirmationText.innerHTML = `
      Thanks, <strong>${EJ.escapeHTML(booking.name.split(' ')[0])}</strong>. We've reserved
      <strong>${dateText}</strong>, arriving between ${EJ.formatHour(booking.hour)} and ${EJ.formatHour(booking.hour + 1)}.
      We'll call <strong>${EJ.escapeHTML(booking.phone)}</strong> to confirm.<br>
      <span class="small muted">Reference ${booking.id}</span>
    `;
    els.confirmation.hidden = false;
    els.confirmation.focus();
    els.confirmation.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  els.confirmationIcs.addEventListener('click', () => {
    if (lastBooking) downloadICS(lastBooking);
  });

  /* ---------------------------------------------------------------------------
     .ics calendar export
     Uses "floating" local times (no TZID), which calendar apps read as the
     viewer's local time; fine for a London audience. Lines must end in CRLF
     per RFC 5545.
     ------------------------------------------------------------------------ */
  function downloadICS(booking) {
    const ymd = booking.date.replace(/-/g, '');
    const start = `${ymd}T${EJ.pad2(booking.hour)}0000`;
    const end = `${ymd}T${EJ.pad2(booking.hour + 1)}0000`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const category = EJ.getCategory(booking.type);
    const summary = `Electrical J visit${category ? ` - ${category.name}` : ''}`;
    // Commas, semicolons and newlines must be escaped inside ICS text values.
    const esc = (text) => String(text).replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Electrical J//Booking//EN',
      'BEGIN:VEVENT',
      `UID:${booking.id}@electrical-j`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${esc(summary)}`,
      `LOCATION:${esc(booking.postcode)}`,
      `DESCRIPTION:${esc(`Ref ${booking.id}. Arrival window. Questions? Call ${EJ.company.phoneDisplay}.`)}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `electrical-j-${booking.date}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  /* ---------------------------------------------------------------------------
     "Your bookings" list (upcoming only, soonest first)
     ------------------------------------------------------------------------ */
  function renderMyBookings() {
    const todayIso = EJ.toISODate(new Date());
    const upcoming = getBookings()
      .filter((b) => b.date >= todayIso)   // ISO strings compare correctly as text
      .sort((a, b) => (a.date + EJ.pad2(a.hour)).localeCompare(b.date + EJ.pad2(b.hour)));

    els.noBookings.hidden = upcoming.length > 0;

    els.list.innerHTML = upcoming.map((b) => {
      const category = EJ.getCategory(b.type);
      return `
        <li class="booking-item" data-id="${b.id}">
          <div>
            <div class="booking-item__date">
              ${EJ.formatLongDate(EJ.fromISODate(b.date))} · ${EJ.formatHour(b.hour)}–${EJ.formatHour(b.hour + 1)}
            </div>
            <div class="booking-item__meta">
              ${category ? category.name : 'Quote / survey visit'} · ${EJ.escapeHTML(b.postcode)} · Ref ${b.id}
              ${b.quote && b.quote.length ? ` · ${b.quote.length} quoted job(s)` : ''}
            </div>
          </div>
          <div class="booking-item__actions">
            <button type="button" class="btn btn--ghost btn--sm" data-action="ics">
              <i class="fa-regular fa-calendar-plus" aria-hidden="true"></i> Calendar
            </button>
            <button type="button" class="btn btn--link" data-action="cancel">Cancel</button>
          </div>
        </li>
      `;
    }).join('');
  }

  els.list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.closest('.booking-item').dataset.id;
    const booking = getBookings().find((b) => b.id === id);
    if (!booking) return;

    if (btn.dataset.action === 'ics') downloadICS(booking);

    if (btn.dataset.action === 'cancel') {
      // Two-click confirmation instead of window.confirm(), which blocks the
      // page and can't be styled.
      if (btn.dataset.confirm !== 'yes') {
        btn.dataset.confirm = 'yes';
        btn.textContent = 'Click again to cancel';
        setTimeout(() => {
          if (btn.isConnected) {
            btn.dataset.confirm = '';
            btn.textContent = 'Cancel';
          }
        }, 3000);
        return;
      }
      saveBookings(getBookings().filter((b) => b.id !== id));
      EJ.toast('Booking cancelled', 'info');
      renderAll();
    }
  });

  /* ---------------------------------------------------------------------------
     Progress indicator
     ------------------------------------------------------------------------ */
  function renderProgress() {
    const step = state.date === null ? 1 : state.hour === null ? 2 : 3;
    els.progress.forEach((li) => {
      const n = Number(li.dataset.step);
      li.classList.toggle('is-done', n < step);
      li.classList.toggle('is-current', n === step);
      if (n === step) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
  }

  function renderAll() {
    renderCalendar();
    renderSlots();
    renderDetails();
    renderProgress();
    renderMyBookings();
  }

  document.addEventListener('ej:cart-change', renderDetails);
  renderAll();
});
