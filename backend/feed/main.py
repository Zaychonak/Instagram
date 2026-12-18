import os
from datetime import datetime

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
import django
django.setup()

from asgiref.sync import sync_to_async
from django.core import signing
from django.db import transaction
from django.db.models import Q
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from rest_framework.exceptions import APIException
from rest_framework_simplejwt.authentication import JWTAuthentication

from content.api import post_data, posts_for
from content.models import Like, Post
from users.models import Follow

app = FastAPI(title="Instagram Feed")


@sync_to_async
def resolve_user(authorization):
    auth = JWTAuthentication()
    try:
        token = auth.get_raw_token(authorization.encode())
        if token:
            return auth.get_user(auth.get_validated_token(token))
    except APIException:
        pass
    raise HTTPException(401, "Требуется действующий access-токен")


async def authenticated(authorization: str = Header(default="")):
    return await resolve_user(authorization)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/api/v1/feed")
@app.get("/api/fast/feed")
async def feed(cursor: str | None = None, limit: int = Query(12, ge=1, le=50), user=Depends(authenticated)):
    subscribed = Follow.objects.filter(follower=user, status="accepted").values("following")
    qs = posts_for(user).filter(Q(author=user) | Q(author__in=subscribed), is_archived=False)
    if cursor:
        try:
            stamp, pk = signing.loads(cursor, salt=f"feed-{user.pk}")
            stamp = datetime.fromisoformat(stamp)
        except (signing.BadSignature, ValueError, TypeError):
            raise HTTPException(400, "Неверный курсор")
        qs = qs.filter(Q(created_at__lt=stamp) | Q(created_at=stamp, pk__lt=pk))
    rows = [row async for row in qs.order_by("-created_at", "-pk")[:limit + 1]]
    more = None
    if len(rows) > limit:
        rows.pop()
        more = signing.dumps([rows[-1].created_at.isoformat(), rows[-1].pk], salt=f"feed-{user.pk}")
    return {"results": [post_data(row) for row in rows], "next": more}


@sync_to_async
@transaction.atomic
def toggle(user, post_id):
    if not Post.objects.select_for_update().filter(pk=post_id).first() or not posts_for(user).filter(pk=post_id).exists():
        raise HTTPException(404, "Публикация недоступна")
    pair = dict(user=user, post_id=post_id)
    deleted, _ = Like.objects.filter(**pair).delete()
    if not deleted:
        Like.objects.create(**pair)
    return {"is_liked": not deleted, "likes_count": Like.objects.filter(post_id=post_id).count()}


@app.post("/api/v1/posts/{post_id}/like")
@app.post("/api/fast/posts/{post_id}/like")
async def like(post_id: int, user=Depends(authenticated)):
    from redis.asyncio import Redis
    from redis.exceptions import RedisError

    result = await toggle(user, post_id)
    try:
        async with Redis.from_url(os.environ.get("REDIS_URL", "redis://127.0.0.1:56379/0"),
                                  socket_connect_timeout=1, socket_timeout=1) as client:
            await client.publish("post-likes", str(post_id))
    except RedisError:
        import logging
        logging.getLogger(__name__).warning("Like committed while live updates were unavailable")
    return result

@app.get("/api/fast/events")
async def events(user=Depends(authenticated)):
    import asyncio
    import json

    from fastapi.responses import StreamingResponse
    from redis.asyncio import Redis

    async def stream():
        async with Redis.from_url(os.environ.get("REDIS_URL", "redis://127.0.0.1:56379/0")) as client:
            async with client.pubsub() as sub:
                await sub.subscribe("post-likes")
                # Reconnect periodically so JWT expiry and account status are checked again.
                loop = asyncio.get_running_loop()
                end = loop.time() + 45
                while loop.time() < end:
                    event = await sub.get_message(ignore_subscribe_messages=True, timeout=10)
                    if not event:
                        yield ": keepalive\n\n"
                        continue
                    post_id = int(event["data"])
                    row = await posts_for(user).filter(pk=post_id).values("id", "likes_count", "is_liked").afirst()
                    if row:
                        yield "data: " + json.dumps(row) + "\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"X-Accel-Buffering":"no","Cache-Control":"no-cache"})
