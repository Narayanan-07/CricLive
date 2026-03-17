from typing import Dict, Any, List
from io import BytesIO

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


def _build_innings_table(innings: Dict[str, Any]) -> List[Any]:
    elements: List[Any] = []
    styles = getSampleStyleSheet()

    batting = innings.get("batsmen", [])
    bowling = innings.get("bowlers", [])
    extras = innings.get("extras", {})
    total_score = innings.get("score", 0)
    total_wkts = innings.get("wickets", 0)
    overs_played = innings.get("overs_played", 0)

    # Batting table
    bat_data = [["Batsman", "R", "B", "4s", "6s", "SR"]]
    for b in batting:
        runs = b.get("runs", 0)
        balls = b.get("balls", 0)
        strike_rate = (runs * 100.0 / balls) if balls else 0.0
        bat_data.append(
            [
                b.get("name", ""),
                runs,
                balls,
                b.get("fours", 0),
                b.get("sixes", 0),
                f"{strike_rate:.1f}",
            ]
        )

    extras_total = (
        extras.get("wides", 0)
        + extras.get("noballs", 0)
        + extras.get("byes", 0)
        + extras.get("legbyes", 0)
    )
    extras_str = (
        f"{extras_total} (Wd {extras.get('wides',0)}, "
        f"NB {extras.get('noballs',0)}, "
        f"B {extras.get('byes',0)}, "
        f"LB {extras.get('legbyes',0)})"
    )

    bat_data.append(["Extras", extras_str, "", "", "", ""])
    bat_data.append(
        [
            "Total",
            f"{total_score}/{total_wkts}",
            f"{overs_played} ov",
            "",
            "",
            "",
        ]
    )

    bat_table = Table(bat_data, hAlign="LEFT")
    bat_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("ALIGN", (1, 1), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )

    elements.append(Paragraph("Batting", styles["Heading4"]))
    elements.append(bat_table)
    elements.append(Spacer(1, 8))

    # Bowling table
    bowl_data = [["Bowler", "O", "M", "R", "W", "Eco"]]
    for bw in bowling:
        overs = bw.get("overs", 0)
        runs_c = bw.get("runs", 0)
        wkts = bw.get("wickets", 0)
        eco = (runs_c / overs) if overs else 0.0
        bowl_data.append(
            [
                bw.get("name", ""),
                overs,
                bw.get("maidens", 0),
                runs_c,
                wkts,
                f"{eco:.1f}",
            ]
        )

    bowl_table = Table(bowl_data, hAlign="LEFT")
    bowl_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("ALIGN", (1, 1), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )

    elements.append(Paragraph("Bowling", styles["Heading4"]))
    elements.append(bowl_table)
    elements.append(Spacer(1, 8))

    # Partnerships
    partnerships = innings.get("partnerships", [])
    if partnerships:
        part_data = [["Partnership", "Runs", "Balls"]]
        for p in partnerships:
            part_data.append(
                [
                    f"{p.get('batsman1','')} & {p.get('batsman2','')}",
                    p.get("runs", 0),
                    p.get("balls", 0),
                ]
            )

        part_table = Table(part_data, hAlign="LEFT")
        part_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                    ("ALIGN", (1, 1), (-1, -1), "CENTER"),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ]
            )
        )

        elements.append(Paragraph("Partnerships", styles["Heading4"]))
        elements.append(part_table)
        elements.append(Spacer(1, 12))

    return elements


def generate_scorecard(match_data: Dict[str, Any]) -> bytes:
    """
    Generate a PDF scorecard for the given match data.

    match_data should roughly follow PROJECT_DOC structure:
      - match_id, team1, team2, overs, date, toss_winner, toss_choice
      - toss_result (optional string)
      - innings1, innings2 (see docs)
      - potm (optional) { player, reason }
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=40, bottomMargin=36
    )

    styles = getSampleStyleSheet()
    elements: List[Any] = []

    match_title = f"{match_data.get('team1','')} vs {match_data.get('team2','')}"
    date_str = match_data.get("date", "")

    header_style = styles["Title"]
    header_style.textColor = colors.HexColor("#00d4aa")
    elements.append(Paragraph("CricLive Scorecard", header_style))
    elements.append(Spacer(1, 6))

    elements.append(Paragraph(match_title, styles["Heading2"]))
    if date_str:
        elements.append(Paragraph(f"Date: {date_str}", styles["Normal"]))
    elements.append(Spacer(1, 12))

    toss_winner = match_data.get("toss_winner", "")
    toss_choice = match_data.get("toss_choice", "")
    if toss_winner and toss_choice:
        toss_line = f"Toss: {toss_winner} won the toss and chose to {toss_choice}"
        elements.append(Paragraph(toss_line, styles["Normal"]))
        elements.append(Spacer(1, 12))

    innings1 = match_data.get("innings1") or {}
    innings2 = match_data.get("innings2") or {}

    if innings1:
        elements.append(
            Paragraph(
                f"Innings 1: {innings1.get('batting_team', '')}",
                styles["Heading3"],
            )
        )
        elements.append(Spacer(1, 6))
        elements.extend(_build_innings_table(innings1))

    if innings2:
        elements.append(
            Paragraph(
                f"Innings 2: {innings2.get('batting_team', '')}",
                styles["Heading3"],
            )
        )
        elements.append(Spacer(1, 6))
        elements.extend(_build_innings_table(innings2))

    potm = match_data.get("potm")
    if potm:
        elements.append(Spacer(1, 16))
        elements.append(Paragraph("Player of the Match", styles["Heading3"]))
        elements.append(
            Paragraph(
                f"{potm.get('player','')} — {potm.get('reason','')}",
                styles["Normal"],
            )
        )

    doc.build(elements)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes

