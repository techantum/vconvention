import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), "src/stitch-pages");

const brandingLink = `            <a href="/dashboard/branding" class="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change"><i data-lucide="palette" class="w-4 h-4 text-on-surface-muted" aria-hidden="true"></i><span data-design-text-token="label-md" class="font-label text-label-md">Branding</span></a>
`;

const brandingLinkActive = `            <a href="/dashboard/branding" class="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change"><i data-lucide="palette" class="w-4 h-4 text-primary" aria-hidden="true"></i><span data-design-text-token="label-md" class="font-label text-label-md">Branding</span></a>
`;

const settingsMarker =
  '<div class="nav-group" data-open="false">\n          <button type="button" class="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change" aria-expanded="false">\n            <span class="flex items-center gap-gutter-md"><i data-lucide="settings"';

const settingsMarkerOpen =
  '<div class="nav-group" data-open="true">\n          <button type="button" class="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change" aria-expanded="true">\n            <span class="flex items-center gap-gutter-md"><i data-lucide="settings"';

const mainContent = `      <main class="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
          <div class="flex flex-col gap-gutter-xs">
            <h1 data-design-text-token="page-title" class="font-title text-page-title text-on-surface">Branding</h1>
            <p data-design-text-token="body-md" class="font-body text-body-md text-on-surface-muted">Upload the company logo and configure contact details, social links, colours, and typography for the platform.</p>
          </div>
          <button id="branding-save" type="button" class="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
            <i data-lucide="save" class="w-4 h-4" aria-hidden="true"></i>
            <span data-design-text-token="label-md" class="font-label text-label-md">Save Branding</span>
          </button>
        </div>

        <p id="branding-status" role="status" class="hidden rounded-control px-gutter-md py-gutter-sm font-supporting text-supporting-sm"></p>

        <section aria-label="Company Logo" class="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
          <div>
            <h2 data-design-text-token="section-heading" class="font-section text-section-heading text-on-surface">Company Logo</h2>
            <p data-design-text-token="supporting-sm" class="font-supporting text-supporting-sm text-on-surface-muted mt-1">PNG, JPG, WEBP, or SVG up to 2MB.</p>
          </div>
          <div class="flex flex-col sm:flex-row items-start gap-gutter-xl">
            <div class="w-40 h-24 rounded-control border border-border bg-surface-muted flex items-center justify-center overflow-hidden">
              <img id="logo-preview" alt="Company logo preview" class="max-h-full max-w-full object-contain hidden" />
              <span id="logo-placeholder" class="font-supporting text-supporting-sm text-on-surface-muted">No logo</span>
            </div>
            <div class="flex flex-col gap-gutter-sm">
              <input id="logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="block w-full text-sm text-on-surface-muted file:mr-gutter-md file:h-10 file:px-gutter-lg file:rounded-control file:border-0 file:bg-primary-container file:text-primary file:font-label file:text-label-md" />
              <button id="logo-upload" type="button" class="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted">
                <i data-lucide="upload" class="w-4 h-4" aria-hidden="true"></i>
                <span data-design-text-token="label-md" class="font-label text-label-md">Upload Logo</span>
              </button>
            </div>
          </div>
        </section>

        <form id="branding-form" class="flex flex-col gap-gutter-xl">
          <section aria-label="Contact Details" class="bg-surface-card border border-border rounded-card p-gutter-xl grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
            <div class="md:col-span-2">
              <h2 data-design-text-token="section-heading" class="font-section text-section-heading text-on-surface">Contact Details</h2>
            </div>
            <div class="flex flex-col gap-gutter-xs md:col-span-2">
              <label for="companyName" class="font-label text-label-md text-on-surface">Company Name</label>
              <input id="companyName" name="companyName" type="text" required class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="contactEmail" class="font-label text-label-md text-on-surface">Email</label>
              <input id="contactEmail" name="contactEmail" type="email" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="contactPhone" class="font-label text-label-md text-on-surface">Phone</label>
              <input id="contactPhone" name="contactPhone" type="text" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs md:col-span-2">
              <label for="contactAddress" class="font-label text-label-md text-on-surface">Address</label>
              <textarea id="contactAddress" name="contactAddress" rows="3" class="px-gutter-md py-gutter-sm rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20"></textarea>
            </div>
            <div class="flex flex-col gap-gutter-xs md:col-span-2">
              <label for="websiteUrl" class="font-label text-label-md text-on-surface">Website</label>
              <input id="websiteUrl" name="websiteUrl" type="url" placeholder="https://" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
          </section>

          <section aria-label="Social Media Links" class="bg-surface-card border border-border rounded-card p-gutter-xl grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
            <div class="md:col-span-2">
              <h2 data-design-text-token="section-heading" class="font-section text-section-heading text-on-surface">Social Media Links</h2>
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="facebookUrl" class="font-label text-label-md text-on-surface">Facebook</label>
              <input id="facebookUrl" name="facebookUrl" type="url" placeholder="https://" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="instagramUrl" class="font-label text-label-md text-on-surface">Instagram</label>
              <input id="instagramUrl" name="instagramUrl" type="url" placeholder="https://" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="twitterUrl" class="font-label text-label-md text-on-surface">X / Twitter</label>
              <input id="twitterUrl" name="twitterUrl" type="url" placeholder="https://" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="linkedinUrl" class="font-label text-label-md text-on-surface">LinkedIn</label>
              <input id="linkedinUrl" name="linkedinUrl" type="url" placeholder="https://" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs md:col-span-2">
              <label for="youtubeUrl" class="font-label text-label-md text-on-surface">YouTube</label>
              <input id="youtubeUrl" name="youtubeUrl" type="url" placeholder="https://" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
          </section>

          <section aria-label="Colour Setup" class="bg-surface-card border border-border rounded-card p-gutter-xl grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
            <div class="md:col-span-2">
              <h2 data-design-text-token="section-heading" class="font-section text-section-heading text-on-surface">Colour Setup</h2>
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="primaryColor" class="font-label text-label-md text-on-surface">Primary Colour</label>
              <div class="flex items-center gap-gutter-md">
                <input id="primaryColorPicker" type="color" class="h-10 w-14 rounded-control border border-border bg-surface-card" />
                <input id="primaryColor" name="primaryColor" type="text" required pattern="^#([0-9A-Fa-f]{6})$" class="h-10 flex-1 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
              </div>
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="secondaryColor" class="font-label text-label-md text-on-surface">Secondary Colour</label>
              <div class="flex items-center gap-gutter-md">
                <input id="secondaryColorPicker" type="color" class="h-10 w-14 rounded-control border border-border bg-surface-card" />
                <input id="secondaryColor" name="secondaryColor" type="text" required pattern="^#([0-9A-Fa-f]{6})$" class="h-10 flex-1 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
              </div>
            </div>
          </section>

          <section aria-label="Typography" class="bg-surface-card border border-border rounded-card p-gutter-xl grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
            <div class="md:col-span-2">
              <h2 data-design-text-token="section-heading" class="font-section text-section-heading text-on-surface">Typography</h2>
            </div>
            <div class="flex flex-col gap-gutter-xs md:col-span-2">
              <label for="fontFamily" class="font-label text-label-md text-on-surface">Font Family</label>
              <select id="fontFamily" name="fontFamily" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20">
                <option value="Inter">Inter</option>
                <option value="Poppins">Poppins</option>
                <option value="Roboto">Roboto</option>
                <option value="Open Sans">Open Sans</option>
                <option value="Lato">Lato</option>
                <option value="Montserrat">Montserrat</option>
                <option value="Nunito">Nunito</option>
                <option value="Source Sans 3">Source Sans 3</option>
              </select>
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="paragraphSize" class="font-label text-label-md text-on-surface">Paragraph Size</label>
              <input id="paragraphSize" name="paragraphSize" type="text" required placeholder="14px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="h1Size" class="font-label text-label-md text-on-surface">H1 Size</label>
              <input id="h1Size" name="h1Size" type="text" required placeholder="26px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="h2Size" class="font-label text-label-md text-on-surface">H2 Size</label>
              <input id="h2Size" name="h2Size" type="text" required placeholder="22px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="h3Size" class="font-label text-label-md text-on-surface">H3 Size</label>
              <input id="h3Size" name="h3Size" type="text" required placeholder="18px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="h4Size" class="font-label text-label-md text-on-surface">H4 Size</label>
              <input id="h4Size" name="h4Size" type="text" required placeholder="16px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="h5Size" class="font-label text-label-md text-on-surface">H5 Size</label>
              <input id="h5Size" name="h5Size" type="text" required placeholder="14px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <label for="h6Size" class="font-label text-label-md text-on-surface">H6 Size</label>
              <input id="h6Size" name="h6Size" type="text" required placeholder="12px" class="h-10 px-gutter-md rounded-control bg-surface-card border border-border text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
          </section>
        </form>
      </main>`;

