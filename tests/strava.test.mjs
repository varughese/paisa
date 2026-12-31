import test from "node:test";
import assert from "node:assert/strict";
import { fetchRuns } from "../lib/strava.ts";

test("reads only runs in the current period, converts meters and deduplicates across pages", async (t) => {
  const row = {
    id: 123,
    sport_type: "Run",
    start_date: "2026-12-28T00:00:00",
    distance: 1609.344,
  };
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    const dest = new URL(url);
    assert.equal(dest.origin, "https://www.strava.com");
    assert.equal(dest.pathname, "/api/v3/athlete/activities");
    assert.equal(init.headers.Authorization, "Bearer test");
    assert.equal(init.method ?? "GET", "GET");
    assert.equal(
      dest.searchParams.get("after"),
      String(new Date(2026, 11, 28).getTime() / 1000 - 1),
    );
    if (dest.searchParams.get("page") === "1")
      return Response.json(Array(100).fill(row));
    return Response.json([
      row,
      { ...row, id: 124, sport_type: "Ride" },
      { ...row, id: 125, start_date: "2026-12-27T23:59:59" },
      { ...row, id: 126, sport_type: "TrailRun", distance: 3218.688 },
      { ...row, id: 127, start_date: "2027-01-01T00:00:00" },
    ]);
  });
  const found = await fetchRuns("test", "2026-12-28", "2026-12-31");
  assert.equal(mock.mock.callCount(), 2);
  assert.deepEqual(found, [
    { id: "strava:123", date: "2026-12-28", miles: 1 },
    { id: "strava:126", date: "2026-12-28", miles: 2 },
  ]);
});

test("reports expired or insufficient Strava permission", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 401 }),
  );
  await assert.rejects(
    fetchRuns("test", "2026-12-28", "2026-12-31"),
    /activity:read/,
  );
});
