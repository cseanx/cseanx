import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USERNAME = "cseanx";
const CONTRIBUTIONS_URL = `https://github.com/users/${USERNAME}/contributions`;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(repoRoot, "assets", "cmd-window.svg");

// ---------------------------------------------------------------------------
// Fetch and parse public contribution data
// ---------------------------------------------------------------------------
const response = await fetch(CONTRIBUTIONS_URL, {
  headers: {
    "User-Agent": `cseanx-profile-readme/1.0 (+https://github.com/${USERNAME})`,
    Accept: "text/html",
  },
});

if (!response.ok) {
  throw new Error(`Failed to fetch ${CONTRIBUTIONS_URL}: ${response.status} ${response.statusText}`);
}

const html = await response.text();

const counts = new Map();
for (const match of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
  const countMatch = match[2].match(/^(\d+)\s+contribution/);
  counts.set(match[1], countMatch ? Number(countMatch[1]) : 0);
}

const dayMap = new Map();
for (const match of html.matchAll(/<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g)) {
  const tag = match[0];
  const id = tag.match(/\bid="([^"]+)"/)?.[1];
  const levelMatch = tag.match(/\bdata-level="(\d)"/);
  if (!id || !levelMatch) continue;
  dayMap.set(match[1], { date: match[1], count: counts.get(id) ?? 0 });
}

if (dayMap.size < 300) {
  throw new Error(`Contribution calendar parse returned only ${dayMap.size} days`);
}

const days = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
const parseDate = (date) => new Date(`${date}T00:00:00Z`);
const isoDate = (date) => date.toISOString().slice(0, 10);
const dayMs = 86_400_000;

const firstDate = parseDate(days[0].date);
const lastDate = parseDate(days[days.length - 1].date);
const gridStart = new Date(firstDate);
gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay());
const weekCount = Math.floor((lastDate - gridStart) / (7 * dayMs)) + 1;

const weeks = Array.from({ length: weekCount }, (_, index) => ({
  start: isoDate(new Date(gridStart.getTime() + index * 7 * dayMs)),
  sum: 0,
}));
for (const day of days) {
  const weekIndex = Math.floor((parseDate(day.date) - gridStart) / (7 * dayMs));
  if (weeks[weekIndex]) weeks[weekIndex].sum += day.count;
}

const total = days.reduce((sum, day) => sum + day.count, 0);
const activeDays = days.filter((day) => day.count > 0).length;
const maxWeek = Math.max(1, ...weeks.map((week) => week.sum));

let bestDay = { date: days[0].date, count: 0 };
let bestWeek = { start: weeks[0].start, sum: 0 };
let streak = { length: 0, start: "", end: "" };
let currentStreakStart = "";
let currentStreakLength = 0;

for (const day of days) {
  if (day.count > bestDay.count) bestDay = { date: day.date, count: day.count };
  if (day.count > 0) {
    if (currentStreakLength === 0) currentStreakStart = day.date;
    currentStreakLength++;
    if (currentStreakLength > streak.length) {
      streak = { length: currentStreakLength, start: currentStreakStart, end: day.date };
    }
  } else {
    currentStreakLength = 0;
  }
}
for (const week of weeks) {
  if (week.sum > bestWeek.sum) bestWeek = { start: week.start, sum: week.sum };
}

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const W = 900;
const FONT_FAMILY = "Consolas, 'Cascadia Mono', 'Courier New', monospace";
const FS = 16.5;
const CW = 9.08;
const PAD_L = 17;
const LH = 23;

// ---------------------------------------------------------------------------
// Animated hero CSS (original typing + SEAN reveal animation)
// ---------------------------------------------------------------------------
const T = 10.5;
const pct = (t) => (Math.round((t / T) * 1e6) / 1e4).toFixed(4) + "%";
const typeStart = 0.5;
const typeStep = 0.08;
const command = "type profile.txt";
const typeEnd = typeStart + command.length * typeStep;
const enterTime = 1.84;
const outStart = 1.95;
const artStart = [0, 1, 2, 3, 4].map((i) => outStart + i * 0.08);
const cap1 = 2.43;
const cap2 = 2.56;
const finalPromptT = 2.72;
const hideT = 9.55;

