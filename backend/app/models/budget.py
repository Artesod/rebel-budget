from sqlalchemy import Column, Integer, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
from pydantic import BaseModel
from datetime import datetime
from .database import Base


class BudgetChange(Base):
    """One row per weekly-budget change.

    Past weeks are judged against the budget that was in effect when they
    started, so raising the budget never rewrites history.
    """

    __tablename__ = "budget_changes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    weekly_budget = Column(Float, nullable=False)
    effective_from = Column(DateTime, nullable=False, default=func.now())


class BudgetChangeResponse(BaseModel):
    weekly_budget: float
    effective_from: datetime

    class Config:
        from_attributes = True
