# Elec# Electrical J

Website for Electrical J (trading as Electrical Jeff), a small family-run electrician and handyman business in London.

I built the first version in 2022. It was four static pages: home, about, services and contact. The client project never went live, so in 2026 I came back to it and rebuilt most of it to practise things I hadn't done the first time, mainly keeping the content in one place, handling state in plain JavaScript and doing proper form validation.

It's plain HTML, CSS and JavaScript. No frameworks, no build step.

Nothing here talks to a real server. Prices are my own estimates, and bookings and messages are only saved in the browser's localStorage.

## What's in it

- **Home:** service categories, popular jobs, and a postcode checker that says whether an address is in the covered area and which travel fee applies.
- **Services:** the full list of jobs, with category tabs, search, sorting, and a switch between cards and a table (the table is what the old site had).
- **Quote:** add jobs to a basket and get an estimate. It works out travel by London zone, adds weekend or emergency surcharges, applies a minimum charge and handles VAT. The quote can be printed or sent to the contact form.
- **Booking:** choose a day and a one-hour slot over the next three weeks, then fill in your details. Availability is faked, but it stays the same between reloads. Bookings can be cancelled or downloaded as an `.ics` file.
- **Gallery:** job photos with filters and a lightbox. Some tiles are still placeholders.
- **About:** company info and a searchable FAQ.
- **Contact:** a form with inline validation for UK phone numbers and postcodes, plus a honeypot field for spam.

There's also dark mode, a mobile menu, an "open now" indicator and a 404 page.

## Structure

```
index.html, services.html, quote.html, booking.html,
gallery.html, about.html, contact.html, 404.html

css/styles.css

js/data.js         all the content (services, prices, hours, FAQs, gallery)
js/main.js         shared helpers: storage, validation, quote basket, toasts, nav
js/components.js   header, footer and service card templates
js/<page>.js       one script per page
```

The header and footer are built by `components.js`, so they only exist in one place. In 2022 I had them copied into every page, and changing a link meant editing four files.

The scripts load with `defer` in this order: `data.js`, `main.js`, `components.js`, then the page script.

## Running it

Open `index.html` in a browser. A local server like VS Code Live Server also works.

I didn't use ES modules or `fetch()` for the data. Both are blocked when a page is opened from `file://`, and I wanted the site to work by just double-clicking it.

## Notes

- To add a service, edit `data.js`. The services page, the quote dropdown and the counters on the homepage all read from it.
- `calculateQuote()` in `quote.js` doesn't touch the DOM, so it could be tested on its own. I haven't written the tests yet.
- The "open now" status uses London time through `Intl.DateTimeFormat`, not the visitor's clock.
- Any user input that ends up in `innerHTML` goes through an escape function first.

## Still to do

- Connect the contact form to something real (Formspree or a small backend).
- Replace the fake booking availability with real data.
- Get real prices, job photos and team photos from the client.
- Check where the photos in `/images` came from. They're from the 2022 version, and I'm not sure of their licence.
- Add tests for the quote calculation.

Renzo Moises Piguave, 2022 / 2026
