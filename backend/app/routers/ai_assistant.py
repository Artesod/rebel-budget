from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Dict, Any, List, Literal, Optional
from datetime import datetime, timedelta, timezone

from ..models.database import get_db
from ..models.expense import Expense
from ..services.ai_service import get_financial_insights, chat_with_assistant
from ..utils.security import get_current_user, ai_rate_limit

router = APIRouter(prefix="/ai", tags=["ai-assistant"])

# Matches the maxLength on the chat input in the frontend (TalkMode.tsx).
MAX_CHAT_MESSAGE_CHARS = 500
# Earlier messages sent with each chat request, so follow-up answers have context.
MAX_HISTORY_MESSAGES = 10
MAX_HISTORY_MESSAGE_CHARS = 2000
# Furthest any timezone is from UTC, plus slack for clock drift.
MAX_CLIENT_CLOCK_SKEW = timedelta(hours=15)

class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_HISTORY_MESSAGE_CHARS)

class ChatMessage(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)
    history: List[ChatHistoryMessage] = Field(default_factory=list, max_length=MAX_HISTORY_MESSAGES)
    # The browser's local time, like 2026-11-03T18:40:00, so "today" and
    # "this week" match the dashboard even if the server is in another timezone.
    client_now: Optional[str] = None

class ExpenseDraft(BaseModel):
    amount: float
    description: str
    category: str
    date: str

class ChatResponse(BaseModel):
    response: str
    context: Dict[str, Any] = {}
    # An expense the assistant prepared. The app shows it with Save and Cancel buttons.
    expense_draft: Optional[ExpenseDraft] = None

class InsightsResponse(BaseModel):
    insights: List[str]
    recommendations: List[str]
    summary: Dict[str, Any]

def user_local_now(client_now: Optional[str]) -> datetime:
    """The user's local time from the browser, or server time if missing or implausible."""
    if client_now:
        try:
            parsed = datetime.fromisoformat(client_now).replace(tzinfo=None)
            utc_now = datetime.now(timezone.utc).replace(tzinfo=None)
            if abs(parsed - utc_now) <= MAX_CLIENT_CLOCK_SKEW:
                return parsed.replace(microsecond=0)
        except ValueError:
            pass
    return datetime.now().replace(microsecond=0)

@router.post("/chat", response_model=ChatResponse)
async def chat(
    message: ChatMessage,
    db: Session = Depends(get_db),
    current_user: dict = Depends(ai_rate_limit)
):
    """Chat with the AI assistant. It can look up the user's own data and draft expenses."""

    result = await chat_with_assistant(
        message.message,
        [m.model_dump() for m in message.history],
        db,
        current_user["user_id"],
        user_local_now(message.client_now),
    )

    return ChatResponse(response=result.reply, expense_draft=result.expense_draft)

@router.get("/insights", response_model=InsightsResponse)
async def get_insights(
    days: int = 30,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    """Get AI-powered financial insights based on recent expenses"""
    
    # Get expenses from the specified number of days for the current user
    start_date = datetime.now() - timedelta(days=days)
    expenses = db.query(Expense).filter(
        Expense.user_id == current_user["user_id"],
        Expense.date >= start_date
    ).all()
    
    if not expenses:
        return InsightsResponse(
            insights=["No expenses found for the specified period"],
            recommendations=["Start tracking your expenses to get personalized insights"],
            summary={"total_expenses": 0, "expense_count": 0, "period_days": days}
        )
    
    # Prepare expense data for AI analysis
    expenses_data = []
    for expense in expenses:
        expenses_data.append({
            "description": expense.description,
            "amount": expense.amount,
            "category": expense.category,
            "date": expense.date.isoformat()
        })
    
    # Get AI insights
    ai_insights = await get_financial_insights(expenses_data)
    
    # Calculate summary statistics
    total_amount = sum(expense.amount for expense in expenses)
    categories = {}
    for expense in expenses:
        categories[expense.category] = categories.get(expense.category, 0) + expense.amount
    
    summary = {
        "total_expenses": total_amount,
        "expense_count": len(expenses),
        "period_days": days,
        "average_daily_spend": total_amount / days if days > 0 else 0,
        "category_breakdown": categories,
        "top_category": max(categories.items(), key=lambda x: x[1])[0] if categories else "None"
    }
    
    return InsightsResponse(
        insights=ai_insights.get("insights", []),
        recommendations=ai_insights.get("recommendations", []),
        summary=summary
    )

@router.post("/categorize")
async def categorize_description(
    description: str,
    current_user: dict = Depends(ai_rate_limit)
):
    """Get AI-suggested category for an expense description"""
    
    from ..services.ai_service import categorize_expense
    
    category = await categorize_expense(description)
    return {"suggested_category": category} 