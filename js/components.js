/* =============================================================================
   components.js
   -----------------------------------------------------------------------------
   Reusable HTML "components" rendered with template strings:
     - site header (top bar, logo, main navigation, action buttons)
     - site footer (links, contact, opening hours, copyright)
     - service card (used on the homepage and the services page)

   The 2022 version copied the same header/footer markup into every page, so
   one change meant editing four files. Here each page only contains:
       <header id="site-header" class="site-header"></header>
       <footer id="site-footer" class="site-footer"></footer>
   and this file fills them in. A <noscript> block in each page keeps basic
   navigation working with JavaScript disabled.

   Trade-off: content injected by JS is still indexed by Google, but a static
   site generator (Eleventy, Astro) or server-side includes would be the next
   step for a production build.
   ========================================================================== */

(function () {
  'use strict';

  /* ---------------------------------------------------------------------------
     Navigation items. `page` must match the data-page attribute on <body>
     so the current page can be highlighted.
     ------------------------------------------------------------------------ */
  const NAV_ITEMS = [
    { href: 'index.html',    label: 'Home',     page: 'home' },
    { href: 'services.html', label: 'Services', page: 'services' },
    { href: 'gallery.html',  label: 'Our work', page: 'gallery' },
    { href: 'about.html',    label: 'About',    page: 'about' },
    { href: 'contact.html',  label: 'Contact',  page: 'contact' }
  ];

  function renderHeader(currentPage) {
    const c = EJ.company;

    const links = NAV_ITEMS.map((item) => {
      const active = item.page === currentPage;
      return `<li><a href="${item.href}"${active ? ' class="is-active" aria-current="page"' : ''}>${item.label}</a></li>`;
    }).join('');

    return `
      <a class="skip-link" href="#main">Skip to content</a>

      <div class="topbar">
        <div class="container topbar__inner">
          <span class="topbar__status" data-open-status>Checking opening hours…</span>
          <span class="topbar__emergency">
            <i class="fa-solid fa-bolt" aria-hidden="true"></i>
            24/7 emergency line:
            <a href="tel:${c.phone}">${c.phoneDisplay}</a>
          </span>
        </div>
      </div>

      <div class="navbar">
        <div class="container navbar__inner">
          <a href="index.html" class="logo" aria-label="${c.name} home">
            <span class="logo__mark" aria-hidden="true"><i class="fa-solid fa-bolt"></i></span>
            <span class="logo__text">Electrical <strong>J</strong></span>
          </a>

          <nav class="main-nav" id="main-nav" aria-label="Main">
            <ul>${links}</ul>
            <div class="main-nav__cta">
              <a href="booking.html" class="btn btn--ghost btn--sm${currentPage === 'booking' ? ' is-active' : ''}">
                <i class="fa-regular fa-calendar-check" aria-hidden="true"></i> Book
              </a>
              <a href="quote.html" class="btn btn--accent btn--sm${currentPage === 'quote' ? ' is-active' : ''}">
                <i class="fa-solid fa-calculator" aria-hidden="true"></i> Get a quote
              </a>
            </div>
          </nav>

          <div class="navbar__actions">
            <a href="quote.html" class="icon-btn cart-link" aria-label="Your quote basket">
              <i class="fa-solid fa-clipboard-list" aria-hidden="true"></i>
              <span class="badge" data-cart-count hidden>0</span>
            </a>
            <button type="button" class="icon-btn" data-theme-toggle aria-label="Switch to dark mode" aria-pressed="false">
              <i class="fa-solid fa-moon" aria-hidden="true"></i>
            </button>
            <button type="button" class="icon-btn nav-toggle" aria-controls="main-nav" aria-expanded="false" aria-label="Open menu">
              <i class="fa-solid fa-bars" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------------------------------------------------------------------------
     Opening hours table for the footer, with today's row highlighted.
     Days are listed Monday first (UK convention), so Sunday (index 0) goes last.
     ------------------------------------------------------------------------ */
  function renderHoursRows() {
    const order = [1, 2, 3, 4, 5, 6, 0];
    const today = EJ.londonNow().day;

    return order.map((i) => {
      const h = EJ.hours[i];
      const time = h ? `${EJ.formatHour(h.open)}–${EJ.formatHour(h.close)}` : 'Closed';
      return `<tr${i === today ? ' class="is-today"' : ''}><th scope="row">${EJ.dayNames[i]}</th><td>${time}</td></tr>`;
    }).join('');
  }

  function renderFooter() {
    const c = EJ.company;
    const categoryLinks = EJ.categories
      .map((cat) => `<li><a href="services.html#${cat.id}">${cat.name}</a></li>`)
      .join('');
    const pageLinks = NAV_ITEMS.concat([
      { href: 'quote.html', label: 'Get a quote' },
      { href: 'booking.html', label: 'Book a visit' }
    ]).map((item) => `<li><a href="${item.href}">${item.label}</a></li>`).join('');

    return `
      <div class="footer-cta">
        <div class="container footer-cta__inner">
          <p><strong>Something not working?</strong> Call us now, day or night.</p>
          <a class="btn btn--accent" href="tel:${c.phone}">
            <i class="fa-solid fa-phone" aria-hidden="true"></i> Call ${c.phoneDisplay}
          </a>
        </div>
      </div>

      <div class="container footer-grid">
        <div class="footer-col footer-col--brand">
          <a href="index.html" class="logo logo--footer">
            <span class="logo__mark" aria-hidden="true"><i class="fa-solid fa-bolt"></i></span>
            <span class="logo__text">Electrical <strong>J</strong></span>
          </a>
          <p>Family-run electricians and handymen covering all of ${c.area} since ${c.founded}.</p>
          <p class="footer-status" data-open-status></p>
        </div>

        <div class="footer-col">
          <h2 class="footer-title">Pages</h2>
          <ul class="footer-links">${pageLinks}</ul>
        </div>

        <div class="footer-col">
          <h2 class="footer-title">Services</h2>
          <ul class="footer-links">${categoryLinks}</ul>
        </div>

        <div class="footer-col">
          <h2 class="footer-title">Contact</h2>
          <ul class="footer-contact">
            <li><i class="fa-solid fa-phone" aria-hidden="true"></i><a href="tel:${c.phone}">${c.phoneDisplay}</a></li>
            <li><i class="fa-brands fa-whatsapp" aria-hidden="true"></i><a href="https://wa.me/${c.whatsapp}" target="_blank" rel="noopener">${c.whatsappDisplay}</a></li>
            <li><i class="fa-solid fa-envelope" aria-hidden="true"></i><a href="mailto:${c.email}">${c.email}</a></li>
          </ul>
          <table class="hours-table">
            <caption class="sr-only">Office opening hours</caption>
            <tbody>${renderHoursRows()}</tbody>
          </table>
        </div>
      </div>

      <div class="footer-bottom">
        <div class="container footer-bottom__inner">
          <span>© ${c.founded}–<span data-year></span> ${c.tradingAs}. All rights reserved.</span>
          <span>Website developed by ${c.developer}</span>
        </div>
      </div>

      <button type="button" class="back-to-top" aria-label="Back to top">
        <i class="fa-solid fa-arrow-up" aria-hidden="true"></i>
      </button>
    `;
  }

  /* ---------------------------------------------------------------------------
     Service card. Returns an HTML string; callers join and insert them.
     The "Add to quote" button is handled by the delegated listener in main.js.
     ------------------------------------------------------------------------ */
  EJ.renderServiceCard = function (service) {
    const unit = EJ.units[service.unit];
    const category = EJ.getCategory(service.category);

    return `
      <article class="service-card reveal" data-category="${service.category}">
        <div class="service-card__top">
          <span class="service-card__icon" aria-hidden="true"><i class="fa-solid ${service.icon}"></i></span>
          <span class="tag">${category ? category.name : ''}</span>
          ${service.emergency ? '<span class="tag tag--danger">24/7</span>' : ''}
        </div>
        <h3 class="service-card__title">${service.name}</h3>
        <p class="service-card__text">${service.description}</p>
        <dl class="service-card__meta">
          <div><dt>Duration</dt><dd>${service.duration}</dd></div>
          <div><dt>From</dt><dd>${EJ.formatMoney(service.price)} <small>${unit.label}</small></dd></div>
        </dl>
        <button type="button" class="btn btn--primary btn--sm btn--block" data-add-to-quote="${service.id}">
          <i class="fa-solid fa-plus" aria-hidden="true"></i> Add to quote
        </button>
      </article>
    `;
  };

  /* ---------------------------------------------------------------------------
     Called first thing on DOMContentLoaded by main.js.
     ------------------------------------------------------------------------ */
  EJ.renderLayout = function () {
    const page = document.body.dataset.page || '';
    const header = document.getElementById('site-header');
    const footer = document.getElementById('site-footer');

    if (header) header.innerHTML = renderHeader(page);
    if (footer) footer.innerHTML = renderFooter();
  };
})();
