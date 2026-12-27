from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_metrics_compares_against_baseline():
    res = client.get("/metrics")
    assert res.status_code == 200
    data = res.json()
    assert "model_mae_minutes" in data
    assert "baseline_mae_minutes" in data
    assert data["test_count"] > 0


def test_predict_wait_time():
    res = client.post(
        "/predict/wait-time",
        json={
            "waiting_count": 8,
            "hour_of_day": 13,
            "day_of_week": 2,
            "avg_service_time_minutes": 5,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["predicted_wait_minutes"] >= 0
    assert data["recommended_staff"] >= 1


def test_predict_demand():
    res = client.post(
        "/predict/demand",
        json={
            "start_hour": 10,
            "day_of_week": 3,
            "horizon_hours": 6,
            "avg_service_time_minutes": 5,
        },
    )
    assert res.status_code == 200
    assert len(res.json()["points"]) == 6
