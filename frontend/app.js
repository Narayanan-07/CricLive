const state = {
  match: {
    id: null,
    team1: { name: '', players: [] },
    team2: { name: '', players: [] },
    overs: 10,
    tossWinner: '',
    tossChoice: '',
    battingFirst: ''
  },
  innings: [null, null],
  currentInnings: 0,
  live: {
    score: 0,
    wickets: 0,
    balls: 0,
    extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0 },
    currentOver: [],
    allOvers: [],
    striker: null,
    nonStriker: null,
    currentBowler: null,
    batsmen: {},
    bowlers: {},
    partnerships: [],
    currentPartnership: { runs: 0, balls: 0 }
  },
  history: []
};

const API_BASE = 'http://localhost:5000/api';

function $(id) {
  return document.getElementById(id);
}

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => {
    if (s.id === screenId) {
      s.classList.add('active');
    } else {
      s.classList.remove('active');
    }
  });
}

function refreshTeamPlayerLists() {
  const t1List = $('team1-player-list');
  const t2List = $('team2-player-list');
  t1List.innerHTML = '';
  t2List.innerHTML = '';
  state.match.team1.players.forEach((p, idx) => {
    const tag = document.createElement('span');
    tag.className = 'player-tag';
    tag.innerHTML = `${p}<span data-team="1" data-idx="${idx}">×</span>`;
    t1List.appendChild(tag);
  });
  state.match.team2.players.forEach((p, idx) => {
    const tag = document.createElement('span');
    tag.className = 'player-tag';
    tag.innerHTML = `${p}<span data-team="2" data-idx="${idx}">×</span>`;
    t2List.appendChild(tag);
  });
}

function setupMatch() {
  const team1 = $('team1-name').value.trim();
  const team2 = $('team2-name').value.trim();
  if (!team1 || !team2) {
    alert('Please enter both team names.');
    return;
  }
  if (state.match.team1.players.length < 2 || state.match.team2.players.length < 2) {
    alert('Each team needs at least 2 players.');
    return;
  }
  let overs = $('overs-select').value;
  if (overs === 'custom') {
    const custom = parseInt($('overs-custom-input').value, 10);
    if (!custom || custom <= 0) {
      alert('Enter a valid number of overs.');
      return;
    }
    overs = custom;
  } else {
    overs = parseInt(overs, 10);
  }
  state.match.team1.name = team1;
  state.match.team2.name = team2;
  state.match.overs = overs;
  state.match.id = state.match.id || `match-${Date.now()}`;

  const tossSelect = $('toss-winner-select');
  tossSelect.innerHTML = '';
  [team1, team2].forEach(n => {
    const opt = document.createElement('option');
    opt.value = n;
    opt.textContent = n;
    tossSelect.appendChild(opt);
  });

  showScreen('screen-toss');
}

function doToss() {
  const coin = $('toss-coin');
  coin.classList.remove('flip');
  void coin.offsetWidth;
  coin.classList.add('flip');
}

function startMatchFromToss() {
  const winner = $('toss-winner-select').value;
  const choice = $('toss-choice-select').value;
  state.match.tossWinner = winner;
  state.match.tossChoice = choice;

  let battingFirst;
  if (choice === 'bat') {
    battingFirst = winner;
  } else {
    battingFirst = winner === state.match.team1.name ? state.match.team2.name : state.match.team1.name;
  }
  state.match.battingFirst = battingFirst;
  state.currentInnings = 0;
  resetLiveState();
  initBattingLineup();
  updateScoringHeader();
  showScreen('screen-scoring');
}

function resetLiveState() {
  state.live.score = 0;
  state.live.wickets = 0;
  state.live.balls = 0;
  state.live.extras = { wides: 0, noballs: 0, byes: 0, legbyes: 0 };
  state.live.currentOver = [];
  state.live.allOvers = [];
  state.live.batsmen = {};
  state.live.bowlers = {};
  state.live.partnerships = [];
  state.live.currentPartnership = { runs: 0, balls: 0 };
  state.history = [];
}

