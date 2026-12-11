/* ====================================================
   追加課題：ミニゲーム「7・7・7をねらえ！」
   - トップのスロット台を押すたびに、1/5 の確率で 7・7・7 がそろう
   - 当たり：ランプ点滅・台が金色に光る・ファンファーレ。
     トップのピエロと、コーナーのピエロからランダムな1人が反応して、
     顔がにっこり以外の4種類からランダムに変わる。声はトップのピエロの顔に合わせて鳴る
   - 回した回数と当たり回数を数え、リセットボタンで0に戻す（ピエロの顔も全員にっこりに戻す）
   動きを減らす設定への対応は style.css 側で行っています。
   既存の script.js とまざらないよう、全体を即時実行関数（IIFE）で囲んでいます。
   script.js の台から届くイベント（slot-spin-start / slot-spin-end）を使います。
   ==================================================== */
(() => {
  const machine = document.querySelector('.slot-machine');
  const message = document.querySelector('#mini-game-message');
  const spinsLabel = document.querySelector('#mini-game-spins');
  const hitsLabel = document.querySelector('#mini-game-hits');
  const resetButton = document.querySelector('#mini-game-reset');
  if (!machine || !message || !spinsLabel || !hitsLabel || !resetButton) return;

  const WIN_CHANCE = 0.2; // 当たる確率（0.2 = 1/5）
  const SYMBOLS = ['seven', 'bar', 'cherry'];
  const START_MESSAGE = '🎰 台を押して 7・7・7 をねらおう！';
  const WIN_EFFECT_TIME = 2000; // ランプ点滅・台の光の長さ（ミリ秒）
  const CLOWN_EFFECT_TIME = 1600; // ピエロが光っている長さ（ミリ秒）

  let spins = 0;
  let hits = 0;
  let audio = null;
  let winTimer = null;
  let clownTimer = null;
  let activeClowns = []; // 今ジャンプして光っているピエロ

  // ---------- 音（オリジナルの電子音） ----------
  // 押したときに準備するので、ページを開いただけでは鳴らない
  function prepareAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audio) audio = new AudioContextClass();
    if (audio.state === 'suspended') audio.resume();
  }

  // 1つの音を鳴らす（endFrequency を指定すると、音の高さがなめらかに変わる）
  function tone(frequency, start, duration, volume, type = 'triangle', endFrequency = null) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  // ファンファーレ「パッパカパーン♪」（約1.5秒）
  function playFanfare(start) {
    tone(784, start, 0.12, 0.1);
    tone(784, start + 0.16, 0.12, 0.1);
    tone(988, start + 0.32, 0.1, 0.1);
    [1047, 1319, 1568].forEach((frequency) => tone(frequency, start + 0.46, 1.0, 0.07));
    tone(2093, start + 0.46, 1.0, 0.04, 'sine');
  }

  // ピエロの顔ごとの声
  const VOICES = {
    laugh(start) { // 「ワッハッハ」はずむ3つの音
      [620, 560, 680].forEach((frequency, index) => tone(frequency, start + index * 0.16, 0.12, 0.09, 'square', frequency * 0.8));
    },
    think(start) { // 「うーん…？」下がってから上がる
      tone(440, start, 0.4, 0.09, 'sine', 300);
      tone(300, start + 0.45, 0.3, 0.09, 'sine', 560);
    },
    wink(start) { // 「キラッ☆」高くきらめく
      [2093, 2637, 3136, 4186].forEach((frequency, index) => tone(frequency, start + index * 0.05, 0.12, 0.05, 'sine'));
    },
    surprise(start) { // 「ワッ！？」急に高く跳ね上がる
      tone(300, start, 0.22, 0.1, 'sine', 1400);
      tone(1400, start + 0.24, 0.1, 0.08, 'square');
    },
  };

  // ピエロの顔（ふだんは hello＝にっこり。当たると hello 以外の4種類からランダムに変わる）
  const NORMAL_FACE = 'hello';
  const FACES = [
    { name: 'laugh', text: '大笑い' },
    { name: 'think', text: '考えこんだ' },
    { name: 'wink', text: 'ウインク' },
    { name: 'surprise', text: 'びっくり' },
  ];
  const FACE_CLASSES = ['hello', ...FACES.map((face) => face.name)].map((name) => `clown-${name}`);

  function setFace(element, faceName) {
    element.classList.remove(...FACE_CLASSES);
    element.classList.add(`clown-${faceName}`);
  }

  // トップの大きいピエロ
  const topClown = document.querySelector('.lamp-visual .clown');

  // 4か所のピエロ（ページにあるものだけ使う）
  const CLOWNS = [
    { selector: '.about-section .clown-mini', text: '01 自己紹介' },
    { selector: '.hobby-section .clown-mini', text: '02 趣味' },
    { selector: '.skills-section .clown-mini', text: '03 得意なこと' },
    { selector: '.works-section .clown-mini', text: '04 制作実績' },
  ]
    .map((clown) => ({ ...clown, element: document.querySelector(clown.selector) }))
    .filter((clown) => clown.element);

  // ---------- 表示 ----------
  function updateScore() {
    spinsLabel.textContent = String(spins);
    hitsLabel.textContent = String(hits);
  }

  function randomSymbol() {
    return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
  }

  // 演出を止めて、元の見た目に戻す
  function clearEffects() {
    clearTimeout(winTimer);
    clearTimeout(clownTimer);
    machine.classList.remove('mini-game-win');
    activeClowns.forEach((element) => element.classList.remove('mini-game-clown-hit'));
    activeClowns = [];
  }

  // ランダムに顔を1つ選ぶ（にっこり以外の4種類）
  function randomFace() {
    return FACES[Math.floor(Math.random() * FACES.length)];
  }

  // ピエロの顔を変えて、ジャンプして光らせる
  function reactClown(element, face) {
    setFace(element, face.name); // 次に当たるまでこの顔のまま
    void element.offsetWidth; // ジャンプを最初からやり直すため
    element.classList.add('mini-game-clown-hit');
    activeClowns.push(element);
  }

  // 当たりの演出
  function celebrate() {
    clearEffects();
    machine.classList.add('mini-game-win');
    winTimer = setTimeout(() => machine.classList.remove('mini-game-win'), WIN_EFFECT_TIME);

    // トップのピエロと、コーナーのピエロ1人の顔を、それぞれ別に決める
    const topFace = randomFace();
    const clown = CLOWNS.length ? CLOWNS[Math.floor(Math.random() * CLOWNS.length)] : null;
    const face = randomFace();
    const texts = [];
    if (topClown) {
      reactClown(topClown, topFace);
      texts.push(`トップのピエロが${topFace.text}！`);
    }
    if (clown) {
      reactClown(clown.element, face);
      texts.push(`${clown.text}のピエロが${face.text}！`);
    }
    if (activeClowns.length) clownTimer = setTimeout(clearEffects, CLOWN_EFFECT_TIME);
    message.textContent = `7・7・7！ ${texts.length ? texts.join(' ') : '大当たり！'}`;

    if (audio) {
      const now = audio.currentTime;
      playFanfare(now);
      // 声はトップのピエロの顔に合わせる（トップがいないときはコーナーのピエロ）
      if (topClown) VOICES[topFace.name](now + 1.4);
      else if (clown) VOICES[face.name](now + 1.4);
    }
  }

  // ---------- 台からのイベント ----------
  // 回し始め：止まるマークを決める（1/5 で 7・7・7、はずれは 7・7・7 以外）
  machine.addEventListener('slot-spin-start', (event) => {
    const results = event.detail.results;
    resetButton.disabled = true;
    prepareAudio(); // 台を押した直後なので、ここで音の準備をする
    if (Math.random() < WIN_CHANCE) {
      results.fill('seven');
    } else {
      while (results.every((symbol) => symbol === 'seven')) {
        for (let i = 0; i < results.length; i += 1) results[i] = randomSymbol();
      }
    }
  });

  // 止まった：回数を数えて、当たりなら演出する
  machine.addEventListener('slot-spin-end', (event) => {
    resetButton.disabled = false;
    spins += 1;
    if (event.detail.results.every((symbol) => symbol === 'seven')) {
      hits += 1;
      celebrate();
    }
    updateScore();
  });

  // ---------- リセット ----------
  resetButton.addEventListener('click', () => {
    spins = 0;
    hits = 0;
    clearEffects();
    CLOWNS.forEach((clown) => setFace(clown.element, NORMAL_FACE)); // 顔を全員にっこりに戻す
    if (topClown) setFace(topClown, NORMAL_FACE);
    message.textContent = START_MESSAGE;
    updateScore();
  });
})();
