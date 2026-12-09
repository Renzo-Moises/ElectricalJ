/* =============================================================================
   main.js
   -----------------------------------------------------------------------------
   Shared utilities and site-wide behaviour, loaded on every page.

   Contents
     1. Small DOM helpers
     2. localStorage wrapper (safe JSON get/set)
     3. Formatting helpers (money, HTML escaping, dates)
     4. Quote basket ("cart") API
     5. Postcode -> zone lookup
     6. Opening hours / "open now" status (London time)
     7. Form validation helpers (used by booking.js and contact.js)
     8. Toast notifications
     9. Site-wide UI: theme toggle, mobile nav, back-to-top, scroll reveal
    10. Init on DOMContentLoaded

   Everything is attached to the global EJ namespace (created in data.js) so
   page scripts can reuse it without ES modules. Modules were avoided on
   purpose: <script type="module"> is blocked under file:// by CORS rules.
   ========================================================================== */

(function () {
  'use strict';

  /* ===========================================================================
     1. DOM helpers
     ======================================================================== */
  EJ.qs = (selector, root = document) => root.querySelector(selector);
  EJ.qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  /* ===========================================================================
     2. localStorage wrapper
     localStorage can throw (private mode, storage full, disabled cookies), so
     every access goes through try/catch and falls back to a default value.
     All values are stored as JSON.
     ======================================================================== */
  EJ.KEYS = {
    cart: 'ej_quote_cart',          // [{ id, qty }]
    quoteOptions: 'ej_quote_options', // { postcode, urgency, showVat, ref }
    quoteDraft: 'ej_quote_draft',   // snapshot passed from quote -> contact
    bookings: 'ej_bookings',        // [{ id, date, hour, ... }]
    messages: 'ej_messages',        // contact form submissions (demo only)
    theme: 'ej_theme'               // 'light' | 'dark'
  };

  EJ.store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (err) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) {
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
      } catch (err) { /* ignore */ }
    }
  };

  /* ===========================================================================
     3. Formatting helpers
     ======================================================================== */
  const moneyFormatter = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  EJ.formatMoney = (value) => moneyFormatter.format(value || 0);

  // Rounds to pennies to avoid floating point artefacts like 59.99999999.
  EJ.round2 = (value) => Math.round(value * 100) / 100;

  // Any user-supplied text inserted with innerHTML must go through this.
  EJ.escapeHTML = (str) => String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  EJ.pad2 = (n) => String(n).padStart(2, '0');
  EJ.formatHour = (h) => `${EJ.pad2(h)}:00`;

  // Local YYYY-MM-DD (toISOString() would convert to UTC and can shift the day).
  EJ.toISODate = (date) =>
    `${date.getFullYear()}-${EJ.pad2(date.getMonth() + 1)}-${EJ.pad2(date.getDate())}`;

  EJ.fromISODate = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  EJ.formatLongDate = (date) =>
    date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // Short reference codes for quotes, bookings and messages, e.g. "EJ-Q-7K2F9".
  EJ.makeRef = (prefix) =>
    `EJ-${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  EJ.getService = (id) => EJ.services.find((s) => s.id === id);
  EJ.getCategory = (id) => EJ.categories.find((c) => c.id === id);

  /* ===========================================================================
     4. Quote basket
     Stored as a list of { id, qty }. Prices are never stored, only looked up
     from EJ.services, so a price change in data.js applies to saved baskets.
     Every change fires a custom "ej:cart-change" event so any page can react.
     ======================================================================== */
  EJ.cart = {
    items() {
      const items = EJ.store.get(EJ.KEYS.cart, []);
      // Drop entries whose service no longer exists in data.js.
      return Array.isArray(items) ? items.filter((i) => EJ.getService(i.id)) : [];
    },
    save(items) {
      EJ.store.set(EJ.KEYS.cart, items);
      EJ.updateCartBadge();
      document.dispatchEvent(new CustomEvent('ej:cart-change', { detail: items }));
    },
    add(id, qty = 1) {
      const items = this.items();
      const existing = items.find((i) => i.id === id);
      if (existing) existing.qty = Math.min(existing.qty + qty, 999);
      else items.push({ id, qty });
      this.save(items);
    },
    setQty(id, qty) {
      let items = this.items();
      if (qty <= 0) {
        items = items.filter((i) => i.id !== id);
      } else {
        const existing = items.find((i) => i.id === id);
        if (existing) existing.qty = Math.min(qty, 999);
      }
      this.save(items);
    },
    remove(id) {
      this.save(this.items().filter((i) => i.id !== id));
    },
    clear() {
      this.save([]);
    },
    // Number of different services, not the sum of quantities
    // (20 m² of flooring should count as one line, not 20).
    count() {
      return this.items().length;
    }
  };

  EJ.updateCartBadge = function () {
    const count = EJ.cart.count();
    EJ.qsa('[data-cart-count]').forEach((badge) => {
      badge.textContent = count;
      badge.hidden = count === 0;
    });
  };

  /* ===========================================================================
     5. Postcode -> zone lookup
     Returns:
       null                            postcode could not be parsed
       { zone: null, area }            parsed, but outside the service area
       { zone, area, label, fee }      inside the service area
     Only the leading letters are used: "EC1A 1BB" -> "EC", "E1 6AN" -> "E".
     The regex is greedy, so two-letter areas are matched before one-letter.
     ======================================================================== */
  EJ.lookupZone = function (postcode) {
    const clean = String(postcode || '').toUpperCase().replace(/\s+/g, '');
    const match = clean.match(/^([A-Z]{1,2})\d/);
    if (!match) return null;

    const area = match[1];
    const zoneIds = Object.keys(EJ.postcodeAreas);
    for (let i = 0; i < zoneIds.length; i++) {
      const zone = zoneIds[i];
      if (EJ.postcodeAreas[zone].includes(area)) {
        return Object.assign({ zone, area }, EJ.pricing.zones[zone]);
      }
    }
    return { zone: null, area };
  };

  /* ===========================================================================
     6. Opening hours
     The business runs on London time, but visitors may be in another time zone
     (or have a wrong clock offset), so the current London day/time is worked
     out with Intl instead of new Date().getHours().
     ======================================================================== */
  EJ.londonNow = function () {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date());

    const get = (type) => parts.find((p) => p.type === type).value;
    const shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    return {
      day: shortDays.indexOf(get('weekday')),
      minutes: parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10)
    };
  };

  EJ.getOpenStatus = function () {
    const now = EJ.londonNow();
    const today = EJ.hours[now.day];

    if (today && now.minutes >= today.open * 60 && now.minutes < today.close * 60) {
      return { open: true, text: `Office open now · until ${EJ.formatHour(today.close)}` };
    }

    // Walk forward through the week to find the next opening time.
    for (let offset = 0; offset <= 7; offset++) {
      const dayIndex = (now.day + offset) % 7;
      const hours = EJ.hours[dayIndex];
      if (!hours) continue;

      if (offset === 0 && now.minutes < hours.open * 60) {
        return { open: false, text: `Office closed · opens today at ${EJ.formatHour(hours.open)}` };
      }
      if (offset > 0) {
        const when = offset === 1 ? 'tomorrow' : EJ.dayNames[dayIndex];
        return { open: false, text: `Office closed · opens ${when} at ${EJ.formatHour(hours.open)}` };
      }
    }
    return { open: false, text: 'Office closed' };
  };

  function updateOpenStatus() {
    const status = EJ.getOpenStatus();
    EJ.qsa('[data-open-status]').forEach((el) => {
      el.textContent = status.text;
      el.classList.toggle('is-open', status.open);
      el.classList.toggle('is-closed', !status.open);
    });
  }

  /* ===========================================================================
     7. Form validation
     Declarative: each input lists its rules in a data-rules attribute,
     separated by "|". Example:
        <input data-rules="required|email" data-label="Email address">
        <textarea data-rules="required|min:20"></textarea>
     Available rules: required, email, phone (UK), postcode (UK), min:n,
     max:n, checked (checkbox), inArea (postcode must be in a covered zone).
     Each input must sit inside a .field element containing a .field__error.
     ======================================================================== */
  EJ.validators = {
    required: (v) => v.trim().length > 0,
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
    // UK mobiles (07xxx xxxxxx) and landlines (01/02/03), with 0 or +44.
    phone: (v) => /^(?:\+44|0)(?:7\d{9}|[1-3]\d{8,9})$/.test(v.replace(/[\s()-]/g, '')),
    postcode: (v) => /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(v.trim()),
    inArea: (v) => {
      const result = EJ.lookupZone(v);
      return Boolean(result && result.zone);
    },
    min: (v, n) => v.trim().length >= Number(n),
    max: (v, n) => v.trim().length <= Number(n),
    checked: (v) => v === 'on'
  };

  const errorMessages = {
    required: (label) => `${label} is required.`,
    email: () => 'Enter a valid email address, e.g. name@example.com.',
    phone: () => 'Enter a valid UK phone number, e.g. 07700 900123.',
    postcode: () => 'Enter a full UK postcode, e.g. SE1 7PB.',
    inArea: () => 'Sorry, this postcode is outside our London service area.',
    min: (label, n) => `${label} must be at least ${n} characters.`,
    max: (label, n) => `${label} must be ${n} characters or fewer.`,
    checked: () => 'Please tick this box to continue.'
  };

  EJ.forms = {
    // Returns an error message, or '' when the field is valid.
    check(input) {
      const rules = (input.dataset.rules || '').split('|').filter(Boolean);
      const label = input.dataset.label || 'This field';
      const value = input.type === 'checkbox' ? (input.checked ? 'on' : '') : input.value;
      const isRequired = rules.includes('required') || rules.includes('checked');

      // Optional fields left empty are valid; other rules only apply when filled.
      if (!isRequired && value.trim() === '') return '';

      for (let i = 0; i < rules.length; i++) {
        const [name, arg] = rules[i].split(':');
        const validator = EJ.validators[name];
        if (validator && !validator(value, arg)) {
          return errorMessages[name](label, arg);
        }
      }
      return '';
    },

    setError(input, message) {
      const field = input.closest('.field');
      const errorEl = field && field.querySelector('.field__error');
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (field) field.classList.toggle('is-invalid', Boolean(message));
      if (errorEl) {
        errorEl.textContent = message;
        // Link the error to the input for screen readers.
        if (errorEl.id) input.setAttribute('aria-describedby', errorEl.id);
      }
    },

    validateField(input) {
      const message = this.check(input);
      this.setError(input, message);
      return !message;
    },

    // Validates every [data-rules] input in the form.
    // Returns the first invalid input (to focus it) or null if all valid.
    validateForm(form) {
      let firstInvalid = null;
      EJ.qsa('[data-rules]', form).forEach((input) => {
        const ok = this.validateField(input);
        if (!ok && !firstInvalid) firstInvalid = input;
      });
      return firstInvalid;
    },

    // Validate on blur; once a field is flagged, re-validate as the user types
    // so the error disappears as soon as it is fixed.
    bindLiveValidation(form) {
      EJ.qsa('[data-rules]', form).forEach((input) => {
        input.addEventListener('blur', () => this.validateField(input));
        const evt = input.type === 'checkbox' || input.tagName === 'SELECT' ? 'change' : 'input';
        input.addEventListener(evt, () => {
          if (input.getAttribute('aria-invalid') === 'true') this.validateField(input);
        });
      });
    },

    resetErrors(form) {
      EJ.qsa('[data-rules]', form).forEach((input) => this.setError(input, ''));
    }
  };

  /* ===========================================================================
     8. Toast notifications
     EJ.toast('Saved', 'success', { href: 'quote.html', label: 'View' })
     type: 'info' | 'success' | 'error'
     The container is an aria-live region so screen readers announce toasts.
     ======================================================================== */
  EJ.toast = function (message, type = 'info', action = null, duration = 4000) {
    let container = EJ.qs('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const icons = { info: 'fa-circle-info', success: 'fa-circle-check', error: 'fa-triangle-exclamation' };
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `
      <i class="fa-solid ${icons[type] || icons.info}" aria-hidden="true"></i>
      <span>${EJ.escapeHTML(message)}</span>
      ${action ? `<a href="${action.href}" class="toast__action">${EJ.escapeHTML(action.label)}</a>` : ''}
    `;
    container.appendChild(toast);

    // Two-step removal so the CSS exit transition can play.
    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  };

  /* ===========================================================================
     9. Site-wide UI
     ======================================================================== */

  /* ---- Theme (light / dark) ----
     The saved choice is applied by an inline script in <head> before first
     paint to avoid a flash of the wrong theme. This only wires the button. */
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncThemeButton() {
    const dark = currentTheme() === 'dark';
    EJ.qsa('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.innerHTML = `<i class="fa-solid ${dark ? 'fa-sun' : 'fa-moon'}" aria-hidden="true"></i>`;
    });
  }

  function initTheme() {
    syncThemeButton();
    document.addEventListener('click', (e) => {
      if (!e.target.closest('[data-theme-toggle]')) return;
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      EJ.store.set(EJ.KEYS.theme, next);
      syncThemeButton();
    });
  }

  /* ---- Mobile navigation ----
     Replaces the 2022 version (inline onclick + window.onclick, which was
     overwritten by scripts.js). Uses aria-expanded so the state is exposed
     to assistive tech, and closes on Escape, outside click or link click. */
  function initNav() {
    const toggle = EJ.qs('.nav-toggle');
    const nav = EJ.qs('#main-nav');
    if (!toggle || !nav) return;

    const setOpen = (open) => {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      toggle.innerHTML = `<i class="fa-solid ${open ? 'fa-xmark' : 'fa-bars'}" aria-hidden="true"></i>`;
      document.body.classList.toggle('nav-open', open);
    };

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!nav.classList.contains('is-open'));
    });

    document.addEventListener('click', (e) => {
      if (nav.classList.contains('is-open') && !nav.contains(e.target)) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        toggle.focus();
      }
    });

    EJ.qsa('a', nav).forEach((link) => link.addEventListener('click', () => setOpen(false)));

    // Reset if the window is resized back to desktop width while open.
    window.matchMedia('(min-width: 901px)').addEventListener('change', (mq) => {
      if (mq.matches) setOpen(false);
    });
  }

  /* ---- Header shadow + back-to-top button visibility on scroll ----
     A single passive scroll listener throttled with requestAnimationFrame. */
  function initScrollUI() {
    const header = EJ.qs('.site-header');
    const backToTop = EJ.qs('.back-to-top');
    let ticking = false;

    const update = () => {
      const y = window.scrollY;
      if (header) header.classList.toggle('is-scrolled', y > 10);
      if (backToTop) backToTop.classList.toggle('is-visible', y > 500);
      ticking = false;
    };

    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(update);
        ticking = true;
      }
    }, { passive: true });

    if (backToTop) {
      backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    }
    update();
  }

  /* ---- Scroll reveal ----
     Elements with .reveal fade in when they enter the viewport.
     EJ.reveal(elements) is public so page scripts can register elements they
     create after load (e.g. rendered service cards).
     Falls back to showing everything if IntersectionObserver is missing or the
     user prefers reduced motion. */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let revealObserver = null;

  if ('IntersectionObserver' in window && !reduceMotion) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  }

  EJ.reveal = function (elements) {
    const list = elements || EJ.qsa('.reveal:not(.is-visible)');
    list.forEach((el) => {
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add('is-visible');
    });
  };

  /* ---- "Add to quote" buttons ----
     Event delegation: one listener handles every [data-add-to-quote] button,
     including buttons rendered later by page scripts. */
  function initAddToQuote() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-to-quote]');
      if (!btn) return;

      const service = EJ.getService(btn.dataset.addToQuote);
      if (!service) return;

      EJ.cart.add(service.id, 1);
      EJ.toast(`${service.name} added to your quote`, 'success', { href: 'quote.html', label: 'View quote' });

      // Brief visual confirmation on the button itself.
      btn.classList.add('is-added');
      setTimeout(() => btn.classList.remove('is-added'), 1200);
    });
  }

  /* ===========================================================================
     10. Init
     components.js registers EJ.renderLayout, which builds the header and
     footer; it has to run before anything that binds to those elements.
     ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof EJ.renderLayout === 'function') EJ.renderLayout();

    initTheme();
    initNav();
    initScrollUI();
    initAddToQuote();
    EJ.reveal();
    EJ.updateCartBadge();

    updateOpenStatus();
    setInterval(updateOpenStatus, 60 * 1000);

    EJ.qsa('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
  });

  // Keep the basket badge in sync when the basket changes in another tab.
  window.addEventListener('storage', (e) => {
    if (e.key === EJ.KEYS.cart) EJ.updateCartBadge();
  });
})();
