import { flows, moods, symptoms } from "./choices.js";
import { addDays, daysBetween } from "./cycle.js";
import { drawVisitor } from "./visitors.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const many = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
const labelOf = (list, id) => list.find((item) => item.id === id)?.label;

export const showDate = (day, options = { month: "short", day: "numeric" }) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(undefined, options);

// Every plant starts at 0,0 and grows up. "h" is how tall the stem is.
const plants = {
  joyful: (h) => `
    <path d="M0 0Q5 ${-h / 2} 0 ${-h}" class="stem"/>
    <path d="M1 ${-h * 0.3}q20 -18 27 -3q-13 11 -27 3" fill="#4fa04a"/><path d="M2 ${-h * 0.5}q-20 -16 -26 -1q12 10 26 1" fill="#3c8a42"/>
    <g transform="translate(0 ${-h})">${many(12, (i) => `<ellipse cy="-17" rx="5.5" ry="12" fill="${i % 2 ? "#ffc72e" : "#ffab1a"}" transform="rotate(${i * 30})"/>`)}
    <circle r="10" fill="#6b3a1e"/><circle r="6" cx="-1.5" cy="-1.5" fill="#8f5429"/></g>`,

  calm: (h) => many(3, (i) => {
    const lean = (i - 1) * 13;
    const top = -h * (i === 1 ? 1.08 : 0.88);
    return `<path d="M0 0Q0 ${top / 2} ${lean} ${top}" class="stem thin"/>
      ${many(6, (n) => `<g transform="translate(${lean * (1 - n * 0.05)} ${top + n * 7})"><ellipse cx="-3.5" rx="4.5" ry="4" fill="#7d5bd0"/><ellipse cx="3.5" rx="4.5" ry="4" fill="#a98bf0"/></g>`)}`;
  }),

  tender: (h) => `
    <path d="M0 0V${-h}" class="stem"/>
    <path d="M0 0Q-24 ${-h * 0.4} -17 ${-h * 0.72}Q-2 ${-h * 0.35} 0 0" fill="#3f9a56"/><path d="M0 0Q22 ${-h * 0.3} 19 ${-h * 0.58}Q3 ${-h * 0.3} 0 0" fill="#5cb568"/>
    <g transform="translate(0 ${-h})"><path d="M-15 -25Q-20 6 0 6Q20 6 15 -25Q8 -20 0 -31Q-8 -20 -15 -25" fill="#ff5d8a"/>
    <path d="M0 6Q20 6 15 -25Q6 -18 4 6" fill="#dc3a70"/><path d="M-12 -20Q-15 -4 -7 1" fill="none" stroke="#ffa3bd" stroke-width="2.5" stroke-linecap="round"/></g>`,

  low: (h) => `
    <path d="M0 0C-4 ${-h * 0.7} 4 ${-h * 1.15} 30 ${-h * 0.92}" class="stem"/>
    <path d="M0 0Q-20 ${-h * 0.3} -23 ${-h * 0.6}Q-4 ${-h * 0.3} 0 0" fill="#3c8a5a"/>
    ${[[6, 0.94], [18, 1], [30, 0.92]].map(([x, y]) => `<g transform="translate(${x} ${-h * y})">
      <path d="M0 0Q-8 3 -8 17l4 -3 4 4 4 -4 4 3Q8 3 0 0" fill="#4a7fe8"/><path d="M0 0Q8 3 8 17l-4 -3 -3 3Q3 6 0 0" fill="#315fc4"/></g>`).join("")}`,

  stormy: (h) => `
    <path d="M0 0V${-h}" class="stem"/>
    <path d="M0 ${-h * 0.2}l22 -17 -7 1 1 -9 -8 5 -8 9zM0 ${-h * 0.4}l-22 -17 7 1 -1 -9 8 5 8 9z" fill="#4b8c6b"/>
    <g transform="translate(0 ${-h})">${many(11, (i) => `<path d="M-2.5 -4L0 -30L2.5 -4" fill="${i % 2 ? "#c93fc0" : "#9a2fb0"}" transform="rotate(${(i - 5) * 13})"/>`)}
    <circle r="11" fill="#3c7a58"/><path d="M-8 -4l16 8M8 -4l-16 8M0 -9v18" stroke="#6fb187" stroke-width="1.5"/></g>`,

  meh: (h) => many(5, (i) => {
    const lean = (i - 2) * 19;
    const top = -h * (1 - Math.abs(i - 2) * 0.17);
    return `<g fill="${i % 2 ? "#4fae67" : "#2f8f59"}"><path d="M0 0Q${lean * 0.2} ${top * 0.8} ${lean} ${top}" fill="none" stroke="#2f8f59" stroke-width="2.5"/>
      ${many(6, (n) => {
        const t = (n + 2) / 7.5;
        const x = 2 * (1 - t) * t * lean * 0.2 + t * t * lean;
        const y = 2 * (1 - t) * t * top * 0.8 + t * t * top;
        const size = 9.5 - n;
        return `<ellipse cx="${x - size * 0.8}" cy="${y}" rx="${size}" ry="3" transform="rotate(24 ${x} ${y})"/><ellipse cx="${x + size * 0.8}" cy="${y}" rx="${size}" ry="3" transform="rotate(-24 ${x} ${y})"/>`;
      })}</g>`;
  }),

  // A day that was logged without a mood
  none: () => `<path d="M0 0Q2 -14 0 -26" class="stem"/><path d="M0 -24q3 -17 19 -14q-3 15 -19 14" fill="#6cc168"/><path d="M0 -20q-3 -15 -17 -12q2 13 17 12" fill="#48a154"/>`,
};

export function drawPlant(entry) {
  const height = 34 + entry.energy * 11;
  const berries = many(entry.flow, (i) => `<circle cx="${-15 + i * 9}" cy="${i % 2 ? 1 : -4}" r="5" fill="#e0213f"/><circle cx="${-16.5 + i * 9}" cy="${i % 2 ? -0.5 : -5.5}" r="1.5" fill="#ffb3bd"/>`);
  const mushrooms = many(Math.min(entry.symptoms.length, 3), (i) => `<g transform="translate(${22 + i * 11} ${i % 2 ? 4 : 0}) scale(${1 - i * 0.15})">
    <path d="M-3 0Q-2 -6 -3 -10H3Q2 -6 3 0" fill="#fff0dc"/><path d="M-10 -9Q-8 -20 0 -20T10 -9Q0 -5 -10 -9" fill="#f0793a"/><circle cx="-3" cy="-14" r="2" fill="#fff0dc"/><circle cx="4" cy="-12" r="1.5" fill="#fff0dc"/></g>`);
  return `${(plants[entry.mood] ?? plants.none)(height)}${berries}${mushrooms}`;
}

// A sentence that describes a day, for the caption and for screen readers
export function describe(entry) {
  if (!entry) return "Nothing planted yet";
  const parts = [];
  const mood = moods.find((m) => m.id === entry.mood);
  if (mood) parts.push(`${mood.label} ${mood.plant.toLowerCase()}`);
  if (entry.flow) parts.push(entry.flow === 1 ? "spotting" : `${flows[entry.flow].toLowerCase()} flow`);
  parts.push(...entry.symptoms.map((id) => labelOf(symptoms, id).toLowerCase()));
  return parts.join(", ") || "A small sprout";
}

const hill = (w, h, y, bump, name) =>
  `<path class="${name}" d="M0 ${h * y}C${w * 0.2} ${h * (y - bump)} ${w * 0.38} ${h * (y - bump)} ${w * 0.55} ${h * y}S${w * 0.85} ${h * (y + bump * 0.6)} ${w} ${h * (y - bump * 0.5)}V${h}H0Z"/>`;

const cloud = (x, y, size) =>
  `<g class="cloud" transform="translate(${x} ${y}) scale(${size})"><path d="M-60 0a22 22 0 0 1 14 -36a34 34 0 0 1 62 -10a26 26 0 0 1 40 24a16 16 0 0 1 2 22z"/></g>`;

// Weather that matches the phase
function drawWeather(phase, w, h) {
  const spot = (i, size) => ((i * 0.618 + 0.13) % 1) * size;
  if (phase === "rest") {
    return many(26, (i) => `<path class="rain" style="animation-delay:${-spot(i * 3, 2.4)}s" d="M${spot(i, w)} ${spot(i * 5, h * 0.5)}l-4 16"/>`);
  }
  if (phase === "shed") {
    return many(12, (i) => `<path class="leaf" style="animation-delay:${-spot(i * 3, 9)}s" transform="translate(${spot(i, w)} ${spot(i * 5, h * 0.45)})" d="M0 0q9 -10 18 0q-9 10 -18 0" fill="${["#c7431f", "#8e2f22", "#ffe08a"][i % 3]}"/>`);
  }
  const wings = ["#fff", "#ffe25e", "#ff9ec4"];
  return many(phase === "bloom" ? 5 : 2, (i) => `<g transform="translate(${w * 0.12 + spot(i, w * 0.76)} ${h * 0.42 + spot(i * 4, h * 0.14)})"><g class="butterfly" style="animation-delay:${-i * 1.7}s">
    <g class="wing" fill="${wings[i % 3]}"><path d="M0 0C-16 -18 -22 -2 0 2C-16 6 -10 18 0 4"/><path d="M0 0C16 -18 22 -2 0 2C16 6 10 18 0 4"/></g><path d="M0 -5V8" stroke="#3a2030" stroke-width="2.5" stroke-linecap="round"/></g></g>`);
}

