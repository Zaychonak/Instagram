import React, { useState, useEffect } from "react";
import {
  Archive,
  Bookmark,
  Camera,
  Clapperboard,
  Grid3X3,
  Settings,
  Plus,
  MessageCircle,
} from "lucide-react";
import { Avatar, Icon } from "./ui";
import { drf } from "./api";

export function Profile({
  me,
  user,
  mode,
  setMode,
  modal,
  connect,
  follow,
  chat,
  story,
  report,
}) {
  const mine = user.id === me.id;
  const [stories, setStories] = useState([]);
  useEffect(() => {
    let live = true;
    drf("stories/")
      .then((s) => {
        if (live) setStories(s.filter((x) => x.author.id === user.id));
      })
      .catch(report);
    return () => {
      live = false;
    };
  }, [user.id]);
  const tabs = [
    ["posts", "Публикации", Grid3X3],
    ["video", "Reels", Clapperboard],
  ];
  if (mine)
    tabs.push(
      ["saved", "Сохранённое", Bookmark],
      ["archive", "Архив", Archive],
    );
  return (
    <>
      <section className="profile">
        <div className="profileTop">
          <button
            className="largeAvatar"
            disabled={!stories.length && !mine}
            onClick={() =>
              stories.length ? story(stories, 0) : modal("newStory")
            }
          >
            <Avatar size={138} user={user} />
          </button>
          <div className="profileText">
            <div className="row">
              <h1>{user.username}</h1>
              {mine && (
                <Icon label="Настройки" onClick={() => modal("options")}>
                  <Settings size={22} />
                </Icon>
              )}
            </div>
            <b>{user.full_name}</b>
            <div className="stats">
              <span>
                <b>{user.posts_count}</b> публикаций
              </span>
              <button onClick={() => connect("followers")}>
                <b>{user.followers_count}</b> подписчиков
              </button>
              <button onClick={() => connect("following")}>
                <b>{user.following_count}</b> подписок
              </button>
            </div>
            {user.bio && <p>{user.bio}</p>}
            {user.website && /^https?:\/\//.test(user.website) && (
              <a
                className="blue"
                href={user.website}
                rel="noreferrer"
                target="_blank"
              >
                {user.website}
              </a>
            )}
          </div>
        </div>
        <div className="profileButtons">
          {mine ? (
            <>
              <button className="alt" onClick={() => modal("edit")}>
                Редактировать профиль
              </button>
              <button
                className="alt"
                onClick={() =>
                  setMode(mode === "archive" ? "posts" : "archive")
                }
              >
                {mode === "archive" ? "К публикациям" : "Посмотреть архив"}
              </button>
            </>
          ) : (
            <>
              <button
                className={user.follow_status ? "alt" : "primary"}
                onClick={() => follow(user)}
              >
                {user.follow_status === "accepted"
                  ? "Вы подписаны"
                  : user.follow_status === "pending"
                    ? "Отменить заявку"
                    : "Подписаться"}
              </button>
              <button className="alt" onClick={() => chat(user)}>
                Написать
              </button>
            </>
          )}
        </div>
        <div className="profileStories">
          {stories.map((s, i) => (
            <button
              className="story"
              key={s.id}
              onClick={() => story(stories, i)}
            >
              <span className="highlight">
                {s.media_type === "video" ? (
                  <video muted src={s.file} />
                ) : (
                  <img src={s.file} alt="" />
                )}
              </span>
              <small>{i === 0 ? "Сегодня" : "История " + (i + 1)}</small>
            </button>
          ))}
          {mine && (
            <button className="story" onClick={() => modal("newStory")}>
              <span className="highlight">
                <Plus size={30} />
              </span>
              <small>Добавить</small>
            </button>
          )}
        </div>
      </section>
      <div className="profileTabs">
        {tabs.map(([key, name, Symbol]) => (
          <button
            key={key}
            title={name}
            aria-label={name}
            aria-pressed={key === mode}
            onClick={() => setMode(key)}
          >
            <Symbol size={22} />
            <span>{name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function EmptyProfile({ user, me, mode, create }) {
  const mine = user?.id === me?.id;
  if (!mine && user?.is_private && user.follow_status !== "accepted")
    return (
      <div className="empty">
        Профиль закрыт. Отправьте заявку, чтобы увидеть публикации.
      </div>
    );
  if (mode === "archive" || mode === "saved")
    return (
      <div className="empty">
        {mode === "archive" ? "Архив пуст" : "Нет сохранённых публикаций"}
      </div>
    );
  if (!mine) return <div className="empty">Здесь пока нет публикаций.</div>;
  return (
    <div className="empty">
      <Camera size={46} strokeWidth={1.4} />
      <h2>{mode === "video" ? "Добавьте видео" : "Поделиться фото"}</h2>
      <p>Здесь появятся ваши публикации.</p>
      <button className="blue" onClick={create}>
        Создать публикацию
      </button>
    </div>
  );
}
