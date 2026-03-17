from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import io

from database import init_db, save_match, get_all_career_stats, get_player_stats
from analytics import calculate_win_probability, calculate_potm
from pdf_generator import generate_scorecard


app = Flask(__name__)
CORS(app)
init_db()


@app.route("/api/win-probability", methods=["POST"])
def api_win_probability():
    data = request.get_json(force=True) or {}

    target = int(data.get("target", 0))
    current_score = int(data.get("current_score", 0))
    wickets_lost = int(data.get("wickets_lost", 0))
    balls_remaining = int(data.get("balls_remaining", 0))
    balls_total = int(data.get("balls_total", 0))

    result = calculate_win_probability(
        target, current_score, wickets_lost, balls_remaining, balls_total
    )
    return jsonify(result)


@app.route("/api/player-of-match", methods=["POST"])
def api_player_of_match():
    data = request.get_json(force=True) or {}
    players_list = data.get("players", [])
    result = calculate_potm(players_list)
    return jsonify(result)


@app.route("/api/generate-scorecard", methods=["POST"])
def api_generate_scorecard():
    match_data = request.get_json(force=True) or {}
    pdf_bytes = generate_scorecard(match_data)
    return send_file(
        io.BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name="scorecard.pdf",
    )


@app.route("/api/save-match", methods=["POST"])
def api_save_match():
    data = request.get_json(force=True) or {}
    save_match(data)
    return jsonify({"status": "ok"})


@app.route("/api/career-stats", methods=["GET"])
def api_career_stats():
    stats = get_all_career_stats()
    return jsonify(stats)


@app.route("/api/career-stats/<player_name>", methods=["GET"])
def api_player_career_stats(player_name: str):
    stats = get_player_stats(player_name)
    return jsonify(stats)


if __name__ == "__main__":
    app.run(debug=True, port=5000)