function initBattingLineup() {
  const battingTeam =
    state.currentInnings === 0 ? state.match.battingFirst :
      state.match.battingFirst === state.match.team1.name ? state.match.team2.name : state.match.team1.name;
  const players = battingTeam === state.match.team1.name
    ? state.match.team1.players
    : state.match.team2.players;

  state.live.striker = players[0] || null;
  state.live.nonStriker = players[1] || null;
  state.live.batsmen[players[0]] = { runs: 0, balls: 0, fours: 0, sixes: 0 };
  state.live.batsmen[players[1]] = { runs: 0, balls: 0, fours: 0, sixes: 0 };
  const bowler = prompt('Enter opening bowler name:') || 'Bowler 1';
  state.live.currentBowler = bowler;
  if (!state.live.bowlers[bowler]) {
    state.live.bowlers[bowler] = { overs: 0, balls: 0, runs: 0, wickets: 0 };
  }
  renderScore();
}

function swapStrikers() {
  const tmp = state.live.striker;
  state.live.striker = state.live.nonStriker;
  state.live.nonStriker = tmp;
}

function recordBall(type, runs) {
  const legal = type === 'normal' || type === 'bye' || type === 'legbye' || type === 'wicket';
  const isBoundary = runs === 4 || runs === 6;
  const isWicket = type === 'wicket';

  const ball = {
    type,
    runs,
    legal,
    overBefore: state.live.balls,
    scoreBefore: state.live.score,
    wicketsBefore: state.live.wickets,
    strikerBefore: state.live.striker,
    nonStrikerBefore: state.live.nonStriker,
    bowlerBefore: state.live.currentBowler,
    batsmenBefore: JSON.parse(JSON.stringify(state.live.batsmen)),
    bowlersBefore: JSON.parse(JSON.stringify(state.live.bowlers)),
    extrasBefore: { ...state.live.extras },
    partnershipBefore: { ...state.live.currentPartnership },
    overArrayBefore: [...state.live.currentOver]
  };

  if (type === 'normal') {
    state.live.score += runs;
    if (state.live.striker) {
      const b = state.live.batsmen[state.live.striker];
      b.runs += runs;
      b.balls += 1;
      if (runs === 4) b.fours += 1;
      if (runs === 6) b.sixes += 1;
    }
    state.live.currentPartnership.runs += runs;
    state.live.currentPartnership.balls += 1;
    state.live.balls += 1;
    if (state.live.currentBowler) {
      const bw = state.live.bowlers[state.live.currentBowler];
      bw.runs += runs;
      bw.balls += 1;
      if (bw.balls % 6 === 0) {
        bw.overs += 1;
      }
    }
  } else if (type === 'wide') {
    state.live.score += 1 + runs;
    state.live.extras.wides += 1 + runs;
    if (runs > 0 && state.live.striker) {
      const b = state.live.batsmen[state.live.striker];
      b.runs += runs;
    }
    if (state.live.currentBowler) {
      state.live.bowlers[state.live.currentBowler].runs += 1 + runs;
    }
  } else if (type === 'noball') {
    state.live.score += 1 + runs;
    state.live.extras.noballs += 1 + runs;
    if (runs > 0 && state.live.striker) {
      const b = state.live.batsmen[state.live.striker];
      b.runs += runs;
      if (runs === 4) b.fours += 1;
      if (runs === 6) b.sixes += 1;
    }
    if (state.live.currentBowler) {
      state.live.bowlers[state.live.currentBowler].runs += 1 + runs;
    }
  } else if (type === 'bye' || type === 'legbye') {
    state.live.score += runs;
    if (type === 'bye') state.live.extras.byes += runs;
    else state.live.extras.legbyes += runs;
    state.live.balls += 1;
    state.live.currentPartnership.runs += runs;
    state.live.currentPartnership.balls += 1;
    if (state.live.currentBowler) {
      const bw = state.live.bowlers[state.live.currentBowler];
      bw.runs += runs;
      bw.balls += 1;
      if (bw.balls % 6 === 0) {
        bw.overs += 1;
      }
    }
  } else if (type === 'wicket') {
    state.live.wickets += 1;
    state.live.balls += 1;
    state.live.currentPartnership.balls += 1;
    if (state.live.currentBowler) {
      const bw = state.live.bowlers[state.live.currentBowler];
      bw.wickets += 1;
      bw.balls += 1;
      if (bw.balls % 6 === 0) {
        bw.overs += 1;
      }
    }
    promptNewBatsman();
  }

  if (legal) {
    const overNumberBalls = state.live.balls % 6 || 6;
    const overIndex = Math.floor((state.live.balls - 1) / 6);
    if (!state.live.allOvers[overIndex]) state.live.allOvers[overIndex] = [];
    state.live.allOvers[overIndex].push({ type, runs, isWicket });
    state.live.currentOver = state.live.allOvers[overIndex];
  }

  if (!isWicket && (type === 'normal' || type === 'bye' || type === 'legbye')) {
    if (runs % 2 === 1) {
      swapStrikers();
    }
  }

  state.history.push(ball);
  renderScore();
  saveToLocalStorage();

  if (legal && state.live.balls % 6 === 0) {
    const newBowler = prompt('New over. Enter bowler name:') || state.live.currentBowler;
    state.live.currentBowler = newBowler;
    if (!state.live.bowlers[newBowler]) {
      state.live.bowlers[newBowler] = { overs: 0, balls: 0, runs: 0, wickets: 0 };
    }
    swapStrikers();
    fetchWinProbability();
  }

  if (state.live.wickets >= 10 || state.live.balls >= state.match.overs * 6) {
    endInnings();
  }

  const scoreEl = $('live-score-display');
  scoreEl.classList.remove('scoreFlash', 'wicketFlash', 'boundaryPop');
  void scoreEl.offsetWidth;
  if (isWicket) {
    scoreEl.classList.add('wicketFlash');
  } else if (isBoundary) {
    scoreEl.classList.add('boundaryPop');
  } else {
    scoreEl.classList.add('scoreFlash');
  }
}

function promptNewBatsman() {
  const battingTeam =
    state.currentInnings === 0 ? state.match.battingFirst :
      state.match.battingFirst === state.match.team1.name ? state.match.team2.name : state.match.team1.name;
  const players = battingTeam === state.match.team1.name
    ? state.match.team1.players
    : state.match.team2.players;

  const taken = Object.keys(state.live.batsmen);
  const remaining = players.filter(p => !taken.includes(p));
  if (remaining.length === 0) {
    return;
  }
  const next = prompt(`New batsman name: (available: ${remaining.join(', ')})`) || remaining[0];
  state.live.striker = next;
  if (!state.live.batsmen[next]) {
    state.live.batsmen[next] = { runs: 0, balls: 0, fours: 0, sixes: 0 };
  }
  state.live.partnerships.push({ ...state.live.currentPartnership, bat1: '-', bat2: '-' });
  state.live.currentPartnership = { runs: 0, balls: 0 };
}

function undoLastBall() {
  const last = state.history.pop();
  if (!last) return;

  state.live.balls = last.overBefore;
  state.live.score = last.scoreBefore;
  state.live.wickets = last.wicketsBefore;
  state.live.striker = last.strikerBefore;
  state.live.nonStriker = last.nonStrikerBefore;
  state.live.currentBowler = last.bowlerBefore;
  state.live.batsmen = JSON.parse(JSON.stringify(last.batsmenBefore));
  state.live.bowlers = JSON.parse(JSON.stringify(last.bowlersBefore));
  state.live.extras = { ...last.extrasBefore };
  state.live.currentPartnership = { ...last.partnershipBefore };
  state.live.currentOver = [...last.overArrayBefore];

  const overIndex = Math.floor((state.live.balls) / 6);
  state.live.allOvers = state.live.allOvers.slice(0, overIndex + 1);

  renderScore();
  saveToLocalStorage();
}

