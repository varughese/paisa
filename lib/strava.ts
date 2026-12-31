export type Run = { id: string; date: string; miles: number };

type Activity = {
  id: number;
  id_str?: string;
  sport_type: string;
  start_date: string;
  distance: number;
};

// Convert timestamps in the same local zone that determines Paisa's reset.
export async function fetchRuns(
  token: string,
  start: string,
  today: string,
): Promise<Run[]> {
  const from = new Date(start + "T00:00:00");
  const through = new Date(today + "T00:00:00");
  through.setDate(through.getDate() + 1);
  const runs = new Map<string, Run>();
  const limit = 100;
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({
      after: String(from.getTime() / 1000 - 1),
      before: String(through.getTime() / 1000),
      per_page: String(limit),
      page: String(page),
    });
    const res = await fetch(
      "https://www.strava.com/api/v3/athlete/activities?" + params,
      {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        redirect: "error",
      },
    );
    if (res.status === 429)
      throw new Error("Strava’s request limit was reached. Try again later.");
    if (!res.ok)
      throw new Error(
        "Check that your Strava access token is current and has activity:read permission.",
      );
    const rows: Activity[] = await res.json();
    for (const activity of rows) {
      if (!["Run", "TrailRun", "VirtualRun"].includes(activity.sport_type))
        continue;
      const at = new Date(activity.start_date);
      if (
        !(at >= from && at < through) ||
        !Number.isFinite(activity.distance) ||
        activity.distance <= 0
      )
        continue;
      const id = "strava:" + (activity.id_str ?? activity.id);
      const date = [
        at.getFullYear(),
        String(at.getMonth() + 1).padStart(2, "0"),
        String(at.getDate()).padStart(2, "0"),
      ].join("-");
      runs.set(id, { id, date, miles: activity.distance / 1609.344 });
    }
    if (rows.length < limit) return [...runs.values()];
  }
}
