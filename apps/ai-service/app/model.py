from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Dict, List

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.model_selection import train_test_split


FEATURE_COLUMNS = ["waiting_count", "hour_of_day", "day_of_week", "avg_service_time_minutes"]


@dataclass
class EvaluationReport:
    model_name: str
    sample_count: int
    test_count: int
    model_mae: float
    model_rmse: float
    baseline_mae: float
    baseline_rmse: float
    dataset_note: str

    def to_dict(self) -> Dict[str, object]:
        return {
            "model_name": self.model_name,
            "sample_count": self.sample_count,
            "test_count": self.test_count,
            "model_mae_minutes": round(self.model_mae, 3),
            "model_rmse_minutes": round(self.model_rmse, 3),
            "baseline_mae_minutes": round(self.baseline_mae, 3),
            "baseline_rmse_minutes": round(self.baseline_rmse, 3),
            "dataset_note": self.dataset_note,
        }


def generate_synthetic_bootstrap_data(n_samples: int = 1200, seed: int = 42) -> pd.DataFrame:
    """
    Generate reproducible synthetic queue-wait observations ONLY for bootstrapping the
    model before real production QueueEvent exports are available.
    All evaluation metrics are explicitly labelled as synthetic-bootstrap held-out results.
    """
    rng = np.random.default_rng(seed)
    waiting = rng.integers(0, 30, size=n_samples)
    hour = rng.integers(8, 22, size=n_samples)
    dow = rng.integers(0, 7, size=n_samples)
    avg_service = rng.uniform(2.0, 15.0, size=n_samples)

    # Realistic peak-hour congestion multiplier (lunch 12-14, evening 17-20, weekends)
    peak_factor = np.where((hour >= 12) & (hour <= 14), 1.25, 1.0)
    peak_factor = np.where((hour >= 17) & (hour <= 20), 1.35, peak_factor)
    weekend_factor = np.where(dow >= 5, 1.15, 1.0)

    noise = rng.normal(0, 1.5, size=n_samples)
    wait_minutes = np.clip(
        waiting * avg_service * peak_factor * weekend_factor * 0.85 + noise,
        0.0,
        None,
    )

    return pd.DataFrame(
        {
            "waiting_count": waiting,
            "hour_of_day": hour,
            "day_of_week": dow,
            "avg_service_time_minutes": avg_service,
            "actual_wait_minutes": wait_minutes,
        }
    )


class QueueWaitPredictor:
    def __init__(self) -> None:
        self.model = HistGradientBoostingRegressor(max_depth=5, learning_rate=0.08, random_state=42)
        self.report: EvaluationReport | None = None

    def train(self, df: pd.DataFrame | None = None, dataset_note: str | None = None) -> EvaluationReport:
        if df is None:
            df = generate_synthetic_bootstrap_data()
            dataset_note = (
                "Evaluated on held-out split of synthetic bootstrap data. "
                "Replace with exported MongoDB QueueEvent history once live traffic accumulates."
            )

        X = df[FEATURE_COLUMNS]
        y = df["actual_wait_minutes"]
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        self.model.fit(X_train, y_train)
        preds = np.clip(self.model.predict(X_test), 0.0, None)

        # Simple baseline: waiting_count * avg_service_time_minutes
        baseline_preds = X_test["waiting_count"] * X_test["avg_service_time_minutes"]

        self.report = EvaluationReport(
            model_name="hist_gradient_boosting_v1",
            sample_count=len(df),
            test_count=len(X_test),
            model_mae=float(mean_absolute_error(y_test, preds)),
            model_rmse=float(root_mean_squared_error(y_test, preds)),
            baseline_mae=float(mean_absolute_error(y_test, baseline_preds)),
            baseline_rmse=float(root_mean_squared_error(y_test, baseline_preds)),
            dataset_note=dataset_note or "Custom dataset held-out evaluation.",
        )
        return self.report

    def predict_wait_time(
        self,
        waiting_count: int,
        hour_of_day: int,
        day_of_week: int,
        avg_service_time_minutes: float,
    ) -> float:
        if self.report is None:
            self.train()
        row = pd.DataFrame(
            [
                {
                    "waiting_count": waiting_count,
                    "hour_of_day": hour_of_day,
                    "day_of_week": day_of_week,
                    "avg_service_time_minutes": avg_service_time_minutes,
                }
            ]
        )
        pred = float(self.model.predict(row)[0])
        return max(0.0, round(pred, 1))

    @staticmethod
    def recommend_staff(predicted_wait_minutes: float, target_wait_minutes: float = 20.0) -> int:
        return max(1, math.ceil(predicted_wait_minutes / target_wait_minutes))

    @staticmethod
    def forecast_demand(
        start_hour: int, day_of_week: int, horizon_hours: int, avg_service_time_minutes: float
    ) -> List[Dict[str, object]]:
        points: List[Dict[str, object]] = []
        weekend_boost = 1.2 if day_of_week >= 5 else 1.0
        for offset in range(horizon_hours):
            hour = (start_hour + offset) % 24
            base = 9.0 if 12 <= hour <= 14 else 11.0 if 17 <= hour <= 20 else 4.0
            arrivals = round(base * weekend_boost)
            staff = max(1, math.ceil((arrivals * avg_service_time_minutes) / 45.0))
            points.append(
                {
                    "hour_offset": offset,
                    "hour_label": f"{hour:02d}:00",
                    "expected_arrivals": arrivals,
                    "recommended_staff": staff,
                }
            )
        return points
