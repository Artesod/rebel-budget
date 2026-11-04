"""Tools the AI chat can call to read the user's own data.

Every tool is scoped to one user_id, so the model can never see another
user's expenses. None of these tools write to the database: logging an
expense only produces a draft, which the user saves with a button in the app.

Dates: expenses are stored as naive datetimes that the app treats as the
user's local wall-clock time. `now` is the user's local time, sent by the
browser, so "this week" and "today" match the dashboard.
"""

from datetime import datetime, date, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from ..models.expense import Expense
from ..models.user import User

# Keep in sync with EXPENSE_CATEGORIES in ai_service.py and the frontend list.
CATEGORIES = [
    "Food & Dining", "Transportation", "Shopping", "Entertainment",
    "Bills & Utilities", "Healthcare", "Travel", "Education",
    "Groceries", "Gas", "Insurance", "Investment", "Other",
]

# Matches MAX_AMOUNT in frontend/src/lib/money.ts.
MAX_AMOUNT = 1_000_000
MAX_DESCRIPTION_CHARS = 100
MAX_FOUND_EXPENSES = 20


TOOL_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_budget_status",
            "description": (
                "This week's budget status: weekly budget, amount spent this week, amount left, "
                "days left in the week (today included), and how much can be spent per day to stay "
                "on budget. Weeks start on Monday. Use this for questions like 'how much do I have "
                "left' or 'how much money do I have'."
            ),
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_spending_summary",
            "description": (
                "Total spending between two dates (inclusive), with a breakdown by category. "
                "Optionally limit to one category. Call it twice to compare two periods."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "start_date": {"type": "string", "description": "First day, YYYY-MM-DD."},
                    "end_date": {"type": "string", "description": "Last day, YYYY-MM-DD."},
                    "category": {"type": "string", "enum": CATEGORIES},
                },
                "required": ["start_date", "end_date"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "find_expenses",
            "description": (
                f"Find individual expenses, newest first, up to {MAX_FOUND_EXPENSES}. "
                "All filters are optional and combine."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "search": {"type": "string", "description": "Text to match in the description or notes."},
                    "category": {"type": "string", "enum": CATEGORIES},
                    "start_date": {"type": "string", "description": "First day, YYYY-MM-DD."},
                    "end_date": {"type": "string", "description": "Last day, YYYY-MM-DD."},
                    "min_amount": {"type": "number"},
                    "max_amount": {"type": "number"},
                    "limit": {"type": "integer", "minimum": 1, "maximum": MAX_FOUND_EXPENSES},
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "draft_expense",
            "description": (
                "Prepare a new expense for the user to save. This does NOT save it: the app shows "
                "the user a card with Save and Cancel buttons. Only call it once you know the amount "
                "and what it was for; ask the user for anything missing first. Leave out category "
                "to have it picked from the description. Leave out date for today."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "amount": {"type": "number", "description": "Amount in dollars, greater than 0."},
                    "description": {"type": "string", "description": "Short description, like 'Lunch'."},
                    "category": {"type": "string", "enum": CATEGORIES},
                    "date": {"type": "string", "description": "Day of the expense, YYYY-MM-DD."},
                },
                "required": ["amount", "description"],
                "additionalProperties": False,
            },
        },
    },
]


class ToolError(ValueError):
    """Bad tool arguments. The message goes back to the model so it can fix the call."""


def start_of_week(moment: datetime) -> datetime:
    """Monday 00:00 of the week containing `moment` (matches startOfWeek in petStats.ts)."""
    day = datetime(moment.year, moment.month, moment.day)
    return day - timedelta(days=day.weekday())


def _parse_day(value: Optional[str], field: str) -> Optional[date]:
    if value in (None, ""):
        return None
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ToolError(f"{field} must be a date like 2026-01-31, got {value!r}.")


def _day_range(start: Optional[date], end: Optional[date]):
    """Turn inclusive days into a [start, end) datetime range."""
    start_dt = datetime(start.year, start.month, start.day) if start else None
    end_dt = datetime(end.year, end.month, end.day) + timedelta(days=1) if end else None
    if start_dt and end_dt and start_dt >= end_dt:
        raise ToolError("start_date must be on or before end_date.")
    return start_dt, end_dt


def _money(value: float) -> float:
    return round(float(value), 2)


def _expense_row(expense: Expense) -> Dict[str, Any]:
    row = {
        "description": expense.description,
        "amount": _money(expense.amount),
        "category": expense.category,
        "date": expense.date.strftime("%Y-%m-%d %H:%M") if expense.date else None,
    }
    if expense.notes:
        row["notes"] = expense.notes
    return row


