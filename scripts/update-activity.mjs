import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USERNAME = "cseanx";
const CONTRIBUTIONS_URL = `https://github.com/users/${USERNAME}/contributions`;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(repoRoot, "assets", "activity.svg");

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
  const text = match[2];
  const countMatch = text.match(/^(\d+)\s+contribution/);
  counts.set(match[1], countMatch ? Number(countMatch[1]) : 0);
}

const dayMap = new Map();
for (const match of html.matchAll(/<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g)) {
  const tag = match[0];
  const id = tag.match(/\bid="([^"]+)"/)?.[1];
  const levelMatch = tag.match(/\bdata-level="(\d)"/);
  if (!id || !levelMatch) continue;
  dayMap.set(match[1], {
    date: match[1],
    level: Number(levelMatch[1]),
    count: counts.get(id) ?? 0,
  });
}

if (dayMap.size < 300) {
  throw new Error(`Contribution calendar parse returned only ${dayMap.size} days`);
}

const days = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
const total = days.reduce((sum, day) => sum + day.count, 0);
const activeDays = days.filter((day) => day.count > 0).length;

const dayMs = 86_400_000;
const parseDate = (date) => new Date(`${date}T00:00:00Z`);
const firstDate = parseDate(days[0].date);
const lastDate = parseDate(days[days.length - 1].date);
const gridStart = new Date(firstDate);
gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay());
const weekCount = Math.floor((lastDate - gridStart) / (7 * dayMs)) + 1;

if (weekCount > 54) {
  throw new Error(`Unexpected week count: ${weekCount}`);
}

// Layout
const W = 900;
const H = 232;
const CELL = 12;
const GAP = 3;
const PITCH = CELL + GAP;
const GRID_X = 46;
const GRID_Y = 64;
const MONO = "Consolas, 'Cascadia Mono', 'Courier New', monospace";
const LEVEL_COLORS = ["#161616", "#3f3f3f", "#6b6b6b", "#999999", "#cccccc"];

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const colOf = (date) => Math.floor((parseDate(date) - gridStart) / (7 * dayMs));
const rowOf = (date) => parseDate(date).getUTCDay();

let cellsSvg = "";
for (const day of days) {
  const col = colOf(day.date);
  const row = rowOf(day.date);
  const x = GRID_X + col * PITCH;
  const y = GRID_Y + row * PITCH;
  const countLabel = `${day.count} ${day.count === 1 ? "contribution" : "contributions"}`;
  cellsSvg += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill="${LEVEL_COLORS[day.level]}"><title>${esc(day.date)}: ${esc(countLabel)}</title></rect>\n`;
}

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthStarts = [];
let previousMonth = -1;
for (const day of days) {
  const month = parseDate(day.date).getUTCMonth();
  if (month === previousMonth) continue;
  previousMonth = month;
  monthStarts.push({ col: colOf(day.date), month });
}
const monthLabels = monthStarts
  .filter((entry, index) => {
    const next = monthStarts[index + 1];
    return !next || next.col - entry.col >= 3;
  })
  .map(
    ({ col, month }) =>
      `<text x="${GRID_X + col * PITCH}" y="54" fill="#8a8a8a" font-size="10.5">${monthNames[month]}</text>`
  );

const dayLabels = [
  [1, "Mon"],
  [3, "Wed"],
  [5, "Fri"],
]
  .map(
    ([row, label]) =>
      `<text x="${GRID_X - 8}" y="${GRID_Y + row * PITCH + 10}" text-anchor="end" fill="#8a8a8a" font-size="10.5">${label}</text>`
  )
  .join("\n");

const legendY = 196;
const legendSwatch = (i) => {
  const x = 744 + i * (10 + 4);
  return `<rect x="${x}" y="${legendY - 8}" width="10" height="10" rx="2" fill="${LEVEL_COLORS[i]}"/>`;
};
const legendSvg = `${Array.from({ length: 5 }, (_, i) => legendSwatch(i)).join("")}
  <text x="736" y="${legendY}" text-anchor="end" fill="#8a8a8a" font-size="10.5">less</text>
  <text x="818" y="${legendY}" fill="#8a8a8a" font-size="10.5">more</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="GitHub public contribution activity for ${USERNAME} over the last 12 months: ${total} contributions on ${activeDays} active days">
  <style>
    text { font-family: ${MONO}; }
  </style>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="#0c0c0c" stroke="#2b2b2b" stroke-width="1"/>
  <text x="24" y="30" fill="#8a8a8a" font-size="12" letter-spacing="1.5">ACTIVITY.LOG / LAST 12 MONTHS</text>
  <text x="${W - 24}" y="30" text-anchor="end" fill="#cccccc" font-size="12">${total} CONTRIBUTIONS / ${activeDays} ACTIVE DAYS</text>
  ${monthLabels.join("\n  ")}
  ${dayLabels}
  ${cellsSvg.trimEnd()}
  ${legendSvg}
</svg>
`;

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, svg, "utf8");
console.log(`Wrote ${outputPath}: ${total} contributions, ${activeDays} active days, ${weekCount} weeks, ${days.length} days`);