let animSeq = 0;
const animationCss = [];
const keyframes = [];

function addAppear(tin, tout) {
  const name = "a" + (++animSeq);
  keyframes.push(
    `@keyframes ${name} { 0% { opacity: 0; } ${pct(tin)} { opacity: 1; } ${pct(tout)} { opacity: 0; } 100% { opacity: 0; } }`
  );
  animationCss.push(`.${name} { animation: ${name} ${T}s step-end infinite; }`);
  return name;
}

keyframes.push(`@keyframes stay { 0% { opacity: 1; } ${pct(hideT)} { opacity: 0; } 100% { opacity: 0; } }`);
animationCss.push(`.stay { animation: stay ${T}s step-end infinite; }`);

{
  const vals = [`0% { transform: translateX(0px); opacity: 1; }`];
  for (let i = 0; i < command.length; i++) {
    vals.push(
      `${pct(typeStart + i * typeStep)} { transform: translateX(${((i + 1) * CW).toFixed(2)}px); opacity: 1; }`
    );
  }
  vals.push(`${pct(enterTime)} { transform: translateX(${(command.length * CW).toFixed(2)}px); opacity: 0; }`);
  vals.push(`100% { transform: translateX(${(command.length * CW).toFixed(2)}px); opacity: 0; }`);
  keyframes.push(`@keyframes caretMove { ${vals.join(" ")} }`);
  animationCss.push(`.typeCaret { animation: caretMove ${T}s step-end infinite; }`);
}

{
  const vals = [`0% { opacity: 0; }`];
  let t = finalPromptT;
  let on = true;
  vals.push(`${pct(t)} { opacity: 1; }`);
  t += 0.5;
  while (t < hideT - 0.05) {
    on = !on;
    vals.push(`${pct(t)} { opacity: ${on ? 1 : 0}; }`);
    t += 0.5;
  }
  vals.push(`${pct(hideT)} { opacity: 0; }`);
  vals.push(`100% { opacity: 0; }`);
  keyframes.push(`@keyframes finalCaret { ${vals.join(" ")} }`);
  animationCss.push(`.blink { animation: finalCaret ${T}s step-end infinite; }`);
}

// SEAN block art (5 rows x 32 columns) with original timing
const artRows = [
  "███████ ███████  █████  ███   ██",
  "██      ██      ██   ██ ████  ██",
  "███████ █████   ███████ ██ ██ ██",
  "     ██ ██      ██   ██ ██  ████",
  "███████ ███████ ██   ██ ██   ███",
];
const ART_CW = 9;
const ART_CH = 21;
const ART_X = PAD_L;
const ART_Y = 145;

function artRowSvg(row, rowIndex) {
  let x = 0;
  let out = "";
  while (x < row.length) {
    if (row[x] === "█") {
      const start = x;
      while (x < row.length && row[x] === "█") x++;
      out += `<rect x="${ART_X + start * ART_CW}" y="${ART_Y + rowIndex * ART_CH}" width="${(x - start) * ART_CW}" height="${ART_CH}" fill="#f2f2f2"/>`;
    } else {
      x++;
    }
  }
  return out;
}
const artSvg = artRows
  .map((row, index) => {
    const cls = addAppear(artStart[index], hideT);
    return `<g class="${cls}">${artRowSvg(row, index)}</g>`;
  })
  .join("\n  ");

const cmdX0 = PAD_L + 15 * CW;
let cmdCharsSvg = "";
for (let i = 0; i < command.length; i++) {
  const ch = command[i];
  if (ch === " ") continue;
  const cls = addAppear(typeStart + i * typeStep, hideT);
  cmdCharsSvg += `<text class="${cls}" x="${(cmdX0 + i * CW).toFixed(2)}" y="134" fill="#cccccc">${ch}</text>`;
}

const cap1Cls = addAppear(cap1, hideT);
const cap2Cls = addAppear(cap2, hideT);
const finalPromptCls = addAppear(finalPromptT, hideT);

// ---------------------------------------------------------------------------
// Static transcript layout (single window, below the animated intro)
// ---------------------------------------------------------------------------
const staticParts = [];
let cursorTop = 49 + 14 * LH; // leave one blank row after the animated intro