def get_budget_status(db: Session, user_id: int, now: datetime) -> Dict[str, Any]:
    week_start = start_of_week(now)
    week_end = week_start + timedelta(days=7)
    expenses = (
        db.query(Expense)
        .filter(Expense.user_id == user_id, Expense.date >= week_start, Expense.date < week_end)
        .all()
    )
    spent = sum(e.amount for e in expenses)
    days_left = 7 - (now.date() - week_start.date()).days  # Monday = 7, Sunday = 1

    user = db.query(User).filter(User.id == user_id).first()
    budget = user.weekly_budget if user and user.weekly_budget and user.weekly_budget > 0 else None

    status: Dict[str, Any] = {
        "today": now.strftime("%A %Y-%m-%d"),
        "week_start": week_start.strftime("%Y-%m-%d"),
        "spent_this_week": _money(spent),
        "expenses_this_week": len(expenses),
        "days_left_including_today": days_left,
    }
    if budget is None:
        status["weekly_budget"] = None
        status["note"] = "No weekly budget is set. The user can set one in the app."
    else:
        remaining = budget - spent
        status["weekly_budget"] = _money(budget)
        status["remaining"] = _money(remaining)
        status["per_day_to_stay_on_budget"] = _money(max(remaining, 0) / days_left)
        status["over_budget"] = remaining < 0
    return status


def get_spending_summary(
    db: Session,
    user_id: int,
    now: datetime,
    start_date: str,
    end_date: str,
    category: Optional[str] = None,
) -> Dict[str, Any]:
    start = _parse_day(start_date, "start_date")
    end = _parse_day(end_date, "end_date")
    if not start or not end:
        raise ToolError("start_date and end_date are both required.")
    start_dt, end_dt = _day_range(start, end)

    query = db.query(Expense).filter(
        Expense.user_id == user_id, Expense.date >= start_dt, Expense.date < end_dt
    )
    if category:
        query = query.filter(Expense.category == category)
    expenses = query.all()

    by_category: Dict[str, Dict[str, float]] = {}
    for e in expenses:
        entry = by_category.setdefault(e.category, {"total": 0.0, "count": 0})
        entry["total"] += e.amount
        entry["count"] += 1

    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "category": category,
        "total": _money(sum(e.amount for e in expenses)),
        "expense_count": len(expenses),
        "by_category": [
            {"category": name, "total": _money(v["total"]), "count": int(v["count"])}
            for name, v in sorted(by_category.items(), key=lambda kv: kv[1]["total"], reverse=True)
        ],
    }


def find_expenses(
    db: Session,
    user_id: int,
    now: datetime,
    search: Optional[str] = None,
    category: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_amount: Optional[float] = None,
    max_amount: Optional[float] = None,
    limit: Optional[int] = None,
) -> Dict[str, Any]:
    start_dt, end_dt = _day_range(_parse_day(start_date, "start_date"), _parse_day(end_date, "end_date"))
    limit = max(1, min(int(limit or 10), MAX_FOUND_EXPENSES))

    query = db.query(Expense).filter(Expense.user_id == user_id)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(Expense.description.ilike(pattern) | Expense.notes.ilike(pattern))
    if category:
        query = query.filter(Expense.category == category)
    if start_dt:
        query = query.filter(Expense.date >= start_dt)
    if end_dt:
        query = query.filter(Expense.date < end_dt)
    if min_amount is not None:
        query = query.filter(Expense.amount >= min_amount)
    if max_amount is not None:
        query = query.filter(Expense.amount <= max_amount)

    total_matches = query.count()
    rows = query.order_by(Expense.date.desc()).limit(limit).all()
    return {
        "total_matches": total_matches,
        "shown": len(rows),
        "expenses": [_expense_row(e) for e in rows],
    }


def check_draft(now: datetime, amount: Any, description: Any, category: Optional[str] = None,
                date_value: Optional[str] = None) -> Dict[str, Any]:
    """Validate a draft. Category may still be empty; the caller fills it in."""
    try:
        amount = float(amount)
    except (TypeError, ValueError):
        raise ToolError("amount must be a number.")
    if not amount > 0:
        raise ToolError("amount must be greater than 0. Ask the user for the amount.")
    if amount > MAX_AMOUNT:
        raise ToolError(f"amount can't be over {MAX_AMOUNT}. Ask the user to check it.")

    description = str(description or "").strip()
    if not description:
        raise ToolError("description is empty. Ask the user what the expense was for.")
    description = description[:MAX_DESCRIPTION_CHARS]

    if category and category not in CATEGORIES:
        category = None

    day = _parse_day(date_value, "date")
    if day is None:
        when = now.replace(microsecond=0)
    else:
        if day > now.date():
            raise ToolError("date is in the future. Ask the user to check the date.")
        # Past days get noon, so the expense lands on that day in any view.
        when = now.replace(microsecond=0) if day == now.date() else datetime(day.year, day.month, day.day, 12)

    return {
        "amount": _money(amount),
        "description": description,
        "category": category,
        "date": when.strftime("%Y-%m-%dT%H:%M:%S"),
    }
