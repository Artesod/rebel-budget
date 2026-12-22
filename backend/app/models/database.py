from sqlalchemy import create_engine, inspect, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./finance_ai.db")

# Some hosts hand out "postgres://" URLs, which SQLAlchemy no longer accepts.
# Name the driver too: SQLAlchemy 2.1 picks psycopg (v3) for a bare
# "postgresql://", but requirements.txt installs psycopg2.
for prefix in ("postgres://", "postgresql://"):
    if DATABASE_URL.startswith(prefix):
        DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len(prefix):]
        break

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    # Hosted Postgres (Supabase): its pooler closes idle connections, so test
    # each pooled connection before use instead of failing the request.
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args={} if "sslmode=" in DATABASE_URL else {"sslmode": "require"},
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_user_columns(bind):
    """Add user columns introduced after a database was first created.

    create_all() never alters existing tables, so older local databases
    need the new nullable columns added in place.
    """
    columns = {column["name"] for column in inspect(bind).get_columns("users")}
    if "weekly_budget" not in columns:
        with bind.begin() as conn:
            conn.execute(text("ALTER TABLE users ADD COLUMN weekly_budget FLOAT"))
