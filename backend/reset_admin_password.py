#!/usr/bin/env python3
import os
import sys
from getpass import getpass

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.models.database import Base, SessionLocal, engine
from app.models.expense import Expense
from app.models.user import User
from app.utils.security import Auth, is_password_strong_enough

_ = Expense


def list_users(db):
    users = db.query(User).order_by(User.email.asc()).all()
    if not users:
        print("No users found in database.")
        return []

    print("\nCurrent users:")
    print("-" * 60)
    for user in users:
        admin_badge = "ADMIN" if user.is_admin else "USER"
        print(f"{admin_badge} | {user.email}")
    print("-" * 60)
    return users


def reset_user_password(db, email: str, new_password: str):
    user = db.query(User).filter(User.email == email).first()
    if not user:
        return False, "User not found"

    user.hashed_password = Auth.hash_password(new_password)
    user.failed_login_attempts = 0
    user.locked_until = None
    db.commit()
    return True, "Password reset successfully"


def prompt_for_password():
    while True:
        password = getpass("New password: ")
        confirm_password = getpass("Confirm new password: ")

        if password != confirm_password:
            print("Passwords do not match. Please try again.")
            continue

        is_strong, message = is_password_strong_enough(password)
        if not is_strong:
            print(message)
            continue

        return password


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        print("Rebel Budget Password Reset")
        list_users(db)
        email = input("\nEmail to reset: ").strip()
        if not email:
            print("Email is required.")
            return

        existing_user = db.query(User).filter(User.email == email).first()
        if not existing_user:
            print("User not found")
            return

        new_password = prompt_for_password()
        success, message = reset_user_password(db, email, new_password)
        if success:
            print(f"Password reset for {email}.")
        else:
            print(message)
    finally:
        db.close()


if __name__ == "__main__":
    main()
