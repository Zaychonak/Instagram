import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Heart,
  Bookmark,
  MessageCircle,
  Send,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Upload,
  Camera,
  Plus,
} from "lucide-react";
import { api, drf, preview } from "./api";

export async function sharePost(post, report) {
  const url = location.origin + (preview ? "/#" : "") + "/post/" + post.id;
  try {
    if (navigator.share) await navigator.share({ url });
    else {
      await navigator.clipboard.writeText(url);
      report("Ссылка скопирована");
    }
  } catch (e) {
    if (e.name !== "AbortError") report(e);
  }
}

export function Avatar({ user, size = 38 }) {
  return user?.avatar ? (
    <img
      className="avatar"
      style={{ width: size, height: size }}
      src={user.avatar}
      alt=""
    />
  ) : (
    <span className="avatar initials" style={{ width: size, height: size }}>
      {user?.username?.slice(0, 1).toUpperCase()}
    </span>
  );
}
export function Icon({ label, children, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      {children}
    </button>
  );
}
export function Modal({ close, children, wide = false, kind }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className={wide ? "wide" : kind}
    >
      <div className="modalBody">
        <Icon className="close" label="Закрыть" onClick={close}>
          <X />
        </Icon>
        {children}
      </div>
    </dialog>
  );
}
export function Media({ item, ...props }) {
  return item?.media_type === "video" ? (
    <video src={item.file} controls playsInline {...props} />
  ) : (
    <img src={item?.file} alt="Фотография публикации" {...props} />
  );
}
export function Carousel({ post, double }) {
  const [index, set] = useState(0);
  const media = post.media;
  return (
    <div className="carousel" onDoubleClick={double}>
      <Media item={media[index] || media[0]} />
      {media.length > 1 && (
        <>
          <Icon
            label="Предыдущее фото"
            className="prev"
            onClick={() => set((index + media.length - 1) % media.length)}
          >
            <ChevronLeft />
          </Icon>
          <Icon
            label="Следующее фото"
            className="next"
            onClick={() => set((index + 1) % media.length)}
          >
            <ChevronRight />
          </Icon>
          <span className="dots">
            {media.map((_, i) => (i === index ? "●" : "○")).join(" ")}
          </span>
        </>
      )}
    </div>
  );
}
export function PostCard({
  post,
  me,
  open,
  profile,
  change,
  remove,
  report,
  archive,
  detail = false,
}) {
  const [comments, setComments] = useState([]),
    [reply, setReply] = useState(null),
    [text, setText] = useState(""),
    [menu, setMenu] = useState(false),
    [flash, setFlash] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    if (detail)
      drf("posts/" + post.id + "/comments/")
        .then(setComments)
        .catch(report);
  }, [post.id, detail]);
  const safe = (fn) => async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await fn();
    } catch (e) {
      report(e);
    } finally {
      busy.current = false;
    }
  };
  const like = safe(async () =>
    change({
      ...post,
      ...(await api("/api/fast/posts/" + post.id + "/like", "POST")),
    }),
  );
  async function comment(e) {
    e.preventDefault();
    if (!text.trim() || busy.current) return;
    await safe(async () => {
      const c = await drf("posts/" + post.id + "/comments/", "POST", {
        text,
        parent: reply?.id || null,
      });
      setComments((prev) => [...prev, c]);
      change({ ...post, comments_count: post.comments_count + 1 });
      setText("");
      setReply(null);
    })();
  }
  const double = () => {
    setFlash(true);
    setTimeout(() => setFlash(false), 600);
    if (!post.is_liked) like();
  };
  const elapsed = Math.max(
    0,
    Math.floor((Date.now() - new Date(post.created_at)) / 60000),
  );
  const age =
    elapsed < 1
      ? "сейчас"
      : elapsed < 60
        ? elapsed + " мин."
        : elapsed < 1440
          ? Math.floor(elapsed / 60) + " ч."
          : Math.floor(elapsed / 1440) + " дн.";
  const header = (
    <div className="row author">
      <button onClick={() => profile(post.author.username)}>
        <span className="miniRing">
          <Avatar size={36} user={post.author} />
        </span>
        <span className="personInfo">
          <b>{post.author.username}</b> <time>· {age}</time>
          <small>{post.location}</small>
        </span>
      </button>
      <Icon
        className="push"
        label="Действия с публикацией"
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis />
      </Icon>
      {menu && (
        <div className="dropdown">
          <button
            onClick={() => {
              setMenu(false);
              sharePost(post, report);
            }}
          >
            Поделиться
          </button>
          {me.id === post.author.id && (
            <>
              <button
                onClick={() => {
                  setMenu(false);
                  archive(post);
                }}
              >
                {post.is_archived ? "Вернуть из архива" : "В архив"}
              </button>
              <button
                onClick={safe(async () => {
                  if (window.confirm("Удалить публикацию?")) {
                    await drf("posts/" + post.id + "/", "DELETE");
                    remove(post.id);
                  }
                })}
              >
                Удалить
              </button>
            </>
          )}
          <button onClick={() => setMenu(false)}>Отмена</button>
        </div>
      )}
    </div>
  );
  const actions = (
    <div className="row controls">
      <Icon label="Нравится" aria-pressed={post.is_liked} onClick={like}>
        <Heart
          fill={post.is_liked ? "#e43856" : "none"}
          color={post.is_liked ? "#e43856" : "currentColor"}
        />{" "}
        {post.likes_count}
      </Icon>
      <Icon
        label="Комментарии"
        onClick={() =>
          detail
            ? document.getElementById("comment-detail")?.focus()
            : open(post)
        }
      >
        <MessageCircle /> {post.comments_count}
      </Icon>
      <Icon label="Поделиться ссылкой" onClick={() => sharePost(post, report)}>
        <Send />
      </Icon>
      <Icon
        className="push"
        label="Сохранить"
        aria-pressed={post.is_bookmarked}
        onClick={safe(async () =>
          change({
            ...post,
            ...(await drf(
              "posts/" + post.id + "/bookmark/",
              post.is_bookmarked ? "DELETE" : "PUT",
            )),
          }),
        )}
      >
        <Bookmark fill={post.is_bookmarked ? "currentColor" : "none"} />
      </Icon>
    </div>
  );
  const photo = (
    <div className="imageWrap">
      {!detail && header}
      <Carousel post={post} double={double} />
      {flash && (
        <Heart className="pulse" size={80} fill="white" color="white" />
      )}
    </div>
  );
  const footer = (
    <>
      <p className="caption">
        <b>{post.author.username}</b>{" "}
        {post.caption.split(/(https?:\/\/[^\s]+)/).map((bit, i) =>
          /^https?:/.test(bit) ? (
            <a
              key={i}
              className="blue"
              target="_blank"
              rel="noreferrer"
              href={bit}
            >
              {bit.includes("t-j.ru") ? "Подборка дорам на Т—Ж" : bit}
            </a>
          ) : (
            bit
          ),
        )}
      </p>
      {!detail && (
        <button className="muted" onClick={() => open(post)}>
          Посмотреть комментарии ({post.comments_count})
        </button>
      )}
      {detail && (
        <div className="comments">
          {comments.map((c) => (
            <div key={c.id} className={c.parent ? "reply" : ""}>
              <b>{c.author.username}</b>{" "}
              {c.parent && (
                <small>
                  ↳{" "}
                  {
                    comments.find((x) => x.id === c.parent)?.author.username
                  }{" "}
                </small>
              )}
              {c.text} <button onClick={() => setReply(c)}>Ответить</button>
            </div>
          ))}
        </div>
      )}
      {reply && (
        <button onClick={() => setReply(null)}>
          Ответ для {reply.author.username} ×
        </button>
      )}
      <form onSubmit={comment} className="inline">
        <input
          aria-label="Комментарий"
          id={detail ? "comment-detail" : undefined}
          placeholder="Добавьте комментарий…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2200}
        />
        <button disabled={!text.trim()}>Опубликовать</button>
      </form>
    </>
  );
  return detail ? (
    <div className="detail">
      {photo}
      <section>
        {header}
        {actions}
        {footer}
      </section>
    </div>
  ) : (
    <article>
      {photo}
      {actions}
      {footer}
    </article>
  );
}
export function Create({ done, report, initialStory = false }) {
  const [files, setFiles] = useState([]),
    [urls, setUrls] = useState([]),
    [story, setStory] = useState(initialStory),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach(URL.revokeObjectURL);
  }, [files]);
  function select(list) {
    const arr = Array.from(list);
    if (arr.length > (story ? 1 : 10)) return report("Слишком много файлов");
    setFiles(arr);
  }
  async function submit(e) {
    e.preventDefault();
    if (!files.length || busy) return;
    setBusy(true);
    try {
      const f = new FormData(e.currentTarget);
      for (const file of files) f.append(story ? "file" : "files", file);
      await drf(story ? "stories/" : "posts/", "POST", f);
      done();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <h2>Создать</h2>
      <div className="switch">
        <button
          type="button"
          aria-pressed={!story}
          onClick={() => setStory(false)}
        >
          Публикация
        </button>
        <button
          type="button"
          aria-pressed={story}
          onClick={() => {
            setStory(true);
            setFiles(files.slice(0, 1));
          }}
        >
          История
        </button>
      </div>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          select(e.dataTransfer.files);
        }}
      >
        <Upload /> Перетащите файлы или выберите с устройства
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
          multiple={!story}
          onChange={(e) => select(e.target.files)}
        />
      </label>
      <div className="thumbs">
        {urls.map((u, i) => (
          <Media
            key={u}
            item={{
              media_type: files[i]?.type.startsWith("video")
                ? "video"
                : "photo",
              file: u,
            }}
          />
        ))}
      </div>
      {!story && (
        <>
          <label>
            Подпись
            <textarea name="caption" />
          </label>
          <label>
            Место
            <input name="location" maxLength={180} />
          </label>
        </>
      )}
      <button className="primary" disabled={!files.length || busy}>
        {busy ? "Загрузка…" : "Поделиться"}
      </button>
    </form>
  );
}
export function Edit({ user, done, report }) {
  const [busy, set] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        set(true);
        const f = new FormData(e.currentTarget);
        if (!f.get("avatar")?.size) f.delete("avatar");
        f.set("is_private", e.currentTarget.elements.is_private.checked);
        try {
          await drf("users/" + user.id + "/", "PATCH", f);
          done();
        } catch (err) {
          report(err);
        } finally {
          set(false);
        }
      }}
    >
      <h2>Редактировать профиль</h2>
      {[
        ["full_name", "Имя"],
        ["bio", "О себе"],
        ["website", "Сайт"],
      ].map(([name, label]) => (
        <label key={name}>
          {label}
          <input name={name} defaultValue={user[name]} />
        </label>
      ))}
      <label>
        Аватар
        <input
          name="avatar"
          type="file"
          accept="image/png,image/jpeg,image/webp"
        />
      </label>
      <label>
        <input
          type="checkbox"
          name="is_private"
          defaultChecked={user.is_private}
        />{" "}
        Закрытый профиль
      </label>
      <button disabled={busy} className="primary">
        Сохранить
      </button>
    </form>
  );
}
