from app.model import QueueWaitPredictor

if __name__ == "__main__":
    predictor = QueueWaitPredictor()
    report = predictor.train()
    print("=== QueueSys AI Model Evaluation ===")
    for k, v in report.to_dict().items():
        print(f"{k}: {v}")
