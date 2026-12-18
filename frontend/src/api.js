const key = "instagram.local.tokens";
let tokens = JSON.parse(sessionStorage.getItem(key) || "null");
let refreshing = null;
export function setTokens(value) {
  tokens = value;
  if (value) sessionStorage.setItem(key, JSON.stringify(value));
  else sessionStorage.removeItem(key);
  document.cookie =
    "media_access=" +
    (value?.access || "") +
    "; Path=/media/; SameSite=Strict; Max-Age=" +
    (value ? 900 : 0);
}
if (tokens) setTokens(tokens);
export const signedIn = () => Boolean(tokens);
async function refresh() {
  if (!refreshing)
    refreshing = (async () => {
      const previous = tokens;
      const r = await fetch("/api/drf/auth/refresh/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: previous?.refresh }),
      });
      if (previous !== tokens) return;
      if (!r.ok) {
        setTokens(null);
        window.dispatchEvent(new Event("expired"));
        return;
      }
      setTokens({ ...previous, ...(await r.json()) });
    })().finally(() => {
      refreshing = null;
    });
  await refreshing;
}
export async function api(path, method = "GET", data = null, retry = true) {
  const form = data instanceof FormData;
  const headers = {};
  if (tokens) headers.Authorization = "Bearer " + tokens.access;
  if (data && !form) headers["Content-Type"] = "application/json";
  const r = await fetch(path, {
    method,
    headers,
    body: data ? (form ? data : JSON.stringify(data)) : undefined,
  });
  if (r.status === 401 && tokens && retry) {
    await refresh();
    if (tokens) return api(path, method, data, false);
  }
  if (r.status === 204) return null;
  const body = await r
    .json()
    .catch(() => ({ detail: "Сервис временно недоступен" }));
  if (!r.ok) throw new Error(Object.values(body).flat().join(" · "));
  return body;
}
export const drf = (path, ...args) => api("/api/drf/" + path, ...args);

export async function watchLikes(signal, receive) {
  while (!signal.aborted && tokens) {
    try {
      const res = await fetch("/api/fast/events", {
        headers: { Authorization: "Bearer " + tokens.access },
        signal,
      });
      if (res.status === 401) {
        await refresh();
        continue;
      }
      if (!res.ok) throw Error("stream");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let boundary;
        while ((boundary = buffer.indexOf("\n\n")) >= 0) {
          const line = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (line.startsWith("data: ")) receive(JSON.parse(line.slice(6)));
        }
      }
    } catch {
      if (signal.aborted) return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
}

export const preview = import.meta.env.MODE === "showcase";
