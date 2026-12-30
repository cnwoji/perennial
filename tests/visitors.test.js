import test from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../public/cycle.js";
import { findFriends, visitorFor, visitors } from "../public/visitors.js";

const year = Array.from({ length: 365 }, (_, i) => ({ day: addDays("2026-01-01", i) }));

test("the visitor stays the same all day", () => {
  assert.equal(visitorFor("rose", "2026-01-01"), visitorFor("rose", "2026-01-01"));
});

test("everyone visits within a year, and the unicorn is rare", () => {
  for (const name of ["rose", "iris", "demo"]) {
    const friends = findFriends(name, year);
    assert.ok(friends.every((friend) => friend.visits > 0));
    const unicorn = friends.find((friend) => friend.rare);
    assert.ok(friends.every((friend) => friend === unicorn || friend.visits > unicorn.visits));
  }
});

test("new people start with no friends yet", () => {
  assert.equal(findFriends("rose", []).length, visitors.length);
  assert.ok(findFriends("rose", []).every((friend) => friend.visits === 0));
});