function renderScore() {
  $('scoring-match-title').textContent = `${state.match.team1.name} vs ${state.match.team2.name}`;
  const battingTeam =
    state.currentInnings === 0 ? state.match.battingFirst :
      state.match.battingFirst === state.match.team1.name ? state.match.team2.name : state.match.team1.name;
  const targetText = state.currentInnings === 1 && state.innings[0]
    ? `Chasing ${state.innings[0].score + 1} (${battingTeam})`
    : `Batting: ${battingTeam}`;
  $('scoring-subtitle').textContent = targetText;

  $('live-runs').textContent = state.live.score;
  $('live-wkts').textContent = state.live.wickets;
  const oversWhole = Math.floor(state.live.balls / 6);
  const oversBalls = state.live.balls % 6;
  $('live-overs-display').textContent = `Overs: ${oversWhole}.${oversBalls}`;

  $('striker-name').textContent = state.live.striker || '-';
  $('nonstriker-name').textContent = state.live.nonStriker || '-';
  const s = state.live.batsmen[state.live.striker] || { runs: 0, balls: 0 };
  const ns = state.live.batsmen[state.live.nonStriker] || { runs: 0, balls: 0 };
  $('striker-stats').textContent = `${s.runs} (${s.balls})`;
  $('nonstriker-stats').textContent = `${ns.runs} (${ns.balls})`;

  const bw = state.live.bowlers[state.live.currentBowler] || { runs: 0, overs: 0, wickets: 0 };
  $('bowler-name').textContent = `Bowler: ${state.live.currentBowler || '-'}`;
  $('bowler-stats').textContent = `${bw.wickets}-${bw.runs} (${bw.overs})`;

  const tracker = $('ball-tracker');
  tracker.innerHTML = '';
  state.live.currentOver.forEach(b => {
    const dot = document.createElement('div');
    dot.className = 'ball-dot';
    let label = '';
    if (b.type === 'normal') {
      if (b.runs === 0) {
        dot.classList.add('dot');
      } else if (b.runs === 4) {
        dot.classList.add('four');
      } else if (b.runs === 6) {
        dot.classList.add('six');
      } else {
        dot.classList.add('run');
      }
      label = b.runs === 0 ? '' : String(b.runs);
    } else if (b.type === 'wicket') {
      dot.classList.add('wicket');
      label = 'W';
    } else {
      dot.classList.add('extra');
      label = b.type === 'wide' ? 'Wd' : b.type === 'noball' ? 'NB' : b.type === 'bye' ? 'B' : 'LB';
    }
    dot.textContent = label;
    tracker.appendChild(dot);
  });

  $('partnership-display').textContent =
    `Partnership: ${state.live.currentPartnership.runs} (${state.live.currentPartnership.balls})`;

  const historyLog = $('history-log');
  historyLog.innerHTML = '';
  state.history.slice().reverse().forEach((h, idx) => {
    const item = document.createElement('div');
    item.className = 'history-item';
    const overNum = Math.floor(h.overBefore / 6);
    const ballNum = (h.overBefore % 6) + 1;
    let desc = '';
    if (h.type === 'normal') {
      desc = `${h.runs} run${h.runs === 1 ? '' : 's'}`;
    } else if (h.type === 'wicket') {
      desc = 'Wicket';
    } else if (h.type === 'wide') {
      desc = `Wide +${1 + h.runs}`;
    } else if (h.type === 'noball') {
      desc = `No ball +${1 + h.runs}`;
    } else if (h.type === 'bye') {
      desc = `Bye ${h.runs}`;
    } else if (h.type === 'legbye') {
      desc = `Leg bye ${h.runs}`;
    }
    item.innerHTML = `<span>${overNum}.${ballNum}</span><span>${desc}</span>`;
    historyLog.appendChild(item);
  });
}

