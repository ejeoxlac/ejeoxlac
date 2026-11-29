import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || process.env.GITHUB_REPOSITORY_OWNER || "ejeoxlac";
const OUT_DIR = path.resolve(process.cwd(), "profile-3d-contrib");
const OUT_FILE = path.join(OUT_DIR, "profile-city.svg");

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

async function fetchContributions() {
  const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${USERNAME}`);
  if (!res.ok) {
    throw new Error(`No pude leer el calendario de ${USERNAME}: ${res.status}`);
  }
  return res.json();
}

function lastYearDays(contributions) {
  const today = new Date();
  const start = startOfCalendar(today);
  const byDate = new Map(contributions.map((day) => [day.date, day]));
  const days = [];

  for (let cursor = new Date(start); cursor <= today; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const key = isoDate(cursor);
    const entry = byDate.get(key) || { date: key, count: 0, level: 0 };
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

function render(days) {
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const active = days.filter((day) => day.count > 0).length;
  const busiest = days.reduce((max, day) => Math.max(max, day.count), 0);
  const weeks = Math.max(...days.map((day) => day.week)) + 1;

  const originX = 390;
  const originY = 56;
  const sorted = [...days].sort((a, b) => a.week + a.day - (b.week + b.day));
  const buildings = sorted.map((day) => building(day, originX, originY)).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Ciudad 3D de contribuciones de ${USERNAME}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#14180a"/>
      <stop offset="55%" stop-color="#0c0f04"/>
      <stop offset="100%" stop-color="#080a03"/>
    </linearGradient>
    <radialGradient id="glow" cx="62%" cy="48%" r="48%">
      <stop offset="0%" stop-color="${BRAND}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#0c0f04" stop-opacity="0"/>
    </radialGradient>
    <style>
      text { font-family: "Segoe UI", Inter, Ubuntu, Helvetica, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="100%" height="100%" rx="28" fill="url(#bg)"/>
  <rect width="100%" height="100%" rx="28" fill="url(#glow)"/>

  <g transform="translate(48, 58)" opacity="0">
    <animate attributeName="opacity" values="0;1" dur="1.2s" begin="0.2s" fill="freeze"/>
    <text fill="${BRAND}" font-size="13" letter-spacing="2.4" font-weight="600">CIUDAD DE CONTRIBUCIONES</text>
    <text y="78" fill="#F4FFB8" font-size="72" font-weight="800">${total}</text>
    <text y="112" fill="#C9D86A" font-size="18">contribuciones en el último año</text>
    <text y="148" fill="#E6F2A8" font-size="16">${active} días activos</text>
    <text y="176" fill="${BRAND}" font-size="16">Día más activo: ${busiest}</text>
  </g>

  <g>${buildings}</g>

  <g opacity="0">
    <animate attributeName="opacity" values="0;1" dur="1.1s" begin="4s" fill="freeze"/>
    <text x="48" y="470" fill="#F4FFB8" font-size="16" font-weight="700">@${USERNAME}</text>
    <text x="48" y="492" fill="#8A9A3A" font-size="12">Vista 3D · ${weeks} semanas</text>
  </g>
</svg>
`;
}

async function main() {
  const payload = await fetchContributions();
  const days = lastYearDays(payload.contributions || []);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, render(days), "utf8");
  console.log(`Wrote ${OUT_FILE}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
