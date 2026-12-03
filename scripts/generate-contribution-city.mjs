import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || process.env.GITHUB_REPOSITORY_OWNER || "ejeoxlac";
const MODE = process.env.CONTRIBUTION_CITY_MODE === "daily" ? "daily" : "full";
const OUT_DIR = path.resolve(process.cwd(), "profile-3d-contrib");
const OUT_FILE = path.join(OUT_DIR, "profile-city.svg");
const HISTORY_DIR = path.join(OUT_DIR, "history");
const INDEX_PATH = path.join(HISTORY_DIR, "index.json");

const BRAND = "#D2F000";

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * factor);
  const g = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function cube(top) {
  return { top, left: shade(top, 0.82), right: shade(top, 0.66) };
}

const COLORS = [
  cube("#2A3208"),
  cube("#556600"),
  cube("#889E00"),
  cube("#B4D400"),
  cube(BRAND),
];

const WIDTH = 1200;
const HEIGHT = 520;
const DX = 13.2;
const DY = 7.6;

function pad(n) {
  return String(n).padStart(2, "0");
}

function isoDate(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function startOfCalendar(today) {
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - 364);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  return start;
}

function sundayOnOrBefore(date) {
  const start = new Date(date);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  return start;
}

function saturdayOnOrAfter(date) {
  const end = new Date(date);
  end.setUTCDate(end.getUTCDate() + (6 - end.getUTCDay()));
  return end;
}

