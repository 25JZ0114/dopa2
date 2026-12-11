/* ====================================================
   追加課題2：ポーカー「役チェック」
   - [配る]で 52 枚のトランプから 5 枚配る
   - 交換したいカードを押して選び、[交換する]で 1 回だけ交換する
   - 役を判定して表示する。[もう一度配る]でやり直し
   - お題チャレンジ：5回勝負。毎回ランダムなお題（ワンペア以上など）が出て、
     交換後の役がお題以上ならクリア。5回終わったらクリア回数を表示する
   - 点数やチップはつけない（チャレンジはクリアの回数だけ数える）
   既存の script.js・mini-game.js とまざらないよう、全体を即時実行関数（IIFE）で囲んでいます。
   ==================================================== */
(() => {
  const openButton = document.querySelector('.mini-game-poker-open');
  const panel = document.querySelector('#mini-game-poker');
  const hand = document.querySelector('#mini-game-poker-hand');
  const help = document.querySelector('#mini-game-poker-help');
  const dealButton = document.querySelector('#mini-game-poker-deal');
  const drawButton = document.querySelector('#mini-game-poker-draw');
  const result = document.querySelector('#mini-game-poker-result');
  const mission = document.querySelector('#mini-game-poker-mission');
  const challengeButton = document.querySelector('#mini-game-poker-challenge');
  if (!openButton || !panel || !hand || !help || !dealButton || !drawButton || !result || !mission || !challengeButton) return;

  const SUITS = [
    { symbol: '♠', name: 'スペード', red: false },
    { symbol: '♥', name: 'ハート', red: true },
    { symbol: '♦', name: 'ダイヤ', red: true },
    { symbol: '♣', name: 'クラブ', red: false },
  ];
  // 数字の強さ：2〜10、J=11、Q=12、K=13、A=14
  const RANK_LABELS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const STRONG_HANDS = ['ロイヤルストレートフラッシュ', 'ストレートフラッシュ', 'フォーカード', 'フルハウス', 'フラッシュ'];
  // 役の強さの順番（弱い順）。お題の「○○以上」をくらべるときに使う
  const HAND_ORDER = ['役なし', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ', 'ロイヤルストレートフラッシュ'];
  // お題チャレンジのお題と回数
  const MISSIONS = ['ワンペア', 'ツーペア', 'スリーカード'];
  const CHALLENGE_ROUNDS = 5;

  let deck = [];
  let cards = []; // 今の手札（5枚）
  let phase = 'ready'; // ready：配る前 / choose：交換するカードを選ぶ / done：役が決まった
  let mode = 'free'; // free：ふつうに遊ぶ / challenge：お題チャレンジ
  let round = 0; // お題チャレンジの何回目か
  let clears = 0; // お題チャレンジでクリアした回数
  let target = ''; // 今のお題（この役以上ならクリア）
  let audio = null;

  // ---------- 音（オリジナルの電子音） ----------
  function prepareAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audio) audio = new AudioContextClass();
    if (audio.state === 'suspended') audio.resume();
  }

  // 「シュッ」：短い雑音（ノイズ）を、高い音だけ通して鳴らす
  function playSwish() {
    if (!audio) return;
    const length = Math.floor(audio.sampleRate * 0.12);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = buffer;
    filter.type = 'highpass';
    filter.frequency.value = 2500;
    gain.gain.value = 0.12;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    source.start();
  }

  function tone(frequency, start, duration, volume) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  // クリア：「ピンポン♪」
  function playClear() {
    if (!audio) return;
    const now = audio.currentTime;
    tone(1319, now, 0.15, 0.1);
    tone(1047, now + 0.16, 0.35, 0.1);
  }

  // ざんねん：低い「ブブッ」
  function playMiss() {
    if (!audio) return;
    const now = audio.currentTime;
    [0, 0.16].forEach((offset) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = 'square';
      oscillator.frequency.value = 150;
      gain.gain.setValueAtTime(0.06, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.12);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(now + offset);
      oscillator.stop(now + offset + 0.15);
    });
  }

  // 強い役が出たときの短いファンファーレ
  function playFanfare() {
    if (!audio) return;
    const now = audio.currentTime;
    tone(784, now, 0.1, 0.09);
    tone(988, now + 0.12, 0.1, 0.09);
    [1175, 1480, 1760].forEach((frequency) => tone(frequency, now + 0.24, 0.6, 0.06));
  }

  // ---------- トランプ ----------
  function makeDeck() {
    const newDeck = [];
    SUITS.forEach((suit) => {
      for (let rank = 2; rank <= 14; rank += 1) newDeck.push({ rank, suit });
    });
    // よく混ぜる（フィッシャー・イェーツのシャッフル）
    for (let i = newDeck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [newDeck[i], newDeck[j]] = [newDeck[j], newDeck[i]];
    }
    return newDeck;
  }

  function rankLabel(rank) {
    return RANK_LABELS[rank] || String(rank);
  }

  // ---------- 役の判定 ----------
  function judgeHand(handCards) {
    const ranks = handCards.map((card) => card.rank).sort((a, b) => a - b);
    const isFlush = handCards.every((card) => card.suit === handCards[0].suit);
    const isWheel = ranks.join(',') === '2,3,4,5,14'; // A・2・3・4・5 もストレート
    const isStraight = isWheel || ranks.every((rank, index) => index === 0 || rank === ranks[index - 1] + 1);
    const counts = Object.values(ranks.reduce((table, rank) => {
      table[rank] = (table[rank] || 0) + 1;
      return table;
    }, {})).sort((a, b) => b - a);

    if (isStraight && isFlush) return ranks[0] === 10 ? 'ロイヤルストレートフラッシュ' : 'ストレートフラッシュ';
    if (counts[0] === 4) return 'フォーカード';
    if (counts[0] === 3 && counts[1] === 2) return 'フルハウス';
    if (isFlush) return 'フラッシュ';
    if (isStraight) return 'ストレート';
    if (counts[0] === 3) return 'スリーカード';
    if (counts[0] === 2 && counts[1] === 2) return 'ツーペア';
    if (counts[0] === 2) return 'ワンペア';
    return '役なし';
  }

  // ---------- 画面 ----------
  function renderHand(newIndexes) {
    hand.textContent = '';
    cards.forEach((card, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mini-game-poker-card';
      if (card.suit.red) button.classList.add('is-red');
      if (newIndexes.includes(index)) {
        button.classList.add('is-dealt');
        button.style.animationDelay = `${newIndexes.indexOf(index) * 0.06}s`;
      }
      button.setAttribute('aria-label', `${card.suit.name}の${rankLabel(card.rank)}`);
      button.setAttribute('aria-pressed', 'false');
      button.disabled = phase !== 'choose';
      button.dataset.index = String(index);
      const rank = document.createElement('span');
      rank.className = 'mini-game-poker-rank';
      rank.textContent = rankLabel(card.rank);
      const suit = document.createElement('span');
      suit.className = 'mini-game-poker-suit';
      suit.textContent = card.suit.symbol;
      suit.setAttribute('aria-hidden', 'true');
      button.append(rank, suit);
      hand.append(button);
    });
  }

  // 新しいトランプを混ぜて 5 枚配る（ふつうに遊ぶ・お題チャレンジで共通）
  function startHand() {
    prepareAudio();
    deck = makeDeck();
    cards = deck.splice(0, 5);
    phase = 'choose';
    renderHand([0, 1, 2, 3, 4]);
    playSwish();
    help.textContent = '交換したいカードを押して選んでね（交換は1回だけ）';
    result.textContent = '';
    result.classList.remove('is-strong');
    drawButton.disabled = false;
  }

  // フォーカス（キーボードで選ばれている場所）を移す。押したボタンが押せなくなるときに、
  // 次に使うボタンやカードへ移して、キーボードでも続けて遊べるようにする（レビュー R-15）
  function moveFocus(element) {
    if (element) element.focus({ preventScroll: true });
  }

  // お題とクリア回数を表示する
  function showMission() {
    mission.hidden = false;
    mission.innerHTML = '';
    const text = document.createElement('span');
    text.textContent = `お題 ${round}/${CHALLENGE_ROUNDS}：`;
    const goal = document.createElement('strong');
    goal.textContent = `${target}以上を作れ！`;
    const count = document.createElement('span');
    count.textContent = `　クリア ${clears}回`;
    mission.append(text, goal, count);
  }

  // [配る]：ふつうに遊ぶ（お題チャレンジの途中なら、チャレンジをやめる）
  function deal() {
    mode = 'free';
    mission.hidden = true;
    startHand();
    dealButton.textContent = '配りなおす';
    challengeButton.textContent = 'お題チャレンジ';
    challengeButton.disabled = false;
  }

  // [お題チャレンジ]：最初から始める／次のお題へ進む
  function nextChallenge() {
    if (mode !== 'challenge' || round >= CHALLENGE_ROUNDS) {
      mode = 'challenge';
      round = 0;
      clears = 0;
    }
    round += 1;
    target = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
    startHand();
    showMission();
    dealButton.textContent = 'ふつうに遊ぶ';
    challengeButton.disabled = true; // 交換するまでは次へ進めない
    moveFocus(hand.querySelector('.mini-game-poker-card')); // 1枚目のカードへ
  }

  // 交換する：選んだカードだけ新しいカードにして、役を表示する
  function draw() {
    if (phase !== 'choose') return;
    prepareAudio();
    const selected = Array.from(hand.querySelectorAll('.mini-game-poker-card[aria-pressed="true"]'), (button) => Number(button.dataset.index));
    selected.forEach((index) => { cards[index] = deck.shift(); });
    phase = 'done';
    renderHand(selected);
    if (selected.length) playSwish();
    const name = judgeHand(cards);
    help.textContent = selected.length ? `${selected.length}枚交換しました` : '交換せずに勝負しました';
    drawButton.disabled = true;
    result.classList.toggle('is-strong', STRONG_HANDS.includes(name));

    if (mode === 'free') {
      result.textContent = name === '役なし' ? '役なし… もう一度やってみよう！' : `${name}！`;
      if (STRONG_HANDS.includes(name)) setTimeout(playFanfare, 200);
      dealButton.textContent = 'もう一度配る';
      moveFocus(dealButton); // ［もう一度配る］へ
      return;
    }

    // お題チャレンジ：役がお題以上ならクリア
    const cleared = HAND_ORDER.indexOf(name) >= HAND_ORDER.indexOf(target);
    if (cleared) clears += 1;
    showMission();
    const handText = name === '役なし' ? '役なし' : name;
    if (round < CHALLENGE_ROUNDS) {
      result.textContent = cleared ? `${handText}！ クリア！` : `${handText}… ざんねん…`;
      setTimeout(cleared ? playClear : playMiss, 200);
      challengeButton.textContent = '次のお題へ';
    } else {
      result.textContent = `${handText}${cleared ? '！ クリア！' : '… ざんねん…'}　${CHALLENGE_ROUNDS}回中${clears}回クリア！`;
      setTimeout(clears === CHALLENGE_ROUNDS ? playFanfare : (cleared ? playClear : playMiss), 200);
      challengeButton.textContent = 'もう一度チャレンジ';
    }
    challengeButton.disabled = false;
    moveFocus(challengeButton); // ［次のお題へ］または［もう一度チャレンジ］へ
  }

  // カードを押す：交換するカードとして選ぶ／やめる
  hand.addEventListener('click', (event) => {
    const button = event.target.closest('.mini-game-poker-card');
    if (!button || phase !== 'choose') return;
    const pressed = button.getAttribute('aria-pressed') === 'true';
    button.setAttribute('aria-pressed', String(!pressed));
  });

  dealButton.addEventListener('click', deal);
  drawButton.addEventListener('click', draw);
  challengeButton.addEventListener('click', nextChallenge);

  // [遊ぶ]：ゲーム画面を開く・閉じる
  openButton.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
    if (open) dealButton.focus();
  });

})();