function addLine(text, fill = "#cccccc") {
  const baseline = cursorTop + 16;
  if (text) {
    staticParts.push(
      `<text x="${PAD_L}" y="${baseline}" fill="${fill}" xml:space="preserve">${esc(text)}</text>`
    );
  }
  cursorTop += LH;
}

function addTreeLine(prefix, text) {
  const baseline = cursorTop + 16;
  staticParts.push(
    `<text x="${PAD_L}" y="${baseline}" xml:space="preserve"><tspan fill="#6f6f6f">${esc(prefix)}</tspan><tspan fill="#cccccc">${esc(text)}</tspan></text>`
  );
  cursorTop += LH;
}

function addPipeline(label, steps) {
  const labelBaseline = cursorTop + 16;
  staticParts.push(
    `<text x="60" y="${labelBaseline}" fill="#cccccc" font-size="13" letter-spacing="1.2">${esc(label)}</text>`
  );
  cursorTop += LH;
  const boxTop = cursorTop + 2;
  const boxW = 216;
  const boxH = 44;
  const gap = 52;
  const startX = 60;
  const cy = boxTop + boxH / 2;
  let out = "";
  steps.forEach((step, index) => {
    const x = startX + index * (boxW + gap);
    out += `<rect x="${x}" y="${boxTop}" width="${boxW}" height="${boxH}" rx="4" fill="#0c0c0c" stroke="#3a3a3a" stroke-width="1.2"/>`;
    out += `<text x="${x + 12}" y="${boxTop + 18}" fill="#f2f2f2" font-size="12.5" letter-spacing="0.5">${esc(step.title)}</text>`;
    out += `<text x="${x + 12}" y="${boxTop + 34}" fill="#8a8a8a" font-size="10.5" letter-spacing="0.3">${esc(step.sub)}</text>`;
    if (index < steps.length - 1) {
      const lineStart = x + boxW + 6;
      const nextX = x + boxW + gap;
      const arrowTip = nextX - 5;
      const arrowBase = nextX - 12;
      out += `<line x1="${lineStart}" y1="${cy}" x2="${arrowBase}" y2="${cy}" stroke="#6f6f6f" stroke-width="1.3"/>`;
      out += `<path d="M${arrowBase} ${cy - 4} L${arrowTip} ${cy} L${arrowBase} ${cy + 4} Z" fill="#8a8a8a"/>`;
    }
  });
  staticParts.push(`<g>${out}</g>`);
  cursorTop = boxTop + boxH + 14;
}

// Tree: projects
addLine("C:\\Users\\sean> tree projects");
addLine("");
addLine("C:\\Users\\sean\\projects");
addTreeLine("├── ", "INIT.AI");
addTreeLine("│   └── ", "urban heat intelligence");
addTreeLine("└── ", "tulay");
addTreeLine("    └── ", "cross-border QR settlement");
addLine("");

// Boxed pipelines
addLine("C:\\Users\\sean> type pipelines.txt");
addLine("");
addPipeline("INIT.AI", [
  { title: "SATELLITE DATA", sub: "MODIS / SENTINEL-2" },
  { title: "HEAT INTELLIGENCE", sub: "HOTSPOTS / EXPOSURE" },
  { title: "STELLAR ATTEST", sub: "SOROBAN / TESTNET" },
]);
addPipeline("TULAY", [
  { title: "USDC LOCK", sub: "PASSKEY ACCOUNT" },
  { title: "MILESTONE ESCROW", sub: "TRUSTLESS WORK" },
  { title: "QR PAYOUT", sub: "QR PH / GAIAN" },
]);
addLine("");

// Tree: stack
addLine("C:\\Users\\sean> tree stack");
addLine("");
addLine("stack");
addTreeLine("├── ", "languages");
addTreeLine("│   └── ", "TypeScript / Python / Rust");
addTreeLine("├── ", "web");
addTreeLine("│   └── ", "React / Next.js / Vite / Tailwind CSS / FastAPI");
addTreeLine("├── ", "data");
addTreeLine("│   └── ", "PostgreSQL/PostGIS / Neon / SQLite / SQLAlchemy / Drizzle ORM");
addTreeLine("│       ", "NASA MODIS / Sentinel-2 / ESA WorldCover / WorldPop");
addTreeLine("└── ", "stellar");
addTreeLine("    └── ", "Soroban / USDC / Smart Account Kit / Trustless Work");
addTreeLine("        ", "Reflector / Fystack / Gaian");
addLine("");

