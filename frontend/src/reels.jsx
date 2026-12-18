import React, { useEffect, useRef, useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
} from "lucide-react";
import { Avatar, Icon, sharePost } from "./ui";
import { api, drf } from "./api";

export function Reels({
  posts,
  open,
  profile,
  report,
  change,
  paused,
  more,
  next,
  loading,
}) {
  const [index, set] = useState(0),
    [muted, mute] = useState(true),
    [playing, play] = useState(true);
  const video = useRef(null);
  const lock = useRef(0),
    start = useRef(0);
  const post = posts[index];
  const clip = post?.media.find((m) => m.media_type === "video");
  function step(dir) {
    const now = Date.now();
    if (now - lock.current < 300) return;
    lock.current = now;
    if (dir === 1 && index === posts.length - 1 && next && !loading) more();
    else {
      set((i) => Math.max(0, Math.min(posts.length - 1, i + dir)));
      play(true);
    }
  }
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (playing && !paused)
      v.play().catch((e) => {
        if (e.name !== "AbortError") play(false);
      });
    else v.pause();
  }, [clip?.file, playing, paused]);
  useEffect(() => {
    if (paused) return;
    function handler(e) {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key === "ArrowDown") step(1);
      if (e.key === "ArrowUp") step(-1);
      if (e.code === "Space" && e.target.tagName !== "BUTTON") {
        e.preventDefault();
        play((x) => !x);
      }
    }
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [paused, index, posts.length, next]);
  if (!clip)
    return (
      <div className="empty">
        {loading
          ? "Загрузка роликов…"
          : "Добавьте публикацию с видео, чтобы увидеть её здесь."}
      </div>
    );
  async function react(type) {
    try {
      const newValues =
        type === "like"
          ? await api("/api/fast/posts/" + post.id + "/like", "POST")
          : await drf(
              "posts/" + post.id + "/bookmark/",
              post.is_bookmarked ? "DELETE" : "PUT",
            );
      change({ ...post, ...newValues });
    } catch (e) {
      report(e);
    }
  }
  return (
    <div
      className="reelStage"
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > 20) step(Math.sign(e.deltaY));
      }}
      onTouchStart={(e) => (start.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        const dy = start.current - e.changedTouches[0].clientY;
        if (Math.abs(dy) > 60) step(Math.sign(dy));
      }}
    >
      <div className="reel">
        <video
          ref={video}
          key={clip.file}
          src={clip.file}
          loop
          playsInline
          muted={muted}
          onClick={() => play(!playing)}
          onDoubleClick={() => {
            if (!post.is_liked) react("like");
          }}
        />
        <div className="reelTop">
          <Icon
            label={playing ? "Пауза" : "Воспроизвести"}
            onClick={() => play(!playing)}
          >
            {playing ? <Pause /> : <Play />}
          </Icon>
          <Icon
            label={muted ? "Включить звук" : "Выключить звук"}
            onClick={() => mute(!muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Icon>
        </div>
        <div className="reelBottom">
          <button className="row" onClick={() => profile(post.author.username)}>
            <Avatar user={post.author} />
            <b>{post.author.username}</b>
          </button>
          <p>{post.caption}</p>
        </div>
      </div>
      <div className="reelActions">
        <Icon label="Нравится" onClick={() => react("like")}>
          <Heart fill={post.is_liked ? "#ff4569" : "none"} />
          {post.likes_count}
        </Icon>
        <Icon label="Комментарии" onClick={() => open(post)}>
          <MessageCircle />
          {post.comments_count}
        </Icon>
        <Icon label="Поделиться" onClick={() => sharePost(post, report)}>
          <Send />
        </Icon>
        <Icon label="Сохранить" onClick={() => react("bookmark")}>
          <Bookmark fill={post.is_bookmarked ? "currentColor" : "none"} />
        </Icon>
      </div>
      <div className="reelArrows">
        <Icon
          label="Предыдущий ролик"
          onClick={() => step(-1)}
          disabled={!index}
        >
          <ChevronUp />
        </Icon>
        <Icon
          label="Следующий ролик"
          onClick={() => step(1)}
          disabled={index === posts.length - 1 && !next}
        >
          <ChevronDown />
        </Icon>
      </div>
    </div>
  );
}
