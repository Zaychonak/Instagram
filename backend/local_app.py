"""One origin for the portable Ubuntu distribution."""
from pathlib import Path
from starlette.staticfiles import StaticFiles
from starlette.responses import FileResponse
from config.asgi import application as django
from feed.main import app as fast

dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
frontend = StaticFiles(directory=dist)


async def app(scope, receive, send):
    path = scope.get("path", "/")
    if scope["type"] == "lifespan" or path.startswith(("/api/fast/", "/api/v1/")):
        handler = fast
    elif path.startswith(("/api/", "/admin/", "/media/", "/static/")):
        handler = django
    elif path.startswith(("/assets/", "/photos/")) or path == "/instagram.svg":
        handler = frontend
    else:
        handler = FileResponse(dist / "index.html")
    await handler(scope, receive, send)
