/* =============================================================================
   data.js
   -----------------------------------------------------------------------------
   Single source of truth for all dynamic content on the site: company details,
   opening hours, pricing rules, service catalogue, FAQs and gallery entries.

   Why a JS file and not a .json file?
   - Pages are expected to work when opened directly from disk (file://).
     Browsers block fetch() of local JSON files under file://, so the data is
     attached to a global namespace object instead.
   - In a production version this object would be replaced by a call to a
     CMS / REST endpoint and the rest of the code would stay the same, because
     every page only reads from EJ.* and never hard-codes content.

   Load order (see <head> of every page): data.js -> main.js -> components.js
   -> page-specific script. All scripts use `defer`, so they execute in that
   order after the HTML is parsed.
   ========================================================================== */

window.EJ = window.EJ || {};

/* -----------------------------------------------------------------------------
   Company details
   Used by the header, footer, contact page and booking confirmation.
   phone / whatsapp are stored in international format (no spaces) so they can
   be used directly in tel: and wa.me links; *Display versions are for humans.
   -------------------------------------------------------------------------- */
EJ.company = {
  name: 'Electrical J',
  legalName: 'Electrical J Ltd',
  tradingAs: 'Electrical Jeff',
  founded: 2022,
  phone: '+447867861533',
  phoneDisplay: '07867 861533',
  whatsapp: '447867861535',
  whatsappDisplay: '07867 861535',
  email: 'electricalJV@gmail.com',
  area: 'Greater London',
  developer: 'Renzo Moises Piguave'
};

/* -----------------------------------------------------------------------------
   Opening hours
   Index matches Date.getDay(): 0 = Sunday ... 6 = Saturday.
   open / close are whole hours in 24h format, London time. null = closed.
   The emergency line is 24/7 and is handled separately in the UI.
   -------------------------------------------------------------------------- */
EJ.hours = [
  null,                     // Sunday
  { open: 8, close: 18 },   // Monday
  { open: 8, close: 18 },   // Tuesday
  { open: 8, close: 18 },   // Wednesday
  { open: 8, close: 18 },   // Thursday
  { open: 8, close: 18 },   // Friday
  { open: 9, close: 14 }    // Saturday
];

EJ.dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* -----------------------------------------------------------------------------
   Pricing rules used by the quote calculator (quote.js).
   All service prices are stored EXCLUDING VAT.
   NOTE: every figure here is an indicative placeholder and must be confirmed
   with the client before going live. The original site listed all prices
   as "TBC".
   -------------------------------------------------------------------------- */
EJ.pricing = {
  currency: 'GBP',
  vatRate: 0.20,             // UK standard VAT
  minimumCharge: 60,         // smallest job value accepted (ex VAT)
  surcharges: {
    standard:  { label: 'Standard (weekday, booked in advance)', rate: 0 },
    weekend:   { label: 'Weekend / evening',                     rate: 0.25 },
    emergency: { label: 'Emergency (same day, 24/7)',            rate: 0.50 }
  },
  // Travel / parking fee per London zone. Central covers congestion charge
  // and paid parking, which is why it costs more.
  zones: {
    central: { label: 'Central London', fee: 20 },
    inner:   { label: 'Inner London',   fee: 10 },
    outer:   { label: 'Outer London',   fee: 0 }
  }
};

/* -----------------------------------------------------------------------------
   Postcode areas covered, grouped by pricing zone.
   Only the letter prefix of the outward code is checked (e.g. "SE" in
   "SE1 7PB"). Some outer areas (KT, TW, EN...) also cover towns outside
   Greater London; a stricter check would need district numbers too.
   -------------------------------------------------------------------------- */
EJ.postcodeAreas = {
  central: ['EC', 'WC'],
  inner:   ['E', 'N', 'NW', 'SE', 'SW', 'W'],
  outer:   ['BR', 'CR', 'DA', 'EN', 'HA', 'IG', 'KT', 'RM', 'SM', 'TW', 'UB']
};

/* -----------------------------------------------------------------------------
   Service categories
   `id` is used in URL hashes (services.html#repairs), in filters and as the
   foreign key on each service below.
   -------------------------------------------------------------------------- */
EJ.categories = [
  {
    id: 'repairs',
    name: 'Electrical repairs',
    icon: 'fa-plug-circle-exclamation',
    image: 'images/electrician-repairs.jpg',
    blurb: 'Fault finding, tripping circuits, dead sockets and urgent call-outs.'
  },
  {
    id: 'installations',
    name: 'Electrical installations',
    icon: 'fa-plug-circle-check',
    image: 'images/electrical-installation.jpg',
    blurb: 'New switches, lighting, showers, boilers, fans and EV chargers.'
  },
  {
    id: 'handyman',
    name: 'Handyman jobs',
    icon: 'fa-screwdriver-wrench',
    image: 'images/handyman-tools.jpg',
    blurb: 'Doors, flooring, shelves, TV mounting and flat-pack assembly.'
  }
];

