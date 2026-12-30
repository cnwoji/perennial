// Run the app with a made up user, so you can look around a full garden.
// Nothing is saved. It all disappears when you stop the demo.
import { createApp } from "../server/app.js";
import { hashPassword } from "../server/auth.js";
import { openDatabase } from "../server/database.js";
import { addDays, localToday } from "../public/cycle.js";

const username = "demo";
const password = "demo-garden";
const db = openDatabase(":memory:");
const user = db.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)")
  .run(username, await hashPassword(password));

const save = db.prepare(
  "INSERT INTO entries (user_id, day, flow, mood, energy, symptoms, note) VALUES (?, ?, ?, ?, ?, ?, ?)");
const flowByDay = [3, 4, 3, 2, 1];
const cycleLengths = [28, 30, 27, 29];
// Set DEMO_DAY to see another season, such as 3, 10 or 25
const daysIntoCycle = Number(process.env.DEMO_DAY) || 17;

// Start four cycles ago and fill in most days up to today
let start = addDays(localToday(), -(cycleLengths.reduce((a, b) => a + b) + daysIntoCycle - 1));
for (const length of [...cycleLengths, daysIntoCycle]) {
  for (let i = 0; i < length; i++) {
    const today = start === addDays(localToday(), 1 - daysIntoCycle) && i === daysIntoCycle - 1;
    if (today || (i > 5 && i % 6 === 5)) continue;
    const early = ["tender", "low", "calm", "meh"];
    const middle = ["joyful", "calm", "joyful", "tender"];
    const late = ["calm", "stormy", "meh", "low", "joyful"];
    const mood = i < 5 ? early[i % 4] : i < 17 ? middle[i % 4] : late[i % 5];
    const energy = i < 4 ? 2 : i < 17 ? 4 + (i % 2) : 2 + (i % 3);
    const symptoms = i < 2 ? ["cramps", "tired"] : i === 16 ? ["cravings"] : i > 22 ? ["bloating"] : [];
    save.run(user.lastInsertRowid, addDays(start, i), flowByDay[i] ?? 0, mood, energy, JSON.stringify(symptoms), "");
  }
  start = addDays(start, length);
}

const port = Number(process.env.PORT) || 3000;
createApp(db).listen(port, "127.0.0.1", () => {
  console.log(`Demo garden: http://localhost:${port}`);
  console.log(`Log in as "${username}" with the password "${password}"`);
});
