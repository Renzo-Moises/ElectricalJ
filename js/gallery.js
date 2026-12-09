/* =============================================================================
   gallery.js — gallery.html only
   -----------------------------------------------------------------------------
   - Category filter buttons (built from EJ.categories)
   - Responsive photo grid; entries without a photo show a placeholder tile
   - Lightbox with previous / next, keyboard support (Esc, ←, →),
     focus trap and focus return, and touch swipe on mobile
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const filtersEl = document.getElementById('gallery-filters');
  const gridEl = document.getElementById('gallery-grid');
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbCaption = document.getElementById('lightbox-caption');

  if (!gridEl) return;

  let activeFilter = 'all';
  let visiblePhotos = [];   // entries with a real image in the current filter
  let currentIndex = 0;
  let lastFocused = null;   // element to return focus to after closing

  /* ---------------------------------------------------------------------------
     Filters
     ------------------------------------------------------------------------ */
  const filters = [{ id: 'all', name: 'All' }].concat(EJ.categories);

  filtersEl.innerHTML = filters.map((f) => `
    <button type="button" class="filter-btn" data-filter="${f.id}" aria-pressed="${f.id === activeFilter}">
      ${f.name}
    </button>
  `).join('');

  filtersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    activeFilter = btn.dataset.filter;
    EJ.qsa('[data-filter]', filtersEl).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderGrid();
  });

  /* ---------------------------------------------------------------------------
     Grid
     ------------------------------------------------------------------------ */
  function renderGrid() {
    const items = EJ.gallery.filter((g) => activeFilter === 'all' || g.category === activeFilter);
    visiblePhotos = items.filter((g) => g.src);

    gridEl.innerHTML = items.map((item) => {
      const category = EJ.getCategory(item.category);
      const tag = `<span class="tag">${category ? category.name : ''}</span>`;

      if (!item.src) {
        // Placeholder until a real photo is added to images/gallery/.
        return `
          <figure class="gallery-item reveal">
            <div class="placeholder">
              <i class="fa-regular fa-image" aria-hidden="true"></i>
              <span>Photo coming soon</span>
              <code>${item.placeholderFile || ''}</code>
            </div>
            <figcaption><span>${item.title}</span>${tag}</figcaption>
          </figure>
        `;
      }

      const photoIndex = visiblePhotos.indexOf(item);
      return `
        <figure class="gallery-item reveal">
          <button type="button" class="gallery-item__btn" data-index="${photoIndex}" aria-label="View larger: ${item.title}">
            <img src="${item.src}" alt="${item.title}" loading="lazy">
          </button>
          <figcaption><span>${item.title}</span>${tag}</figcaption>
        </figure>
      `;
    }).join('');

    EJ.reveal(EJ.qsa('.reveal', gridEl));
  }

  gridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-index]');
    if (btn) openLightbox(Number(btn.dataset.index));
  });

  /* ---------------------------------------------------------------------------
     Lightbox
     ------------------------------------------------------------------------ */
  function showPhoto(index) {
    // Wrap around at both ends.
    currentIndex = (index + visiblePhotos.length) % visiblePhotos.length;
    const photo = visiblePhotos[currentIndex];
    lbImg.src = photo.src;
    lbImg.alt = photo.title;
    lbCaption.innerHTML = `${photo.title}<span class="lightbox__counter">${currentIndex + 1} / ${visiblePhotos.length}</span>`;

    // Hide prev/next when there is only one photo.
    const single = visiblePhotos.length < 2;
    EJ.qsa('[data-lightbox="prev"], [data-lightbox="next"]', lightbox).forEach((b) => { b.hidden = single; });
  }

  function openLightbox(index) {
    if (!visiblePhotos.length) return;
    lastFocused = document.activeElement;
    showPhoto(index);
    lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    lightbox.querySelector('[data-lightbox="close"]').focus();
  }

  function closeLightbox() {
    lightbox.hidden = true;
    document.body.classList.remove('lightbox-open');
    if (lastFocused) lastFocused.focus();
  }

  lightbox.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lightbox]');
    if (btn) {
      const action = btn.dataset.lightbox;
      if (action === 'close') closeLightbox();
      if (action === 'prev') showPhoto(currentIndex - 1);
      if (action === 'next') showPhoto(currentIndex + 1);
      return;
    }
    // Click on the dark backdrop (not the image) closes the lightbox.
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (lightbox.hidden) return;

    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') showPhoto(currentIndex - 1);
    if (e.key === 'ArrowRight') showPhoto(currentIndex + 1);

    // Focus trap: keep Tab cycling between the visible lightbox buttons.
    if (e.key === 'Tab') {
      const focusable = EJ.qsa('button:not([hidden])', lightbox);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // Basic swipe support: a horizontal swipe of 50px+ changes photo.
  let touchStartX = null;
  lightbox.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
  lightbox.addEventListener('touchend', (e) => {
    if (touchStartX === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 50) showPhoto(currentIndex + (delta < 0 ? 1 : -1));
    touchStartX = null;
  });

  renderGrid();
});
