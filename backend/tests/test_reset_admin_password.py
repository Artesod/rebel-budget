import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import MagicMock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.models.database import Base
from app.models.expense import Expense
from app.models.user import User
from app.utils.security import Auth
import reset_admin_password
from reset_admin_password import reset_user_password

_ = Expense


class ResetPasswordScriptTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "test_reset.db"
        self.engine = create_engine(
            f"sqlite:///{self.db_path}",
            connect_args={"check_same_thread": False},
        )
        self.SessionLocal = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=self.engine,
        )
        Base.metadata.create_all(bind=self.engine)

    def tearDown(self):
        self.engine.dispose()
        self.temp_dir.cleanup()

    def test_reset_user_password_updates_hash_and_unlocks_user(self):
        db = self.SessionLocal()
        user = User(
            email="admin@example.com",
            hashed_password=Auth.hash_password("OldPassword123"),
            is_admin=True,
            is_verified=True,
            failed_login_attempts=5,
            locked_until=datetime.now() + timedelta(minutes=15),
        )
        db.add(user)
        db.commit()

        success, message = reset_user_password(
            db, "admin@example.com", "NewPassword123"
        )

        self.assertTrue(success)
        self.assertEqual(message, "Password reset successfully")

        db.close()

        verification_db = self.SessionLocal()
        updated_user = (
            verification_db.query(User)
            .filter(User.email == "admin@example.com")
            .first()
        )
        self.assertIsNotNone(updated_user)
        self.assertTrue(
            Auth.verify_password("NewPassword123", updated_user.hashed_password)
        )
        self.assertEqual(updated_user.failed_login_attempts, 0)
        self.assertIsNone(updated_user.locked_until)

        verification_db.close()

    def test_reset_user_password_returns_error_for_unknown_email(self):
        db = self.SessionLocal()

        success, message = reset_user_password(
            db, "missing@example.com", "NewPassword123"
        )

        self.assertFalse(success)
        self.assertEqual(message, "User not found")

        db.close()

    def test_main_does_not_prompt_for_password_when_email_is_unknown(self):
        mock_db = MagicMock()
        mock_db.query.return_value.filter.return_value.first.return_value = None

        with (
            patch.object(reset_admin_password.Base.metadata, "create_all"),
            patch.object(reset_admin_password, "SessionLocal", return_value=mock_db),
            patch.object(reset_admin_password, "list_users"),
            patch("builtins.input", return_value="missing@example.com"),
            patch.object(
                reset_admin_password,
                "prompt_for_password",
                return_value="NewPassword123",
            ) as prompt_for_password,
            patch("builtins.print") as mock_print,
        ):
            reset_admin_password.main()

        prompt_for_password.assert_not_called()
        mock_print.assert_any_call("User not found")
        mock_db.close.assert_called_once()
