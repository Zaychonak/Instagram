import React, { useEffect, useState, useRef } from "react";
import {
  Camera,
  Grid3X3,
  X,
  Archive,
  Bookmark,
  Settings,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  CirclePlus,
  Plus,
  Maximize2,
  Minimize2,
  SquarePen,
  Send,
  Heart,
  MessageCircle,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Images,
  Clapperboard,
  Check,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { Avatar, Icon, Modal, Media } from "./ui";
import { drf, api, preview } from "./api";

export function ago(stamp) {
  const min = Math.floor((Date.now() - new Date(stamp).getTime()) / 60000);
  if (min < 1) return "сейчас";
  if (min < 60) return min + " мин.";
  if (min < 1440) return Math.floor(min / 60) + " ч.";
  if (min < 10080) return Math.floor(min / 1440) + " дн.";
  return new Date(stamp).toLocaleDateString("ru", {
    day: "numeric",
    month: "short",
  });
}
export function Person({ user, onClick, detail, size = 44 }) {
  return (
    <button className="person" onClick={onClick}>
      <Avatar user={user} size={size} />
      <span>
        <b>{user.username}</b>
        <small>{detail ?? user.full_name}</small>
      </span>
    </button>
  );
}
export function Stories({ stories, me, start, create }) {
  const strip = useRef(null);
  const [canMove, arrows] = useState([false, false]);
  useEffect(() => {
    const el = strip.current;
    function sync() {
      arrows([
        el.scrollLeft > 5,
        el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
      ]);
    }
    const obs = new ResizeObserver(sync);
    obs.observe(el);
    sync();
    el.addEventListener("scroll", sync);
    return () => {
      obs.disconnect();
      el.removeEventListener("scroll", sync);
    };
  }, [stories]);
  const groups = [...new Set(stories.map((s) => s.author.id))];
  return (
    <div className="storyLayout">
      <div className="stories" ref={strip}>
        <button className="story" onClick={create}>
          <span className="addStory">
            <Avatar size={64} user={me} />
            <i>
              <Plus size={14} strokeWidth={3} />
            </i>
          </span>
          <small>Ваша история</small>
        </button>
        {groups.map((id) => {
          const index = stories.findIndex((s) => s.author.id === id);
          const u = stories[index].author;
          return (
            <button key={id} className="story" onClick={() => start(index)}>
              <span className="ring">
                <Avatar size={64} user={u} />
              </span>
              <small>{u.username}</small>
            </button>
          );
        })}
      </div>
      {canMove[0] && (
        <Icon
          label="Назад по историям"
          className="storyLeft"
          onClick={() =>
            strip.current.scrollBy({ left: -320, behavior: "smooth" })
          }
        >
          <ChevronLeft size={18} />
        </Icon>
      )}
      {canMove[1] && (
        <Icon
          label="Дальше по историям"
          className="storyRight"
          onClick={() =>
            strip.current.scrollBy({ left: 320, behavior: "smooth" })
          }
        >
          <ChevronRight size={18} />
        </Icon>
      )}
    </div>
  );
}

export function Explore({ me, profile, report, active, setActive }) {
  const [query, setQuery] = useState(""),
    [rows, setRows] = useState([]),
    [loading, setLoading] = useState(false);
  const storage = "recent.accounts." + me.id;
  const [history, setHistory] = useState(() =>
    JSON.parse(localStorage.getItem(storage) || "[]"),
  );
  const input = useRef(null);
  useEffect(() => {
    if (!active) return;
    input.current.focus();
    let live = true;
    setLoading(true);
    const t = setTimeout(
      () =>
        drf("users/?q=" + encodeURIComponent(query.trim().replace(/^@/, "")))
          .then((p) => {
            if (live) setRows(p.results);
          })
          .catch(report)
          .finally(() => live && setLoading(false)),
      180,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [active, query]);
  function save(rows) {
    setHistory(rows);
    localStorage.setItem(storage, JSON.stringify(rows));
  }
  function pick(user) {
    const { username, id, avatar, full_name } = user;
    save(
      [
        {
          username,
          id,
          avatar: avatar?.startsWith("blob:") ? null : avatar,
          full_name,
        },
        ...history.filter((h) => h.id !== id),
      ].slice(0, 10),
    );
    profile(username);
  }
  const recent = !query && history.length > 0;
  const people = recent ? history : rows;
  return (
    <section className="find">
      <div className="searchline">
        {active && (
          <Icon
            label="К подборке"
            onClick={() => {
              setActive(false);
              setQuery("");
            }}
          >
            <ChevronLeft />
          </Icon>
        )}
        <label>
          <Search size={20} />
          <input
            ref={input}
            onFocus={() => setActive(true)}
            placeholder="Поиск"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setActive(false);
                setQuery("");
                input.current.blur();
              }
            }}
          />
          {query && (
            <Icon label="Очистить" onClick={() => setQuery("")}>
              <X size={18} />
            </Icon>
          )}
        </label>
      </div>
      {active && (
        <div>
          <div className="between">
            <h3>
              {recent
                ? "Недавнее"
                : query
                  ? "Результаты поиска"
                  : "Рекомендации"}
            </h3>
            {recent && (
              <button className="blue" onClick={() => save([])}>
                Очистить всё
              </button>
            )}
          </div>
          {people.map((u) => (
            <div className="between result" key={u.id}>
              <Person user={u} onClick={() => pick(u)} />
              {recent && (
                <Icon
                  label={"Убрать " + u.username}
                  onClick={() => save(history.filter((h) => h.id !== u.id))}
                >
                  <X size={19} />
                </Icon>
              )}
            </div>
          ))}
          {!people.length && !loading && (
            <p>По этому запросу никого не нашли.</p>
          )}
        </div>
      )}
    </section>
  );
}
export function Notifications({ profile, report, goPost, changed }) {
  const [rows, setRows] = useState(null),
    [filter, setFilter] = useState("Все");
  function load() {
    drf("notifications/").then(setRows).catch(report);
  }
  useEffect(load, []);
  async function decide(ev, method) {
    try {
      await drf("users/" + ev.actor.id + "/request/", method);
      load();
      changed();
    } catch (e) {
      report(e);
    }
  }
  const labels = {
    Все: null,
    Подписки: ["pending", "accepted"],
    Комментарии: ["comment"],
    Лайки: ["like"],
  };
  const events = (rows || []).filter(
    (ev) => !labels[filter] || labels[filter].includes(ev.type),
  );
  const sections = { Сегодня: [], "На этой неделе": [], Ранее: [] };
  for (const ev of events) {
    const date = new Date(ev.time);
    const today = new Date();
    const agoDays = (today - date) / 86400000;
    sections[
      date.toDateString() === today.toDateString()
        ? "Сегодня"
        : agoDays < 7
          ? "На этой неделе"
          : "Ранее"
    ].push(ev);
  }
  return (
    <>
      <h2>Уведомления</h2>
      <div className="switch">
        {Object.keys(labels).map((key) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {key}
          </button>
        ))}
      </div>
      {Object.entries(sections)
        .filter(([, group]) => group.length)
        .map(([title, group]) => (
          <section key={title}>
            <h3>{title}</h3>
            {group.map((ev, i) => (
              <div className="event" key={i}>
                <button onClick={() => profile(ev.actor.username)}>
                  <Avatar user={ev.actor} size={42} />
                </button>
                <div>
                  <button
                    className="username"
                    onClick={() => profile(ev.actor.username)}
                  >
                    {ev.actor.username}
                  </button>{" "}
                  {ev.type === "pending"
                    ? "хочет подписаться на вас"
                    : ev.type === "accepted"
                      ? "теперь подписан на вас"
                      : ev.type === "like"
                        ? "нравится ваша публикация"
                        : "оставил комментарий «" + ev.text + "»"}{" "}
                  <small>{ago(ev.time)}</small>
                  {ev.type === "pending" && (
                    <div>
                      <button
                        className="blue"
                        onClick={() => decide(ev, "POST")}
                      >
                        Принять
                      </button>
                      <button onClick={() => decide(ev, "DELETE")}>
                        Отклонить
                      </button>
                    </div>
                  )}
                </div>
                {ev.post && (
                  <Icon label="К публикации" onClick={() => goPost(ev.post)}>
                    {ev.type === "like" ? (
                      <Heart size={20} />
                    ) : (
                      <MessageCircle size={20} />
                    )}
                  </Icon>
                )}
              </div>
            ))}
          </section>
        ))}
      {rows && !events.length && <p className="muted">Здесь пока пусто.</p>}
    </>
  );
}

