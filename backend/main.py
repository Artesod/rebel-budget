from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.httpsredirect import HTTPSRedirectMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.exception_handlers import http_exception_handler
from starlette.exceptions import HTTPException as StarletteHTTPException
from app.routers import expenses, ai_assistant, analytics, auth, admin
from app.models.database import engine, Base, ensure_user_columns
from app.services.ai_service import categorize_expense
import os
from dotenv import load_dotenv
from pathlib import Path

# Load environment variables
load_dotenv()

# Create database tables
Base.metadata.create_all(bind=engine)
ensure_user_columns(engine)

app = FastAPI(
    title="Rebel Budget",
    description="A comprehensive financial management tool powered by AI",
    version="1.0.0"
)

# Security middleware (only in production)
use_https = os.getenv("USE_HTTPS", "false").lower() == "true"
if use_https:
    # HTTPS redirect middleware
    app.add_middleware(HTTPSRedirectMiddleware)
    
    # Trusted host middleware for production. Render sets
    # RENDER_EXTERNAL_HOSTNAME (e.g. rebel-budget.onrender.com) on its own,
    # so ALLOWED_HOSTS is only needed for extra domains.
    allowed_hosts = (
        os.getenv("ALLOWED_HOSTS") or os.getenv("RENDER_EXTERNAL_HOSTNAME") or "localhost"
    ).split(",")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)

# Configure CORS. On Render the frontend is served from the same address,
# which Render provides as RENDER_EXTERNAL_URL.
cors_origins = (
    os.getenv("CORS_ORIGINS") or os.getenv("RENDER_EXTERNAL_URL") or "http://localhost:3000"
).split(",")
print(f"🌐 CORS Origins configured: {cors_origins}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request debugging middleware
@app.middleware("http")
async def debug_requests(request: Request, call_next):
    # Log request details
    print(f"🔍 {request.method} {request.url.path}")
    print(f"📍 Client: {request.client.host if request.client else 'Unknown'}")
    print(f"🏷️ Headers: Origin={request.headers.get('origin')}, User-Agent={request.headers.get('user-agent', 'Unknown')[:50]}")
    
    response = await call_next(request)
    
    print(f"📤 Response: {response.status_code}")
    if response.status_code >= 400:
        print(f"❌ Error response for {request.method} {request.url.path}")
    
    return response

# Security headers middleware
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    
    # Security headers for HTTPS
    if use_https:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        # Google Fonts is loaded from index.html, so its two hosts are allowed.
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data: blob:"
        )
    
    return response

# Include routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(expenses.router, prefix="/api/v1")
app.include_router(ai_assistant.router, prefix="/api/v1")
app.include_router(analytics.router, prefix="/api/v1")


@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "message": "Rebel Budget API is running!"}


# Static files and frontend serving (only if built frontend exists)
static_dir = Path("static").resolve()
static_files_dir = static_dir / "static"
index_file = static_dir / "index.html"

if static_files_dir.is_dir() and index_file.is_file():
    # Hashed bundles from the React build (static/css, static/js, static/media)
    app.mount("/static", StaticFiles(directory=static_files_dir), name="static")

    # Everything else: files copied from frontend/public (manifest.json,
    # service-worker.js, sprites/, icons/ ...) are served as they are; any
    # other path gets index.html so the React app can route it.
    #
    # This is a 404 handler, not a catch-all route. A catch-all route matches
    # every path, so the router never gets to redirect "/api/v1/expenses" to
    # the real route "/api/v1/expenses/", and API calls without the trailing
    # slash would fail.
    @app.exception_handler(StarletteHTTPException)
    async def serve_react_app(request: Request, exc: StarletteHTTPException):
        path = request.url.path
        is_api = path == "/api" or path.startswith("/api/")
        if exc.status_code != 404 or is_api or request.method not in ("GET", "HEAD"):
            return await http_exception_handler(request, exc)

        relative = path.lstrip("/")
        if relative:
            candidate = (static_dir / relative).resolve()
            # is_relative_to stops "../" paths from escaping the build folder.
            if candidate.is_relative_to(static_dir) and candidate.is_file():
                headers = {"Cache-Control": "no-cache"} if relative == "service-worker.js" else None
                return FileResponse(candidate, headers=headers)

        return FileResponse(index_file, headers={"Cache-Control": "no-cache"})