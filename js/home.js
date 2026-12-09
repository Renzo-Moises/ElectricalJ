/* =============================================================================
   home.js — homepage only
   -----------------------------------------------------------------------------
   1. Render category cards from EJ.categories
   2. Render "popular" service cards (services with popular: true)
   3. Animated number counters in the stats strip
   4. Postcode area checker
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  /* ---------------------------------------------------------------------------
     1. Category cards
     Each card links to services.html#<category-id>; services.js reads the
     hash and opens the matching tab.
     ------------------------------------------------------------------------ */
  const categoryGrid = document.getElementById('category-grid');

  if (categoryGrid) {
    categoryGrid.innerHTML = EJ.categories.map((cat) => {
      const count = EJ.services.filter((s) => s.category === cat.id).length;
      return `
        <a class="category-card reveal" href="services.html#${cat.id}">
          <div class="category-card__media">
            <img src="${cat.image}" alt="" loading="lazy">
          </div>
          <div class="category-card__body">
            <h3><i class="fa-solid ${cat.icon}" aria-hidden="true"></i>${cat.name}</h3>
            <p class="muted">${cat.blurb}</p>
            <span class="category-card__link">
              View ${count} services <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </span>
          </div>
        </a>
      `;
    }).join('');
    EJ.reveal(EJ.qsa('.reveal', categoryGrid));
  }

  /* ---------------------------------------------------------------------------
     2. Popular services
     ------------------------------------------------------------------------ */
  const popularGrid = document.getElementById('popular-grid');

  if (popularGrid) {
    popularGrid.innerHTML = EJ.services
      .filter((s) => s.popular)
      .slice(0, 4)
      .map(EJ.renderServiceCard)
      .join('');
    EJ.reveal(EJ.qsa('.reveal', popularGrid));
  }

  /* ---------------------------------------------------------------------------
     3. Counters
     Counts from 0 to the target with an ease-out curve when the stats strip
     scrolls into view. Runs once per element.
     ------------------------------------------------------------------------ */
  const counters = EJ.qsa('[data-count]');

  // Some targets are keywords resolved from data.js instead of fixed numbers.
  const resolveTarget = (value) => {
    if (value === 'services') return EJ.services.length;
    if (value === 'categories') return EJ.categories.length;
    return Number(value) || 0;
  };

  const animateCounter = (el) => {
    const target = resolveTarget(el.dataset.count);
    const duration = 1400;
    const start = performance.now();
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);

    const frame = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      el.textContent = Math.round(easeOut(progress) * target);
      if (progress < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if ('IntersectionObserver' in window && !reduceMotion) {
    const counterObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    counters.forEach((el) => counterObserver.observe(el));
  } else {
    // No animation: show final values immediately.
    counters.forEach((el) => { el.textContent = resolveTarget(el.dataset.count); });
  }

  /* ---------------------------------------------------------------------------
     4. Postcode area checker
     Accepts a full postcode or just the outward part ("SE1").
     ------------------------------------------------------------------------ */
  const areaForm = document.getElementById('area-form');
  const areaInput = document.getElementById('area-postcode');
  const areaResult = document.getElementById('area-result');

  if (areaForm) {
    areaForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = areaInput.value.trim();
      const result = EJ.lookupZone(value);

      areaResult.className = 'area-result';

      if (!value || !result) {
        areaResult.classList.add('area-result--error');
        areaResult.innerHTML = '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i> Please enter a valid UK postcode, e.g. SW11 1AA.';
        areaInput.focus();
        return;
      }

      const safeValue = EJ.escapeHTML(value.toUpperCase());

      if (!result.zone) {
        areaResult.classList.add('area-result--error');
        areaResult.innerHTML = `<i class="fa-solid fa-circle-xmark" aria-hidden="true"></i> Sorry, <strong>${safeValue}</strong> is outside our usual area. <a href="contact.html" style="color:#fff">Contact us</a> and we'll see what we can do.`;
        return;
      }

      const feeText = result.fee > 0
        ? `a travel and parking fee of ${EJ.formatMoney(result.fee)} applies`
        : 'no travel fee applies';

      areaResult.classList.add('area-result--ok');
      areaResult.innerHTML = `
        <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
        Good news, we cover <strong>${safeValue}</strong> (${result.label}): ${feeText}.
        <a href="quote.html?postcode=${encodeURIComponent(value)}" style="color:#fff; font-weight:600">Get a quote →</a>
      `;
    });
  }
});