const brandingScript = `
  <script id="vconvention-branding-js">
document.addEventListener('DOMContentLoaded', function () {
  var fields = [
    'companyName','contactEmail','contactPhone','contactAddress','websiteUrl',
    'facebookUrl','instagramUrl','twitterUrl','linkedinUrl','youtubeUrl',
    'primaryColor','secondaryColor','fontFamily','paragraphSize',
    'h1Size','h2Size','h3Size','h4Size','h5Size','h6Size'
  ];
  var statusEl = document.getElementById('branding-status');
  var logoPreview = document.getElementById('logo-preview');
  var logoPlaceholder = document.getElementById('logo-placeholder');

  function setStatus(message, ok) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = 'rounded-control px-gutter-md py-gutter-sm font-supporting text-supporting-sm ' +
      (ok ? 'bg-success-container text-on-success-container' : 'bg-error-container text-on-error-container');
  }

  function fillForm(branding) {
    fields.forEach(function (key) {
      var el = document.getElementById(key);
      if (!el) return;
      el.value = branding[key] || '';
    });
    var primaryPicker = document.getElementById('primaryColorPicker');
    var secondaryPicker = document.getElementById('secondaryColorPicker');
    if (primaryPicker) primaryPicker.value = branding.primaryColor || '#4F46E5';
    if (secondaryPicker) secondaryPicker.value = branding.secondaryColor || '#0F172A';
    if (branding.logoUrl) {
      logoPreview.src = branding.logoUrl;
      logoPreview.classList.remove('hidden');
      logoPlaceholder.classList.add('hidden');
    }
  }

  function syncColor(textId, pickerId) {
    var text = document.getElementById(textId);
    var picker = document.getElementById(pickerId);
    if (!text || !picker) return;
    picker.addEventListener('input', function () { text.value = picker.value; });
    text.addEventListener('input', function () {
      if (/^#([0-9A-Fa-f]{6})$/.test(text.value)) picker.value = text.value;
    });
  }
  syncColor('primaryColor', 'primaryColorPicker');
  syncColor('secondaryColor', 'secondaryColorPicker');

  fetch('/api/branding', { credentials: 'same-origin' })
    .then(function (res) { return res.json().then(function (body) { return { res: res, body: body }; }); })
    .then(function (result) {
      if (!result.res.ok || !result.body.ok) throw new Error((result.body.error && result.body.error.message) || 'Failed to load branding');
      fillForm(result.body.data.branding);
    })
    .catch(function (error) {
      setStatus(error.message || 'Failed to load branding', false);
    });

  document.getElementById('branding-save').addEventListener('click', function () {
    var payload = {};
    fields.forEach(function (key) {
      var el = document.getElementById(key);
      payload[key] = el ? el.value.trim() : '';
    });
    fetch('/api/branding', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json().then(function (body) { return { res: res, body: body }; }); })
      .then(function (result) {
        if (!result.res.ok || !result.body.ok) throw new Error((result.body.error && result.body.error.message) || 'Save failed');
        fillForm(result.body.data.branding);
        setStatus('Branding saved.', true);
        showToast('Branding saved');
      })
      .catch(function (error) {
        setStatus(error.message || 'Save failed', false);
      });
  });

  document.getElementById('logo-upload').addEventListener('click', function () {
    var input = document.getElementById('logo-file');
    if (!input.files || !input.files[0]) {
      setStatus('Choose a logo file first.', false);
      return;
    }
    var form = new FormData();
    form.append('logo', input.files[0]);
    fetch('/api/branding/logo', { method: 'POST', credentials: 'same-origin', body: form })
      .then(function (res) { return res.json().then(function (body) { return { res: res, body: body }; }); })
      .then(function (result) {
        if (!result.res.ok || !result.body.ok) throw new Error((result.body.error && result.body.error.message) || 'Upload failed');
        fillForm(result.body.data.branding);
        setStatus('Logo uploaded.', true);
        showToast('Logo uploaded');
      })
      .catch(function (error) {
        setStatus(error.message || 'Upload failed', false);
      });
  });
});
  </script>
`;

