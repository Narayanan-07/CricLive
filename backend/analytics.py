from typing import List, Dict, Any


def calculate_win_probability(
    target: int,
    current_score: int,
    wickets_lost: int,
    balls_remaining: int,
    balls_total: int,
) -> Dict[str, int]:
    runs_needed = target - current_score
    balls_used = balls_total - balls_remaining

    if balls_remaining == 0:
        rrr = float("inf")
    else:
        rrr = (runs_needed * 6) / balls_remaining

    if balls_used == 0:
        crr = 0
    else:
        crr = (current_score * 6) / balls_used

    wickets_remaining = max(0, 10 - wickets_lost)
    wicket_factor = wickets_remaining / 10 if wickets_remaining > 0 else 0.1

    if rrr == 0:
        batting_prob = 1.0
    else:
        rate_ratio = crr / rrr if rrr > 0 else 2.0
        rate_factor = min(max(rate_ratio, 0.1), 2.0)
        batting_prob = rate_factor * wicket_factor

    batting_prob = min(max(batting_prob, 0.05), 0.95)
    batting_prob_pct = round(batting_prob * 100)

    return {
        "batting_team_probability": batting_prob_pct,
        "bowling_team_probability": 100 - batting_prob_pct,
    }


def calculate_potm(players_list: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Calculate Player of the Match based on weighted formula.

    players_list: list of dicts with:
      - name
      - runs
      - balls_faced
      - fours
      - sixes
      - wickets
      - overs_bowled
      - runs_conceded
      - catches
    """
    best_player = None
    best_score = -1.0
    best_reason = ""

    for p in players_list:
        name = p.get("name")
        runs = int(p.get("runs", 0))
        balls_faced = int(p.get("balls_faced", 0))
        fours = int(p.get("fours", 0))
        sixes = int(p.get("sixes", 0))
        wickets = int(p.get("wickets", 0))
        overs_bowled = float(p.get("overs_bowled", 0.0))
        runs_conceded = int(p.get("runs_conceded", 0))
        catches = int(p.get("catches", 0))

        strike_rate = (runs * 100.0 / balls_faced) if balls_faced > 0 else 0.0

        batting_score = runs * 1.2 + (strike_rate / 100.0 * 10.0) + fours * 1 + sixes * 2

        bowling_score = wickets * 25.0
        if overs_bowled > 0:
            economy = runs_conceded / overs_bowled if overs_bowled > 0 else 999.0
            if economy < 6.0:
                bowling_score += 10.0

        fielding_score = catches * 5.0

        total_score = batting_score + bowling_score + fielding_score

        if total_score > best_score:
            best_score = total_score
            reason_parts = []
            if runs > 0:
                reason_parts.append(
                    f"{runs} runs (SR: {strike_rate:.0f})"
                )
            if wickets > 0:
                reason_parts.append(f"{wickets} wickets")
            if catches > 0:
                reason_parts.append(f"{catches} catches")
            reason = " + ".join(reason_parts) if reason_parts else "All-round performance"

            best_player = name
            best_reason = reason

    return {
        "player": best_player,
        "score": round(best_score, 2) if best_score >= 0 else 0.0,
        "reason": best_reason,
    }

