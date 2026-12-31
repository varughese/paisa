"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Loader2, LogOut, RefreshCw } from "lucide-react";
import { useLunchMoneyKey } from "@/hooks/use-lunch-money-key";
import { fetchComparison, fetchUser } from "@/lib/lunch-money-client";
import { demoComparison } from "@/lib/pace-demo";
import { dateKey } from "@/lib/pace";
import { PaisaHeader } from "@/components/pace/header";
import { Connection } from "@/components/pace/settings";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Report } from "./report";
import "@/components/pace/pace.css";
import "./compare.css";

const options = { revalidateOnFocus: false, shouldRetryOnError: false };

export function CompareDashboard() {
  const [token, connect] = useLunchMoneyKey();
  const [connecting, setConnecting] = useState(false);
  const [lastYear, setLastYear] = useState(2026);
  const today = dateKey(new Date());
  const latest = Math.max(2026, Number(today.slice(0, 4)));
  const years = useMemo(
    () => [lastYear - 2, lastYear - 1, lastYear],
    [lastYear],
  );
  const end = today < lastYear + "-12-31" ? today : lastYear + "-12-31";
  const user = useSWR(
    token ? ["lm-user", token] : null,
    ([, key]) => fetchUser(key),
    options,
  );
  const currency = user.data?.primary_currency.toUpperCase() ?? "USD";
  const live = useSWR(
    token && user.data ? ["compare", token, years[0], end, currency] : null,
    ([, key, start, until, code]) =>
      fetchComparison(key, start + "-01-01", until, code),
    options,
  );
  const demo = useMemo(
    () => (token === "" ? demoComparison(years[0], end) : []),
    [token, years, end],
  );
  const busy = user.isValidating || live.isValidating;
  const retry = () => (user.error ? user.mutate() : live.mutate());
  const error = user.error || live.error;
  if (token === null) return <Loading />;
  return (
    <div className="pace">
      <PaisaHeader>
        {token ? (
          <>
            <span className="source">
              <i />
              {user.data?.budget_name}
            </span>
            <Button
              variant="ghost"
              size="icon"
              disabled={busy}
              onClick={retry}
              title="Sync Lunch Money"
              aria-label="Sync Lunch Money"
            >
              <RefreshCw className={busy ? "animate-spin" : ""} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Disconnect Lunch Money"
              aria-label="Disconnect Lunch Money"
              onClick={() => connect("")}
            >
              <LogOut />
            </Button>
          </>
        ) : (
          <>
            <span className="source demo">
              <i />
              Demo data
            </span>
            <Button
              className="connect"
              variant="outline"
              onClick={() => setConnecting(true)}
            >
              Connect Lunch Money
            </Button>
          </>
        )}
      </PaisaHeader>
      <main className="wrap comparison">
        <div className="intro">
          <h1>Compare spending</h1>
          <select
            aria-label="Three-year period"
            value={lastYear}
            onChange={(e) => setLastYear(Number(e.target.value))}
          >
            {Array.from({ length: 14 }, (_, i) => latest - i).map((y) => (
              <option key={y} value={y}>
                {y - 2} – {y}
              </option>
            ))}
          </select>
        </div>
        {error ? (
          <div role="alert" className="grid justify-items-center gap-4 py-16">
            Couldn’t load Lunch Money spending.
            <Button onClick={retry}>Retry</Button>
          </div>
        ) : token && !live.data ? (
          <Loading />
        ) : (
          <>
            {live.data?.relink.length ? (
              <p className="mb-4 text-sm text-amber-800">
                History may be incomplete. Reconnect{" "}
                {live.data.relink.join(" and ")} in Lunch Money.
              </p>
            ) : null}
            <Report
              key={(user.data?.account_id ?? "demo") + ":" + lastYear}
              rows={live.data?.rows ?? demo}
              years={years}
              currency={currency}
              end={end}
            />
          </>
        )}
      </main>
      <Dialog open={connecting} onOpenChange={setConnecting}>
        <DialogContent>
          <DialogTitle>Connect Lunch Money</DialogTitle>
          <DialogDescription>
            Use the same browser connection across Paisa.
          </DialogDescription>
          <Connection
            onConnect={(key) => {
              connect(key);
              setConnecting(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
function Loading() {
  return (
    <div
      className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground"
      role="status"
    >
      <Loader2 className="size-4 animate-spin" />
      Loading spending history…
    </div>
  );
}