export function Messenger({
  me,
  report,
  peer,
  setPeer,
  expanded,
  setExpanded,
  close,
  onRead,
}) {
  const [rows, setRows] = useState([]),
    [contacts, setContacts] = useState([]),
    [query, setQuery] = useState(""),
    [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      () =>
        drf("users/?q=" + encodeURIComponent(query))
          .then((r) => live && setContacts(r.results))
          .catch(report),
      140,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);
  useEffect(() => {
    setDraft("");
    setRows([]);
    let live = true,
      loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const items = await drf("messages/" + (peer ? "?peer=" + peer.id : ""));
        if (!live) return;
        setRows(items);
        if (peer && items.some((m) => m.recipient.id === me.id && !m.read)) {
          await drf("messages/" + peer.id + "/read/", "POST");
          onRead();
        }
      } catch (e) {
        if (live) report(e);
      } finally {
        loading = false;
      }
    }
    load();
    const timer = setInterval(load, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [peer?.id, me.id]);
  useEffect(
    () => end.current?.scrollIntoView({ block: "nearest" }),
    [rows[0]?.id],
  );
  const recent = new Map();
  for (const row of rows) {
    const user = row.sender.id === me.id ? row.recipient : row.sender;
    if (!recent.has(user.id)) recent.set(user.id, { user, row });
  }
  async function send(e) {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    try {
      const item = await drf("messages/", "POST", {
        text: draft.trim(),
        recipient: peer.id,
      });
      setRows((old) => [item, ...old.filter((m) => m.id !== item.id)]);
      setDraft("");
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside
      aria-label="Диалоги"
      className={"messenger " + (expanded ? "expanded" : "")}
    >
      <div className="chatHead">
        {peer && (
          <Icon label="Все диалоги" onClick={() => setPeer(null)}>
            <ChevronLeft />
          </Icon>
        )}
        {peer && <Avatar size={32} user={peer} />}
        <b>{peer?.username || "Сообщения"}</b>
        <Icon
          className="push"
          label={expanded ? "Свернуть" : "Развернуть"}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
        </Icon>
        <Icon label="Закрыть сообщения" onClick={close}>
          <X size={22} />
        </Icon>
      </div>
      {peer ? (
        <>
          <div className="chatLog">
            {rows
              .slice()
              .reverse()
              .map((m) => (
                <div
                  className={m.sender.id === me.id ? "bubble own" : "bubble"}
                  key={m.id}
                >
                  {m.text}
                </div>
              ))}
            <div ref={end} />
          </div>
          <form onSubmit={send} className="inline">
            <input
              placeholder="Сообщение…"
              aria-label="Сообщение"
              value={draft}
              maxLength={2000}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button disabled={busy || !draft.trim()} aria-label="Отправить">
              <Send size={20} />
            </button>
          </form>
        </>
      ) : (
        <div className="inboxList">
          <input
            placeholder="Найти собеседника"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {!query &&
            [...recent.values()].map(({ user, row }) => (
              <div className="between" key={user.id}>
                <Person
                  user={user}
                  detail={row.text}
                  onClick={() => setPeer(user)}
                />
                {!row.read && row.recipient.id === me.id && (
                  <i className="unread" />
                )}
              </div>
            ))}
          <h3>{query ? "Результаты" : "Начать диалог"}</h3>
          {contacts
            .filter((u) => query || !recent.has(u.id))
            .map((u) => (
              <Person key={u.id} user={u} onClick={() => setPeer(u)} />
            ))}
          {!contacts.length && query && <p>Никого не нашли.</p>}
        </div>
      )}
      {preview && (
        <small className="localNote">
          Демодиалоги сохраняются в этом браузере
        </small>
      )}
    </aside>
  );
}