// The days shown in the garden, plus how many are still to come
function gardenDays(cycle, today) {
  const start = cycle.start ?? addDays(today, -13);
  const from = daysBetween(start, today) > 44 ? addDays(today, -44) : start;
  const past = daysBetween(from, today) + 1;
  const total = cycle.start ? Math.max(past, cycle.length) : past;
  return Array.from({ length: total }, (_, i) => ({ day: addDays(from, i), future: i >= past }));
}

// Draw the whole scene. Each day of the cycle has its own spot.
export function drawGarden(svg, { cycle, entries, today, selected, justPlanted, visitor }) {
  const w = svg.clientWidth;
  const h = svg.clientHeight;
  if (!w || !h) return;
  const byDay = new Map(entries.map((entry) => [entry.day, entry]));
  const days = gardenDays(cycle, today);
  const side = Math.max(26, w * 0.05);
  const size = Math.min(1.12, Math.max(0.56, w / 1050));
  const rows = [{ y: 0.7, size: 0.8 }, { y: 0.82, size: 0.95 }, { y: 0.94, size: 1.1 }];

  const spots = days.map(({ day, future }, i) => {
    const row = [1, 0, 2][i % 3];
    const x = side + ((i + 0.5) / days.length) * (w - side * 2);
    return { day, future, row, x, y: h * rows[row].y + Math.sin(i * 2.3) * h * 0.012, size: size * rows[row].size };
  }).sort((a, b) => a.row - b.row);

  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = `
    <defs><linearGradient id="${svg.id}-sky" x2="0" y2="1"><stop class="sky-top"/><stop class="sky-low" offset=".72"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#${svg.id}-sky)"/>
    <circle class="sun" cx="${w * 0.8}" cy="${h * 0.27}" r="${Math.min(84, w * 0.12)}"/>
    ${cloud(w * 0.62, h * 0.24, size)}${cloud(w * 0.93, h * 0.4, size * 0.75)}
    ${hill(w, h, 0.57, 0.12, "hill-far")}${hill(w, h, 0.61, -0.07, "hill-mid")}
    ${drawWeather(cycle.phase, w, h)}
    ${hill(w, h, 0.64, 0.035, "hill-front")}
    ${spots.map((spot, i) => drawSpot(spot, byDay.get(spot.day), i, { today, selected, justPlanted })).join("")}
    ${visitor ? `<g class="visitor" transform="translate(${w * 0.9} ${h * 0.93}) scale(${(size * 1.25).toFixed(2)})" role="button" tabindex="0" aria-label="Say hello to ${visitor.name}">
      <ellipse class="shadow" cx="4" cy="6" rx="30" ry="7"/><g class="hop">${drawVisitor(visitor)}</g></g>` : ""}`;
}

