import { flows, moods, symptoms } from "./choices.js";
import { addDays, findPatterns, isDay, localToday, phaseFor, readCycle } from "./cycle.js";
import { getForecast } from "./forecast.js";
import { drawVisitor, findFriends, visitorFor } from "./visitors.js";
import { burst, drawGarden, drawPastGarden, drawPlant, followPointer, showDate } from "./garden.js";

const $ = (id) => document.getElementById(id);
const phaseNames = { rest: "Resting", sprout: "Sprouting", bloom: "Blooming", shed: "Shedding leaves" };
const phaseFacts = { rest: "Period", sprout: "After your period", bloom: "Around ovulation", shed: "Before your period" };
const energyWords = ["", "Wilted", "Drooping", "Steady", "Perky", "Full sun"];

let user = null;
let entries = [];
let selected = localToday();
let changed = false;
let making = false;
let settingUp = false;
let justPlanted = null;

// Talk to the server
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the garden right now. Check your connection.");
  }
  const data = await res.json();
  if (res.ok) return data;
  // The login ran out, so go back to the first page
  if (res.status === 401 && user) leave();
  throw new Error(data.error);
}

const currentCycle = () => readCycle(entries, user, localToday());
const entryFor = (day) => entries.find((entry) => entry.day === day);

/* Moving between pages */

