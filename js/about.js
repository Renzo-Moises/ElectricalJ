/* =============================================================================
   about.js — about.html only
   -----------------------------------------------------------------------------
   FAQ accordion built from EJ.faqs:
     - buttons with aria-expanded / aria-controls (WAI-ARIA accordion pattern)
     - only one panel open at a time
     - search box filters questions and highlights matches with <mark>
     - deep link: about.html#faq-3 opens question 3 on load
   Open/close animation is pure CSS (grid-template-rows 0fr -> 1fr).
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const listEl = document.getElementById('faq-list');
  const searchEl = document.getElementById('faq-search');
  const emptyEl = document.getElementById('faq-empty');

  if (!listEl) return;

  // Wraps every match of `query` in <mark>. Text is escaped first and the
  // query is regex-escaped, so neither can inject HTML or break the RegExp.
  function highlight(text, query) {
    const safe = EJ.escapeHTML(text);
    if (!query) return safe;
    const pattern = EJ.escapeHTML(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${pattern})`, 'gi'), '<mark>$1</mark>');
  }

  function render(query = '') {
    const q = query.trim().toLowerCase();

    const matches = EJ.faqs
      .map((faq, index) => ({ faq, index }))
      .filter(({ faq }) => !q || `${faq.q} ${faq.a}`.toLowerCase().includes(q));

    emptyEl.hidden = matches.length > 0;

    listEl.innerHTML = matches.map(({ faq, index }) => {
      const n = index + 1;
      // While searching, open matching answers so the highlight is visible.
      const open = Boolean(q);
      return `
        <div class="accordion__item" id="faq-${n}">
          <h3 class="mb-0">
            <button type="button" class="accordion__trigger" aria-expanded="${open}"
                    aria-controls="faq-panel-${n}" id="faq-trigger-${n}">
              <span>${highlight(faq.q, q)}</span>
              <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
            </button>
          </h3>
          <div class="accordion__panel${open ? ' is-open' : ''}" id="faq-panel-${n}"
               role="region" aria-labelledby="faq-trigger-${n}">
            <div class="accordion__inner"><p>${highlight(faq.a, q)}</p></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function setOpen(trigger, open) {
    const panel = document.getElementById(trigger.getAttribute('aria-controls'));
    trigger.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
  }

  listEl.addEventListener('click', (e) => {
    const trigger = e.target.closest('.accordion__trigger');
    if (!trigger) return;
    const willOpen = trigger.getAttribute('aria-expanded') !== 'true';

    // Close the others first (single-open accordion), unless searching.
    if (!searchEl.value.trim()) {
      EJ.qsa('.accordion__trigger[aria-expanded="true"]', listEl).forEach((t) => setOpen(t, false));
    }
    setOpen(trigger, willOpen);
  });

  let timer = null;
  searchEl.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => render(searchEl.value), 150);
  });

  render();

  // Deep link support, e.g. about.html#faq-2
  const match = window.location.hash.match(/^#faq-(\d+)$/);
  if (match) {
    const trigger = document.getElementById(`faq-trigger-${match[1]}`);
    if (trigger) {
      setOpen(trigger, true);
      trigger.scrollIntoView({ block: 'center' });
      trigger.focus({ preventScroll: true });
    }
  }
});
