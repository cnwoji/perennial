import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import { openDatabase } from "../server/database.js";

const db = openDatabase(":memory:");
const app = createApp(db);
const password = "a-long-test-password";
let address;

before(async () => {
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  address = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app.closeAllConnections(); app.close(); });

async function call(method, path, body, cookie, headers = {}) {
  const res = await fetch(address + path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie && { Cookie: cookie }), ...headers },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, cookie: res.headers.get("set-cookie"), data: await res.json().catch(() => null) };
}

async function newUser(username) {
  const { cookie } = await call("POST", "/api/register", { username, password });
  return cookie.split(";")[0];
}

test("you must log in to see entries", async () => {
  assert.equal((await call("GET", "/api/entries")).status, 401);
  assert.equal((await call("PUT", "/api/entries/2026-01-01", { flow: 3 })).status, 401);
});

test("people can only see and change their own days", async () => {
  const rose = await newUser("rose");
  const iris = await newUser("iris");
  await call("PUT", "/api/entries/2026-01-01", { flow: 3, note: "private" }, rose);
  assert.deepEqual((await call("GET", "/api/entries", null, iris)).data, []);

  await call("PUT", "/api/entries/2026-01-01", { flow: 0, note: "mine" }, iris);
  await call("DELETE", "/api/entries/2026-01-01", null, iris);
  const roseDays = (await call("GET", "/api/entries", null, rose)).data;
  assert.equal(roseDays.length, 1);
  assert.equal(roseDays[0].note, "private");
});

test("passwords and login tokens are never saved as plain text", async () => {
  const cookie = await newUser("violet");
  const saved = JSON.stringify([
    db.prepare("SELECT * FROM users").all(), db.prepare("SELECT * FROM sessions").all(),
  ]);
  assert.ok(!saved.includes(password));
  assert.ok(!saved.includes(cookie.split("=")[1]));
});

test("logging out ends the login", async () => {
  const cookie = await newUser("lily");
  assert.equal((await call("GET", "/api/me", null, cookie)).status, 200);
  await call("POST", "/api/logout", {}, cookie);
  assert.equal((await call("GET", "/api/me", null, cookie)).status, 401);
});

test("the login cookie is hidden from scripts", async () => {
  const { cookie } = await call("POST", "/api/register", { username: "poppy", password });
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
});

test("bad accounts are refused", async () => {
  await newUser("daisy");
  assert.equal((await call("POST", "/api/register", { username: "Daisy", password })).status, 409);
  assert.equal((await call("POST", "/api/register", { username: "fern", password: "short" })).status, 400);
  assert.equal((await call("POST", "/api/register", { username: "<b>", password })).status, 400);
});

test("too many wrong passwords means a wait", async () => {
  await newUser("aster");
  for (let i = 0; i < 8; i++) {
    assert.equal((await call("POST", "/api/login", { username: "aster", password: "wrong" })).status, 401);
  }
  assert.equal((await call("POST", "/api/login", { username: "aster", password })).status, 429);
});

test("bad entries are refused", async () => {
  const cookie = await newUser("basil");
  const save = (day, body) => call("PUT", `/api/entries/${day}`, body, cookie);
  assert.equal((await save("2026-02-30", {})).status, 400);
  assert.equal((await save("2099-01-01", {})).status, 400);
  assert.equal((await save("2026-01-01", { flow: 9 })).status, 400);
  assert.equal((await save("2026-01-01", { mood: "<script>" })).status, 400);
  assert.equal((await save("2026-01-01", { symptoms: ["unknown"] })).status, 400);
  assert.equal((await save("2026-01-01", { note: "a".repeat(1001) })).status, 400);
});

test("other websites cannot make changes", async () => {
  const cookie = await newUser("clover");
  const result = await call("PUT", "/api/entries/2026-01-01", { flow: 1 }, cookie, { "Sec-Fetch-Site": "cross-site" });
  assert.equal(result.status, 403);
});

test("deleting an account removes everything", async () => {
  const cookie = await newUser("sage");
  const { id } = db.prepare("SELECT id FROM users WHERE username = 'sage'").get();
  await call("PUT", "/api/entries/2026-01-01", { flow: 3 }, cookie);
  assert.equal((await call("DELETE", "/api/account", { password: "wrong" }, cookie)).status, 403);
  assert.equal((await call("DELETE", "/api/account", { password }, cookie)).status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM entries WHERE user_id = ?").get(id).n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").get(id).n, 0);
});

test("the fonts can be opened", async () => {
  const res = await fetch(`${address}/fonts/delius.ttf`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "font/ttf");
});

test("private files cannot be opened", async () => {
  for (const path of ["/../package.json", "/..%2fserver%2fapp.js", "/data/perennial.db", "/fonts/../../package.json"]) {
    assert.equal((await call("GET", path)).status, 404);
  }
});
