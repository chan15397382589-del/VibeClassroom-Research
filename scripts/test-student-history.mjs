import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import nextServer from "next/server.js";

// Exercise the actual GET handlers and Supabase query builder with an in-memory classroom.
const { NextRequest } = nextServer;
const owner = "sample-student";
const html = "<html>" + "x".repeat(32000) + "</html>";
const data = {
  conversations: [{ user_id: owner, id: "a", title: "甲", html_code: html, updated_at: "2026-01-02" },
    { user_id: owner, id: "b", title: "乙", html_code: null, updated_at: "2026-01-01" }],
  game_snapshots: [{ user_id: owner, id: "s1", conversation_id: "a", html_code: html, created_at: "2026-01-02" }],
  messages: Array.from({ length: 1004 }, (_, id) => ({ id, user_id: owner, session_id: "a" })),
};
const queries = [];
const db = createClient("http://127.0.0.1", "local-only", { global: { fetch: async input => {
  const { pathname, searchParams: q } = new URL(input);
  if (pathname === "/auth/v1/user") return Response.json({ id: owner });
  const table = pathname.split("/").at(-1);
  assert.ok(table in data);
  assert.equal(q.get("user_id"), "eq." + owner);
  const fields = q.get("select");
  queries.push({ table, fields });
  let rows = data[table];
  if (q.has("id")) rows = rows.filter(row => "eq." + row.id === q.get("id"));
  if (q.has("html_code")) rows = rows.filter(row => row.html_code);
  const offset = Number(q.get("offset") || 0);
  rows = rows.slice(offset, offset + Number(q.get("limit") || 1000));
  return Response.json(fields === "*" ? rows : rows.map(row =>
    Object.fromEntries(fields.split(",").map(key => [key, row[key]]))));
} } });

globalThis.historyFixture = db;
const require = createRequire(import.meta.url);
const hook = registerHooks({ resolve(spec, context, next) {
  if (spec === "@/lib/deepseek") return { shortCircuit: true, url: "data:text/javascript,export const supabaseAdmin=globalThis.historyFixture" };
  if (spec === "next/server") return next(pathToFileURL(require.resolve("next/server.js")).href, context);
  return next(spec, context);
} });
try {
  const sessions = await import("../src/app/api/student/sessions/route.ts");
  const games = await import("../src/app/api/student/game-snapshots/route.ts");
  const read = (handler, query, signed = true) => handler.GET(new NextRequest("http://localhost/history?" + query, {
    headers: signed ? { Authorization: "Bearer local-test" } : {},
  }));
  for (const handler of [sessions, games]) assert.equal((await read(handler, "view=summary", false)).status, 401);
  const list = await (await read(sessions, "view=summary")).json();
  const snapshots = await (await read(games, "view=summary")).json();
  assert.deepEqual(list.map(row => [row.id, row.has_game, row.message_count]), [["a", true, 1004], ["b", false, 0]]);
  assert.deepEqual(snapshots, [{ id: "s1", conversation_id: "a", created_at: "2026-01-02" }]);
  assert.ok(queries.every(q => q.fields !== "*" && !q.fields.includes("html_code")));
  assert.equal((await (await read(sessions, "id=a")).json()).html_code, html);
  assert.equal((await (await read(games, "id=s1")).json()).html_code, html);
  assert.equal((await read(games, "id=missing")).status, 404);
  assert.equal((await read(sessions, "id=missing")).status, 404);
  const full = await (await read(sessions, "")).json();
  const versions = await (await read(games, "")).json();
  assert.equal(full[0].html_code, html);
  assert.equal(versions[0].html_code, html);
  const size = value => Buffer.byteLength(JSON.stringify(value));
  console.log("History indexes and selected games verified; synthetic list bytes", size([full, versions]), "->", size([list, snapshots]));
} finally {
  hook.deregister();
  delete globalThis.historyFixture;
}