async function fetchContributions() {
  const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${USERNAME}`);
  if (!res.ok) {
    throw new Error(`No pude leer el calendario de ${USERNAME}: ${res.status}`);
  }
  return res.json();
}

function daysInRange(contributions, start, end, { onlyYear } = {}) {
  const byDate = new Map(contributions.map((day) => [day.date, day]));
  const days = [];

  for (let cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const key = isoDate(cursor);
    const inYear = onlyYear == null || cursor.getUTCFullYear() === onlyYear;
    const entry = inYear ? byDate.get(key) || { date: key, count: 0, level: 0 } : { date: key, count: 0, level: 0 };
    const week = Math.floor((Date.parse(`${key}T00:00:00Z`) - start.getTime()) / 86400000 / 7);
    days.push({
      date: key,
      count: entry.count || 0,
      level: Math.max(0, Math.min(4, entry.level || 0)),
      week,
      day: cursor.getUTCDay(),
    });
  }

  return days;
}

function lastYearDays(contributions) {
  const today = new Date();
  return daysInRange(contributions, startOfCalendar(today), today);
}

function calendarYearDays(contributions, year) {
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const dec31 = new Date(Date.UTC(year, 11, 31));
  return daysInRange(contributions, sundayOnOrBefore(jan1), saturdayOnOrAfter(dec31), { onlyYear: year });
}

function statsFor(days) {
  return {
    total: days.reduce((sum, day) => sum + day.count, 0),
    activeDays: days.filter((day) => day.count > 0).length,
    busiest: days.reduce((max, day) => Math.max(max, day.count), 0),
    weeks: days.length === 0 ? 0 : Math.max(...days.map((day) => day.week)) + 1,
  };
}

function heightFor(count) {
  if (count <= 0) return 2.8;
  return 5 + Math.log10(count / 20 + 1) * 110 + count * 1.15;
}

function iso(week, day, elevation, originX, originY) {
  return {
    x: originX + (week - day) * DX,
    y: originY + (week + day) * DY - elevation,
  };
}

function poly(points) {
  return points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
}

function building(day, originX, originY) {
  const h = heightFor(day.count);
  const inset = 0.08;
  const w0 = day.week + inset;
  const w1 = day.week + 1 - inset;
  const d0 = day.day + inset;
  const d1 = day.day + 1 - inset;
  const color = COLORS[day.level];

  const t00 = iso(w0, d0, h, originX, originY);
  const t10 = iso(w1, d0, h, originX, originY);
  const t11 = iso(w1, d1, h, originX, originY);
  const t01 = iso(w0, d1, h, originX, originY);
  const b10 = iso(w1, d0, 0, originX, originY);
  const b11 = iso(w1, d1, 0, originX, originY);
  const b01 = iso(w0, d1, 0, originX, originY);

  const ox = (t00.x + t10.x + t11.x + t01.x) / 4;
  const oy = Math.max(b10.y, b11.y, b01.y);
  const delay = (day.week * 0.065 + day.day * 0.035).toFixed(3);
  const dur = (0.9 + Math.min(h, 140) / 140).toFixed(3);

  return `<g transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)})">
      <g transform="scale(1,0)">
        <animateTransform attributeName="transform" type="scale" values="1 0;1 1" begin="${delay}s" dur="${dur}s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.16 1 0.3 1"/>
        <g transform="translate(${(-ox).toFixed(2)} ${(-oy).toFixed(2)})">
          <polygon points="${poly([t01, t11, b11, b01])}" fill="${color.left}" />
          <polygon points="${poly([t10, t11, b11, b10])}" fill="${color.right}" />
          <polygon points="${poly([t00, t10, t11, t01])}" fill="${color.top}" />
        </g>
      </g>
    </g>`;
}

function render(days, { id = "live", subtitle, caption, ariaLabel } = {}) {
  const { total, activeDays, busiest, weeks } = statsFor(days);
  const originX = 390;
  const originY = 56;
  const sorted = [...days].sort((a, b) => a.week + a.day - (b.week + b.day));
  const buildings = sorted.map((day) => building(day, originX, originY)).join("\n");
  const bgId = `bg-${id}`;
  const glowId = `glow-${id}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${ariaLabel || `Ciudad 3D de contribuciones de ${USERNAME}`}">
  <defs>
    <linearGradient id="${bgId}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#14180a"/>
      <stop offset="55%" stop-color="#0c0f04"/>
      <stop offset="100%" stop-color="#080a03"/>
    </linearGradient>
    <radialGradient id="${glowId}" cx="62%" cy="48%" r="48%">
      <stop offset="0%" stop-color="${BRAND}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#0c0f04" stop-opacity="0"/>
    </radialGradient>
    <style>
      text { font-family: "Segoe UI", Inter, Ubuntu, Helvetica, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="100%" height="100%" rx="28" fill="url(#${bgId})"/>
  <rect width="100%" height="100%" rx="28" fill="url(#${glowId})"/>

  <g transform="translate(48, 58)" opacity="0">
    <animate attributeName="opacity" values="0;1" dur="1.2s" begin="0.2s" fill="freeze"/>
    <text fill="${BRAND}" font-size="13" letter-spacing="2.4" font-weight="600">CIUDAD DE CONTRIBUCIONES</text>
    <text y="78" fill="#F4FFB8" font-size="72" font-weight="800">${total}</text>
    <text y="112" fill="#C9D86A" font-size="18">${subtitle}</text>
    <text y="148" fill="#E6F2A8" font-size="16">${activeDays} días activos</text>
    <text y="176" fill="${BRAND}" font-size="16">Día más activo: ${busiest}</text>
  </g>

  <g>${buildings}</g>

  <g opacity="0">
    <animate attributeName="opacity" values="0;1" dur="1.1s" begin="4s" fill="freeze"/>
    <text x="48" y="470" fill="#F4FFB8" font-size="16" font-weight="700">@${USERNAME}</text>
    <text x="48" y="492" fill="#8A9A3A" font-size="12">${caption} · ${weeks} semanas</text>
  </g>
</svg>
`;
}

function writeSvg(filePath, days, options) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const content = render(days, options);
  const previous = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
  const stats = statsFor(days);
  if (previous === content) {
    console.log(`Unchanged ${filePath}`);
    return { changed: false, ...stats };
  }
  fs.writeFileSync(filePath, content, "utf8");
  console.log(`Wrote ${filePath}`);
  return { changed: true, ...stats };
}

function loadIndex() {
  if (!fs.existsSync(INDEX_PATH)) return null;
  return JSON.parse(fs.readFileSync(INDEX_PATH, "utf8"));
}

function indexPayloadWithoutGeneratedAt(index) {
  if (!index) return null;
  const { generatedAt, ...rest } = index;
  return rest;
}

function availableYears(payload) {
  const totals = payload.total || {};
  const years = Object.keys(totals)
    .map(Number)
    .filter((year) => Number.isInteger(year) && totals[year] > 0)
    .sort((a, b) => a - b);

  if (years.length > 0) return years;

  const fromDays = new Set((payload.contributions || []).map((day) => Number(day.date.slice(0, 4))));
  return [...fromDays].sort((a, b) => a - b);
}

async function main() {
  const payload = await fetchContributions();
  const contributions = payload.contributions || [];
  const today = isoDate(new Date());
  const currentYear = new Date().getUTCFullYear();
  const previousIndex = loadIndex();

  const liveDays = lastYearDays(contributions);
  const liveResult = writeSvg(OUT_FILE, liveDays, {
    id: "live",
    subtitle: "contribuciones en el último año",
    caption: "Vista 3D",
    ariaLabel: `Ciudad 3D de contribuciones de ${USERNAME} en el último año`,
  });
  const { changed: liveChanged, ...liveStats } = liveResult;

  const years = availableYears(payload);
  const yearsToRender =
    MODE === "full" ? years : years.filter((year) => year === currentYear);

  const updatedYears = [];
  let currentYearChanged = false;

  for (const year of yearsToRender) {
    const days = calendarYearDays(contributions, year);
    const fileName = `${year}.svg`;
    const result = writeSvg(path.join(HISTORY_DIR, fileName), days, {
      id: String(year),
      subtitle: `contribuciones en ${year}`,
      caption: `Vista 3D · ${year}`,
      ariaLabel: `Ciudad 3D de contribuciones de ${USERNAME} en ${year}`,
    });
    const { changed, ...stats } = result;
    if (year === currentYear) currentYearChanged = changed;
    updatedYears.push({
      year,
      src: `profile-3d-contrib/history/${fileName}`,
      ...stats,
    });
  }

  const frozenYears =
    MODE === "daily"
      ? (previousIndex?.years || []).filter((entry) => entry.year < currentYear)
      : [];

  const historyByYear = new Map();
  for (const entry of frozenYears) historyByYear.set(entry.year, entry);
  for (const entry of updatedYears) historyByYear.set(entry.year, entry);
  const history = [...historyByYear.values()].sort((a, b) => a.year - b.year);

  const indexBody = {
    username: USERNAME,
    live: {
      src: "profile-3d-contrib/profile-city.svg",
      label: "Último año",
      ...liveStats,
    },
    years: history,
  };

  const contentChanged =
    JSON.stringify(indexPayloadWithoutGeneratedAt(previousIndex)) !== JSON.stringify(indexBody);

  const shouldWriteIndex =
    MODE === "full" || !previousIndex || liveChanged || currentYearChanged || contentChanged;

  if (shouldWriteIndex) {
    const index = { generatedAt: today, ...indexBody };
    fs.mkdirSync(HISTORY_DIR, { recursive: true });
    fs.writeFileSync(INDEX_PATH, `${JSON.stringify(index, null, 2)}\n`, "utf8");
    console.log(`Wrote ${INDEX_PATH}`);
  } else {
    console.log(`Unchanged ${INDEX_PATH}`);
  }

  if (MODE === "daily") {
    console.log(`Mode: daily (live + ${currentYear}; años anteriores congelados)`);
  } else {
    console.log("Mode: full (todos los años)");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
