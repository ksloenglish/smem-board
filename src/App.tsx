import { useCallback, useEffect, useState } from "react";
import snapshot from "./generated/public-data.json";
import { LeaderboardPage } from "./LeaderboardPage";
import { AwardsPage } from "./AwardsPage";
import { publicViewForPath, publicViewHref, type PublicView } from "./lib/route";
import { assertPublicSnapshot } from "./lib/publicSnapshotContract.mjs";
import { eventAwardPeriodKey, eventState, matchingPublishedEvent } from "./lib/event";
import "./styles.css";
import "./event.css";

assertPublicSnapshot(snapshot);
const data = snapshot;
function selectedEventKey() {
  const key = new URLSearchParams(window.location.search).get("event");
  return key ? eventAwardPeriodKey(key) : null;
}

export default function App() {
  const [view, setView] = useState<PublicView>(() => publicViewForPath(window.location.pathname, import.meta.env.BASE_URL));
  const [awardKey, setAwardKey] = useState<string | null>(selectedEventKey);
  const [selectedBoardKey, setSelectedBoardKey] = useState<string>("monthly-1");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const onPopState = () => {
      setView(publicViewForPath(window.location.pathname, import.meta.env.BASE_URL));
      setAwardKey(selectedEventKey());
    };
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    window.addEventListener("popstate", onPopState);
    return () => { window.removeEventListener("popstate", onPopState); window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    document.title = `SolidMemory ${view === "awards" ? "Awards" : view === "event" ? "Event" : "Leaderboards"} | HKMA K S Lo College`;
  }, [view]);
  const navigate = useCallback((next: PublicView, eventKey?: string, replace = false) => {
    const path = `${publicViewHref(next, import.meta.env.BASE_URL)}${next === "awards" && eventKey ? `?event=${encodeURIComponent(eventKey)}` : ""}`;
    if (`${window.location.pathname}${window.location.search}` !== path) {
      if (replace) window.history.replaceState({}, "", path);
      else window.history.pushState({}, "", path);
    }
    setView(next);
    setAwardKey(eventKey ? eventAwardPeriodKey(eventKey) : null);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);
  const showLeaderboards = useCallback(() => navigate("leaderboards"), [navigate]);
  const selectFormBoard = useCallback((form: string) => {
    setSelectedBoardKey(`monthly-${form}`);
    navigate("leaderboards");
  }, [navigate]);
  const showEvent = useCallback(() => navigate("event"), [navigate]);
  const showAwards = useCallback((eventKey?: string) => navigate("awards", eventKey), [navigate]);
  useEffect(() => {
    const publication = matchingPublishedEvent(data.event, data.eventAwards);
    if (view === "event" && data.event && eventState(data.event, now) === "closed" && publication) {
      navigate("awards", publication.key, true);
    }
  }, [view, now, navigate]);

  return view === "awards"
    ? <AwardsPage key={awardKey ?? "latest"} snapshot={data} onHome={showLeaderboards} onEvent={showEvent} onSelectForm={selectFormBoard} initialKey={awardKey} />
    : <LeaderboardPage snapshot={data} onAwards={showAwards} eventActive={view === "event"} onEvent={showEvent} onLeaderboards={showLeaderboards} initialBoardKey={selectedBoardKey} onBoardKeyChange={setSelectedBoardKey} nowMs={now} />;
}
