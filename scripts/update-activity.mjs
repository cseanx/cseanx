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
  const countMatch = match[2].match(/^(\d+)\s+contribution/);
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
    count: counts.get(id) ?? 0,
  });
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

// Weekly totals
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

// Layout
const W = 900;
const H = 292;
const X0 = 62;
const X1 = 876;
const Y_TOP = 68;
const Y_BOT = 198;
const MONO = "Consolas, 'Cascadia Mono', 'Courier New', monospace";

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const xForDate = (date) => {
  const fraction = (parseDate(date) - firstDate) / (lastDate - firstDate);
  return X0 + fraction * (X1 - X0);
};
const yForValue = (value) => Y_BOT - (value / maxWeek) * (Y_BOT - Y_TOP);

// Faint daily impulses behind the weekly trace
let dailyPath = "";
days.forEach((day, index) => {
  if (day.count === 0) return;
  const xStart = Math.max(X0, xForDate(day.date));
  const xEnd = Math.min(
    X1,
    index + 1 < days.length ? xForDate(days[index + 1].date) : X1
  );
  const y = yForValue(day.count);
  dailyPath += `M${xStart.toFixed(1)},${y.toFixed(1)} H${xEnd.toFixed(1)} V${Y_BOT} H${xStart.toFixed(1)} Z `;
});

// Weekly digital step trace
let weeklyPath = "";
weeks.forEach((week, index) => {
  const xStart = Math.max(X0, xForDate(week.start));
  const xEnd = Math.min(
    X1,
    index + 1 < weeks.length ? xForDate(weeks[index + 1].start) : X1
  );
  const y = yForValue(week.sum);
  weeklyPath +=
    (index === 0 ? `M${xStart.toFixed(1)},${y.toFixed(1)}` : `L${xStart.toFixed(1)},${y.toFixed(1)}`) +
    ` H${xEnd.toFixed(1)} `;
});
weeklyPath = weeklyPath.trim();

// Month ticks and labels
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
  .join("\n  ");
const monthLabels = monthStarts
  .filter((entry, index) => {
    const next = monthStarts[index + 1];
    return !next || next.x - entry.x >= 46;
  })
  .map(
    ({ x, month }) =>
      `<line x1="${x.toFixed(1)}" y1="${Y_BOT}" x2="${x.toFixed(1)}" y2="${(Y_BOT + 4).toFixed(1)}" stroke="#3a3a3a"/>\n  <text x="${x.toFixed(1)}" y="${Y_BOT + 19}" text-anchor="middle" fill="#8a8a8a" font-size="10" letter-spacing="0.5">${monthNames[month]}</text>`
  )
  .join("\n  ");

const gridLines = [Y_TOP, (Y_TOP + Y_BOT) / 2, Y_BOT]
  .map((y, index) => {
    const dash = index === 1 ? ' stroke-dasharray="2 4"' : "";
    const stroke = index === 2 ? "#2c2c2c" : "#181818";
    return `<line x1="${X0}" y1="${y.toFixed(1)}" x2="${X1}" y2="${y.toFixed(1)}" stroke="${stroke}" stroke-width="1"${dash}/>`;
  })
  .join("\n  ");

const yLabels = [
  [maxWeek, Y_TOP],
  [Math.round(maxWeek / 2), (Y_TOP + Y_BOT) / 2],
  [0, Y_BOT],
]
  .map(
    ([value, y]) =>
      `<text x="${X0 - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#6f6f6f" font-size="10.5">${value}</text>`
  )
  .join("\n  ");

const peakX = xForDate(bestWeek.start);
const peakY = yForValue(bestWeek.sum);
const streakValue =
  streak.length > 0
    ? `${streak.length} DAYS / ${streak.start.slice(5)}..${streak.end.slice(5)}`
    : "0 DAYS";
const bestDayValue = bestDay.count > 0 ? `${bestDay.date} / ${bestDay.count}` : "NO CONTRIBUTIONS";
const bestWeekValue = bestWeek.sum > 0 ? `${bestWeek.start} / ${bestWeek.sum}` : "NO CONTRIBUTIONS";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Terminal-style activity signal trace for ${USERNAME}: ${total} contributions across ${activeDays} active days over the last 12 months">
  <defs>
    <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="#8a8a8a" stroke-opacity="0.16" stroke-width="2"/>
    </pattern>
  </defs>
  <style>
    text { font-family: ${MONO}; }
  </style>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="#0c0c0c" stroke="#2b2b2b"/>
  <text x="24" y="32" fill="#8a8a8a" font-size="12" letter-spacing="1.5">ACTIVITY.SIGNAL / LAST 12 MONTHS</text>
  <text x="${W - 24}" y="32" text-anchor="end" fill="#cccccc" font-size="12">${total} CONTRIBUTIONS / ${activeDays} ACTIVE DAYS</text>
  <line x1="24" y1="46" x2="${W - 24}" y2="46" stroke="#1f1f1f"/>
  ${monthTicks}
  ${gridLines}
  ${yLabels}
  <g fill="#8a8a8a" fill-opacity="0.25">
    <path d="${dailyPath.trim()}"/>
  </g>
  <path d="${weeklyPath} V${Y_BOT} H${X0} Z" fill="url(#hatch)"/>
  <path d="${weeklyPath}" fill="none" stroke="#e8e8e8" stroke-width="1.9" stroke-linejoin="miter"/>
  <circle cx="${peakX.toFixed(1)}" cy="${peakY.toFixed(1)}" r="3" fill="#0c0c0c" stroke="#f2f2f2" stroke-width="1.8"/>
  ${monthLabels}
  <line x1="24" y1="236" x2="${W - 24}" y2="236" stroke="#1f1f1f"/>
  <text x="24" y="260" fill="#8a8a8a" font-size="10.5" letter-spacing="1">PEAK DAY</text>
  <text x="24" y="278" fill="#cccccc" font-size="11.5">${esc(bestDayValue)}</text>
  <text x="260" y="260" fill="#8a8a8a" font-size="10.5" letter-spacing="1">PEAK WEEK</text>
  <text x="260" y="278" fill="#cccccc" font-size="11.5">${esc(bestWeekValue)}</text>
  <text x="520" y="260" fill="#8a8a8a" font-size="10.5" letter-spacing="1">LONGEST STREAK</text>
  <text x="520" y="278" fill="#cccccc" font-size="11.5">${esc(streakValue)}</text>
</svg>
`;

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, svg, "utf8");
console.log(
  `Wrote ${outputPath}: ${total} contributions, ${activeDays} active days, peak week ${bestWeek.start} (${bestWeek.sum}), longest streak ${streak.length} days`
);