function showView() {
  const wanted = location.hash.slice(1);
  const view = !user ? "welcome" : ["today", "gardens", "settings"].includes(wanted) ? wanted : "today";
  for (const section of document.querySelectorAll(".view")) section.hidden = section.id !== view;
  document.body.classList.toggle("on-page", view === "gardens" || view === "settings");
  $("menu").hidden = !user;
  for (const link of $("menu").children) {
    if (link.hash === `#${view}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (view === "welcome") showWelcome();
  if (view === "today") showToday();
  if (view === "gardens") showGardens();
  if (view === "settings") showSettings();
}

async function enter(account) {
  user = account;
  entries = await api("GET", "/entries");
  selected = localToday();
  changed = false;
}

function leave() {
  user = null;
  entries = [];
  changed = false;
  settingUp = false;
  $("note").value = "";
  location.hash = "";
  showView();
}

/* Log in and sign up */

// A made up garden for the first page
function showWelcome() {
  document.body.dataset.phase = "bloom";
  const today = localToday();
  const start = addDays(today, -23);
  const sample = Array.from({ length: 24 }, (_, i) => ({
    day: addDays(start, i), flow: i < 4 ? 2 : 0, mood: moods[(i * 5 + (i >> 2)) % 6].id, energy: 2 + ((i * 7) % 4), symptoms: [],
  }));
  drawGarden($("welcome-garden"), { cycle: { start, length: 24, phase: "bloom" }, entries: sample, today });
  // These plants are only for show
  for (const spot of $("welcome-garden").querySelectorAll(".spot")) spot.removeAttribute("tabindex");
}

$("account-switch").onclick = () => {
  making = !making;
  $("account-title").textContent = making ? "Start your garden" : "Welcome back";
  $("account-button").textContent = making ? "Make my account" : "Log in";
  $("account-switch").textContent = making ? "Have an account? Log in" : "New here? Make an account";
  $("account-help").hidden = !making;
  $("account-error").textContent = "";
  $("password").autocomplete = making ? "new-password" : "current-password";
  if (making) $("password").minLength = 10;
  else $("password").removeAttribute("minlength");
  // The form changed height, so draw the garden again to fit
  showWelcome();
};

$("account-form").onsubmit = async (event) => {
  event.preventDefault();
  $("account-button").disabled = true;
  $("account-error").textContent = "";
  try {
    await enter(await api("POST", making ? "/register" : "/login", {
      username: $("username").value.trim(), password: $("password").value,
    }));
    $("account-form").reset();
    // New people go to settings first, to add their usual dates
    settingUp = making;
    location.hash = making ? "settings" : "today";
    showView();
  } catch (error) {
    $("account-error").textContent = error.message;
  }
  $("account-button").disabled = false;
};

/* Today */

function showToday() {
  const cycle = currentCycle();
  const forecast = getForecast(cycle, findPatterns(entries, cycle));
  document.body.dataset.phase = cycle.phase;
  const hour = new Date().getHours();
  const hello = hour < 5 || hour > 17 ? "Good evening" : hour < 12 ? "Good morning" : "Good afternoon";
  $("cycle-day").textContent = `${hello}, ${user.username}${cycle.day ? `. Day ${cycle.day}, ${phaseNames[cycle.phase].toLowerCase()}` : ""}`;
  $("forecast-title").textContent = forecast.title;
  $("forecast-text").textContent = forecast.text;
  const visitor = visitorFor(user.username, localToday());
  $("visitor-text").textContent = entryFor(localToday())
    ? `${visitor.name} loves your garden today.`
    : `${visitor.name} is visiting! Log today to add them to your friends.`;
  drawGarden($("garden"), { cycle, entries, today: localToday(), selected, justPlanted, visitor });
  justPlanted = null;
  showNext(cycle);
  if (!changed) fillForm();
}

function showNext(cycle) {
  if (!cycle.next) {
    $("next").innerHTML = `<h2>Next period</h2><p>Log the days you have flow, or add the first day of your last period, and your dates will show up here.</p><a class="main-button" href="#settings">Add my dates</a>`;
    return;
  }
  // Count how many days each phase takes
  const counts = { rest: 0, sprout: 0, bloom: 0, shed: 0 };
  for (let day = 1; day <= cycle.length; day++) counts[phaseFor(day, cycle.length, user.periodLength)] += 1;
  const names = Object.keys(counts).filter((name) => counts[name]);
  const spot = Math.min(94, Math.max(6, ((cycle.day - 0.5) / cycle.length) * 100));
  const away = cycle.daysAway;
  const when = away > 0 ? `in about ${away} ${away === 1 ? "day" : "days"}` : away === 0 ? "today" : "a little while ago";
  const source = cycle.lengths.length
    ? `Based on your last ${cycle.lengths.length === 1 ? "cycle" : `${Math.min(6, cycle.lengths.length)} cycles`}, about ${cycle.length} days.`
    : `Based on the ${cycle.length} days in your settings.`;
  $("next").innerHTML = `
    <h2>Next period</h2>
    <p class="big">${showDate(cycle.next.early)} to ${showDate(cycle.next.late)}</p>
    <p>Most likely ${showDate(cycle.next.likely)}, ${when}. ${source}</p>
    <div class="path" aria-hidden="true">${names.map((name) => `<span style="flex:${counts[name]}" class="${name === cycle.phase ? "now" : ""}"></span>`).join("")}<b style="left:${spot}%">Day ${cycle.day}</b></div>
    <ul class="phases">${names.map((name) => `<li class="${name === cycle.phase ? "now" : ""}"><span>${phaseNames[name]}</span><span>${phaseFacts[name]}</span></li>`).join("")}</ul>`;
}

/* Logging a day */

function buildForm() {
  $("moods").innerHTML = moods.map((mood) => `
    <label class="pick"><input type="checkbox" name="mood" value="${mood.id}">
    <svg viewBox="-45 -108 90 116" aria-hidden="true">${drawPlant({ mood: mood.id, energy: 3, flow: 0, symptoms: [] })}</svg>${mood.label}</label>`).join("");
  $("flows").innerHTML = flows.map((name, i) => `
    <label class="pick"><input type="radio" name="flow" value="${i}">${name}</label>`).join("");
  $("symptoms").innerHTML = symptoms.map((symptom) => `
    <label class="pick"><input type="checkbox" name="symptom" value="${symptom.id}">${symptom.label}</label>`).join("");
}

function fillForm() {
  const today = localToday();
  const saved = entryFor(selected);
  const entry = saved ?? { flow: 0, mood: null, energy: 3, symptoms: [], note: "" };
  $("day-title").textContent = selected === today ? "Today"
    : selected === addDays(today, -1) ? "Yesterday" : showDate(selected, { weekday: "short", month: "short", day: "numeric" });
  $("day-input").value = selected;
  $("day-input").max = today;
  $("day-after").disabled = selected >= today;
  for (const box of document.getElementsByName("mood")) box.checked = box.value === entry.mood;
  for (const box of document.getElementsByName("flow")) box.checked = Number(box.value) === entry.flow;
  for (const box of document.getElementsByName("symptom")) box.checked = entry.symptoms.includes(box.value);
  $("energy").value = entry.energy;
  $("note").value = entry.note;
  $("day-save").textContent = saved ? "Save changes" : "Plant this day";
  $("day-clear").hidden = !saved;
  showEnergy();
}

function showEnergy() {
  const word = energyWords[$("energy").value];
  $("energy-text").textContent = word;
  $("energy").setAttribute("aria-valuetext", word);
}

async function saveDay() {
  const picked = (name) => [...document.getElementsByName(name)].filter((box) => box.checked).map((box) => box.value);
  const isNew = !entryFor(selected);
  $("day-save").disabled = true;
  try {
    const entry = await api("PUT", `/entries/${selected}`, {
      flow: Number(picked("flow")[0] ?? 0),
      mood: picked("mood")[0] ?? null,
      energy: Number($("energy").value),
      symptoms: picked("symptom"),
      note: $("note").value,
    });
    entries = [...entries.filter((old) => old.day !== entry.day), entry].sort((a, b) => (a.day < b.day ? -1 : 1));
    changed = false;
    justPlanted = entry.day;
    $("day-status").textContent = isNew ? "Planted. Your garden just grew." : "Saved.";
    return true;
  } catch (error) {
    $("day-status").textContent = error.message;
    return false;
  } finally {
    $("day-save").disabled = false;
  }
}

// Save unfinished changes before moving to another day
async function pickDay(day) {
  if (!isDay(day) || day > localToday()) return fillForm();
  if (day === selected) return;
  if (changed && !(await saveDay())) return;
  selected = day;
  $("day-status").textContent = "";
  showToday();
}

$("day-form").oninput = (event) => {
  if (event.target.id === "day-input") return;
  changed = true;
  $("day-status").textContent = "";
  // Only one mood at a time, but tapping it again clears it
  if (event.target.name === "mood" && event.target.checked) {
    for (const box of document.getElementsByName("mood")) box.checked = box === event.target;
  }
  showEnergy();
};
$("day-form").onsubmit = async (event) => {
  event.preventDefault();
  if (!(await saveDay())) return;
  showToday();
  $("garden").scrollIntoView({ block: "start" });
  burst($("garden"), `[data-day="${selected}"]`);
  greetVisitor();
};
$("day-before").onclick = () => pickDay(addDays(selected, -1));
$("day-after").onclick = () => pickDay(addDays(selected, 1));
$("day-input").onchange = (event) => pickDay(event.target.value);
$("day-clear").onclick = async () => {
  if (!confirm("Clear everything you logged for this day?")) return;
  try {
    await api("DELETE", `/entries/${selected}`);
    entries = entries.filter((entry) => entry.day !== selected);
    changed = false;
    showToday();
    $("day-status").textContent = "Cleared.";
  } catch (error) {
    $("day-status").textContent = error.message;
  }
};

// The visitor does a little hop
function greetVisitor() {
  const visitor = $("garden").querySelector(".visitor");
  visitor.classList.add("hello");
  setTimeout(() => visitor.classList.remove("hello"), 1000);
}

// Tap a plant to open that day
async function tapGarden(event) {
  if (event.target.closest?.(".visitor")) {
    $("visitor-text").textContent = visitorFor(user.username, localToday()).says;
    burst($("garden"), ".visitor");
    return greetVisitor();
  }
  const day = event.target.closest?.(".spot")?.dataset.day;
  if (!day) return;
  await pickDay(day);
  burst($("garden"), `[data-day="${day}"]`);
  $("garden").querySelector(`[data-day="${day}"]`)?.focus({ preventScroll: true });
}
$("garden").onclick = tapGarden;
$("garden").onkeydown = (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  tapGarden(event);
};

/* Past gardens */

function showGardens() {
  const cycle = currentCycle();
  document.body.dataset.phase = cycle.phase;
  $("friends").innerHTML = findFriends(user.username, entries).map((friend) => `
    <li class="${friend.visits ? "" : "unmet"}"><svg viewBox="-48 -96 96 106" aria-hidden="true">${drawVisitor(friend)}</svg>
    ${friend.visits ? friend.name : "Not met yet"}<small>${friend.visits ? `${friend.visits} ${friend.visits === 1 ? "visit" : "visits"}` : friend.rare ? "Very rare" : "Keep planting"}</small></li>`).join("");
  if (!cycle.lengths.length) {
    $("history").innerHTML = "<p>Your first finished cycle will show up here as its own little garden. Keep planting.</p>";
    return;
  }
  const days = cycle.lengths.map((past) => past.days);
  const counts = moods.map((mood) => ({ ...mood, count: entries.filter((entry) => entry.mood === mood.id).length }));
  const top = counts.reduce((a, b) => (b.count > a.count ? b : a));
  $("history").innerHTML = `
    <div class="facts">
      <div><b>${cycle.length} days</b>Usual cycle</div>
      <div><b>${Math.min(...days)} to ${Math.max(...days)}</b>Shortest and longest cycle, in days</div>
      <div><b>${top.count ? top.plant : "None yet"}</b>${top.count ? `Your most grown plant (${top.label.toLowerCase()})` : "Your most grown plant"}</div>
    </div>
    ${cycle.lengths.toReversed().map((past) => `<article class="past">
      <h2><span>${showDate(past.start)} to ${showDate(addDays(past.start, past.days - 1))}</span><span>${past.days} days</span></h2>
      ${drawPastGarden(entries, past.start, past.days)}</article>`).join("")}`;
}

/* Settings */

function showSettings() {
  document.body.dataset.phase = currentCycle().phase;
  $("settings-title").textContent = settingUp ? "Let's set up your garden" : "Settings";
  $("settings-name").textContent = `Logged in as ${user.username}`;
  $("settings-status").textContent = "";
  $("last-start").value = user.lastStart ?? "";
  $("last-start").max = localToday();
  $("cycle-length").value = user.cycleLength;
  $("period-length").value = user.periodLength;
}

$("settings-form").onsubmit = async (event) => {
  event.preventDefault();
  try {
    user = await api("PUT", "/settings", {
      cycleLength: Number($("cycle-length").value),
      periodLength: Number($("period-length").value),
      lastStart: $("last-start").value || null,
    });
    settingUp = false;
    location.hash = "today";
  } catch (error) {
    $("settings-status").textContent = error.message;
  }
};

$("logout").onclick = async () => {
  try {
    await api("POST", "/logout", {});
    leave();
  } catch (error) {
    $("settings-status").textContent = error.message;
  }
};

$("delete-form").onsubmit = async (event) => {
  event.preventDefault();
  $("delete-error").textContent = "";
  try {
    await api("DELETE", "/account", { password: $("delete-password").value });
    leave();
  } catch (error) {
    $("delete-error").textContent = error.message;
  }
  $("delete-form").reset();
};

/* Start the app */

buildForm();
followPointer($("garden"));
followPointer($("welcome-garden"));
addEventListener("hashchange", () => { showView(); scrollTo({ top: 0, behavior: "instant" }); });
addEventListener("beforeunload", (event) => { if (changed) event.preventDefault(); });

// Redraw when the window changes width
let width = innerWidth;
let waiting;
addEventListener("resize", () => {
  if (innerWidth === width) return;
  width = innerWidth;
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    if (!$("welcome").hidden) showWelcome();
    if (!$("today").hidden) showToday();
  }, 150);
});

try {
  await enter(await api("GET", "/me"));
} catch {
  user = null;
}
showView();
