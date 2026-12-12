import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDot,
  GitFork,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  MapPin,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Trophy,
  Users,
} from "lucide-react";
import { matches, standings } from "./engine";
import {
  listEvents,
  loadEvent,
  saveEvent,
  getAdmin,
  logout,
  isDemo,
} from "./store";
import { Setup, Score, Login } from "./Forms";
import "./style.css";

const publicId = new URLSearchParams(location.search).get("t");
const pages = [
  ["Overview", LayoutDashboard],
  ["Matches", CircleDot],
  ["Standings", ListOrdered],
  ["Bracket", GitFork],
];
const initials = (name) =>
  name
    ?.trim()
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("") || "–";
const dateLabel = (value) =>
  value
    ? new Date(value.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";
const gameLabel = (event) =>
  event.bestOf === 3 ? "Best of three sets" : "Single set";
function Brand() {
  return (
    <div className="brand">
      <img src="/court.svg" alt="" />
      Courtline<span>.</span>
    </div>
  );
}
function CourtArt() {
  return (
    <div className="court-art" aria-hidden="true">
      <div className="court-shadow"></div>
      <div className="tennis-court">
        <i />
        <i />
        <b />
        <em />
      </div>
      <div className="ball">
        <i />
        <b />
      </div>
    </div>
  );
}
function Badge({ done }) {
  return (
    <span className={"badge " + (done ? "complete" : "upcoming")}>
      <i />
      {done ? "Completed" : "Upcoming"}
    </span>
  );
}
function PanelTitle({ icon: Icon, title, action, onClick }) {
  return (
    <div className="panel-title">
      <h2>
        <Icon size={19} />
        {title}
      </h2>
      {action && (
        <button className="link" onClick={onClick}>
          {action}
          <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}
function MatchList({ rows, event, onPick, admin }) {
  if (!rows.length)
    return <div className="empty">No matches in this view.</div>;
  return (
    <div className="match-list">
      {rows.map((m) => (
        <button
          key={m.id}
          className="match-row"
          disabled={!admin || !m.a || !m.b}
          onClick={() => onPick(m)}
        >
          <div className="match-top">
            <span className="meta">
              {event.groups[m.group]?.name || m.round}
            </span>
            {m.winner && !m.sets.length ? (
              <span className="badge complete">Bye · advances</span>
            ) : (
              <Badge done={!!m.winner} />
            )}
          </div>
          {[m.a, m.b].map((n, i) => (
            <div key={i} className="player-line">
              <span className={"avatar tint" + (((m.group ?? 1) + i) % 4)}>
                {initials(n)}
              </span>
              <strong>{n || (m.winner ? "Bye" : "To be decided")}</strong>
              {m.winner === n && n && (
                <span className="match-winner">
                  <Check size={12} aria-hidden="true" /> Winner
                </span>
              )}
              <span className="scores">
                {m.sets?.length
                  ? m.sets.map((s, j) => <b key={j}>{s[i]}</b>)
                  : "–"}
              </span>
            </div>
          ))}
        </button>
      ))}
    </div>
  );
}
function Table({ event, group, setGroup, compact = false }) {
  const rows = standings(event, group);
  return (
    <>
      <div className="pills" aria-label="Group selection">
        {event.groups.map((g, i) => (
          <button
            key={i}
            className={i === group ? "selected" : ""}
            onClick={() => setGroup(i)}
          >
            {g.name}
          </button>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Player</th>
            <th>W</th>
            <th>L</th>
            {!compact && <th>Sets ±</th>}
            <th>Game ±</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name}>
              <td>
                <span className={i < event.advance ? "rank qualifies" : "rank"}>
                  {i + 1}
                </span>
              </td>
              <td>
                {r.name}
                {i < event.advance && (
                  <span className="sr-only"> · qualifying position</span>
                )}
              </td>
              <td>{r.wins}</td>
              <td>{r.losses}</td>
              {!compact && <td>{r.setDiff}</td>}
              <td>
                {r.gameDiff > 0 ? "+" : ""}
                {r.gameDiff}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="table-foot">
        <span className="lime-dot" />
        Top {event.advance} advance to the bracket
      </div>
    </>
  );
}
function App() {
  const [admin, setAdmin] = useState(false),
    [events, setEvents] = useState([]),
    [event, setEvent] = useState(null),
    [page, setPage] = useState(
      publicId ? "Standings" : isDemo ? "Overview" : "Tournaments",
    ),
    [modal, setModal] = useState(""),
    [pick, setPick] = useState(null),
    [group, setGroup] = useState(0),
    [filter, setFilter] = useState("Upcoming"),
    [search, setSearch] = useState(""),
    [menu, setMenu] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [stamp, setStamp] = useState(""),
    [copied, setCopied] = useState(false);
  const refreshSeq = useRef(0);
  async function refresh() {
    const seq = ++refreshSeq.current;
    try {
      const a = publicId ? false : await getAdmin();
      const items = publicId || !a ? [] : await listEvents();
      const chosen = publicId
        ? await loadEvent(publicId, { publicOnly: true })
        : items.find((t) => t.id === event?.id) || items[0] || null;
      if (seq !== refreshSeq.current) return;
      setAdmin(a);
      setEvents(items);
      setEvent(chosen);
      setStamp(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
      setError("");
      if (!a && !publicId) setModal("login");
    } catch (e) {
      if (seq === refreshSeq.current) setError(e.message);
    } finally {
      if (seq === refreshSeq.current) setBusy(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (!publicId) return;
    const timer = setInterval(refresh, 20000);
    const focus = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", focus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", focus);
    };
  }, []);
  function navigate(p) {
    setPage(p);
    setMenu(false);
    setSearch("");
  }
  function openEvent(e) {
    setEvent(e);
    setGroup(0);
    setFilter("Upcoming");
    navigate(e.started ? "Overview" : "Tournaments");
    if (!e.started) setModal("edit");
  }
  async function save(e) {
    const saved = await saveEvent(e);
    ++refreshSeq.current;
    setEvent(saved);
    setEvents((old) => [saved, ...old.filter((x) => x.id !== saved.id)]);
    setModal("");
    setStamp(
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    );
    if (modal !== "score") {
      setGroup(0);
      navigate(saved.started ? "Overview" : "Tournaments");
    }
  }
  function score(m) {
    setPick(m);
    setModal("score");
  }
  const all = event?.started ? matches(event) : [],
    groups = all.filter((m) => m.group != null),
    knock = all.filter((m) => m.group == null),
    final = knock.at(-1),
    completed = all.filter((m) => m.sets.length),
    pending = all.filter((m) => m.a && m.b && !m.winner),
    stage = final?.winner
      ? "Finished"
      : groups.some((m) => !m.winner)
        ? "Group stage"
        : "Knockout stage";
  const sortedDone = [...completed].sort((a, b) =>
    String(event.results[b.id]?.at).localeCompare(
      String(event.results[a.id]?.at),
    ),
  );
  const playing = event && event.started && page !== "Tournaments",
    list = filter === "Upcoming" ? pending : sortedDone,
    groupIndex = event?.groups[group] ? group : 0;
  async function share() {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set("t", event.id);
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setModal("share");
    }
  }
  const sidebar = (
    <>
      <Brand />
      <div className="rail-label">WORKSPACE</div>
      <nav>
        {pages.map(([p, Icon]) => (
          <button
            key={p}
            disabled={!event?.started}
            className={page === p ? "active" : ""}
            onClick={() => navigate(p)}
          >
            <Icon />
            {p}
          </button>
        ))}
      </nav>
      {admin && (
        <>
          <div className="rail-label">MANAGEMENT</div>
          <nav>
            <button
              className={page === "Tournaments" ? "active" : ""}
              onClick={() => navigate("Tournaments")}
            >
              <Trophy />
              Tournaments
            </button>
          </nav>
        </>
      )}
      <div className="rail-bottom">
        <div className="user-icon">{admin ? "TD" : "CL"}</div>
        <div>
          <b>{admin ? "Tournament desk" : "Courtline"}</b>
          <small>
            {admin
              ? isDemo
                ? "Local demo"
                : "Organizer"
              : "Public scoreboard"}
          </small>
        </div>
        {admin && (
          <button
            className="icon-btn"
            title="Sign out"
            onClick={async () => {
              try {
                await logout();
                setMenu(false);
                await refresh();
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            <LogOut size={16} />
          </button>
        )}
      </div>
    </>
  );
  return (
    <div className="shell">
      <aside>{sidebar}</aside>
      {menu && (
        <div className="mobile-drawer">
          <button
            aria-label="Close menu"
            className="scrim"
            onClick={() => setMenu(false)}
          />
          <aside>{sidebar}</aside>
        </div>
      )}
      <main>
        <header>
          <button
            className="mobile-toggle icon-btn"
            aria-label="Open menu"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <span className="mobile-wordmark">Courtline.</span>
          <span className="crumb">
            <span>Tournament desk</span>
            <ChevronRight size={14} />
            <b>{page}</b>
          </span>
          <div className="header-end">
            {playing && (
              <button
                className="button"
                aria-label={copied ? "Link copied" : "Share scoreboard"}
                onClick={share}
              >
                {copied ? <Check /> : <Share2 />}
                <span className="wide-caption">
                  {copied ? "Link copied" : "Share scoreboard"}
                </span>
                <span className="phone-caption">
                  {copied ? "Copied" : "Share"}
                </span>
              </button>
            )}
            {admin && (
              <button
                className="button primary"
                aria-label="New tournament"
                onClick={() => setModal("new")}
              >
                <Plus />
                <span className="wide-caption">New tournament</span>
                <span className="phone-caption">New event</span>
              </button>
            )}
          </div>
        </header>
        <div className="content">
          {error && (
            <div className="error-bar" role="alert">
              {error}
              <button onClick={refresh}>Retry</button>
            </div>
          )}
          {busy ? (
            <div className="empty">Loading tournament desk…</div>
          ) : playing ? (
            <>
              <div className="page-intro">
                <div className="eyebrow">
                  <span className="green-bar" />
                  TOURNAMENT DESK
                </div>
                <h1>
                  {page === "Overview"
                    ? "Tournament overview"
                    : page === "Matches"
                      ? "Match center"
                      : page === "Bracket"
                        ? "Knockout bracket"
                        : "Group standings"}
                </h1>
              </div>
              <section className="hero">
                <CourtArt />
                <div className="hero-text">
                  <span className="live">
                    <i />
                    {final?.winner ? "COMPLETED" : "IN PROGRESS"}
                  </span>
                  <h2>{event.name}</h2>
                  <div className="details">
                    {event.venue && (
                      <span>
                        <MapPin />
                        {event.venue}
                      </span>
                    )}
                    {event.date && (
                      <span>
                        <CalendarDays />
                        {dateLabel(event.date)}
                      </span>
                    )}
                  </div>
                  <div className="hero-rule" />
                  <span className="hero-stage">
                    <span className="stage-dot" />
                    {stage}
                    <span className="sep">/</span>Singles
                    <span className="sep">/</span>
                    {gameLabel(event)}
                  </span>
                </div>
              </section>
              {publicId && (
                <nav
                  className="scoreboard-navigation"
                  aria-label="Scoreboard views"
                >
                  {pages.slice(1).map(([title, Icon]) => (
                    <button
                      key={title}
                      className={page === title ? "active" : ""}
                      onClick={() => navigate(title)}
                    >
                      <Icon />
                      {title}
                    </button>
                  ))}
                </nav>
              )}
              {page === "Overview" && (
                <>
                  <div className="stats">
                    {[
                      [
                        Users,
                        "Players",
                        event.groups.reduce((n, g) => n + g.players.length, 0),
                        "Registered",
                      ],
                      [
                        LayoutDashboard,
                        "Groups",
                        event.groups.length,
                        "Round robin",
                      ],
                      [
                        CircleDot,
                        "Matches played",
                        completed.length,
                        "Completed",
                      ],
                      [
                        GitFork,
                        "Qualifiers",
                        event.groups.length * event.advance,
                        "Bracket places",
                      ],
                    ].map(([Icon, label, num, desc], i) => (
                      <div className="stat" key={label}>
                        <div>
                          <span>{label}</span>
                          <span className={"stat-icon s" + i}>
                            <Icon size={17} />
                          </span>
                        </div>
                        <b>{num}</b>
                        <small>{desc}</small>
                      </div>
                    ))}
                  </div>
                  <div className="columns">
                    <section className="panel">
                      <PanelTitle
                        icon={CircleDot}
                        title="Match center"
                        action="View all"
                        onClick={() => navigate("Matches")}
                      />
                      <div className="tabs">
                        {["Upcoming", "Completed"].map((p) => (
                          <button
                            key={p}
                            className={filter === p ? "selected" : ""}
                            onClick={() => setFilter(p)}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                      <MatchList
                        rows={list.slice(0, 2)}
                        event={event}
                        admin={admin}
                        onPick={score}
                      />
                    </section>
                    <section className="panel standings">
                      <PanelTitle
                        title="Group standings"
                        icon={ListOrdered}
                        action="View all"
                        onClick={() => navigate("Standings")}
                      />
                      <Table
                        event={event}
                        group={groupIndex}
                        setGroup={setGroup}
                        compact
                      />
                    </section>
                  </div>
                </>
              )}
              {page === "Overview" && sortedDone.length > 0 && (
                <section className="panel lower activity">
                  <PanelTitle title="Recent results" icon={Activity} />
                  {sortedDone.slice(0, 3).map((m) => (
                    <div className="activity-row" key={m.id}>
                      <span className="activity-mark">
                        <Check size={15} />
                      </span>
                      <div>
                        <b>{m.winner}</b> defeated{" "}
                        {m.winner === m.a ? m.b : m.a}
                        <small>
                          {m.round} ·{" "}
                          {m.sets
                            .map((pair) =>
                              (m.winner === m.a
                                ? pair
                                : [...pair].reverse()
                              ).join("–"),
                            )
                            .join(", ")}
                        </small>
                      </div>
                    </div>
                  ))}
                </section>
              )}
              {page === "Standings" && (
                <section className="panel lower">
                  <PanelTitle title="Group standings" icon={ListOrdered} />
                  <Table event={event} group={groupIndex} setGroup={setGroup} />
                </section>
              )}
              {page === "Matches" && (
                <section className="panel lower">
                  <PanelTitle title="Matches" icon={CircleDot} />
                  <div className="match-filters">
                    <div className="tabs">
                      {["Upcoming", "Completed"].map((p) => (
                        <button
                          key={p}
                          className={filter === p ? "selected" : ""}
                          onClick={() => setFilter(p)}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <label className="search">
                      <Search size={15} />
                      <input
                        placeholder="Find a player"
                        aria-label="Find a player"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                  </div>
                  <MatchList
                    rows={list.filter((m) =>
                      (m.a + " " + m.b)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )}
                    event={event}
                    admin={admin}
                    onPick={score}
                  />
                </section>
              )}
              {page === "Bracket" && (
                <section className="panel lower">
                  <PanelTitle
                    title={
                      final?.winner
                        ? "Champion · " + final.winner
                        : "Knockout draw"
                    }
                    icon={Trophy}
                  />
                  {!groups.every((m) => m.winner) && (
                    <p className="muted">
                      Qualifiers fill the draw when group play finishes.
                    </p>
                  )}
                  <div className="rounds">
                    {[...new Set(knock.map((m) => m.round))].map((round) => (
                      <div key={round}>
                        <h3>{round}</h3>
                        <MatchList
                          rows={knock.filter((m) => m.round === round)}
                          event={event}
                          onPick={score}
                          admin={admin}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}
              <footer>
                <span>
                  <i />
                  Updated {stamp}
                </span>
                <button onClick={refresh}>
                  <RefreshCw size={13} />
                  Refresh
                </button>
              </footer>
            </>
          ) : admin ? (
            <>
              <div className="page-intro">
                <div className="eyebrow">
                  <span className="green-bar" />
                  TOURNAMENT DESK
                </div>
                <h1>Tournaments</h1>
              </div>
              <section className="panel">
                <PanelTitle title="Your tournaments" icon={Trophy} />
                {events.length ? (
                  events.map((e) => (
                    <button
                      key={e.id}
                      className="event-row"
                      onClick={() => openEvent(e)}
                    >
                      <div>
                        <strong>{e.name}</strong>
                        <small>
                          {e.started ? "Started" : "Draft"} · {e.groups.length}{" "}
                          groups
                        </small>
                      </div>
                      <ChevronRight size={18} />
                    </button>
                  ))
                ) : (
                  <div className="empty">
                    Create your first tournament to set up groups and players.
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="panel guest-empty">
              <Trophy />
              <h1>{publicId ? "Scoreboard unavailable" : "Tournament desk"}</h1>
              <p>
                {publicId
                  ? "Check the link or ask the organizer whether play has started."
                  : "Sign in to manage your tournaments."}
              </p>
              {!publicId && (
                <button
                  className="button primary"
                  onClick={() => setModal("login")}
                >
                  Organizer sign in
                </button>
              )}
            </section>
          )}
        </div>
      </main>
      {["new", "edit"].includes(modal) && (
        <Setup
          event={modal === "edit" ? event : null}
          onClose={() => setModal("")}
          onSave={save}
        />
      )}
      {modal === "score" && (
        <Score
          event={event}
          match={pick}
          onClose={() => setModal("")}
          onSave={save}
        />
      )}
      {modal === "login" && (
        <Login
          onClose={() => setModal("")}
          onSuccess={async () => {
            setModal("");
            await refresh();
          }}
        />
      )}
      {modal === "share" && (
        <div className="share-overlay">
          <section className="panel">
            <h2>Share scoreboard</h2>
            <input
              readOnly
              aria-label="Scoreboard link"
              onFocus={(e) => e.target.select()}
              value={location.origin + location.pathname + "?t=" + event.id}
            />
            <button className="button" onClick={() => setModal("")}>
              Close
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
