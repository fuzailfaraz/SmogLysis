"""Run all Phase B analytical engines and print Checkpoint B summary."""
from __future__ import annotations

import json

from analytics import calibration, simulator, trends


def main() -> None:
    cal = calibration.train_and_save()
    tr = trends.compute_and_save()
    sim = simulator.train_and_save()
    print("=== CALIBRATION ===")
    print(json.dumps(cal, indent=2))
    print("=== TRENDS ===")
    print(json.dumps(tr, indent=2))
    print("=== SIMULATOR CV METRICS ===")
    print(json.dumps(sim, indent=2))


if __name__ == "__main__":
    main()
