"""Train and serve the football match prediction model.

The model keeps the original LogisticRegression approach and feature set:
Bet365 home/draw/away odds plus calculated home and away team points.
"""

from __future__ import annotations

import argparse
import json
import logging
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pandas as pd
from sklearn.linear_model import LogisticRegression

LOGGER = logging.getLogger(__name__)
DEFAULT_DATA_PATH = Path(__file__).resolve().parents[2] / "data" / "PL2526.csv"
FEATURE_COLUMNS = ["B365H", "B365D", "B365A", "home_points", "away_points"]
REQUIRED_COLUMNS = {"HomeTeam", "AwayTeam", "FTR", "B365H", "B365D", "B365A"}


class PredictionError(ValueError):
    """Raised when a prediction request cannot be fulfilled."""


def load_match_data(data_path: str | Path = DEFAULT_DATA_PATH) -> pd.DataFrame:
    """Load and validate the historical match dataset."""
    path = Path(data_path)
    if not path.is_file():
        raise FileNotFoundError(f"Match dataset not found: {path}")

    match_data = pd.read_csv(path)
    missing_columns = REQUIRED_COLUMNS.difference(match_data.columns)
    if missing_columns:
        missing = ", ".join(sorted(missing_columns))
        raise ValueError(f"Match dataset is missing required columns: {missing}")
    return match_data


def adjust_result(venue: str, final_result: str) -> str:
    """Convert a match result into the selected team's perspective."""
    if final_result == "D":
        return "D"
    if venue == "H":
        return "W" if final_result == "H" else "L"
    return "W" if final_result == "A" else "L"


def calc_score(final_result: str) -> int:
    """Return the original point score used by the model."""
    if final_result == "W":
        return 3
    if final_result == "D":
        return 0
    return -1


def calc_points(team: str, matches: pd.DataFrame) -> int:
    """Calculate a team's historical points using the original scoring logic."""
    points = 0
    for _, match in matches.iterrows():
        if match["HomeTeam"] == team:
            points += calc_score(adjust_result("H", match["FTR"]))
        elif match["AwayTeam"] == team:
            points += calc_score(adjust_result("A", match["FTR"]))
    return points


def build_training_features(match_data: pd.DataFrame) -> pd.DataFrame:
    """Build the exact feature columns used by the original model."""
    home_points = [
        calc_points(match["HomeTeam"], match_data)
        for _, match in match_data.iterrows()
    ]
    away_points = [
        calc_points(match["AwayTeam"], match_data)
        for _, match in match_data.iterrows()
    ]
    return pd.DataFrame(
        {
            "B365H": pd.to_numeric(match_data["B365H"], errors="coerce"),
            "B365D": pd.to_numeric(match_data["B365D"], errors="coerce"),
            "B365A": pd.to_numeric(match_data["B365A"], errors="coerce"),
            "home_points": home_points,
            "away_points": away_points,
        }
    )


def train_model(match_data: pd.DataFrame) -> LogisticRegression:
    """Train the existing LogisticRegression model from the CSV data."""
    features = build_training_features(match_data)
    valid_rows = features.notna().all(axis=1) & match_data["FTR"].notna()
    model = LogisticRegression(max_iter=1000)
    model.fit(features.loc[valid_rows, FEATURE_COLUMNS], match_data.loc[valid_rows, "FTR"])
    return model


def _mean_value(values: pd.Series, field_name: str) -> float:
    numeric_values = pd.to_numeric(values, errors="coerce").dropna()
    if numeric_values.empty:
        raise PredictionError(f"No usable {field_name} betting odds in the dataset")
    return float(numeric_values.mean())


def fixture_odds(
    home_team: str, away_team: str, match_data: pd.DataFrame
) -> dict[str, float]:
    """Infer model odds from historical odds already present in the dataset.

    Exact historical fixtures are preferred. When there is no exact matchup,
    home odds come from the selected home team's home matches, away odds come
    from the selected away team's away matches, and draw odds use the combined
    history of both teams.
    """
    exact_fixture = match_data[
        (match_data["HomeTeam"] == home_team)
        & (match_data["AwayTeam"] == away_team)
    ]
    home_matches = match_data[match_data["HomeTeam"] == home_team]
    away_matches = match_data[match_data["AwayTeam"] == away_team]
    combined_matches = match_data[
        (match_data["HomeTeam"] == home_team)
        | (match_data["AwayTeam"] == away_team)
    ]

    odds_source = exact_fixture if not exact_fixture.empty else None
    return {
        "B365H": _mean_value(
            (odds_source if odds_source is not None else home_matches)["B365H"],
            "home",
        ),
        "B365D": _mean_value(
            (odds_source if odds_source is not None else combined_matches)["B365D"],
            "draw",
        ),
        "B365A": _mean_value(
            (odds_source if odds_source is not None else away_matches)["B365A"],
            "away",
        ),
    }


