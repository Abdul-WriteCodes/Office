// Builds the static site from src/ into this folder.
//   node build.mjs
// Edit src/pages/*, src/partials/* and site.config.json, never the generated
// .html files at the root. Generated files are committed so the folder can be
// uploaded to any static host with no build step.
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { join, dirname, relative, sep } from "node:path";

const cfg = JSON.parse(readFileSync("site.config.json", "utf8"));
const contact = cfg.contact ?? {};
const siteUrl = (cfg.siteUrl ?? "").replace(/\/+$/, "");
// Sub-folder the site is served from, e.g. "/Bul" for https://user.github.io/Bul/.
// Only the 404 page needs it (it is served from any depth, so it uses absolute paths).
const basePath = (
  cfg.basePath ?? (siteUrl ? new URL(siteUrl).pathname : "")
).replace(/\/+$/, "");
// GitHub Pages serves both /about and /about.html without redirecting, so canonical
// URLs keep ".html" to match the internal links. Set cleanUrls true on hosts that
// redirect to extensionless URLs (Cloudflare Pages).
const cleanUrls = cfg.cleanUrls ?? false;
// Partials live in src/partials (see README); src/pages/partials is accepted too.
const partialsDir = existsSync("src/partials")
  ? "src/partials"
  : "src/pages/partials";
const partial = (n) =>
  readFileSync(join(partialsDir, n + ".html"), "utf8").trim();
const projectData = existsSync("projects.json")
  ? JSON.parse(readFileSync("projects.json", "utf8"))
  : { trades: {}, projects: [] };
const productData = existsSync("products.json")
  ? JSON.parse(readFileSync("products.json", "utf8"))
  : { categories: {}, products: [] };
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");

// Only .html files are pages; the partials folder and stray files are skipped.
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return full === partialsDir ? [] : walk(full);
    return e.name.endsWith(".html") ? [full] : [];
  });
}

function parse(file) {
  const raw = readFileSync(file, "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2].trim() };
}

const fill = (tpl, vars) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? vars[k] : `{{${k}}}`));

// ---- contact section -------------------------------------------------
const formEnabled = true;
const detail = (label, value, href) =>
  value
    ? `<li><span>${label}</span>${href ? `<a href="${href}">${esc(value)}</a>` : esc(value)}</li>`
    : "";
const details = [
  detail(
    "EMAIL",
    contact.email,
    contact.email && `mailto:${esc(contact.email)}`,
  ),
  detail(
    "PHONE",
    contact.phone,
    contact.phone && `tel:${esc(contact.phone.replace(/[^\d+]/g, ""))}`,
  ),
  detail("ADDRESS", contact.address),
].join("");
const detailsHtml = details
  ? `<ul class="contact-details">${details}</ul>`
  : "";

const formAttrs =
  (cfg.formEndpoint ? ` data-endpoint="${esc(cfg.formEndpoint)}"` : "") +
  (contact.email ? ` data-email="${esc(contact.email)}"` : "");
const contactPanel =
  (formEnabled
    ? fill(partial("contact-form"), { form_attrs: formAttrs })
    : "<p>Contact details will be published here shortly.</p>") + detailsHtml;

if (!formEnabled) {
  console.warn(
    "WARNING: no contact route configured. Set formEndpoint or contact.email in site.config.json before launch.",
  );
}



// ---- footer contact and social links ----------------------------------
// Everything comes from site.config.json and only filled-in fields are shown.
const social = cfg.social ?? {};
const whatsappLines = (Array.isArray(contact.whatsapp) ? contact.whatsapp : [])
  .map((l) => ({ label: (l.label ?? "").trim(), number: (l.number ?? "").trim() }))
  .filter((l) => l.number);