// Activity signal chart
addLine("C:\\Users\\sean> type activity.log");

// ---------------------------------------------------------------------------
// Activity signal chart (inside the same command window)
// ---------------------------------------------------------------------------
const CHART_W = 866;
const CHART_H = 292;

function buildChart() {
  const X0 = 62;
  const X1 = CHART_W - 24;
  const Y_TOP = 68;
  const Y_BOT = 198;

  const xForDate = (date) => {
    const fraction = (parseDate(date) - firstDate) / (lastDate - firstDate);
    return X0 + fraction * (X1 - X0);
  };
  const yForValue = (value) => Y_BOT - (value / maxWeek) * (Y_BOT - Y_TOP);

  let dailyPath = "";
  days.forEach((day, index) => {
    if (day.count === 0) return;
    const xStart = Math.max(X0, xForDate(day.date));
    const xEnd = Math.min(X1, index + 1 < days.length ? xForDate(days[index + 1].date) : X1);
    const y = yForValue(day.count);
    dailyPath += `M${xStart.toFixed(1)},${y.toFixed(1)} H${xEnd.toFixed(1)} V${Y_BOT} H${xStart.toFixed(1)} Z `;
  });

  let weeklyPath = "";
  weeks.forEach((week, index) => {
    const xStart = Math.max(X0, xForDate(week.start));
    const xEnd = Math.min(X1, index + 1 < weeks.length ? xForDate(weeks[index + 1].start) : X1);
    const y = yForValue(week.sum);
    weeklyPath +=
      (index === 0 ? `M${xStart.toFixed(1)},${y.toFixed(1)}` : `L${xStart.toFixed(1)},${y.toFixed(1)}`) +
      ` H${xEnd.toFixed(1)} `;
  });
  weeklyPath = weeklyPath.trim();

  const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const monthStarts = [];
  let previousMonth = -1;
  for (const day of days) {
    const month = parseDate(day.date).getUTCMonth();
    if (month === previousMonth) continue;
    previousMonth = month;
    monthStarts.push({ x: xForDate(day.date), month });
  }
  const monthTicks = monthStarts
    .map(({ x }) => `<line x1="${x.toFixed(1)}" y1="${Y_TOP}" x2="${x.toFixed(1)}" y2="${Y_BOT}" stroke="#161616"/>`)
    .join("\n      ");
  const monthLabels = monthStarts
    .filter((entry, index) => {
      const next = monthStarts[index + 1];
      return !next || next.x - entry.x >= 46;
    })
    .map(
      ({ x, month }) =>
        `<line x1="${x.toFixed(1)}" y1="${Y_BOT}" x2="${x.toFixed(1)}" y2="${(Y_BOT + 4).toFixed(1)}" stroke="#3a3a3a"/>\n      <text x="${x.toFixed(1)}" y="${Y_BOT + 19}" text-anchor="middle" fill="#8a8a8a" font-size="10" letter-spacing="0.5">${monthNames[month]}</text>`
    )
    .join("\n      ");

  const gridLines = [Y_TOP, (Y_TOP + Y_BOT) / 2, Y_BOT]
    .map((y, index) => {
      const dash = index === 1 ? ' stroke-dasharray="2 4"' : "";
      const stroke = index === 2 ? "#2c2c2c" : "#181818";
      return `<line x1="${X0}" y1="${y.toFixed(1)}" x2="${X1}" y2="${y.toFixed(1)}" stroke="${stroke}" stroke-width="1"${dash}/>`;
    })
    .join("\n      ");

  const yLabels = [
    [maxWeek, Y_TOP],
    [Math.round(maxWeek / 2), (Y_TOP + Y_BOT) / 2],
    [0, Y_BOT],
  ]
    .map(
      ([value, y]) =>
        `<text x="${X0 - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#6f6f6f" font-size="10.5">${value}</text>`
    )
    .join("\n      ");

  const peakX = xForDate(bestWeek.start);
  const peakY = yForValue(bestWeek.sum);
  const streakValue =
    streak.length > 0 ? `${streak.length} DAYS / ${streak.start.slice(5)}..${streak.end.slice(5)}` : "0 DAYS";
  const bestDayValue = bestDay.count > 0 ? `${bestDay.date} / ${bestDay.count}` : "NO CONTRIBUTIONS";
  const bestWeekValue = bestWeek.sum > 0 ? `${bestWeek.start} / ${bestWeek.sum}` : "NO CONTRIBUTIONS";

  return `<rect x="0.5" y="0.5" width="${CHART_W - 1}" height="${CHART_H - 1}" rx="8" fill="#0c0c0c" stroke="#2b2b2b"/>
    <text x="24" y="32" fill="#8a8a8a" font-size="12" letter-spacing="1.5">ACTIVITY.SIGNAL / LAST 12 MONTHS</text>
    <text x="${CHART_W - 24}" y="32" text-anchor="end" fill="#cccccc" font-size="12">${total} CONTRIBUTIONS / ${activeDays} ACTIVE DAYS</text>
    <line x1="24" y1="46" x2="${CHART_W - 24}" y2="46" stroke="#1f1f1f"/>
    ${monthTicks}
    ${gridLines}
    ${yLabels}
    <g fill="#8a8a8a" fill-opacity="0.25"><path d="${dailyPath.trim()}"/></g>
    <path d="${weeklyPath} V${Y_BOT} H${X0} Z" fill="url(#hatch)"/>
    <path d="${weeklyPath}" fill="none" stroke="#e8e8e8" stroke-width="1.9" stroke-linejoin="miter"/>
    <circle cx="${peakX.toFixed(1)}" cy="${peakY.toFixed(1)}" r="3" fill="#0c0c0c" stroke="#f2f2f2" stroke-width="1.8"/>
    ${monthLabels}
    <line x1="24" y1="236" x2="${CHART_W - 24}" y2="236" stroke="#1f1f1f"/>
    <text x="24" y="260" fill="#8a8a8a" font-size="10.5" letter-spacing="1">PEAK DAY</text>
    <text x="24" y="278" fill="#cccccc" font-size="11.5">${esc(bestDayValue)}</text>
    <text x="260" y="260" fill="#8a8a8a" font-size="10.5" letter-spacing="1">PEAK WEEK</text>
    <text x="260" y="278" fill="#cccccc" font-size="11.5">${esc(bestWeekValue)}</text>
    <text x="520" y="260" fill="#8a8a8a" font-size="10.5" letter-spacing="1">LONGEST STREAK</text>
    <text x="520" y="278" fill="#cccccc" font-size="11.5">${esc(streakValue)}</text>`;
}