def _canonical_team(team: Any, team_lookup: dict[str, str], role: str) -> str:
    if not isinstance(team, str) or not team.strip():
        raise PredictionError(f"{role} team is required")
    canonical = team_lookup.get(team.strip().casefold())
    if canonical is None:
        available = ", ".join(sorted(set(team_lookup.values())))
        raise PredictionError(f"Unknown {role.lower()} team. Choose one of: {available}")
    return canonical


def predict_match(
    home_team: str,
    away_team: str,
    match_data: pd.DataFrame | None = None,
    model: LogisticRegression | None = None,
) -> dict[str, float | str]:
    """Predict a fixture using only its home and away team names."""
    data = match_data if match_data is not None else load_match_data()
    team_names = sorted(set(data["HomeTeam"].dropna()) | set(data["AwayTeam"].dropna()))
    team_lookup = {str(team).casefold(): str(team) for team in team_names}
    team_aliases = {
        "manchester city": "Man City",
        "manchester united": "Man United",
        "newcastle united": "Newcastle",
        "nottingham forest": "Nott'm Forest",
        "tottenham hotspur": "Tottenham",
    }
    team_lookup.update(
        {
            alias: canonical
            for alias, canonical in team_aliases.items()
            if canonical in team_names
        }
    )
    canonical_home = _canonical_team(home_team, team_lookup, "Home")
    canonical_away = _canonical_team(away_team, team_lookup, "Away")
    if canonical_home == canonical_away:
        raise PredictionError("Home and away teams must be different")

    fitted_model = model if model is not None else train_model(data)
    odds = fixture_odds(canonical_home, canonical_away, data)
    features = pd.DataFrame(
        [
            {
                **odds,
                "home_points": calc_points(canonical_home, data),
                "away_points": calc_points(canonical_away, data),
            }
        ],
        columns=FEATURE_COLUMNS,
    )
    predicted_code = str(fitted_model.predict(features)[0])
    probabilities = {
        str(label): float(probability) * 100
        for label, probability in zip(
            fitted_model.classes_, fitted_model.predict_proba(features)[0]
        )
    }
    result_names = {"H": "Home Win", "D": "Draw", "A": "Away Win"}
    return {
        "predictedResult": result_names.get(predicted_code, predicted_code),
        "homeWinProbability": round(probabilities.get("H", 0.0), 2),
        "drawProbability": round(probabilities.get("D", 0.0), 2),
        "awayWinProbability": round(probabilities.get("A", 0.0), 2),
    }


class PredictionRequestHandler(BaseHTTPRequestHandler):
    """Small standard-library JSON server for the API server to call."""

    engine_data: pd.DataFrame
    engine_model: LogisticRegression

    def _send_json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
        response = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def do_GET(self) -> None:
        if self.path == "/healthz":
            self._send_json(HTTPStatus.OK, {"status": "ok"})
            return
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Route not found"})

    def do_POST(self) -> None:
        if self.path != "/predict":
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Route not found"})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(content_length))
            result = predict_match(
                body.get("homeTeam"),
                body.get("awayTeam"),
                self.engine_data,
                self.engine_model,
            )
        except (json.JSONDecodeError, TypeError):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Request body must be valid JSON"})
        except PredictionError as error:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
        except Exception:
            LOGGER.exception("Prediction request failed")
            self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Prediction failed"})
        else:
            self._send_json(HTTPStatus.OK, result)

    def log_message(self, format: str, *args: Any) -> None:
        LOGGER.info("%s - %s", self.address_string(), format % args)


def serve(data_path: str | Path = DEFAULT_DATA_PATH, port: int = 8000) -> None:
    """Train once and serve predictions over HTTP."""
    match_data = load_match_data(data_path)
    model = train_model(match_data)
    PredictionRequestHandler.engine_data = match_data
    PredictionRequestHandler.engine_model = model
    server = ThreadingHTTPServer(("0.0.0.0", port), PredictionRequestHandler)
    server.allow_reuse_address = True
    LOGGER.info("Prediction service listening on port %s", port)
    try:
        server.serve_forever()
    finally:
        server.server_close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA_PATH)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    serve(data_path=args.data, port=args.port)


if __name__ == "__main__":
    main()