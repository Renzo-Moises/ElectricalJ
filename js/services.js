/* =============================================================================
   services.js — services.html only
   -----------------------------------------------------------------------------
   Renders the service catalogue with:
     - category tabs (ARIA tab pattern, arrow-key navigation, URL hash sync)
     - live text search (debounced)
     - sorting
     - card view / table view toggle (table view keeps the idea of the 2022
       price tables)

   All UI is derived from one `state` object; any change updates the state
   and calls render(). This keeps the DOM and the filters from drifting
   out of sync.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const tabsEl = document.getElementById('service-tabs');
  const searchEl = document.getElementById('service-search');
  const sortEl = document.getElementById('service-sort');
  const resultsEl = document.getElementById('service-results');
  const countEl = document.getElementById('service-count');
  const viewButtons = EJ.qsa('[data-view]');

  if (!tabsEl || !resultsEl) return;

  const VALID_CATEGORIES = ['all'].concat(EJ.categories.map((c) => c.id));

  /* ---------------------------------------------------------------------------
     State
     The initial category comes from the URL hash (services.html#handyman),
     used by the homepage cards and footer links.
     ------------------------------------------------------------------------ */
  const hash = window.location.hash.replace('#', '');
  const state = {
    category: VALID_CATEGORIES.includes(hash) ? hash : 'all',
    query: '',
    sort: 'featured',
    view: 'cards'
  };

  /* ---------------------------------------------------------------------------
     Tabs
     ------------------------------------------------------------------------ */
  const tabDefs = [{ id: 'all', name: 'All services' }].concat(EJ.categories);

  tabsEl.innerHTML = tabDefs.map((tab) => {
    const count = tab.id === 'all'
      ? EJ.services.length
      : EJ.services.filter((s) => s.category === tab.id).length;
    return `
      <button type="button" class="tab" role="tab" id="tab-${tab.id}"
              data-category="${tab.id}" aria-controls="service-results"
              aria-selected="false" tabindex="-1">
        ${tab.name}<span class="tab__count">${count}</span>
      </button>
    `;
  }).join('');

  const tabButtons = EJ.qsa('[role="tab"]', tabsEl);

  function selectTab(categoryId, moveFocus = false) {
    state.category = categoryId;

    tabButtons.forEach((btn) => {
      const selected = btn.dataset.category === categoryId;
      btn.setAttribute('aria-selected', String(selected));
      // Roving tabindex: only the selected tab is in the Tab order.
      btn.tabIndex = selected ? 0 : -1;
      if (selected && moveFocus) btn.focus();
    });

    resultsEl.setAttribute('aria-labelledby', `tab-${categoryId}`);

    // replaceState updates the hash without adding a history entry or
    // jumping the page to an anchor.
    // "All" removes the hash entirely.
    const url = categoryId === 'all'
      ? window.location.pathname + window.location.search
      : `#${categoryId}`;
    try {
      history.replaceState(null, '', url);
    } catch (err) { /* some sandboxed iframes block history changes */ }

    render();
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[role="tab"]');
    if (btn) selectTab(btn.dataset.category);
  });

  // Left/Right/Home/End keyboard support, as described in the WAI-ARIA
  // Authoring Practices for tabs.
  tabsEl.addEventListener('keydown', (e) => {
    const current = tabButtons.findIndex((b) => b.dataset.category === state.category);
    let next = null;

    if (e.key === 'ArrowRight') next = (current + 1) % tabButtons.length;
    if (e.key === 'ArrowLeft') next = (current - 1 + tabButtons.length) % tabButtons.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabButtons.length - 1;

    if (next !== null) {
      e.preventDefault();
      selectTab(tabButtons[next].dataset.category, true);
    }
  });

  /* ---------------------------------------------------------------------------
     Search (debounced so render() isn't called on every keystroke)
     ------------------------------------------------------------------------ */
  let searchTimer = null;
  searchEl.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = searchEl.value.trim().toLowerCase();
      render();
    }, 200);
  });

  /* ---------------------------------------------------------------------------
     Sort + view toggle
     ------------------------------------------------------------------------ */
  sortEl.addEventListener('change', () => {
    state.sort = sortEl.value;
    render();
  });

  viewButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.view;
      viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      render();
    });
  });

  /* ---------------------------------------------------------------------------
     Filtering + sorting (pure function of state)
     ------------------------------------------------------------------------ */
  function getVisibleServices() {
    let list = EJ.services.filter((s) => {
      const inCategory = state.category === 'all' || s.category === state.category;
      const haystack = `${s.name} ${s.description}`.toLowerCase();
      const matchesQuery = !state.query || haystack.includes(state.query);
      return inCategory && matchesQuery;
    });

    // Copy before sorting so EJ.services keeps its original "featured" order.
    list = list.slice();
    if (state.sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    if (state.sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    if (state.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));

    return list;
  }

  /* ---------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */
  function renderCards(list) {
    return `<div class="grid grid--auto">${list.map(EJ.renderServiceCard).join('')}</div>`;
  }

  function renderTable(list) {
    const rows = list.map((s) => {
      const category = EJ.getCategory(s.category);
      return `
        <tr>
          <td>
            <strong>${s.name}</strong>
            ${s.emergency ? ' <span class="tag tag--danger">24/7</span>' : ''}
            <div class="small muted">${s.description}</div>
          </td>
          <td>${category.name}</td>
          <td>${s.duration}</td>
          <td class="num">${EJ.formatMoney(s.price)}<div class="small muted">${EJ.units[s.unit].label}</div></td>
          <td class="num">
            <button type="button" class="btn btn--primary btn--sm" data-add-to-quote="${s.id}" aria-label="Add ${s.name} to quote">
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="table-wrap">
        <table class="data-table">
          <caption class="sr-only">Services and indicative prices</caption>
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">Category</th>
              <th scope="col">Duration</th>
              <th scope="col" class="num">From (ex VAT)</th>
              <th scope="col" class="num"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function render() {
    const list = getVisibleServices();

    countEl.textContent = `Showing ${list.length} of ${EJ.services.length} services` +
      (state.query ? ` matching "${searchEl.value.trim()}"` : '');

    if (list.length === 0) {
      resultsEl.innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <p>No services match your search.</p>
          <p class="small">Can't find what you need? <a href="contact.html">Ask us directly</a>, we take on most jobs.</p>
        </div>
      `;
      return;
    }

    resultsEl.innerHTML = state.view === 'table' ? renderTable(list) : renderCards(list);
    EJ.reveal(EJ.qsa('.reveal', resultsEl));
  }

  /* ---------------------------------------------------------------------------
     Initial render + handle hash changes (e.g. clicking a footer link while
     already on this page).
     ------------------------------------------------------------------------ */
  selectTab(state.category);

  window.addEventListener('hashchange', () => {
    const id = window.location.hash.replace('#', '');
    if (VALID_CATEGORIES.includes(id)) selectTab(id);
  });
});