async function fetchWinProbability() {
  if (state.currentInnings === 0) return;
  const target = (state.innings[0]?.score || 0) + 1;
  const ballsTotal = state.match.overs * 6;
  const ballsRemaining = ballsTotal - state.live.balls;
  const payload = {
    target,
    current_score: state.live.score,
    wickets_lost: state.live.wickets,
    balls_remaining: ballsRemaining,
    balls_total: ballsTotal
  };
  try {
    const res = await fetch(`${API_BASE}/win-probability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    const t1 = $('prob-team1');
    const t2 = $('prob-team2');
    const p1 = data.batting_team_probability || 50;
    const p2 = data.bowling_team_probability || 50;
    t1.style.width = `${p1}%`;
    t2.style.width = `${p2}%`;
    $('prob-team1-label').textContent = `${state.match.battingFirst} ${p1}%`;
    const other =
      state.match.battingFirst === state.match.team1.name ? state.match.team2.name : state.match.team1.name;
    $('prob-team2-label').textContent = `${other} ${p2}%`;
  } catch (e) {
    console.error('Win probability fetch failed', e);
  }
}

function endInnings() {
  const battingTeam =
    state.currentInnings === 0 ? state.match.battingFirst :
      state.match.battingFirst === state.match.team1.name ? state.match.team2.name : state.match.team1.name;
  const inningsData = {
    batting_team: battingTeam,
    score: state.live.score,
    wickets: state.live.wickets,
    overs_played: (state.live.balls / 6).toFixed(1),
    extras: { ...state.live.extras },
    batsmen: Object.entries(state.live.batsmen).map(([name, s]) => ({
      name,
      ...s
    })),
    bowlers: Object.entries(state.live.bowlers).map(([name, s]) => ({
      name,
      overs: s.overs,
      runs: s.runs,
      wickets: s.wickets
    })),
    partnerships: [...state.live.partnerships]
  };
  state.innings[state.currentInnings] = inningsData;

  if (state.currentInnings === 0) {
    const target = inningsData.score + 1;
    $('innings-summary-text').textContent =
      `${battingTeam} scored ${inningsData.score}/${inningsData.wickets} in ${inningsData.overs_played} overs.`;
    $('target-display').textContent = `Target: ${target}`;
    $('partnerships-summary').textContent = `Partnerships: ${inningsData.partnerships.length}`;
    showScreen('screen-innings-break');
  } else {
    endMatch();
  }
  saveToLocalStorage();
}

async function endMatch() {
  const t1Runs = state.innings.find(i => i.batting_team === state.match.team1.name)?.score || 0;
  const t2Runs = state.innings.find(i => i.batting_team === state.match.team2.name)?.score || 0;
  let winner = 'Tie';
  if (t1Runs > t2Runs) winner = state.match.team1.name;
  if (t2Runs > t1Runs) winner = state.match.team2.name;
  $('winner-text').textContent = winner === 'Tie' ? 'Match Tied' : `${winner} won`;
  $('result-summary-text').textContent =
    `${state.match.team1.name} ${t1Runs} vs ${state.match.team2.name} ${t2Runs}`;

  const allPlayers = {};
  state.innings.forEach(inn => {
    if (!inn) return;
    inn.batsmen.forEach(b => {
      if (!allPlayers[b.name]) {
        allPlayers[b.name] = {
          name: b.name,
          runs: 0,
          balls_faced: 0,
          fours: 0,
          sixes: 0,
          wickets: 0,
          overs_bowled: 0,
          runs_conceded: 0,
          catches: 0
        };
      }
      allPlayers[b.name].runs += b.runs;
      allPlayers[b.name].balls_faced += b.balls;
      allPlayers[b.name].fours += b.fours;
      allPlayers[b.name].sixes += b.sixes;
    });
    inn.bowlers.forEach(bw => {
      if (!allPlayers[bw.name]) {
        allPlayers[bw.name] = {
          name: bw.name,
          runs: 0,
          balls_faced: 0,
          fours: 0,
          sixes: 0,
          wickets: 0,
          overs_bowled: 0,
          runs_conceded: 0,
          catches: 0
        };
      }
      allPlayers[bw.name].wickets += bw.wickets;
      allPlayers[bw.name].overs_bowled += bw.overs;
      allPlayers[bw.name].runs_conceded += bw.runs;
    });
  });
  const playersList = Object.values(allPlayers);

  try {
    const res = await fetch(`${API_BASE}/player-of-match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ players: playersList })
    });
    const data = await res.json();
    $('potm-text').textContent = `${data.player} — ${data.reason}`;
  } catch (e) {
    console.error('POTM error', e);
    $('potm-text').textContent = 'Unavailable';
  }

  const scorecardsDiv = $('result-scorecards');
  scorecardsDiv.innerHTML = '';
  state.innings.forEach(inn => {
    if (!inn) return;
    const div = document.createElement('div');
    div.style.marginTop = '12px';
    div.innerHTML = `<div style="font-weight:600;">${inn.batting_team}: ${inn.score}/${inn.wickets} (${inn.overs_played} ov)</div>`;
    scorecardsDiv.appendChild(div);
  });

  showScreen('screen-result');
  saveToLocalStorage();
}

