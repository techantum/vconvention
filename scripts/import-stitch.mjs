import fs from "node:fs";
import path from "node:path";

const toolsDir =
  "C:/Users/Sudheer Uppuluri/.cursor/projects/C-Users-SUDHEE-1-AppData-Local-Temp-5512b886-b31a-4922-885b-3cde1f98d997/agent-tools";
const outDir = path.resolve("src/stitch-pages");

function readText(file) {
  const buffer = fs.readFileSync(file);
  const text = buffer[1] === 0 ? buffer.toString("utf16le") : buffer.toString("utf8");
  return text.replace(/^\uFEFF/, "");
}

function decode(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
}

function slugify(value) {
  return decode(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function collectHtml() {
  const pages = [];
  for (const name of fs.readdirSync(toolsDir)) {
    const file = path.join(toolsDir, name);
    if (!fs.statSync(file).isFile()) continue;
    if (!name.endsWith(".html") && !name.endsWith(".txt")) continue;
    const text = readText(file);
    if (text.includes("<html") && !text.trimStart().startsWith("{")) {
      pages.push(text);
      continue;
    }
    if (!text.trimStart().startsWith("{")) continue;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.html === "string" && parsed.html.includes("<html")) pages.push(parsed.html);
    } catch {
      // Not a Stitch download.
    }
  }
  return pages;
}

function slugFromHref(href) {
  const clean = href.split("#")[0].split("?")[0];
  if (!clean.toLowerCase().endsWith(".html")) return null;
  const parts = clean.split("/").filter((part) => part && part !== "." && part !== "..");
  if (parts.length < 2) return null;
  return parts[parts.length - 2];
}

function heading(html) {
  const raw = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "";
  return decode(raw.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
}

function titleOf(html) {
  return decode(html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "");
}

function isEditor(title) {
  return /add\s*\/\s*edit|generate\s*\/\s*edit|schedule\s*\/\s*edit|record\s*\/\s*edit/i.test(title);
}

function activeHref(html) {
  return html.match(/<a href="([^"]+\.html)" class="[^"]*bg-primary-container/i)?.[1] ?? "";
}

const pages = collectHtml();
const byTitle = new Map();
for (const html of pages) {
  const title = titleOf(html);
  const current = byTitle.get(title);
  if (!current || html.length > current.length) byTitle.set(title, html);
}

const fileToSlug = new Map();
for (const html of byTitle.values()) {
  for (const match of html.matchAll(/href="([^"]+\.html)"/gi)) {
    const href = match[1];
    const slug = slugFromHref(href);
    const file = href.split("/").pop()?.split("?")[0]?.toLowerCase();
    if (slug && file) fileToSlug.set(file, slug);
  }
}

function listSlug(html) {
  const href = activeHref(html);
  if (!href) return null;
  return slugFromHref(href) || fileToSlug.get(href.split("/").pop()?.toLowerCase() ?? "") || null;
}

const documents = [];
for (const html of byTitle.values()) {
  const title = titleOf(html);
  const h1 = heading(html);
  if (isEditor(title)) {
    documents.push({ html, title, slug: slugify(h1), parent: listSlug(html) });
  } else {
    const slug = listSlug(html);
    if (!slug) {
      console.error("NO SLUG", title);
      continue;
    }
    documents.push({ html, title, slug, parent: null });
  }
}

const editorByParent = {};
for (const doc of documents) {
  if (doc.parent) editorByParent[doc.parent] = `/dashboard/${doc.slug}`;
}

function routeForSlug(slug) {
  return slug === "super-admin-dashboard" ? "/dashboard" : `/dashboard/${slug}`;
}

function rewriteHrefs(html) {
  return html.replace(/href="([^"]+)"/g, (full, href) => {
    if (!href.toLowerCase().includes(".html")) return full;
    const slug =
      slugFromHref(href) ||
      fileToSlug.get(href.split("/").pop()?.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "");
    if (!slug) return full;
    return `href="${routeForSlug(slug)}"`;
  });
}

const bridge = `<script data-vconvention-nav>
document.addEventListener("click", function (event) {
  var el = event.target.closest("a, button");
  if (!el) return;
  var label = (el.textContent || "").replace(/\\s+/g, " ").trim();
  if (label === "Logout" || label === "Log out") {
    event.preventDefault();
    event.stopPropagation();
    fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).finally(function () {
      window.location.href = "/login";
    });
    return;
  }
  if (!el.closest("main")) return;
  if (!/^(Add|New|Edit|Invite|Generate|Record|Schedule|Create)\\b/.test(label)) return;
  var slug = window.location.pathname.replace(/\\/$/, "").split("/").pop() || "super-admin-dashboard";
  if (slug === "dashboard") slug = "super-admin-dashboard";
  var editors = ${JSON.stringify(editorByParent)};
  var dest = editors[slug];
  if (!dest) return;
  event.preventDefault();
  event.stopPropagation();
  window.location.href = dest;
}, true);
</script>`;

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const seen = new Set();
const written = [];
for (const doc of documents) {
  if (seen.has(doc.slug)) {
    console.error("COLLISION", doc.slug, doc.title);
    continue;
  }
  seen.add(doc.slug);
  const html = rewriteHrefs(doc.html).replace("</body>", `${bridge}</body>`);
  fs.writeFileSync(path.join(outDir, `${doc.slug}.html`), html);
  written.push(`${doc.slug} | ${doc.title}`);
}

written.sort();
console.log(written.join("\n"));
console.log("count", written.length);
