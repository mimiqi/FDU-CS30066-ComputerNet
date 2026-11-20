/** Export the current answer Markdown with local Markdown, MathML, and Chromium. */
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageRoot = process.env.CODEX_NODE_MODULES;
if (!packageRoot) throw new Error("Set CODEX_NODE_MODULES to the bundled Node packages.");
const { marked } = await import(pathToFileURL(path.join(packageRoot, "marked/lib/marked.esm.js")).href);
const require = createRequire(path.join(packageRoot, "playwright/package.json"));
const { chromium } = require(path.join(packageRoot, "playwright"));
const source = path.join(root, "Homework_4_解答.md");
const output = path.join(root, "Homework_4_解答.pdf");
const scratch = path.join(root, "tmp/pdfs");
await fs.mkdir(scratch, { recursive: true });
const htmlPath = path.join(scratch, "answers.html");
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// The source uses a small TeX vocabulary. Fail on unknown commands, never print raw TeX.
function mathML(tex, display = false) {
  let i = 0;
  const symbols = {
    in: "∈", le: "≤", ge: "≥", pm: "±", times: "×", mu: "μ",
  };
  function group() {
    while (tex[i] === " ") i++;
    if (tex[i] !== "{") return atom();
    i++;
    const contents = sequence("}");
    if (tex[i++] !== "}") throw new Error("Unclosed math group: " + tex);
    return "<mrow>" + contents + "</mrow>";
  }
  function rawGroup() {
    while (tex[i] === " ") i++;
    if (tex[i++] !== "{") throw new Error("Expected text group: " + tex);
    const start = i;
    while (i < tex.length && tex[i] !== "}") i++;
    if (i >= tex.length) throw new Error("Unclosed text group: " + tex);
    return tex.slice(start, i++);
  }
  function atom() {
    const c = tex[i++];
    if (!c) throw new Error("Unexpected end of math: " + tex);
    if (c === "{") { i--; return group(); }
    if (c === "\\") {
      const match = /^[A-Za-z]+/.exec(tex.slice(i));
      const command = match ? match[0] : tex[i];
      i += command.length;
      if (command === "mathrm") return '<mi mathvariant="normal">' + escape(rawGroup()) + "</mi>";
      if (command === "frac") return "<mfrac>" + group() + group() + "</mfrac>";
      if (command === "boxed") return group();
      if (command === "left" || command === "right") return atom();
      if (command === "min") return '<mi mathvariant="normal">min</mi>';
      if (command === "pmod") return '<mspace width="0.35em"/><mo>(</mo><mi mathvariant="normal">mod</mi><mspace width="0.25em"/>' + group() + "<mo>)</mo>";
      if (command === "," || command === " ") return '<mspace width="0.17em"/>';
      if (command === "{" || command === "}") return "<mo>" + command + "</mo>";
      if (symbols[command]) return "<mo>" + symbols[command] + "</mo>";
      throw new Error("Unsupported math command: " + command);
    }
    if (/[0-9.]/.test(c)) {
      const more = /^[0-9.]*/.exec(tex.slice(i))[0];
      i += more.length;
      return "<mn>" + c + more + "</mn>";
    }
    if (/[A-Za-z]/.test(c)) return "<mi>" + c + "</mi>";
    return "<mo>" + escape(c) + "</mo>";
  }
  function sequence(end) {
    let result = "";
    while (i < tex.length && tex[i] !== end) {
      if (/\s/.test(tex[i])) { i++; continue; }
      let base = atom(), sub = null, sup = null;
      while (tex[i] === "_" || tex[i] === "^") {
        const script = tex[i++];
        if (script === "_") sub = group();
        else sup = group();
      }
      base = sub && sup ? "<msubsup>" + base + sub + sup + "</msubsup>"
        : sub ? "<msub>" + base + sub + "</msub>"
        : sup ? "<msup>" + base + sup + "</msup>" : base;
      result += base;
    }
    return result;
  }
  return '<math xmlns="http://www.w3.org/1998/Math/MathML" display="' + (display ? "block" : "inline") + '"><mrow>' + sequence() + "</mrow></math>";
}

const markdown = await fs.readFile(source, "utf8");
const equations = [];
function placeholder(tex, display) {
  const key = "MATHPLACEHOLDER" + equations.length + "END";
  equations.push({ key, tex, display, html: mathML(tex, display) });
  return key;
}
let body = marked.parse(markdown
  .replace(/\$\$\s*\n([\s\S]*?)\n\s*\$\$/g, (_, tex) => placeholder(tex.trim(), true))
  .replace(/\$([^$\n]+)\$/g, (_, tex) => placeholder(tex, false)));
