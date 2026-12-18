import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Menu,
  Send,
  Clapperboard,
  Images,
  Home,
  Search,
  Compass,
  Bell,
  SquarePlus,
  UserRound,
  Moon,
  LogOut,
  Sun,
  Heart,
  MessageCircle,
  ChevronRight,
  Plus,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import "./social.css";
import { api, drf, setTokens, signedIn, watchLikes, preview } from "./api";
import { Avatar, Create, Edit, Icon, Media, Modal, PostCard } from "./ui";

import { Explore, Stories, Person, Notifications, Messenger } from "./sections";
import { Profile, EmptyProfile } from "./profile";
import { Reels } from "./reels";
const readPath = () =>
  preview ? location.hash.slice(1) || "/" : location.pathname;
function Brand() {
  return (
    <div className="brand">
      <img src="/instagram.svg" alt="" />
      Instagram
    </div>
  );
}
function Login({ enter }) {
  const [screen, setScreen] = useState("choose"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const register = screen === "register";
  function switchTo(name) {
    setScreen(name);
    setError("");
  }
  async function submit(data) {
    setBusy(true);
    setError("");
    try {
      if (register) await drf("auth/register/", "POST", data);
      setTokens(await drf("auth/login/", "POST", data));
      enter();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="welcome">
      <section className="welcomeVisual">
        <div className="brand">
          <img src="/instagram.svg" alt="" />
          Instagram
        </div>
        <div className="collage">
          <img src="/photos/friends.jpg" alt="Друзья на закате" />
          <img src="/photos/weekend.jpg" alt="Подруги в отеле" />
          <img src="/photos/drama.jpg" alt="Кадр со съёмок" />
        </div>
        <h1>
          Вместе даже <span>на расстоянии</span>
        </h1>
      </section>
      <section className="entry">
        <div className="accountCard">
          <p className="localLabel">Локальная фотосеть</p>
          {screen === "choose" ? (
            <>
              <img className="entryAvatar" src="/photos/mira.jpg" alt="" />
              <h2>mira.studio</h2>
              <p className="muted">Демонстрационный профиль</p>
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  submit({
                    email: "mira.studio@example.test",
                    password: "PhotoDemo-2026!",
                  })
                }
              >
                Продолжить
              </button>
              <button
                className="alt"
                disabled={busy}
                onClick={() => switchTo("login")}
              >
                Использовать другой профиль
              </button>
              <button
                className="outlineButton"
                onClick={() => switchTo("register")}
              >
                Создать новый аккаунт
              </button>
            </>
          ) : (
            <>
              <h2>
                {register
                  ? "Создать локальный профиль"
                  : "Войти в локальный профиль"}
              </h2>
              <p className="muted">
                Используйте данные аккаунта, созданного в этом проекте.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(Object.fromEntries(new FormData(e.currentTarget)));
                }}
              >
                {register && (
                  <label>
                    Имя пользователя
                    <input name="username" maxLength={150} required />
                  </label>
                )}
                <label>
                  Электронная почта
                  <input
                    type="email"
                    autoComplete="email"
                    name="email"
                    required
                  />
                </label>
                <label>
                  Пароль
                  <input
                    type="password"
                    name="password"
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    required
                  />
                </label>
                <button disabled={busy} className="primary">
                  {register ? "Зарегистрироваться" : "Войти"}
                </button>
              </form>
              <button onClick={() => switchTo(register ? "login" : "register")}>
                {register ? "Уже есть аккаунт? Войти" : "Создать новый аккаунт"}
              </button>
              <button className="alt" onClick={() => switchTo("choose")}>
                К демопрофилю
              </button>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
function StoryPlayer({ stories, index, setIndex, close }) {
  const s = stories[index];
  function next() {
    if (index + 1 < stories.length) setIndex(index + 1);
    else close();
  }
  useEffect(() => {
    if (!s || s.media_type === "video") return;
    const t = setTimeout(next, 6000);
    return () => clearTimeout(t);
  }, [index, s]);
  if (!s) return null;
  return (
    <div className="storyPlayer">
      <div key={s.id} className="progress" />
      <b>{s.author.username}</b>
      <Media key={s.id} item={s} autoPlay playsInline onEnded={next} />
      <button onClick={next}>
        Дальше <ChevronRight />
      </button>
    </div>
  );
}
function App() {
  const [auth, setAuth] = useState(() => preview || signedIn()),
    [me, setMe] = useState(null),
    [route, setRoute] = useState(readPath),
    [revision, reload] = useState(0),
    [mode, setMode] = useState("posts");
  const [posts, setPosts] = useState([]),
    [next, setNext] = useState(null),
    [current, setCurrent] = useState(null),
    [people, setPeople] = useState([]),
    [stories, setStories] = useState([]),
    [events, setEvents] = useState([]);
  const [modal, setModal] = useState(""),
    [selected, select] = useState(null),
    [storyIndex, setStoryIndex] = useState(0),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(false),
    [relations, setRelations] = useState([]);
  const [search, setSearch] = useState(false),
    [chat, setChat] = useState(false),
    [peer, setPeer] = useState(null),
    [expanded, setExpanded] = useState(false),
    [unread, setUnread] = useState(0);
  const [dark, setDark] = useState(
    () => localStorage.getItem("ig-theme-2") !== "light",
  );
  const report = (e) => setMessage(e?.message || String(e));
  const refresh = () => reload((x) => x + 1);
  function go(path) {
    history.pushState({}, "", preview ? "/#" + path : path);
    setSearch(false);
    setRoute(path);
    setMode("posts");
    setModal("");
    select(null);
    window.scrollTo(0, 0);
    refresh();
  }
  const profile = (name) => go("/profile/" + encodeURIComponent(name));
  const close = () => {
    setModal("");
    select(null);
    if (route.startsWith("/post/")) go("/");
  };
  const home = route === "/",
    isProfile = route.startsWith("/profile/"),
    explore = route === "/explore",
    reels = route === "/reels";
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("ig-theme-2", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const back = () => {
        setRoute(readPath());
        setModal("");
        setMode("posts");
      },
      expired = () => {
        setAuth(false);
        setMe(null);
      };
    addEventListener("popstate", back);
    addEventListener("expired", expired);
    return () => {
      removeEventListener("popstate", back);
      removeEventListener("expired", expired);
    };
  }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    if (!auth) return;
    let live = true;
    setLoading(true);
    setNext(null);
    setPosts([]);
    setCurrent(null);
    async function load() {
      const self = await drf("me/");
      if (!live) return;
      setMe(self);
      if (route.startsWith("/post/")) {
        const post = await drf("posts/" + route.split("/")[2] + "/");
        if (live) {
          select(post);
          setModal("post");
        }
        return;
      }
      let page;
      if (home) {
        const [feed, story, users] = await Promise.all([
          api("/api/fast/feed"),
          drf("stories/"),
          drf("users/"),
        ]);
        if (!live) return;
        setStories(story);
        setPeople(users.results);
        page = feed;
      } else if (isProfile) {
        const name = decodeURIComponent(route.slice(9));
        const target = await drf(
          "users/by-name/" + encodeURIComponent(name) + "/",
        );
        if (!live) return;
        setCurrent(target);
        page = await drf(
          mode === "archive" && target.id === self.id
            ? "posts/?archived=1"
            : mode === "saved" && target.id === self.id
              ? "posts/?saved=1"
              : "posts/?author=" + encodeURIComponent(name),
        );
      } else page = await drf(reels ? "posts/?reels=1" : "posts/");
      if (live) {
        setPosts(page.results);
        setNext(page.next);
      }
    }
    load()
      .catch((e) => live && report(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [auth, route, revision, mode]);
  useEffect(() => {
    if (!auth) return;
    const controller = new AbortController();
    watchLikes(controller.signal, (update) => {
      const merge = (p) => (p?.id === update.id ? { ...p, ...update } : p);
      setPosts((rows) => rows.map(merge));
      select(merge);
    });
    return () => controller.abort();
  }, [auth]);
  const change = (p) => {
    setPosts((rows) => rows.map((x) => (x.id === p.id ? p : x)));
    select((x) => (x?.id === p.id ? p : x));
  };
  const open = (p) => {
    select(p);
    setModal("post");
  };
  const remove = (id) => {
    setPosts((rows) => rows.filter((p) => p.id !== id));
    close();
    refresh();
  };
  async function more() {
    setLoading(true);
    try {
      const link = home
        ? "/api/fast/feed?cursor=" + encodeURIComponent(next)
        : new URL(next, location.origin).pathname +
          new URL(next, location.origin).search;
      const page = await api(link);
      setPosts((rows) => [...rows, ...page.results]);
      setNext(page.next);
    } catch (e) {
      report(e);
    } finally {
      setLoading(false);
    }
  }
  async function follow(u) {
    try {
      await drf(
        "users/" + u.id + "/follow/",
        u.follow_status ? "DELETE" : "POST",
      );
      refresh();
    } catch (e) {
      report(e);
    }
  }
  async function connections(kind) {
    try {
      let url = "/api/drf/users/" + current.id + "/" + kind + "/",
        rows = [];
      while (url) {
        const page = await api(url);
        rows.push(...page.results);
        url = page.next
          ? new URL(page.next).pathname + new URL(page.next).search
          : null;
      }
      setRelations(rows);
      setModal(kind);
    } catch (e) {
      report(e);
    }
  }
  function checkInbox() {
    if (!me) return;
    drf("messages/")
      .then((rows) =>
        setUnread(
          rows.filter((m) => !m.read && m.recipient.id === me.id).length,
        ),
      )
      .catch(report);
  }
  useEffect(() => {
    if (!auth || !me) return;
    checkInbox();
    const t = setInterval(checkInbox, 15000);
    return () => clearInterval(t);
  }, [me?.id, auth]);
  function messageUser(u) {
    setPeer(u);
    setChat(true);
  }
  function startStory(rows, i) {
    setStories(rows);
    setStoryIndex(i);
    setModal("story");
  }
  async function archive(p) {
    try {
      await drf("posts/" + p.id + "/", "PATCH", {
        is_archived: !p.is_archived,
      });
      close();
      refresh();
    } catch (e) {
      report(e);
    }
  }
  const args = { me, open, profile, change, remove, report, archive };
  if (!auth) return <Login enter={() => setAuth(true)} />;
  const nav = [
    [Home, "Главная", () => go("/"), home],
    [Clapperboard, "Reels", () => go("/reels"), reels],
    [Send, "Сообщения", () => messageUser(null), chat],
    [Search, "Поиск и интересное", () => go("/explore"), explore],
    [
      Heart,
      "Уведомления",
      () => setModal("notifications"),
      modal === "notifications",
    ],
    [SquarePlus, "Создать", () => setModal("create")],
    [UserRound, "Профиль", () => me && profile(me.username), isProfile],
  ];
  const shown =
    mode === "video"
      ? posts.filter((p) => p.media.some((m) => m.media_type === "video"))
      : posts;
  const suggestions = people.filter((u) => !u.follow_status);
  return (
    <>
      <div className="layout">
        <aside className="rail">
          <Icon className="railLogo" label="Instagram" onClick={() => go("/")}>
            <img src="/instagram.svg" alt="Instagram" />
          </Icon>
          <nav>
            {nav.map(([I, name, fn, active]) => (
              <Icon
                key={name}
                label={name}
                onClick={fn}
                className={active ? "active" : ""}
              >
                {I === UserRound && me ? <Avatar user={me} size={27} /> : <I />}
                {I === Send && unread > 0 && <i className="unread" />}
              </Icon>
            ))}
          </nav>
          <div className="railFoot">
            <Icon label="Ещё" onClick={() => setModal("options")}>
              <Menu />
            </Icon>
          </div>
        </aside>
        <main className={"canvas " + (home ? "home" : "")}>
          {home && me && (
            <Stories
              me={me}
              stories={stories}
              start={(i) => startStory(stories, i)}
              create={() => setModal("newStory")}
            />
          )}
          {isProfile && current && (
            <Profile
              me={me}
              user={current}
              mode={mode}
              setMode={setMode}
              modal={setModal}
              connect={connections}
              follow={follow}
              chat={messageUser}
              story={startStory}
              report={report}
            />
          )}
          {explore && me && (
            <Explore
              me={me}
              profile={profile}
              active={search}
              setActive={setSearch}
              report={report}
            />
          )}
          {home ? (
            posts.map((p) => <PostCard key={p.id} post={p} {...args} />)
          ) : reels ? (
            <Reels
              {...args}
              posts={posts}
              paused={!!modal}
              more={more}
              next={next}
              loading={loading}
            />
          ) : (
            !search && (
              <div className="tiles">
                {shown.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => open(p)}
                    aria-label={"Открыть " + p.caption}
                  >
                    {p.media[0]?.media_type === "video" ? (
                      <video muted preload="metadata" src={p.media[0].file} />
                    ) : (
                      <img
                        loading="lazy"
                        src={p.media[0]?.file}
                        alt={p.caption}
                      />
                    )}
                    {p.media[0]?.media_type === "video" ? (
                      <Clapperboard className="tileType" />
                    ) : (
                      p.media.length > 1 && <Images className="tileType" />
                    )}
                    <span>
                      <Heart />
                      {p.likes_count}
                      <MessageCircle />
                      {p.comments_count}
                    </span>
                  </button>
                ))}
              </div>
            )
          )}
          {!loading && !shown.length && isProfile && current && (
            <EmptyProfile
              user={current}
              me={me}
              mode={mode}
              create={() => setModal("create")}
            />
          )}
          {!loading && !posts.length && home && (
            <div className="empty">
              <h2>Ваша лента</h2>
              <button className="blue" onClick={() => go("/explore")}>
                Найти авторов
              </button>
            </div>
          )}
          {next && !reels && !search && (
            <button className="alt" onClick={more} disabled={loading}>
              Показать ещё
            </button>
          )}
        </main>
        {me && home && (
          <aside className="people">
            <div className="between">
              <Person
                user={me}
                size={50}
                onClick={() => profile(me.username)}
              />
              <button className="blue" onClick={() => setModal("options")}>
                Настройки
              </button>
            </div>
            <div className="between">
              <h3>Рекомендации для вас</h3>
              <button
                onClick={() => {
                  go("/explore");
                  setSearch(true);
                }}
              >
                Все
              </button>
            </div>
            {suggestions.slice(0, 5).map((u) => (
              <div className="row" key={u.id}>
                <Person user={u} onClick={() => profile(u.username)} />
                <button className="blue" onClick={() => follow(u)}>
                  Подписаться
                </button>
              </div>
            ))}
            <div className="softText">
              <button onClick={() => go("/explore")}>Интересное</button> ·{" "}
              <button onClick={() => setModal("help")}>Помощь</button> ·{" "}
              <button onClick={() => setDark(!dark)}>
                {dark ? "Светлая тема" : "Тёмная тема"}
              </button>
            </div>
          </aside>
        )}
      </div>
      {!chat && me && (
        <button className="floating" onClick={() => messageUser(null)}>
          <Send size={22} />
          <b>Сообщения</b>
          {unread > 0 && <i className="unread" />}
          <span className="facepile">
            {people.slice(0, 3).map((u) => (
              <Avatar key={u.id} user={u} size={27} />
            ))}
          </span>
        </button>
      )}
      {chat && me && (
        <Messenger
          me={me}
          report={report}
          peer={peer}
          setPeer={setPeer}
          expanded={expanded}
          setExpanded={setExpanded}
          close={() => setChat(false)}
          onRead={checkInbox}
        />
      )}
      {modal && (
        <Modal kind={modal} close={close} wide={modal === "post"}>
          {modal === "options" ? (
            <div className="options">
              <h2>Настройки</h2>
              <button
                onClick={() => {
                  setDark(!dark);
                  close();
                }}
              >
                {dark ? <Sun /> : <Moon />}
                {dark ? "Светлая тема" : "Тёмная тема"}
              </button>
              <button
                onClick={() => {
                  go("/profile/" + encodeURIComponent(me.username));
                  setMode("saved");
                }}
              >
                Сохранённое
              </button>
              <button onClick={() => setModal("help")}>Помощь</button>
              {!preview && (
                <button
                  onClick={() => {
                    setTokens(null);
                    setChat(false);
                    setMe(null);
                    setAuth(false);
                    go("/");
                  }}
                >
                  <LogOut />
                  Выйти
                </button>
              )}
            </div>
          ) : modal === "help" ? (
            <>
              <h2>Помощь</h2>
              <p>
                Дважды нажмите на снимок, чтобы поставить лайк. Закладки
                находятся в вашем профиле. Чтобы отправить сообщение, откройте
                профиль автора и нажмите «Написать».
              </p>
              <p>
                {preview
                  ? "Это демоверсия. Данные хранятся на вашем устройстве."
                  : "Это самостоятельная фотосеть. Для входа используйте созданный здесь аккаунт."}
              </p>
            </>
          ) : modal === "notifications" ? (
            <Notifications
              profile={profile}
              report={report}
              goPost={(id) => go("/post/" + id)}
              changed={refresh}
            />
          ) : modal === "create" || modal === "newStory" ? (
            <Create
              initialStory={modal === "newStory"}
              report={report}
              done={() => {
                close();
                go("/");
              }}
            />
          ) : modal === "edit" ? (
            <Edit
              user={current}
              report={report}
              done={() => {
                close();
                refresh();
              }}
            />
          ) : modal === "story" ? (
            <StoryPlayer
              stories={stories}
              index={storyIndex}
              setIndex={setStoryIndex}
              close={close}
            />
          ) : modal === "post" && selected ? (
            <PostCard post={selected} {...args} detail />
          ) : (
            <>
              <h2>{modal === "followers" ? "Подписчики" : "Подписки"}</h2>
              {relations.map((u) => (
                <button
                  className="person"
                  key={u.id}
                  onClick={() => profile(u.username)}
                >
                  <Avatar user={u} />
                  {u.username}
                </button>
              ))}
              {!relations.length && <p>Список пуст</p>}
            </>
          )}
          {message && <p role="status">{message}</p>}
        </Modal>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