const webUrl = (u) => {
  const v = (u ?? "").trim();
  if (v && !/^https:\/\//i.test(v))
    console.warn(`WARNING: social link "${v}" must start with https://. It was left out.`);
  return /^https:\/\//i.test(v) ? v : "";
};
const footerItem = (inner) => `<li>${inner}</li>`;
const footerCols = [];
{
  const items = [
    contact.email &&
      footerItem(`<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>`),
    contact.phone &&
      footerItem(
        `<a href="tel:${esc(contact.phone.replace(/[^\d+]/g, ""))}">${esc(contact.phone)}</a>`,
      ),
    contact.address &&
      footerItem(`<address>${esc(contact.address)}</address>`),
  ].filter(Boolean);
  if (items.length)
    footerCols.push(["Contact", items]);
}
if (whatsappLines.length) {
  footerCols.push([
    "WhatsApp",
    whatsappLines.map((l) => {
      const digits = l.number.replace(/\D/g, "");
      const link = digits.length >= 10
        ? `<a href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer">${esc(l.number)}</a>`
        : esc(l.number);
      return footerItem(
        l.label ? `<span class="footer-label">${esc(l.label)}</span>${link}` : link,
      );
    }),
  ]);
}
{
  const links = [
    ["LinkedIn", webUrl(social.linkedin)],
    ["Facebook", webUrl(social.facebook)],
  ].filter(([, url]) => url);
  if (links.length)
    footerCols.push([
      "Follow us",
      links.map(([name, url]) =>
        footerItem(
          `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${name} <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>`,
        ),
      ),
    ]);
}
const footerInfo = footerCols.length
  ? `<div class="footer-info">\n` +
    footerCols
      .map(
        ([title, items]) =>
          `    <div class="footer-col">\n      <h2>${title}</h2>\n      <ul>\n        ${items.join("\n        ")}\n      </ul>\n    </div>`,
      )
      .join("\n") +
    `\n  </div>`
  : "";

// ---- project portfolio (projects.json) --------------------------------
// Optional fields (location, year, status) are only printed when filled in.
function projectCard(p, root, i) {
  const trade = projectData.trades[p.trade] ?? p.trade;
  const place = [p.location, p.year].filter(Boolean).join(", ");
  const status = p.status
    ? `<span class="project-status${/ongoing/i.test(p.status) ? " is-live" : ""}">${esc(p.status)}</span>`
    : "";
  const detail = [trade, place].filter(Boolean).join(". ");
  return `<li class="project-card" data-trade="${esc(p.trade)}" style="--i:${i}">
        <a href="${root}assets/projects/${p.slug}.webp" data-title="${esc(p.title)}" data-detail="${esc(detail)}" data-scope="${esc(p.scope)}">
          <img src="${root}assets/projects/${p.slug}-card.webp" alt="${esc(p.alt)}" width="${p.thumbWidth}" height="${p.thumbHeight}" style="object-position:${esc(p.pos || "50% 50%")}" loading="lazy" decoding="async" />
          <span class="project-caption">${status}<strong>${esc(p.title)}</strong><small>${esc(trade)}${place ? `<span>${esc(place)}</span>` : ""}</small></span>
        </a>
      </li>`;
}
function projectVars(root) {
  const all = projectData.projects;
  const featured = all.filter((p) => p.featured).slice(0, 4);
  const list = (items) => items.map((p, i) => projectCard(p, root, i)).join("\n      ");
  const used = [...new Set(all.map((p) => p.trade))].filter(
    (t) => projectData.trades[t],
  );
  const filters = used.length > 1
    ? `<div class="project-filters" role="group" aria-label="Filter projects by trade">
      <button type="button" aria-pressed="true" data-filter="all">All work</button>
      ${used.map((t) => `<button type="button" aria-pressed="false" data-filter="${esc(t)}">${esc(projectData.trades[t])}</button>`).join("\n      ")}
    </div>`
    : "";
  return {
    projects_featured: featured.length
      ? `<ul class="project-grid is-featured" data-reveal>\n      ${list(featured)}\n    </ul>`
      : "",
    projects_grid: all.length
      ? `<ul class="project-grid" data-reveal>\n      ${list(all)}\n    </ul>`
      : "",
    projects_filters: filters,
    projects_total: String(all.length),
  };
}

// ---- product catalogue (products.json) -------------------------------
// Reuses the project card markup, so the grid styling, filters and photo
// viewer in styles.css and script.js work for products with no extra code.
// Optional fields (packaging, availability) are only printed when filled in.
function productCard(p, root, i) {
  const cat = productData.categories[p.category] ?? p.category;
  const status = p.availability
    ? `<span class="project-status">${esc(p.availability)}</span>`
    : "";
  const detail = [cat, p.packaging].filter(Boolean).join(". ");
  return `<li class="project-card" data-trade="${esc(p.category)}" style="--i:${i}">
        <a href="${root}assets/products/${p.slug}.webp" data-title="${esc(p.title)}" data-detail="${esc(detail)}" data-scope="${esc(p.scope)}">
          <img src="${root}assets/products/${p.slug}-card.webp" alt="${esc(p.alt)}" width="${p.thumbWidth}" height="${p.thumbHeight}" style="object-position:${esc(p.pos || "50% 50%")}" loading="lazy" decoding="async" />
          <span class="project-caption">${status}<strong>${esc(p.title)}</strong><small>${esc(cat)}${p.packaging ? `<span>${esc(p.packaging)}</span>` : ""}</small></span>
        </a>
      </li>`;
}
function productVars(root) {
  const all = productData.products;
  const list = (items) => items.map((p, i) => productCard(p, root, i)).join("\n      ");
  const used = [...new Set(all.map((p) => p.category))].filter(
    (c) => productData.categories[c],
  );
  const filters = used.length > 1
    ? `<div class="project-filters" role="group" aria-label="Filter products by category">
      <button type="button" aria-pressed="true" data-filter="all">All products</button>
      ${used.map((c) => `<button type="button" aria-pressed="false" data-filter="${esc(c)}">${esc(productData.categories[c])}</button>`).join("\n      ")}
    </div>`
    : "";
  const featured = all.filter((p) => p.featured).slice(0, 4);
  return {
    products_featured: featured.length
      ? `<ul class="project-grid is-featured" data-reveal>\n      ${list(featured)}\n    </ul>`
      : "",
    products_grid: all.length
      ? `<ul class="project-grid" data-reveal>\n      ${list(all)}\n    </ul>`
      : "",
    products_filters: filters,
    products_total: String(all.length),
  };
}

// ---- floating WhatsApp button -----------------------------------------
const waText = encodeURIComponent("Hello Office Crafts and Prints, I would like to make an enquiry.");
const whatsappFloat = whatsappLines.length
  ? '<details class="wa-float"><summary>' +
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.8 2 11.5c0 2.2 1 4.2 2.7 5.700L4 21l4.3-1.7c1.1.4 2.4.7 3.7.7 5.5 0 10-3.8 10-8.500S17.500 3 12 3z"/></svg>' +
    'Chat on WhatsApp</summary><div>' +
    whatsappLines.map((l) => '<a href="https://wa.me/' + l.number.replace(/\D/g, "") + '?text=' + waText + '" target="_blank" rel="noopener noreferrer"><strong>' + esc(l.label || "WhatsApp") + '</strong>' + esc(l.number) + '</a>').join("") +
    '</div></details>'
  : "";

// ---- pages -----------------------------------------------------------
const pagesDir = "src/pages";
const sitemap = [];

for (const file of walk(pagesDir)) {
  const rel = relative(pagesDir, file).split(sep).join("/");
  const { meta, body } = parse(file);
  const root =
    meta.root === "/"
      ? `${basePath}/`
      : (meta.root ?? "../".repeat(rel.split("/").length - 1));
  const vars = {
    root,
    name: cfg.name,
    contact_panel: contactPanel,
    registration: contact.registration ? ` ${esc(contact.registration)}` : "",
    footer_info: footerInfo,
    whatsapp_float: whatsappFloat,
    ...projectVars(root),
    ...productVars(root),
    current_home: meta.nav === "home" ? ' aria-current="page"' : "",
    current_about: meta.nav === "about" ? ' aria-current="page"' : "",
    current_divisions: meta.nav === "services" ? ' aria-current="page"' : "",
    current_leadership: meta.nav === "leadership" ? ' aria-current="page"' : "",
  };

  // clean URL as Cloudflare Pages serves it
  const urlPath = (cleanUrls ? rel.replace(/\.html$/, "") : rel).replace(
    /(^|\/)index(\.html)?$/,
    "$1",
  );
  const noindex = Boolean(meta.robots);
  const canonical = siteUrl && !noindex ? `${siteUrl}/${urlPath}` : "";
  if (canonical) sitemap.push(canonical);

  // Share / search preview image (Google, WhatsApp, LinkedIn, X). Absolute URL required.
  const ogImage = siteUrl
    ? `${siteUrl}/${cfg.ogImage ?? "assets/og-image.jpg"}`
    : "";
  const ogAlt = cfg.name;

  // Organization data on the home page only: tells search engines who the
  // company is (name, logo, divisions) and helps separate it from similarly named sites.
  let orgJson = "";
  if (siteUrl && meta.nav === "home") {
    const org = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: cfg.name,
      url: siteUrl + "/",
      logo: `${siteUrl}/assets/apple-touch-icon.png`,
      image: ogImage,
      description: meta.description,
      ...(contact.phone ? { telephone: contact.phone } : {}),
      ...(contact.email ? { email: contact.email } : {}),
      ...(contact.address
        ? {
            address: {
              "@type": "PostalAddress",
              streetAddress: contact.address,
              addressCountry: "NG",
            },
          }
        : {}),
            ...(cfg.social
        ? { sameAs: Object.values(cfg.social).filter(Boolean) }
        : {}),
    };
    orgJson = `<script type="application/ld+json">${JSON.stringify(org).replace(/</g, "\\u003c")}</script>`;
  }

  const head = [
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="theme-color" content="#152047" />',
    `<meta name="description" content="${esc(meta.description)}" />`,
    meta.robots ? `<meta name="robots" content="${esc(meta.robots)}" />` : "",
    `<title>${esc(meta.title)}</title>`,
    canonical ? `<link rel="canonical" href="${canonical}" />` : "",
    `<link rel="icon" type="image/svg+xml" href="${root}assets/favicon.svg" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(cfg.name)}" />`,
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    canonical ? `<meta property="og:url" content="${canonical}" />` : "",
    ogImage ? `<meta property="og:image" content="${ogImage}" />` : "",
    ogImage ? '<meta property="og:image:width" content="1200" />' : "",
    ogImage ? '<meta property="og:image:height" content="630" />' : "",
    ogImage ? `<meta property="og:image:alt" content="${esc(ogAlt)}" />` : "",
    '<meta name="twitter:card" content="summary_large_image" />',
    ogImage ? `<meta name="twitter:image" content="${ogImage}" />` : "",
    orgJson,
    '<link rel="preconnect" href="https://fonts.googleapis.com" />',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
    '<link href="https://fonts.googleapis.com/css2?family=Merriweather:ital,wght@0,300;0,400;0,700;0,900;1,400&display=swap" rel="stylesheet" />',
    `<link rel="stylesheet" href="${root}styles.css" />`,
  ]
    .filter(Boolean)
    .join("\n    ");

  const out = `<!doctype html>
<!-- GENERATED by build.mjs from src/pages/${rel}. Edit the source, not this file. -->
<html lang="en">
  <head>
    ${head}
  </head>
  <body>
    ${fill(partial("header"), vars)}
    <main id="main">
${fill(body, vars)}
    </main>
    ${fill(partial("footer"), vars)}
    <script src="${root}script.js"></script>
  </body>
</html>
`;
  mkdirSync(dirname(rel), { recursive: true });
  writeFileSync(rel, out);
  console.log("built", rel);
}

// ---- robots.txt and sitemap.xml ---------------------------------------
writeFileSync(
  "robots.txt",
  `User-agent: *\nAllow: /\n` +
    (siteUrl ? `\nSitemap: ${siteUrl}/sitemap.xml\n` : ""),
);
if (siteUrl) {
  const urls = sitemap
    .sort()
    .map((u) => `  <url><loc>${u}</loc></url>`)
    .join("\n");
  writeFileSync(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
} else {
  console.log(
    "siteUrl is empty: canonical tags and sitemap.xml skipped. Set it once the domain is final.",
  );
}