function drawSpot({ day, future, x, y, size }, entry, i, { today, selected, justPlanted }) {
  const place = `transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size.toFixed(2)})"`;
  if (future) return `<circle class="seed" ${place} r="3.5"/>`;
  const label = `${showDate(day, { weekday: "long", month: "long", day: "numeric" })}. ${describe(entry)}`;
  const shape = entry
    ? `<g class="lean"><g class="sway ${day === justPlanted ? "grow" : ""}" style="animation-delay:${-(i % 7) * 0.6}s">${drawPlant(entry)}</g></g>`
    : `<path class="soil" d="M-13 3Q0 -13 13 3Z"/>${day === today ? '<path class="today-mark" d="M0 -20V-40M-8 -29L0 -20L8 -29"/>' : ""}`;
  return `<g class="spot" ${place} data-day="${day}" data-x="${x}" role="button" tabindex="0" aria-label="${label}" aria-pressed="${day === selected}">
    <rect class="touch" x="-24" y="${entry ? -105 : -45}" width="48" height="${entry ? 120 : 60}"/>
    <ellipse class="shadow" cx="5" cy="4" rx="24" ry="6"/><ellipse class="ring" cy="4" rx="29" ry="10"/>${shape}</g>`;
}

// Small picture of one past cycle
export function drawPastGarden(entries, start, length) {
  const byDay = new Map(entries.map((entry) => [entry.day, entry]));
  return `<svg viewBox="0 0 640 170" role="img" aria-label="Garden from ${showDate(start)}">
    <rect width="640" height="170" class="past-sky"/><path class="past-hill" d="M0 95Q160 55 330 92T640 78V170H0Z"/><path class="past-ground" d="M0 122Q200 105 400 122T640 116V170H0Z"/>
    ${many(length, (i) => {
      const entry = byDay.get(addDays(start, i));
      const place = `translate(${26 + (i / Math.max(1, length - 1)) * 580} ${i % 2 ? 160 : 140}) scale(.62)`;
      return entry ? `<g transform="${place}">${drawPlant(entry)}</g>` : `<circle transform="${place}" r="4" class="past-seed"/>`;
    })}</svg>`;
}