function injectNav(html, active) {
  if (html.includes('href="/dashboard/branding"')) return html;
  const link = active ? brandingLinkActive : brandingLink;
  if (html.includes(settingsMarkerOpen)) {
    return html.replace(settingsMarkerOpen, `${link}${settingsMarkerOpen}`);
  }
  if (html.includes(settingsMarker)) {
    return html.replace(settingsMarker, `${link}${settingsMarker}`);
  }
  // Fallback: insert before first settings lucide icon group by searching a shorter marker
  const short = '<i data-lucide="settings" class="w-4 h-4';
  const idx = html.lastIndexOf('<div class="nav-group"', html.indexOf(short));
  if (idx === -1) return html;
  return html.slice(0, idx) + link + html.slice(idx);
}

async function main() {
  const files = (await readdir(root)).filter((name) => name.endsWith(".html"));
  let updated = 0;
  for (const file of files) {
    const full = path.join(root, file);
    const html = await readFile(full, "utf8");
    const next = injectNav(html, false);
    if (next !== html) {
      await writeFile(full, next, "utf8");
      updated += 1;
    }
  }

  const source = await readFile(path.join(root, "hotel-settings.html"), "utf8");
  let brandingPage = source
    .replaceAll("Hotel Settings — VCONVENTION Super Admin", "Branding — VCONVENTION Super Admin")
    .replaceAll(">Hotel Settings<", ">Branding<")
    .replace(
      /href="\/dashboard\/hotel-settings" class="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary[^"]*"/,
      'href="/dashboard/hotel-settings" class="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted transition-colors duration-state-change"',
    )
    .replace(
      /(<span data-design-text-token="supporting-sm" class="font-supporting text-supporting-sm) font-medium whitespace-nowrap(">Hotel Settings<\/span>)/,
      "$1$2",
    );

  brandingPage = injectNav(brandingPage, true);
  brandingPage = brandingPage.replace(
    /href="\/dashboard\/branding" class="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted[^"]*"/,
    'href="/dashboard/branding" class="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change"',
  );
  brandingPage = brandingPage.replace(
    /(<a href="\/dashboard\/branding"[^>]*>[\s\S]*?<i data-lucide="palette" class=")w-4 h-4 text-on-surface-muted/,
    "$1w-4 h-4 text-primary",
  );

  brandingPage = brandingPage.replace(/<main[\s\S]*?<\/main>/, mainContent);
  if (!brandingPage.includes("vconvention-branding-js")) {
    brandingPage = brandingPage.replace("</body>", `${brandingScript}</body>`);
  }

  await writeFile(path.join(root, "branding.html"), brandingPage, "utf8");
  console.log(`Updated nav in ${updated} pages; wrote branding.html`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