const chartTop = cursorTop + 4;
cursorTop = chartTop + CHART_H + 10;
const chartSvg = `<g transform="translate(${PAD_L}, ${chartTop})">${buildChart()}</g>`;
staticParts.push(chartSvg);

// Final prompt with static block cursor
const finalBaseline = cursorTop + 16;
staticParts.push(
  `<text x="${PAD_L}" y="${finalBaseline}" fill="#cccccc" textLength="${(14 * CW).toFixed(2)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve">${esc("C:\\Users\\sean>")}</text>`
);
staticParts.push(
  `<rect x="${(PAD_L + 15 * CW).toFixed(2)}" y="${finalBaseline - 14}" width="8.8" height="17" fill="#cccccc"/>`
);
cursorTop += LH;
const H = Math.ceil(cursorTop + 14);

// ---------------------------------------------------------------------------
// Window chrome
// ---------------------------------------------------------------------------
const titleBar = `<rect x="0" y="0" width="${W}" height="38" fill="#2b2b2b"/>
  <path d="M12 5 H186 Q194 5 194 13 V38 H4 V13 Q4 5 12 5 Z" fill="#191919"/>
  <g transform="translate(15,14.5) scale(0.875)">
    <rect x="1.5" y="2.5" width="13" height="11" rx="1.2" fill="none" stroke="#d9d9d9" stroke-width="1.1"/>
    <path d="M4.6 6.2l2.4 2-2.4 2" fill="none" stroke="#d9d9d9" stroke-width="1.1"/>
    <path d="M8.4 10.2h3" fill="none" stroke="#d9d9d9" stroke-width="1.1"/>
  </g>
  <text class="ui" x="36" y="25.3" fill="#f2f2f2">Command Prompt</text>
  <g transform="translate(174,16.5)"><path d="M1 1l8 8M9 1L1 9" fill="none" stroke="#e0e0e0" stroke-width="1.2"/></g>
  <g transform="translate(205,15.5)"><path d="M6 1v10M1 6h10" fill="none" stroke="#c9c9c9" stroke-width="1.2"/></g>
  <g transform="translate(228,15.5)"><path d="M2 4.5L6 8.5l4-4" fill="none" stroke="#c9c9c9" stroke-width="1.2"/></g>
  <g transform="translate(784.5,13.5) scale(0.9167)"><path d="M1 6h10" fill="none" stroke="#d6d6d6" stroke-width="1.1"/></g>
  <g transform="translate(828.5,13.5) scale(0.9167)"><rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="#d6d6d6" stroke-width="1.1"/></g>
  <g transform="translate(872.5,13.5) scale(0.9167)"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" fill="none" stroke="#d6d6d6" stroke-width="1.1"/></g>`;

