import { symptoms } from "./choices.js";

// Short daily lines for each part of the cycle
const lines = {
  rest: [
    ["Soft rain, warm socks", "The garden is resting. You can too."],
    ["Cloudy with a chance of chocolate", "Low light today. Small plans count as plans."],
    ["A slow, cosy drizzle", "Roots grow in the quiet days."],
  ],
  sprout: [
    ["Clearing skies, fresh shoots", "Energy often starts to climb around now."],
    ["Bright spells ahead", "A good stretch for trying something new."],
    ["Light breeze, new leaves", "The garden is waking up."],
  ],
  bloom: [
    ["Full sun, petals open", "Many people feel their brightest around now."],
    ["Warm and wildly in bloom", "The garden is showing off. Feel free to join in."],
    ["Golden all day", "Your estimated fertile days are around here."],
  ],
  shed: [
    ["Golden light, falling leaves", "Things may start to slow down. Let them."],
    ["Gusty, with snacks by evening", "Moods can blow through quickly this week."],
    ["Long shadows, early night", "A good time to be gentle with yourself."],
  ],
};

export function getForecast(cycle, patterns) {
  if (!cycle.day) {
    return { title: "Your garden is ready", text: "Log a day below and watch your first plant grow." };
  }
  if (cycle.isLate) {
    return {
      title: "Taking the scenic route",
      text: "Your period is later than expected. Cycles shift for lots of reasons. If this is unusual for you, or you could be pregnant, a test or a doctor can help.",
    };
  }
  const options = lines[cycle.phase];
  const [title, text] = options[cycle.day % options.length];
  const pattern = patterns[0];
  if (!pattern) return { title, text };
  const name = symptoms.find((s) => s.id === pattern.id).label.toLowerCase();
  return { title, text: `${text} You logged ${name} around this day in ${pattern.cycles} past cycles.` };
}