for (const e of equations) {
  body = body.replaceAll(e.display ? "<p>" + e.key + "</p>" : e.key,
    e.display ? '<div class="equation' + (e.tex.includes("\\boxed") ? " boxed" : "") + '">' + e.html + "</div>" : e.html);
}
const html = String.raw`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>计算机网络作业四</title>
<style>
@page { size:A4; margin:17mm 16mm 17mm; }
* { box-sizing: border-box; }
body { margin:0; color:#20252c; font:10.2pt/1.65 "Microsoft YaHei",sans-serif; }
h1 { font-size:20pt; line-height:1.4; margin:0 0 8pt; }
h1+p { color:#5b6570; margin-bottom:18pt; }
h2 { font-size:14pt; line-height:1.4; margin:17pt 0 7pt; color:#264c70; }
h3 { font-size:11pt; line-height:1.5; margin:11pt 0 6pt; }
h1,h2,h3 { break-after:avoid; }
p { margin:0 0 7pt; orphans:3; widows:3; }
ul,ol { padding-left:1.8em; margin:4pt 0 9pt; }
li { margin:0 0 4pt; }
li p { margin-bottom:3pt; }
strong { font-weight:700; }
code { font:9.1pt/1.4 Consolas,monospace; color:#26394b; }
p code,li code,td code { padding:0 1pt; }
pre { padding:10pt 11pt; margin:8pt 0 10pt; border:0.5pt solid #dbe1e8;
 background:#f5f7fa; border-radius:3pt; line-height:1.45; break-inside:avoid; }
pre code { font:8.35pt/1.45 Consolas,monospace; white-space:pre; color:#20252c; }
table { width:100%; border-collapse:collapse; margin:8pt 0 11pt; font-size:9.3pt; line-height:1.6; }
table { break-inside:avoid; }
thead { display:table-header-group; }
tr { break-inside:avoid; }
th,td { border:0.5pt solid #d4dce5; padding:5pt 6pt; vertical-align:top; text-align:left; }
th { color:#243d56; background:#eaf0f6; font-weight:700; }
tr:nth-child(even) td { background:#f8fafc; }
math { font-family:"Cambria Math",serif; font-size:1.03em; }
.equation { text-align:center; padding:5pt 3pt; margin:7pt 0 11pt; break-inside:avoid; font-size:11.5pt; }
.equation math { display:inline math; }
.boxed math { border:0.7pt solid #667b91; padding:5pt 10pt; }
a { color:#264c70; }
section[data-question="P4-5"],section[data-question="P4-7"],
section[data-question="P4-9"],section[data-question="P4-11"],
section[data-question="P4-12"],section[data-question="P4-13"] { break-before:page; }
</style></head><body>` + body + "</body></html>";
await fs.writeFile(htmlPath, html, "utf8");
const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-background-networking"],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.goto(pathToFileURL(htmlPath).href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    for (const heading of [...document.querySelectorAll("h2")]) {
      const section = document.createElement("section");
      section.dataset.question = heading.textContent;
      heading.before(section);
      let item = heading;
      do {
        const next = item.nextElementSibling;
        section.append(item);
        item = next;
      } while (item && item.tagName !== "H2");
    }
    for (const heading of document.querySelectorAll("h3")) {
      if (heading.nextElementSibling?.tagName === "P" && heading.nextElementSibling.nextElementSibling?.tagName === "TABLE") {
        heading.nextElementSibling.style.breakAfter = "avoid";
      }
    }
  });
  const diagnostics = await page.evaluate(() => ({
    headings: [...document.querySelectorAll("h2")].map(e => e.textContent),
    equations: document.querySelectorAll("math").length,
    overflow: [...document.querySelectorAll("pre,table,math")].filter(e => e.scrollWidth > e.clientWidth + 2).map(e => e.outerHTML.slice(0, 150)),
  }));
  if (diagnostics.headings.length !== 13 || diagnostics.overflow.length) throw new Error(JSON.stringify(diagnostics));
  await page.pdf({
    path: output, format: "A4", printBackground: true, preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<div style="font:8px sans-serif;color:#687587;margin:0 60px;width:100%;border-bottom:1px solid #d9dfe5;padding-bottom:6px">计算机网络作业四</div>',
    footerTemplate: '<div style="font:9px sans-serif;color:#687587;width:100%;text-align:right;margin-right:60px"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  });
  console.log(JSON.stringify({ output, ...diagnostics }, null, 2));
} finally {
  await browser.close();
}
