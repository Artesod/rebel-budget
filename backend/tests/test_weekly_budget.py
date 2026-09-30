import sys
import tempfile
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker

sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.models.database import Base, ensure_user_columns, get_db
from app.models.expense import Expense
from app.models.user import User
from app.routers import auth
from app.utils.security import get_current_user

_ = Expense


class EnsureUserColumnsTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.engine = create_engine(
            f"sqlite:///{Path(self.temp_dir.name) / 'legacy.db'}",
            connect_args={"check_same_thread": False},
        )

    def tearDown(self):
        self.engine.dispose()
        self.temp_dir.cleanup()

    def test_adds_weekly_budget_to_legacy_users_table(self):
        with self.engine.begin() as conn:
            conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR)"))
            conn.execute(text("INSERT INTO users (id, email) VALUES (1, 'a@example.com')"))

        ensure_user_columns(self.engine)

        columns = {column["name"] for column in inspect(self.engine).get_columns("users")}
        self.assertIn("weekly_budget", columns)
        with self.engine.connect() as conn:
            self.assertIsNone(conn.execute(text("SELECT weekly_budget FROM users")).scalar())

    def test_is_a_no_op_when_column_exists(self):
        Base.metadata.create_all(bind=self.engine)

        ensure_user_columns(self.engine)
        ensure_user_columns(self.engine)

        columns = [column["name"] for column in inspect(self.engine).get_columns("users")]
        self.assertEqual(columns.count("weekly_budget"), 1)


class WeeklyBudgetEndpointTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.engine = create_engine(
            f"sqlite:///{Path(self.temp_dir.name) / 'budget.db'}",
            connect_args={"check_same_thread": False},
        )
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        Base.metadata.create_all(bind=self.engine)

        with self.SessionLocal() as db:
            db.add(User(id=1, email="bunny@example.com", hashed_password="x"))
            db.commit()

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        app = FastAPI()
        app.include_router(auth.router)
        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_current_user] = lambda: {"user_id": 1}
        self.client = TestClient(app)

    def tearDown(self):
        self.engine.dispose()
        self.temp_dir.cleanup()

    def test_sets_weekly_budget_and_returns_user(self):
        response = self.client.put("/auth/me/weekly-budget", json={"weekly_budget": 250})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["weekly_budget"], 250)
        with self.SessionLocal() as db:
            self.assertEqual(db.get(User, 1).weekly_budget, 250)

    def test_rejects_non_positive_budget(self):
        response = self.client.put("/auth/me/weekly-budget", json={"weekly_budget": 0})

        self.assertEqual(response.status_code, 422)

    def test_each_budget_change_is_recorded_with_its_start(self):
        self.client.put("/auth/me/weekly-budget", json={"weekly_budget": 100})
        self.client.put("/auth/me/weekly-budget", json={"weekly_budget": 250})

        history = self.client.get("/auth/me/budget-history").json()

        self.assertEqual([entry["weekly_budget"] for entry in history], [100, 250])
        self.assertTrue(all(entry["effective_from"] for entry in history))

    def test_history_backfills_a_budget_set_before_history_existed(self):
        with self.SessionLocal() as db:
            db.get(User, 1).weekly_budget = 80
            db.commit()

        history = self.client.get("/auth/me/budget-history").json()

        self.assertEqual([entry["weekly_budget"] for entry in history], [80])

    def test_history_is_empty_without_a_budget(self):
        self.assertEqual(self.client.get("/auth/me/budget-history").json(), [])

    def test_me_includes_weekly_budget(self):
        self.client.put("/auth/me/weekly-budget", json={"weekly_budget": 120.5})

        response = self.client.get("/auth/me")

        self.assertEqual(response.json()["weekly_budget"], 120.5)


if __name__ == "__main__":
    unittest.main()
