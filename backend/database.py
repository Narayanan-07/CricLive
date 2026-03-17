import sqlite3
import json
from datetime import datetime
from typing import List, Dict, Any


DB_PATH = "criclive.db"


def get_connection():
    return sqlite3.connect(DB_PATH)


def init_db():
    """Create database and required tables if they do not already exist."""
    conn = get_connection()
    try:
        cur = conn.cursor()

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS matches (
                id TEXT PRIMARY KEY,
                date TEXT,
                team1 TEXT,
                team2 TEXT,
                winner TEXT,
                overs INTEGER,
                match_data TEXT
            );
            """
        )

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS player_stats (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_name TEXT,
                match_id TEXT,
                runs INTEGER,
                balls_faced INTEGER,
                fours INTEGER,
                sixes INTEGER,
                wickets INTEGER,
                overs_bowled REAL,
                runs_conceded INTEGER,
                catches INTEGER
            );
            """
        )

        conn.commit()
    finally:
        conn.close()


def save_match(match_data: Dict[str, Any]) -> None:
    """
    Persist a completed match and per-player career stats.

    Expected payload structure (from frontend):
    {
        "match": { ... full match state including ids, teams, overs, winner, date ... },
        "player_stats": [
            {
              "player_name": str,
              "match_id": str,
              "runs": int,
              "balls_faced": int,
              "fours": int,
              "sixes": int,
              "wickets": int,
              "overs_bowled": float,
              "runs_conceded": int,
              "catches": int
            },
            ...
        ]
    }
    """
    match_info = match_data.get("match", {})
    player_stats_list: List[Dict[str, Any]] = match_data.get("player_stats", [])

    match_id = match_info.get("match_id")
    if not match_id:
        # Fallback to any generic id field
        match_id = match_info.get("id")

    date_str = match_info.get("date") or datetime.utcnow().strftime("%Y-%m-%d")

    team1 = match_info.get("team1", "")
    team2 = match_info.get("team2", "")
    overs = int(match_info.get("overs", 0))
    winner = match_info.get("winner", "")

    conn = get_connection()
    try:
        cur = conn.cursor()

        cur.execute(
            """
            INSERT OR REPLACE INTO matches (id, date, team1, team2, winner, overs, match_data)
            VALUES (?, ?, ?, ?, ?, ?, ?);
            """,
            (
                match_id,
                date_str,
                team1,
                team2,
                winner,
                overs,
                json.dumps(match_info),
            ),
        )

        for ps in player_stats_list:
            cur.execute(
                """
                INSERT INTO player_stats (
                    player_name,
                    match_id,
                    runs,
                    balls_faced,
                    fours,
                    sixes,
                    wickets,
                    overs_bowled,
                    runs_conceded,
                    catches
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    ps.get("player_name"),
                    ps.get("match_id", match_id),
                    int(ps.get("runs", 0)),
                    int(ps.get("balls_faced", 0)),
                    int(ps.get("fours", 0)),
                    int(ps.get("sixes", 0)),
                    int(ps.get("wickets", 0)),
                    float(ps.get("overs_bowled", 0.0)),
                    int(ps.get("runs_conceded", 0)),
                    int(ps.get("catches", 0)),
                ),
            )

        conn.commit()
    finally:
        conn.close()


def get_all_career_stats() -> List[Dict[str, Any]]:
    """
    Return aggregated stats per player.
    Aggregations:
      - matches (COUNT distinct match_id)
      - total_runs, total_balls, total_fours, total_sixes
      - total_wickets, total_overs_bowled, total_runs_conceded, total_catches
      - batting_average = total_runs / matches  (simple)
      - strike_rate = (total_runs * 100) / total_balls
      - bowling_economy = total_runs_conceded / total_overs_bowled
    """
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT
                player_name,
                COUNT(DISTINCT match_id) AS matches,
                SUM(runs) AS total_runs,
                SUM(balls_faced) AS total_balls,
                SUM(fours) AS total_fours,
                SUM(sixes) AS total_sixes,
                SUM(wickets) AS total_wickets,
                SUM(overs_bowled) AS total_overs_bowled,
                SUM(runs_conceded) AS total_runs_conceded,
                SUM(catches) AS total_catches
            FROM player_stats
            GROUP BY player_name
            ORDER BY total_runs DESC;
            """
        )

        rows = cur.fetchall()
        stats: List[Dict[str, Any]] = []
        for row in rows:
            (
                player_name,
                matches,
                total_runs,
                total_balls,
                total_fours,
                total_sixes,
                total_wickets,
                total_overs_bowled,
                total_runs_conceded,
                total_catches,
            ) = row

            matches = matches or 0
            total_runs = total_runs or 0
            total_balls = total_balls or 0
            total_wickets = total_wickets or 0
            total_overs_bowled = float(total_overs_bowled or 0.0)
            total_runs_conceded = total_runs_conceded or 0

            batting_avg = (total_runs / matches) if matches > 0 else 0.0
            strike_rate = (total_runs * 100.0 / total_balls) if total_balls > 0 else 0.0
            bowling_econ = (
                total_runs_conceded / total_overs_bowled
                if total_overs_bowled > 0
                else 0.0
            )

            stats.append(
                {
                    "player_name": player_name,
                    "matches": matches,
                    "total_runs": total_runs,
                    "total_balls": total_balls,
                    "total_fours": total_fours,
                    "total_sixes": total_sixes,
                    "total_wickets": total_wickets,
                    "total_overs_bowled": total_overs_bowled,
                    "total_runs_conceded": total_runs_conceded,
                    "total_catches": total_catches or 0,
                    "batting_average": round(batting_avg, 2),
                    "strike_rate": round(strike_rate, 2),
                    "bowling_economy": round(bowling_econ, 2),
                }
            )

        return stats
    finally:
        conn.close()


def get_player_stats(player_name: str) -> List[Dict[str, Any]]:
    """
    Return all recorded matches for a single player,
    including basic match meta information.
    """
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT
                ps.match_id,
                m.date,
                m.team1,
                m.team2,
                m.winner,
                ps.runs,
                ps.balls_faced,
                ps.fours,
                ps.sixes,
                ps.wickets,
                ps.overs_bowled,
                ps.runs_conceded,
                ps.catches
            FROM player_stats ps
            LEFT JOIN matches m ON ps.match_id = m.id
            WHERE ps.player_name = ?
            ORDER BY m.date ASC;
            """,
            (player_name,),
        )

        rows = cur.fetchall()
        result: List[Dict[str, Any]] = []
        for row in rows:
            (
                match_id,
                date,
                team1,
                team2,
                winner,
                runs,
                balls_faced,
                fours,
                sixes,
                wickets,
                overs_bowled,
                runs_conceded,
                catches,
            ) = row
            result.append(
                {
                    "match_id": match_id,
                    "date": date,
                    "team1": team1,
                    "team2": team2,
                    "winner": winner,
                    "runs": runs,
                    "balls_faced": balls_faced,
                    "fours": fours,
                    "sixes": sixes,
                    "wickets": wickets,
                    "overs_bowled": overs_bowled,
                    "runs_conceded": runs_conceded,
                    "catches": catches,
                }
            )

        return result
    finally:
        conn.close()