// Plants bend away as the pointer brushes past them
export function followPointer(svg) {
  svg.addEventListener("pointermove", (event) => {
    if (calm.matches) return;
    const x = event.clientX - svg.getBoundingClientRect().left;
    for (const spot of svg.querySelectorAll(".spot")) {
      const distance = Number(spot.dataset.x) - x;
      const push = Math.abs(distance) < 90 ? Math.sign(distance) * (90 - Math.abs(distance)) * 0.16 : 0;
      spot.querySelector(".lean")?.style.setProperty("transform", `rotate(${push}deg)`);
    }
  });
  svg.addEventListener("pointerleave", () => {
    for (const plant of svg.querySelectorAll(".lean")) plant.style.transform = "";
  });
}

// Throw a handful of petals into the air
export function burst(svg, target) {
  const spot = svg.querySelector(target);
  if (!spot || calm.matches) return;
  const colors = ["#ff5d8a", "#ffc72e", "#a98bf0", "#ffffff"];
  for (let i = 0; i < 14; i++) {
    const petal = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
    petal.setAttribute("rx", 6);
    petal.setAttribute("ry", 3.5);
    petal.setAttribute("fill", colors[i % 4]);
    petal.setAttribute("pointer-events", "none");
    spot.append(petal);
    const x = (Math.random() - 0.5) * 170;
    const y = -90 - Math.random() * 80;
    petal.animate([
      { transform: "translate(0px, -60px)", opacity: 1 },
      { transform: `translate(${x}px, ${y}px) rotate(200deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x * 1.3}px, 10px) rotate(520deg)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 600, easing: "ease-out" }).onfinish = () => petal.remove();
  }
}
