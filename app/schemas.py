"""Pydantic request schemas for FastAPI endpoints."""
from __future__ import annotations

from pydantic import BaseModel, Field


class SimulateRequest(BaseModel):
    city_name: str = Field(default="Lahore")
    avg_temp: float = Field(default=16.0, ge=-10.0, le=55.0)
    avg_humidity: float = Field(default=72.0, ge=0.0, le=100.0)
    avg_wind: float = Field(default=5.5, ge=0.0, le=80.0)
    rain_mm: float = Field(default=0.0, ge=0.0, le=300.0)
    foggy_hours: int = Field(default=4, ge=0, le=24)
    inversion_hours: int = Field(default=8, ge=0, le=24)
    fire_reduction_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    month: int = Field(default=11, ge=1, le=12)
    is_smog_emergency: int = Field(default=0, ge=0, le=1)
    is_eid: int = Field(default=0, ge=0, le=1)
    is_ramadan: int = Field(default=0, ge=0, le=1)
    is_weekend: int = Field(default=0, ge=0, le=1)
    is_reference: int = Field(default=1, ge=0, le=1)
    base_fire_pk: float = Field(default=120.0, ge=0.0, le=5000.0)
    base_fire_in: float = Field(default=250.0, ge=0.0, le=10000.0)
