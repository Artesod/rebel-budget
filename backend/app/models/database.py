from sqlalchemy import create_engine, inspect, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./finance_ai.db")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {}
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