async function downloadScorecard() {
  const payload = {
    match_id: state.match.id,
    team1: state.match.team1.name,
    team2: state.match.team2.name,
    overs: state.match.overs,
    date: new Date().toISOString().slice(0, 10),
    toss_winner: state.match.tossWinner,
    toss_choice: state.match.tossChoice,
    innings1: state.innings[0],
    innings2: state.innings[1],
    potm: { player: $('potm-text').textContent.split(' — ')[0], reason: $('potm-text').textContent.split(' — ')[1] || '' }
  };
  try {
    const res = await fetch(`${API_BASE}/generate-scorecard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scorecard.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (e) {
    console.error('PDF download error', e);
  }
}

async function saveCareerStats() {
  const playerStats = [];
  const matchId = state.match.id;
  const collect = {};
  state.innings.forEach(inn => {
    if (!inn) return;
    inn.batsmen.forEach(b => {
      if (!collect[b.name]) {
        collect[b.name] = {
          player_name: b.name,
          match_id: matchId,
          runs: 0,
          balls_faced: 0,
          fours: 0,
          sixes: 0,
          wickets: 0,
          overs_bowled: 0,
          runs_conceded: 0,
          catches: 0
        };
      }
      collect[b.name].runs += b.runs;
      collect[b.name].balls_faced += b.balls;
      collect[b.name].fours += b.fours;
      collect[b.name].sixes += b.sixes;
    });
    inn.bowlers.forEach(bw => {
      if (!collect[bw.name]) {
        collect[bw.name] = {
          player_name: bw.name,
          match_id: matchId,
          runs: 0,
          balls_faced: 0,
          fours: 0,
          sixes: 0,
          wickets: 0,
          overs_bowled: 0,
          runs_conceded: 0,
          catches: 0
        };
      }
      collect[bw.name].wickets += bw.wickets;
      collect[bw.name].overs_bowled += parseFloat(bw.overs);
      collect[bw.name].runs_conceded += bw.runs;
    });
  });
  Object.values(collect).forEach(p => playerStats.push(p));

  const matchInfo = {
    match_id: matchId,
    team1: state.match.team1.name,
    team2: state.match.team2.name,
    overs: state.match.overs,
    date: new Date().toISOString().slice(0, 10),
    winner: $('winner-text').textContent,
    innings1: state.innings[0],
    innings2: state.innings[1]
  };

  try {
    await fetch(`${API_BASE}/save-match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ match: matchInfo, player_stats: playerStats })
    });
    alert('Match saved to career stats.');
  } catch (e) {
    console.error('Save match error', e);
  }
}