/* -----------------------------------------------------------------------------
   Units a service can be priced by. Used for labels on cards and in the quote.
   -------------------------------------------------------------------------- */
EJ.units = {
  job:  { short: 'job',  label: 'per job' },
  item: { short: 'item', label: 'per item' },
  hour: { short: 'hr',   label: 'per hour' },
  m2:   { short: 'm²',   label: 'per m²' }
};

/* -----------------------------------------------------------------------------
   Service catalogue
   Fields:
     id         unique slug, stored in the quote basket (localStorage)
     category   one of EJ.categories[].id
     name       display name
     description short marketing text
     unit       key of EJ.units
     price      indicative price ex VAT, in pounds
     duration   human readable estimate
     icon       Font Awesome 6 solid icon class
     popular    true = shown on the homepage "Popular services" block
     emergency  true = flagged with an emergency badge
   Services from the original 2022 tables are kept (renamed where the
   wording was unclear) and new ones were added to round out each category.
   -------------------------------------------------------------------------- */
EJ.services = [
  /* ---------- Repairs ---------- */
  {
    id: 'fault-finding', category: 'repairs', name: 'Fault finding & diagnosis',
    description: 'Tracing the cause of tripping breakers, flickering lights or dead circuits.',
    unit: 'hour', price: 65, duration: '1 hour minimum', icon: 'fa-magnifying-glass', popular: true
  },
  {
    id: 'socket-repair', category: 'repairs', name: 'Socket or switch repair',
    description: 'Replacing damaged, scorched or loose sockets and switches.',
    unit: 'item', price: 45, duration: '30 min per item', icon: 'fa-plug'
  },
  {
    id: 'appliance-circuit', category: 'repairs', name: 'Appliance circuit repair',
    description: 'Repairs to dedicated circuits for cookers, ovens and washing machines.',
    unit: 'job', price: 90, duration: 'Depends on quantity', icon: 'fa-blender'
  },
  {
    id: 'consumer-unit', category: 'repairs', name: 'Consumer unit (fuse box) upgrade',
    description: 'Replacing an old fuse board with a modern unit with RCD protection.',
    unit: 'job', price: 550, duration: '1 day approx.', icon: 'fa-server'
  },
  {
    id: 'eicr', category: 'repairs', name: 'Electrical safety check (EICR)',
    description: 'Full inspection and test of the electrical system, with a written report.',
    unit: 'job', price: 180, duration: '3–4 hours', icon: 'fa-clipboard-check', popular: true
  },
  {
    id: 'emergency-callout', category: 'repairs', name: 'Emergency repair call-out',
    description: 'Same-day attendance for loss of power, burning smells or exposed wiring.',
    unit: 'job', price: 120, duration: 'Depends on time and work', icon: 'fa-triangle-exclamation',
    emergency: true
  },

  /* ---------- Installations ---------- */
  {
    id: 'switch-install', category: 'installations', name: 'Light switch installation',
    description: 'New or additional switches, including dimmers and smart switches.',
    unit: 'item', price: 40, duration: '30 min per switch', icon: 'fa-toggle-on'
  },
  {
    id: 'downlights', category: 'installations', name: 'LED downlights / lighting',
    description: 'Fitting LED downlights or replacing old fittings with energy-efficient ones.',
    unit: 'item', price: 35, duration: '20–30 min per light', icon: 'fa-lightbulb', popular: true
  },
  {
    id: 'ceiling-fan', category: 'installations', name: 'Ceiling fan installation',
    description: 'Supply connection and secure mounting of a ceiling fan, with or without light.',
    unit: 'job', price: 140, duration: '2 hours approx.', icon: 'fa-fan'
  },
  {
    id: 'electric-radiator', category: 'installations', name: 'Electric radiator',
    description: 'Wall mounting and connection of an electric radiator or panel heater.',
    unit: 'item', price: 110, duration: '2 hours approx.', icon: 'fa-temperature-high'
  },
  {
    id: 'electric-boiler', category: 'installations', name: 'Electric boiler installation',
    description: 'Installation of an electric boiler, including a new dedicated circuit.',
    unit: 'job', price: 950, duration: '1–3 days', icon: 'fa-fire-burner'
  },
  {
    id: 'electric-shower', category: 'installations', name: 'Electric shower replacement',
    description: 'Like-for-like replacement of an electric shower unit.',
    unit: 'job', price: 320, duration: '5 hours approx.', icon: 'fa-shower'
  },
  {
    id: 'outdoor-socket', category: 'installations', name: 'Outdoor socket',
    description: 'Weatherproof (IP65) socket for gardens, sheds and pressure washers.',
    unit: 'item', price: 120, duration: '2 hours approx.', icon: 'fa-plug-circle-bolt'
  },
  {
    id: 'ev-charger', category: 'installations', name: 'EV charger installation',
    description: 'Installation of a home EV charge point supplied by the customer.',
    unit: 'job', price: 850, duration: '1 day approx.', icon: 'fa-charging-station'
  },

  /* ---------- Handyman ---------- */
  {
    id: 'door-repair', category: 'handyman', name: 'Door repairs',
    description: 'Fixing sticking doors, hinges, handles and latches.',
    unit: 'item', price: 60, duration: '1 hour per door', icon: 'fa-door-open'
  },
  {
    id: 'light-fixture', category: 'handyman', name: 'Light fixture swap',
    description: 'Replacing an existing pendant or ceiling light with a new one.',
    unit: 'item', price: 50, duration: '1 hour approx.', icon: 'fa-sun'
  },
  {
    id: 'flooring', category: 'handyman', name: 'Flooring improvements',
    description: 'Laying laminate or vinyl flooring, including underlay and trims.',
    unit: 'm2', price: 25, duration: 'Depends on floor size', icon: 'fa-ruler-combined'
  },
  {
    id: 'furniture-assembly', category: 'handyman', name: 'Furniture assembly',
    description: 'Flat-pack wardrobes, beds, desks and drawers assembled and fixed.',
    unit: 'hour', price: 40, duration: 'Depends on furniture', icon: 'fa-couch', popular: true
  },
  {
    id: 'tv-mounting', category: 'handyman', name: 'TV wall mounting',
    description: 'Mounting a TV on a bracket with optional cable concealment.',
    unit: 'item', price: 70, duration: '1–2 hours', icon: 'fa-tv'
  },
  {
    id: 'shelving', category: 'handyman', name: 'Shelves & curtain rails',
    description: 'Fitting shelves, curtain poles and blinds to any wall type.',
    unit: 'item', price: 35, duration: '30–45 min per item', icon: 'fa-layer-group'
  }
];