const css = `
text { font-family: ${FONT_FAMILY}; font-size: ${FS}px; }
.ui { font-family: "Segoe UI", system-ui, sans-serif; font-size: 12px; }
.anim { }
${animationCss.join("\n")}
${keyframes.join("\n")}
@media (prefers-reduced-motion: reduce) {
  * { animation: none !important; }
  .typeCaret { opacity: 0 !important; }
  .anim { opacity: 1 !important; }
}
`;

const promptText = "C:\\Users\\sean>";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="windowTitle">
<title id="windowTitle">Command Prompt window: SEAN, third-year Computer Science, Philippines, RA!N SYSTEMS, Stellar Instawards grantee; projects, stack, and activity signal trace</title>
<defs>
  <clipPath id="winClip"><rect width="${W}" height="${H}" rx="8"/></clipPath>
  <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="6" stroke="#8a8a8a" stroke-opacity="0.16" stroke-width="2"/>
  </pattern>
  <style>${css}</style>
</defs>
<g clip-path="url(#winClip)">
  ${titleBar}
  <rect x="0" y="38" width="${W}" height="${H - 38}" fill="#0c0c0c"/>

  <!-- animated intro -->
  <text class="stay anim" x="${PAD_L}" y="65" fill="#cccccc">Microsoft Windows [Version 10.0.26200.10251]</text>
  <text class="stay anim" x="${PAD_L}" y="88" fill="#cccccc">(c) Microsoft Corporation. All rights reserved.</text>
  <text class="stay anim" x="${PAD_L}" y="134" fill="#cccccc" textLength="${(14 * CW).toFixed(2)}" lengthAdjust="spacingAndGlyphs">${esc(promptText)}</text>
  ${cmdCharsSvg}
  <rect class="typeCaret" x="${cmdX0.toFixed(2)}" y="120" width="8.8" height="17" fill="#cccccc"/>
  ${artSvg}
  <text class="${cap1Cls} anim" x="${PAD_L}" y="272" fill="#cccccc">Third-year Computer Science / Philippines</text>
  <text class="${cap2Cls} anim" x="${PAD_L}" y="295" fill="#cccccc">RA!N SYSTEMS (branch of RA!N STUDIO) / Stellar Instawards grantee</text>
  <text class="${finalPromptCls} anim" x="${PAD_L}" y="341" fill="#cccccc" textLength="${(14 * CW).toFixed(2)}" lengthAdjust="spacingAndGlyphs">${esc(promptText)}</text>
  <rect class="blink anim" x="${cmdX0.toFixed(2)}" y="327" width="8.8" height="17" fill="#cccccc"/>

  <!-- static transcript -->
  ${staticParts.join("\n  ")}
</g>
</svg>
`;

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, svg, "utf8");
console.log(
  `Wrote ${outputPath}: height ${H}px, ${total} contributions, ${activeDays} active days, peak week ${bestWeek.start} (${bestWeek.sum}), longest streak ${streak.length} days`
);
