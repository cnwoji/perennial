import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { isDay } from "../public/cycle.js";
import { flows, moods, symptoms } from "../public/choices.js";
import {
  checkPassword, createLimiter, endSession, findUser, hashPassword, loginDays, startSession,
} from "./auth.js";

const publicFolder = join(import.meta.dirname, "..", "public");
const fileTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
};

// An error with a message that is safe to show the user
class UserError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Read the JSON a page sends. Anything too big is refused.
async function readBody(req) {
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new UserError(415, "Please send JSON.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 20000) throw new UserError(413, "That is too much to save at once.");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch { /* handled below */ }
  throw new UserError(400, "That request could not be read.");
}

function wholeNumber(value, min, max, name) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new UserError(400, `${name} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

function realDay(day) {
  // Allow one extra day because time zones differ
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (!isDay(day)) throw new UserError(400, "That date is not valid.");
  if (day > tomorrow) throw new UserError(400, "You can only log today or earlier.");
  return day;
}

// Only keep choices the app knows about
function cleanEntry(body) {
  const mood = body.mood ?? null;
  const picked = body.symptoms ?? [];
  const note = body.note ?? "";
  if (mood !== null && !moods.some((m) => m.id === mood)) throw new UserError(400, "Unknown mood.");
  if (!Array.isArray(picked) || picked.some((id) => !symptoms.some((s) => s.id === id))) {
    throw new UserError(400, "Unknown symptom.");
  }
  if (typeof note !== "string" || note.length > 1000) {
    throw new UserError(400, "Notes can be up to 1,000 characters.");
  }
  return {
    flow: wholeNumber(body.flow ?? 0, 0, flows.length - 1, "Flow"),
    mood,
    energy: wholeNumber(body.energy ?? 3, 1, 5, "Energy"),
    symptoms: [...new Set(picked)],
    note: note.trim(),
  };
}

const showUser = (user) => ({
  username: user.username,
  cycleLength: user.cycle_length,
  periodLength: user.period_length,
  lastStart: user.last_start,
});

export function createApp(db, { secure = false } = {}) {
  const loginLimit = createLimiter(8, 15 * 60000);
  const signupLimit = createLimiter(20, 60 * 60000);

  const cookie = (token, days) =>
    `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${days * 86400}${secure ? "; Secure" : ""}`;

  const getEntries = (userId) =>
    db.prepare("SELECT day, flow, mood, energy, symptoms, note FROM entries WHERE user_id = ? ORDER BY day")
      .all(userId)
      .map((row) => ({ ...row, symptoms: JSON.parse(row.symptoms) }));

  // Pages anyone can use
  const openRoutes = {
    "POST /api/register": async ({ req, res, body }) => {
      const address = req.socket.remoteAddress;
      if (signupLimit.blocked(address)) throw new UserError(429, "Too many new accounts. Try again in an hour.");
      const { username, password } = body;
      if (typeof username !== "string" || !/^[a-z0-9_-]{3,24}$/i.test(username)) {
        throw new UserError(400, "Usernames need 3 to 24 letters, numbers, dashes or underscores.");
      }
      if (typeof password !== "string" || password.length < 10 || password.length > 200) {
        throw new UserError(400, "Passwords need at least 10 characters.");
      }
      signupLimit.add(address);
      const hash = await hashPassword(password);
      const added = db.prepare("INSERT OR IGNORE INTO users (username, password_hash) VALUES (?, ?)")
        .run(username.toLowerCase(), hash);
      if (!added.changes) throw new UserError(409, "That username is taken.");
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(added.lastInsertRowid);
      res.setHeader("Set-Cookie", cookie(startSession(db, user.id), loginDays));
      return showUser(user);
    },

    "POST /api/login": async ({ res, body }) => {
      const username = String(body.username ?? "").toLowerCase().slice(0, 50);
      const password = String(body.password ?? "").slice(0, 200);
      if (loginLimit.blocked(username)) throw new UserError(429, "Too many tries. Wait 15 minutes, then try again.");
      loginLimit.add(username);
      const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
      const correct = await checkPassword(password, user?.password_hash);
      if (!user || !correct) throw new UserError(401, "That username and password do not match.");
      loginLimit.clear(username);
      res.setHeader("Set-Cookie", cookie(startSession(db, user.id), loginDays));
      return showUser(user);
    },

    "POST /api/logout": async ({ res, token }) => {
      endSession(db, token);
      res.setHeader("Set-Cookie", cookie("", 0));
      return { ok: true };
    },
  };

  // Pages that need a login. Every query uses the id of the person logged in.
  const privateRoutes = {
    "GET /api/me": async ({ user }) => showUser(user),

    "GET /api/entries": async ({ user }) => getEntries(user.id),

    "PUT /api/settings": async ({ user, body }) => {
      const cycle = wholeNumber(body.cycleLength, 20, 60, "Cycle length");
      const period = wholeNumber(body.periodLength, 1, 12, "Period length");
      const lastStart = body.lastStart ? realDay(body.lastStart) : null;
      db.prepare("UPDATE users SET cycle_length = ?, period_length = ?, last_start = ? WHERE id = ?")
        .run(cycle, period, lastStart, user.id);
      return { ...showUser(user), cycleLength: cycle, periodLength: period, lastStart };
    },

    "GET /api/export": async ({ user, res }) => {
      res.setHeader("Content-Disposition", 'attachment; filename="perennial-data.json"');
      return { ...showUser(user), entries: getEntries(user.id) };
    },

    "DELETE /api/account": async ({ user, res, body }) => {
      const name = `delete ${user.id}`;
      if (loginLimit.blocked(name)) throw new UserError(429, "Too many tries. Wait 15 minutes, then try again.");
      loginLimit.add(name);
      if (!(await checkPassword(String(body.password ?? "").slice(0, 200), user.password_hash))) {
        throw new UserError(403, "That password is not right.");
      }
      db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
      res.setHeader("Set-Cookie", cookie("", 0));
      return { ok: true };
    },
  };

  // Save or remove one day
  async function changeEntry({ user, method, day, req }) {
    realDay(day);
    if (method === "DELETE") {
      db.prepare("DELETE FROM entries WHERE user_id = ? AND day = ?").run(user.id, day);
      return { ok: true };
    }
    const entry = cleanEntry(await readBody(req));
    db.prepare(`
      INSERT INTO entries (user_id, day, flow, mood, energy, symptoms, note) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, day) DO UPDATE SET
        flow = excluded.flow, mood = excluded.mood, energy = excluded.energy,
        symptoms = excluded.symptoms, note = excluded.note
    `).run(user.id, day, entry.flow, entry.mood, entry.energy, JSON.stringify(entry.symptoms), entry.note);
    return { day, ...entry };
  }

  async function handleApi(req, res, path) {
    res.setHeader("Cache-Control", "no-store");
    const { method } = req;
    const token = req.headers.cookie?.match(/(?:^|;\s*)session=([a-f0-9]{64})/)?.[1];

    // Stop other websites from making changes for a logged in user
    if (method !== "GET" && req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") {
      throw new UserError(403, "That request came from another site.");
    }

    const name = `${method} ${path}`;
    const hasBody = method === "POST" || method === "PUT" || name === "DELETE /api/account";
    if (openRoutes[name]) return openRoutes[name]({ req, res, token, body: await readBody(req) });

    const user = findUser(db, token);
    if (!user) throw new UserError(401, "Please log in.");
    const day = path.match(/^\/api\/entries\/([^/]+)$/)?.[1];
    if (day && (method === "PUT" || method === "DELETE")) return changeEntry({ user, method, day, req });
    if (!privateRoutes[name]) throw new UserError(404, "Not found.");
    return privateRoutes[name]({ user, res, body: hasBody ? await readBody(req) : {} });
  }

  // Send the page, styles and scripts. Only plain file names are allowed.
  async function sendFile(req, res, path) {
    const name = path === "/" ? "index.html" : path.slice(1);
    const type = fileTypes[extname(name)];
    if (req.method !== "GET" || !type || !/^(fonts\/)?[a-z-]+\.[a-z]+$/.test(name)) throw new UserError(404, "Not found.");
    try {
      const file = await readFile(join(publicFolder, name));
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Content-Type", type);
      res.end(file);
    } catch {
      throw new UserError(404, "Not found.");
    }
  }

  return createServer(async (req, res) => {
    // Only run our own code, and never show the app inside another site
    res.setHeader("Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (secure) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    try {
      const path = req.url.split("?")[0];
      if (!path.startsWith("/api/")) return await sendFile(req, res, path);
      const result = await handleApi(req, res, path);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(result));
    } catch (error) {
      if (!(error instanceof UserError)) console.error(error);
      res.statusCode = error.status ?? 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: error.status ? error.message : "Something went wrong. Please try again." }));
    }
  });
}
