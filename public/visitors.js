// A different animal visits the garden each day
export const visitors = [
  { id: "bunny", name: "Mochi the bunny", says: "Mochi saved you the comfiest patch of grass.", fur: "#fff6f2", dark: "#f3cfd3" },
  { id: "kitten", name: "Biscuit the kitten", says: "Biscuit made some, just for you.", fur: "#ffc48a", dark: "#f09a55" },
  { id: "fox", name: "Clementine the fox", says: "Clementine thinks you look lovely today.", fur: "#ff9457", dark: "#e06a30" },
  { id: "bear", name: "Truffle the bear", says: "Truffle gives very good hugs.", fur: "#c98d68", dark: "#a56a48" },
  { id: "frog", name: "Pickle the frog", says: "Pickle wrote you a song. It is mostly ribbits.", fur: "#93d67a", dark: "#62b152" },
  { id: "duckling", name: "Butter the duckling", says: "Butter followed you here and has no regrets.", fur: "#ffe36e", dark: "#f7bf3c" },
  { id: "hedgehog", name: "Chestnut the hedgehog", says: "Chestnut brought you a very small flower.", fur: "#ffe2c4", dark: "#8d5d4a" },
  { id: "unicorn", name: "Stardust the unicorn", says: "Stardust hardly ever visits. Make a wish!", fur: "#ffffff", dark: "#d9c2ff", rare: true },
];

// Turn the name and date into a number, so the same person gets the same visitor all day
export function visitorFor(username, day) {
  let number = 7;
  for (const letter of `${username} ${day}`) number = (number * 31 + letter.charCodeAt(0)) >>> 0;
  number = Math.imul(number ^ (number >>> 15), 2246822507) >>> 0;
  number = (number ^ (number >>> 13)) >>> 0;
  // The unicorn only shows up about once in 20 days
  if (number % 20 === 0) return visitors.find((visitor) => visitor.rare);
  const common = visitors.filter((visitor) => !visitor.rare);
  return common[Math.floor(number / 20) % common.length];
}

