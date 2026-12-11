/* ====================================================
   追加課題4：チェス「駒の動きクイズ」
   - 5×5の盤に駒が1つ出る。動けると思うマスを全部押して［こたえ合わせ］
   - ちがったら、見落としたマス・まちがえたマスを色分けで見せる
   - 1回は5問（キング・クイーン・ルーク・ビショップ・ナイトが1回ずつ、順番と場所はランダム）
   既存の script.js などとまざらないよう、全体を即時実行関数（IIFE）で囲んでいます。
   ==================================================== */
(() => {
  const openButton = document.querySelector('.mini-game-chess-open');
  const panel = document.querySelector('#mini-game-chess');
  const boardArea = document.querySelector('#mini-game-chess-board');
  const question = document.querySelector('#mini-game-chess-question');
  const legend = document.querySelector('#mini-game-chess-legend');
  const result = document.querySelector('#mini-game-chess-result');
  const startButton = document.querySelector('#mini-game-chess-start');
  const checkButton = document.querySelector('#mini-game-chess-check');
  const nextButton = document.querySelector('#mini-game-chess-next');
  if (!openButton || !panel || !boardArea || !question || !legend || !result || !startButton || !checkButton || !nextButton) return;

  const SIZE = 5; // 盤の大きさ（a〜e列・1〜5段）
  const FILES = ['a', 'b', 'c', 'd', 'e'];
  const ROUND = 5; // 1回の問題数

  // 駒：記号・名前・動き方（steps＝1マスだけ、slides＝その方向にどこまでも）
  const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const PIECES = [
    { symbol: '♚', name: 'キング', steps: [...STRAIGHT, ...DIAGONAL] },
    { symbol: '♛', name: 'クイーン', slides: [...STRAIGHT, ...DIAGONAL] },
    { symbol: '♜', name: 'ルーク', slides: STRAIGHT },
    { symbol: '♝', name: 'ビショップ', slides: DIAGONAL },
    { symbol: '♞', name: 'ナイト', steps: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] },
  ];

  const inside = (x, y) => x >= 0 && x < SIZE && y >= 0 && y < SIZE;
  const key = (x, y) => `${x}-${y}`;
  const squareName = (x, y) => `${FILES[x]}${y + 1}`; // 例：c3

  // 駒が動けるマス（盤にはほかの駒がないので、端まで進める）
  function movesOf(piece, x, y) {
    const result = new Set();
    (piece.steps || []).forEach(([dx, dy]) => {
      if (inside(x + dx, y + dy)) result.add(key(x + dx, y + dy));
    });
    (piece.slides || []).forEach(([dx, dy]) => {
      let nx = x + dx;
      let ny = y + dy;
      while (inside(nx, ny)) {
        result.add(key(nx, ny));
        nx += dx;
        ny += dy;
      }
    });
    return result;
  }

  // ---------- 音（オリジナルの電子音） ----------
  let audio = null;
  function prepareAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audio) audio = new AudioContextClass();
    if (audio.state === 'suspended') audio.resume();
  }

  function tone(frequency, start, duration, volume, type = 'triangle') {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  function playTap() { // 「コツッ」
    if (!audio) return;
    const now = audio.currentTime;
    tone(900, now, 0.05, 0.08, 'square');
    tone(450, now, 0.07, 0.06);
  }

  function playClear() { // 「ピンポン♪」
    if (!audio) return;
    const now = audio.currentTime;
    tone(1319, now, 0.15, 0.1);
    tone(1047, now + 0.16, 0.35, 0.1);
  }

  function playMiss() { // 「ブブッ」
    if (!audio) return;
    const now = audio.currentTime;
    tone(150, now, 0.12, 0.06, 'square');
    tone(150, now + 0.16, 0.12, 0.06, 'square');
  }

  function playFanfare() { // 5問全部正解
    if (!audio) return;
    const now = audio.currentTime;
    [523, 659, 784, 1047].forEach((frequency, i) => tone(frequency, now + i * 0.13, 0.2, 0.09));
    tone(1047, now + 0.55, 0.6, 0.1);
    tone(1319, now + 0.55, 0.6, 0.06);
  }

  // ---------- ゲームの状態 ----------
  let order = []; // この回に出す駒の順番
  let index = 0; // 何問目か（0〜4）
  let solved = 0; // 正解した数
  let current = null; // いまの問題：{ piece, x, y, answer }
  let chosen = new Set(); // 選んだマス
  let checked = false; // こたえ合わせをしたか
  const squares = {}; // マスのボタン（key → ボタン）

  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // ---------- 盤のマスを作る（最初の1回だけ） ----------
  // 上が5段、下が1段。左に段の数字、下に列のアルファベット
  function buildBoard() {
    boardArea.textContent = '';
    for (let y = SIZE - 1; y >= 0; y -= 1) {
      const label = document.createElement('span');
      label.className = 'mini-game-chess-label';
      label.textContent = String(y + 1);
      label.setAttribute('aria-hidden', 'true');
      boardArea.append(label);
      for (let x = 0; x < SIZE; x += 1) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `mini-game-chess-square ${(x + y) % 2 === 0 ? 'is-dark' : 'is-light'}`;
        button.dataset.x = String(x);
        button.dataset.y = String(y);
        button.disabled = true;
        squares[key(x, y)] = button;
        boardArea.append(button);
      }
    }
    boardArea.append(document.createElement('span'));
    FILES.forEach((file) => {
      const label = document.createElement('span');
      label.className = 'mini-game-chess-label';
      label.textContent = file;
      label.setAttribute('aria-hidden', 'true');
      boardArea.append(label);
    });
  }

  // ---------- 盤を表示する ----------
  function render() {
    Object.entries(squares).forEach(([k, button]) => {
      const [x, y] = k.split('-').map(Number);
      const isPiece = current && current.x === x && current.y === y;
      const isChosen = chosen.has(k);
      const isAnswer = Boolean(current) && current.answer.has(k);
      const hit = checked && isChosen && isAnswer; // 正解
      const missed = checked && !isChosen && isAnswer; // 見落とし
      const wrong = checked && isChosen && !isAnswer; // まちがい
      button.textContent = isPiece ? current.piece.symbol : '';
      button.classList.toggle('is-piece', Boolean(isPiece));
      button.classList.toggle('is-chosen', isChosen && !checked);
      button.classList.toggle('is-hit', hit);
      button.classList.toggle('is-missed', missed);
      button.classList.toggle('is-wrong', wrong);
      button.disabled = !current || checked || Boolean(isPiece);
      button.setAttribute('aria-pressed', String(isChosen));
      let label = squareName(x, y);
      if (isPiece) label += ` ${current.piece.name}（この駒）`;
      else if (hit) label += ' 正解';
      else if (missed) label += ' 見落とし（動けるマス）';
      else if (wrong) label += ' まちがい（動けないマス）';
      else if (isChosen) label += ' 選んだ';
      button.setAttribute('aria-label', label);
    });
  }

  function moveFocus(element) {
    if (element) element.focus({ preventScroll: true });
  }

  function firstSquare() {
    return boardArea.querySelector('.mini-game-chess-square:not(:disabled)');
  }

  // ---------- 問題を出す ----------
  function loadQuestion() {
    const piece = order[index];
    const x = Math.floor(Math.random() * SIZE);
    const y = Math.floor(Math.random() * SIZE);
    current = { piece, x, y, answer: movesOf(piece, x, y) };
    chosen = new Set();
    checked = false;
    question.innerHTML = `<span class="mini-game-chess-count">${index + 1}/${ROUND}問目</span> ${piece.symbol} <strong>${piece.name}</strong>が動けるマスを全部押そう！`;
    result.textContent = '';
    result.classList.remove('is-correct');
    legend.hidden = true;
    checkButton.disabled = false;
    nextButton.disabled = true;
    nextButton.textContent = index < ROUND - 1 ? '次の問題' : '結果を見る';
    render();
  }

  function startRound() {
    prepareAudio();
    order = shuffle(PIECES);
    index = 0;
    solved = 0;
    startButton.textContent = 'もう一度';
    loadQuestion();
    moveFocus(firstSquare());
  }

  // マスを押す：選ぶ／取り消す
  boardArea.addEventListener('click', (event) => {
    const button = event.target.closest('.mini-game-chess-square');
    if (!button || button.disabled || !current || checked) return;
    const k = key(Number(button.dataset.x), Number(button.dataset.y));
    if (chosen.has(k)) chosen.delete(k);
    else chosen.add(k);
    playTap();
    render();
  });

  // ［こたえ合わせ］
  checkButton.addEventListener('click', () => {
    if (!current || checked) return;
    checked = true;
    const correct = chosen.size === current.answer.size && [...chosen].every((k) => current.answer.has(k));
    if (correct) {
      solved += 1;
      result.textContent = `正解！ ${current.piece.name}は${current.answer.size}マス動けます`;
      result.classList.add('is-correct');
      playClear();
    } else {
      const missed = [...current.answer].filter((k) => !chosen.has(k)).length;
      const wrong = [...chosen].filter((k) => !current.answer.has(k)).length;
      const parts = [];
      if (missed) parts.push(`見落とし ${missed}マス`);
      if (wrong) parts.push(`まちがい ${wrong}マス`);
      result.textContent = `ざんねん…（${parts.join('・')}）　${current.piece.name}は${current.answer.size}マス動けます`;
      result.classList.remove('is-correct');
      legend.hidden = false;
      playMiss();
    }
    checkButton.disabled = true;
    nextButton.disabled = false;
    render();
    moveFocus(nextButton);
  });

  // ［次の問題］／［結果を見る］
  nextButton.addEventListener('click', () => {
    if (index < ROUND - 1) {
      index += 1;
      loadQuestion();
      moveFocus(firstSquare());
      return;
    }
    current = null;
    chosen = new Set();
    checked = false;
    render();
    legend.hidden = true;
    question.textContent = `${ROUND}問中${solved}問正解！`;
    result.textContent = solved === ROUND ? 'パーフェクト！ 🎉 駒の動きはばっちり！' : '［もう一度］で、また挑戦できます';
    result.classList.toggle('is-correct', solved === ROUND);
    if (solved === ROUND) playFanfare();
    nextButton.disabled = true;
    checkButton.disabled = true;
    moveFocus(startButton);
  });

  startButton.addEventListener('click', startRound);

  // ［遊ぶ］：クイズ画面を開く・閉じる
  openButton.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
    if (open) moveFocus(startButton);
  });

  buildBoard();
  render();
})();
