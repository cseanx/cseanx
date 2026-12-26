import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USERNAME = "cseanx";
const CONTRIBUTIONS_URL = `https://github.com/users/${USERNAME}/contributions`;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(repoRoot, "assets", "cmd-transcript.svg");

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

const titleBar = (width) => `<rect x="0" y="0" width="${width}" height="38" fill="#2b2b2b"/>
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
  <g transform="translate(${width - 115.5},13.5) scale(0.9167)"><path d="M1 6h10" fill="none" stroke="#d6d6d6" stroke-width="1.1"/></g>
  <g transform="translate(${width - 71.5},13.5) scale(0.9167)"><rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="#d6d6d6" stroke-width="1.1"/></g>
  <g transform="translate(${width - 27.5},13.5) scale(0.9167)"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" fill="none" stroke="#d6d6d6" stroke-width="1.1"/></g>`;

// --- Activity signal chart (drawn inside the transcript window) ---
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

  return `<g transform="translate(17, __CHART_Y__)">
    <defs>
      <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="#8a8a8a" stroke-opacity="0.16" stroke-width="2"/>
      </pattern>
    </defs>
    <rect x="0.5" y="0.5" width="${CHART_W - 1}" height="${CHART_H - 1}" rx="8" fill="#0c0c0c" stroke="#2b2b2b"/>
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
    <text x="520" y="278" fill="#cccccc" font-size="11.5">${esc(streakValue)}</text>
  </g>`;
}

// --- Compose transcript ---
const W = 900;
const PAD_L = 17;
const LH = 23;
const TOP = 38 + 11;
const CW = 9.08;
let y = TOP;
const body = [];
const addLine = (text) => {
  const baseline = y + 16;
  if (text) {
    body.push(`<text x="${PAD_L}" y="${baseline}" fill="#cccccc" xml:space="preserve">${esc(text)}</text>`);
  }
  y += LH;
};

addLine("C:\\Users\\sean> type about.txt");
addLine("I build systems that turn data into decisions - applied AI, geospatial");
addLine("intelligence, and settlement infrastructure on Stellar.");
addLine("");
addLine("C:\\Users\\sean> cd projects\\INIT.AI");
addLine("C:\\Users\\sean\\projects\\INIT.AI> type README.md");
addLine("Urban heat intelligence for Philippine cities.");
addLine("NASA MODIS / Sentinel-2 / ESA WorldCover / WorldPop -> barangay-level");
addLine("heat hotspots, canopy and exposure metrics, mitigation recommendations.");
addLine("Reports attested on a Soroban registry on Stellar Testnet.");
addLine("links: initai.site / docs.initai.site / source");
addLine("");
addLine("C:\\Users\\sean\\projects\\INIT.AI> cd ..\\tulay");
addLine("C:\\Users\\sean\\projects\\tulay> type README.md");
addLine("USDC locked in passkey-authorized milestone escrow -> local QR payout.");
addLine("QR Ph live on testnet; VietQR, PromptPay, and Pix wired as ready corridors.");
addLine("Trustless Work / Reflector SEP-40 / Fystack MPC / Gaian.");
addLine("Built by RA!N SYSTEMS for Stellar Build Your Bridge 2026.");
addLine("links: source");
addLine("");
addLine("C:\\Users\\sean\\projects\\tulay> cd ..\\..");
addLine("C:\\Users\\sean> type stack.txt");
addLine("LANGUAGES   TypeScript / Python / Rust");
addLine("WEB         React / Next.js / Vite / Tailwind CSS / FastAPI");
addLine("DATA        PostgreSQL/PostGIS / Neon / SQLite / SQLAlchemy / Drizzle ORM");
addLine("            NASA MODIS / Sentinel-2 / ESA WorldCover / WorldPop");
addLine("STELLAR     Soroban / USDC / Smart Account Kit / Trustless Work");
addLine("            Reflector / Fystack / Gaian");
addLine("");
addLine("C:\\Users\\sean> type activity.log");

const chartY = y + 4;
y = chartY + CHART_H + 10;
const chartSvg = buildChart().replaceAll("__CHART_Y__", chartY.toFixed(1));

addLine("C:\\Users\\sean> start links");
addLine("linkedin.com/in/cseanxdev");
addLine("leetcode.com/u/cseanx/");
addLine("");

const finalBaseline = y + 16;
const promptText = "C:\\Users\\sean>";
body.push(
  `<text x="${PAD_L}" y="${finalBaseline}" fill="#cccccc" textLength="${(14 * CW).toFixed(2)}" lengthAdjust="spacingAndGlyphs">${esc(promptText)}</text>`
);
body.push(
  `<rect x="${(PAD_L + 15 * CW).toFixed(2)}" y="${finalBaseline - 14}" width="8.8" height="17" fill="#cccccc"/>`
);
y += LH;
const H = Math.ceil(y + 14);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Command Prompt transcript for Sean: about, INIT.AI, Tulay, engineering stack, and 12-month activity signal trace">
  <defs>
    <clipPath id="transcriptClip"><rect width="${W}" height="${H}" rx="8"/></clipPath>
    <style>
      text { font-family: Consolas, 'Cascadia Mono', 'Courier New', monospace; font-size: 16.5px; }
      .ui { font-family: "Segoe UI", system-ui, sans-serif; font-size: 12px; }
    </style>
  </defs>
  <g clip-path="url(#transcriptClip)">
    ${titleBar(W)}
    <rect x="0" y="38" width="${W}" height="${H - 38}" fill="#0c0c0c"/>
    ${body.join("\n    ")}
    ${chartSvg}
  </g>
</svg>
`;

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, svg, "utf8");
console.log(
  `Wrote ${outputPath}: height ${H}px, ${total} contributions, ${activeDays} active days, peak week ${bestWeek.start} (${bestWeek.sum}), longest streak ${streak.length} days`
);
