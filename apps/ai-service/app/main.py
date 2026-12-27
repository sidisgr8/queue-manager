from __future__ import annotations

from fastapi import FastAPI
from pydantic import BaseModel, Field

from app.model import QueueWaitPredictor

app = FastAPI(title="QueueSys AI Service", version="2.0.0")
predictor = QueueWaitPredictor()
predictor.train()


class WaitTimeRequest(BaseModel):
    waiting_count: int = Field(ge=0)
    hour_of_day: int = Field(ge=0, le=23)
    day_of_week: int = Field(ge=0, le=6)
    avg_service_time_minutes: float = Field(ge=1, le=240)


class DemandRequest(BaseModel):
    start_hour: int = Field(ge=0, le=23)
    day_of_week: int = Field(ge=0, le=6)
    horizon_hours: int = Field(default=6, ge=1, le=24)
    avg_service_time_minutes: float = Field(default=5.0, ge=1, le=240)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "queuesys-ai-service"}


@app.get("/metrics")
def metrics() -> dict[str, object]:
    assert predictor.report is not None
    return predictor.report.to_dict()


@app.post("/predict/wait-time")
def predict_wait_time(req: WaitTimeRequest) -> dict[str, object]:
    pred = predictor.predict_wait_time(
        waiting_count=req.waiting_count,
        hour_of_day=req.hour_of_day,
        day_of_week=req.day_of_week,
        avg_service_time_minutes=req.avg_service_time_minutes,
    )
    baseline = round(req.waiting_count * req.avg_service_time_minutes, 1)
    assert predictor.report is not None
    return {
        "predicted_wait_minutes": pred,
        "baseline_wait_minutes": baseline,
        "recommended_staff": predictor.recommend_staff(pred),
        "model_name": predictor.report.model_name,
    }


@app.post("/predict/demand")
def predict_demand(req: DemandRequest) -> dict[str, object]:
    points = predictor.forecast_demand(
        start_hour=req.start_hour,
        day_of_week=req.day_of_week,
        horizon_hours=req.horizon_hours,
        avg_service_time_minutes=req.avg_service_time_minutes,
    )
    return {"points": points}