async function loadCareerStats() {
  try {
    const res = await fetch(`${API_BASE}/career-stats`);
    const stats = await res.json();
    const tbody = $('career-stats-body');
    tbody.innerHTML = '';
    stats.forEach(s => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${s.player_name}</td>
        <td>${s.matches}</td>
        <td>${s.total_runs}</td>
        <td>${s.batting_average}</td>
        <td>${s.strike_rate}</td>
        <td>${s.total_wickets}</td>
        <td>${s.bowling_economy}</td>
      `;
      tr.addEventListener('click', () => loadPlayerProfile(s.player_name));
      tbody.appendChild(tr);
    });
  } catch (e) {
    console.error('Career stats load error', e);
  }
}

async function loadPlayerProfile(name) {
  try {
    const res = await fetch(`${API_BASE}/career-stats/${encodeURIComponent(name)}`);
    const matches = await res.json();
    const div = $('career-player-profile-content');
    if (!matches.length) {
      div.textContent = 'No matches recorded for this player.';
      return;
    }
    div.innerHTML = '';
    matches.forEach(m => {
      const p = document.createElement('div');
      p.style.marginBottom = '6px';
      p.textContent =
        `${m.date} — ${m.team1} vs ${m.team2} — ${m.runs}(${m.balls_faced}) & ${m.wickets}-${m.runs_conceded}`;
      div.appendChild(p);
    });
  } catch (e) {
    console.error('Player stats error', e);
  }
}

function saveToLocalStorage() {
  try {
    const snapshot = JSON.stringify(state);
    localStorage.setItem('criclive_state', snapshot);
  } catch (e) {
    console.error('LocalStorage save failed', e);
  }
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem('criclive_state');
    if (!raw) return;
    const stored = JSON.parse(raw);
    Object.assign(state, stored);
    renderScore();
  } catch (e) {
    console.error('LocalStorage load failed', e);
  }
}

function updateScoringHeader() {
  $('scoring-match-title').textContent = `${state.match.team1.name} vs ${state.match.team2.name}`;
}

function attachEventListeners() {
  $('nav-new-match').addEventListener('click', () => showScreen('screen-setup'));
  $('nav-career-stats').addEventListener('click', () => {
    showScreen('screen-career');
    loadCareerStats();
  });
  $('home-start-match').addEventListener('click', () => showScreen('screen-setup'));
  $('home-view-career').addEventListener('click', () => {
    showScreen('screen-career');
    loadCareerStats();
  });
  $('setup-back-home').addEventListener('click', () => showScreen('screen-home'));

  $('overs-select').addEventListener('change', (e) => {
    $('overs-custom-row').style.display = e.target.value === 'custom' ? 'block' : 'none';
  });

  $('team1-add-player').addEventListener('click', () => {
    const val = $('team1-player-input').value.trim();
    if (!val) return;
    state.match.team1.players.push(val);
    $('team1-player-input').value = '';
    refreshTeamPlayerLists();
  });
  $('team2-add-player').addEventListener('click', () => {
    const val = $('team2-player-input').value.trim();
    if (!val) return;
    state.match.team2.players.push(val);
    $('team2-player-input').value = '';
    refreshTeamPlayerLists();
  });

  document.addEventListener('click', (e) => {
    const span = e.target;
    if (span.matches('.player-tag span')) {
      const team = span.getAttribute('data-team');
      const idx = parseInt(span.getAttribute('data-idx'), 10);
      if (team === '1') state.match.team1.players.splice(idx, 1);
      else state.match.team2.players.splice(idx, 1);
      refreshTeamPlayerLists();
    }
  });

  $('setup-proceed-toss').addEventListener('click', setupMatch);
  $('toss-flip-btn').addEventListener('click', doToss);
  $('toss-start-match').addEventListener('click', startMatchFromToss);

  document.querySelectorAll('[data-run-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const runs = parseInt(btn.getAttribute('data-run-btn'), 10);
      recordBall('normal', runs);
    });
  });
  document.querySelectorAll('[data-extra-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.getAttribute('data-extra-btn');
      if (type === 'wide' || type === 'noball') {
        recordBall(type, 0);
      } else if (type === 'bye' || type === 'legbye') {
        const runs = parseInt(prompt('Runs as byes/leg byes?') || '1', 10);
        recordBall(type, isNaN(runs) ? 1 : runs);
      }
    });
  });
  $('wicket-btn').addEventListener('click', () => {
    const dismissal = prompt('Dismissal type (bowled, caught, run out, lbw, stumped):') || 'wicket';
    recordBall('wicket', 0, dismissal);
  });
  $('undo-ball-btn').addEventListener('click', undoLastBall);
  $('end-innings-btn').addEventListener('click', endInnings);
  $('start-second-innings-btn').addEventListener('click', () => {
    state.currentInnings = 1;
    resetLiveState();
    initBattingLineup();
    showScreen('screen-scoring');
    saveToLocalStorage();
  });

  $('download-pdf-btn').addEventListener('click', downloadScorecard);
  $('save-stats-btn').addEventListener('click', saveCareerStats);
  $('result-new-match-btn').addEventListener('click', () => {
    localStorage.removeItem('criclive_state');
    window.location.reload();
  });

  $('career-search-btn').addEventListener('click', () => {
    const name = $('career-search-input').value.trim();
    if (name) loadPlayerProfile(name);
  });
}

window.addEventListener('load', () => {
  attachEventListeners();
  loadFromLocalStorage();
});