// Every logged day adds that day's visitor to the collection
export function findFriends(username, entries) {
  const counts = new Map();
  for (const entry of entries) {
    const { id } = visitorFor(username, entry.day);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return visitors.map((visitor) => ({ ...visitor, visits: counts.get(visitor.id) ?? 0 }));
}

// The parts that make each animal different. "back" is drawn behind the head.
const parts = {
  bunny: { back: (v) => `<path d="M-15 -52Q-26 -92 -12 -92Q0 -90 -5 -54M15 -52Q26 -92 12 -92Q0 -90 5 -54" fill="${v.fur}"/><path d="M-12 -58Q-18 -84 -11 -84Q-5 -82 -8 -58M12 -58Q18 -84 11 -84Q5 -82 8 -58" fill="#ff9fb5"/>` },
  kitten: { back: (v) => `<path d="M-25 -44L-24 -70L-6 -58M25 -44L24 -70L6 -58" fill="${v.fur}"/><path d="M-21 -50L-20 -63L-11 -57M21 -50L20 -63L11 -57" fill="#ff9fb5"/>`,
    front: (v) => `<path d="M-4 -59v8M0 -60v10M4 -59v8" stroke="${v.dark}" stroke-width="2.5" stroke-linecap="round"/><path d="M-20 -33l-13 -2M-20 -29l-13 3M20 -33l13 -2M20 -29l13 3" stroke="#6b3a2e" stroke-width="1.5" stroke-linecap="round"/>` },
  fox: { back: (v) => `<path d="M18 -8Q46 -6 42 -36Q28 -30 14 -14" fill="${v.fur}"/><path d="M42 -36Q34 -32 31 -25Q38 -20 43 -24Q44 -30 42 -36" fill="#fff"/><path d="M-26 -42L-27 -74L-5 -58M26 -42L27 -74L5 -58" fill="${v.fur}"/><path d="M-22 -50L-23 -65L-12 -57M22 -50L23 -65L12 -57" fill="#6b3a2e"/>`,
    front: () => `<path d="M-25 -34Q-12 -34 0 -27Q12 -34 25 -34Q20 -16 0 -16T-25 -34" fill="#fff"/>` },
  bear: { back: (v) => `<circle cx="-19" cy="-57" r="10" fill="${v.fur}"/><circle cx="19" cy="-57" r="10" fill="${v.fur}"/><circle cx="-19" cy="-57" r="5" fill="#ffb8a8"/><circle cx="19" cy="-57" r="5" fill="#ffb8a8"/>`,
    front: () => `<ellipse cy="-28" rx="11" ry="8" fill="#ffe6cf"/>` },
  frog: { back: (v) => `<circle cx="-15" cy="-58" r="10" fill="${v.fur}"/><circle cx="15" cy="-58" r="10" fill="${v.fur}"/>` },
  duckling: { back: (v) => `<path d="M-3 -58Q-10 -74 2 -72Q-2 -66 5 -70Q8 -62 3 -58" fill="${v.dark}"/>`,
    front: () => `<path d="M-10 -31Q0 -38 10 -31Q0 -21 -10 -31" fill="#ff8f3a"/>`, plain: true },
  hedgehog: { back: (v) => `<path d="M-36 -16L-29 -23L-41 -31L-30 -37L-38 -49L-26 -49L-28 -63L-16 -58L-11 -72L-1 -62L9 -73L14 -59L27 -64L25 -50L38 -50L30 -38L41 -32L29 -24L36 -16L24 2H-24Z" fill="${v.dark}"/>` },
  unicorn: { back: (v) => `<path d="M-22 -46Q-27 -68 -18 -70Q-9 -66 -8 -57M22 -46Q27 -68 18 -70Q9 -66 8 -57" fill="${v.fur}"/><path d="M-6 -57L0 -88L6 -57" fill="#ffd34f"/><path d="M-3 -67l7 -4M-2 -75l4 -3" stroke="#e8a92e" stroke-width="2"/>
    <path d="M20 -56Q42 -50 34 -32Q46 -18 30 -6Q34 -22 22 -30Z" fill="#ff9ecb"/><path d="M20 -50Q36 -42 27 -28Q36 -16 25 -8Q26 -22 18 -30Z" fill="#a98bf0"/>`,
    front: () => `<path d="M-15 -53Q-4 -66 12 -56Q2 -56 -4 -46Q-8 -52 -15 -53" fill="#ff9ecb"/>` },
};

export function drawVisitor(visitor) {
  const { back, front, plain } = parts[visitor.id];
  const eyeHeight = visitor.id === "frog" ? -57 : -39;
  return `${back(visitor)}
    <ellipse cy="-9" rx="19" ry="14" fill="${visitor.fur}"/><ellipse cy="-7" rx="11" ry="9" fill="#fff" opacity=".55"/>
    <ellipse cx="-10" cy="3" rx="8" ry="5" fill="${visitor.dark}"/><ellipse cx="10" cy="3" rx="8" ry="5" fill="${visitor.dark}"/>
    <ellipse cy="-37" rx="28" ry="24" fill="${visitor.fur}"/>${front?.(visitor) ?? ""}
    <g fill="#3a2030"><circle cx="-12" cy="${eyeHeight}" r="4"/><circle cx="12" cy="${eyeHeight}" r="4"/></g>
    <g fill="#fff"><circle cx="-10.7" cy="${eyeHeight - 1.5}" r="1.4"/><circle cx="13.3" cy="${eyeHeight - 1.5}" r="1.4"/></g>
    <g fill="#ff7f9f" opacity=".6"><ellipse cx="-19" cy="-30" rx="5" ry="3.2"/><ellipse cx="19" cy="-30" rx="5" ry="3.2"/></g>
    ${plain ? "" : '<path d="M-2.5 -33h5l-2.5 3z" fill="#3a2030"/><path d="M-5 -28Q-2.5 -25 0 -28Q2.5 -25 5 -28" fill="none" stroke="#3a2030" stroke-width="1.8" stroke-linecap="round"/>'}`;
}