/* -----------------------------------------------------------------------------
   FAQ entries rendered on about.html (about.js).
   Registration / insurance wording must be checked against the client's real
   certificates before publishing.
   -------------------------------------------------------------------------- */
EJ.faqs = [
  {
    q: 'Which areas of London do you cover?',
    a: 'All 32 London boroughs and the City of London. You can check your postcode on the homepage or on the quote page to see which travel zone applies.'
  },
  {
    q: 'Do you really offer a 24/7 emergency service?',
    a: 'Yes. The emergency line is answered day and night for loss of power, burning smells, exposed wires or anything that feels unsafe. Emergency work is charged at a higher rate, which the quote calculator shows up front.'
  },
  {
    q: 'How accurate is the online estimate?',
    a: 'It is a guide based on typical jobs. The final price is confirmed after we see the job, either on a short video call or on site, and you approve it before any work starts.'
  },
  {
    q: 'Do you supply materials?',
    a: 'We can supply standard materials such as sockets, switches, cable and fixings. Customer-chosen items like light fittings, showers or EV chargers can be supplied by you or ordered by us at cost.'
  },
  {
    q: 'Will I get a certificate for electrical work?',
    a: 'Notifiable electrical work is carried out in line with BS 7671 and Building Regulations Part P, and the relevant certificate is issued once the job is complete.'
  },
  {
    q: 'How do I pay?',
    a: 'By bank transfer or card on completion. For larger jobs such as boilers or consumer units a deposit may be requested to cover materials.'
  },
  {
    q: 'Can I cancel or move a booking?',
    a: 'Yes, free of charge up to 24 hours before the visit. You can cancel bookings made on this site from the "Your bookings" list on the booking page.'
  }
];

/* -----------------------------------------------------------------------------
   Gallery entries rendered on gallery.html (gallery.js).
   src: null  -> a styled placeholder is shown instead of an image.
   `placeholderFile` documents the expected file name, so real job photos can
   be dropped into images/gallery/ and the entry updated to use them.
   -------------------------------------------------------------------------- */
EJ.gallery = [
  { title: 'Consumer unit replacement',        category: 'installations', src: 'images/electrician-working.jpg' },
  { title: 'Fault finding on a commercial panel', category: 'repairs',     src: 'images/electrician-testing-wiring.jpg' },
  { title: 'Distribution board testing',       category: 'repairs',       src: 'images/electrical-installation.jpg' },
  { title: 'Kitchen lighting upgrade',         category: 'installations', src: 'images/handyman-tools.jpg' },
  { title: 'Socket and switch repairs',        category: 'repairs',       src: 'images/electrician-repairs.jpg' },
  { title: 'TV mounting with hidden cables',   category: 'handyman',      src: null, placeholderFile: 'images/gallery/tv-mounting.jpg' },
  { title: 'Wardrobe assembly',                category: 'handyman',      src: null, placeholderFile: 'images/gallery/wardrobe.jpg' },
  { title: 'Laminate flooring, living room',   category: 'handyman',      src: null, placeholderFile: 'images/gallery/flooring.jpg' },
  { title: 'Outdoor IP65 socket',              category: 'installations', src: null, placeholderFile: 'images/gallery/outdoor-socket.jpg' }
];
