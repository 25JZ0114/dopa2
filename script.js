/* ====================================================
   Interactive Portfolio — small, readable JavaScript
   学生はコメントを読みながら機能を追加・変更してください。
   ==================================================== */

// 1. モバイルメニューの開閉
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#primary-nav');

if (menuButton && navigation) {
  function closeMenu() {
    navigation.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'メニューを開く');
  }

  menuButton.addEventListener('click', () => {
    const open = navigation.classList.toggle('is-open');
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
  });
  navigation.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
}

// 2. スクロール位置に応じて、ページ上部の進捗バーを伸ばす
const progress = document.querySelector('#reading-progress');
let scrollScheduled = false;
function updateProgress() {
  const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
  const percent = scrollableHeight > 0 ? (window.scrollY / scrollableHeight) * 100 : 0;
  if (progress) progress.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  scrollScheduled = false;
}
window.addEventListener('scroll', () => {
  if (!scrollScheduled) {
    scrollScheduled = true;
    window.requestAnimationFrame(updateProgress);
  }
}, { passive: true });
window.addEventListener('resize', updateProgress);
updateProgress();

// 3. セクションが画面に入ったとき、ふわっと表示する
//    動きを減らすOS設定ではアニメーションを無効にします。
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const revealItems = document.querySelectorAll('.reveal');
if (!reduceMotion && 'IntersectionObserver' in window) {
  document.body.classList.add('js-ready');
  const observer = new IntersectionObserver((entries, activeObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        activeObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.07, rootMargin: '0px 0px 30px 0px' });
  revealItems.forEach((item) => observer.observe(item));
}

// 4. フッターの年を自動更新
const year = document.querySelector('#year');
if (year) year.textContent = String(new Date().getFullYear());

// 5. 趣味コーナーのランプ：押すと光って音が鳴る
//    音声ファイルは使わず、ブラウザの機能（Web Audio API）でオリジナルの音を作ります。
//    押すたびに 1/10 の確率で特別な音になります。
const hobbyLampButton = document.querySelector('.hobby-lamp');
const hobbyLampWrap = document.querySelector('.hobby-lamp-wrap');
const SPECIAL_CHANCE = 0.1; // 特別な音が鳴る確率（0.1 = 1/10）
let audioContext = null;
let flashTimer = null;

// 音を鳴らす準備（使えないブラウザでは false を返す）。押したときに呼ぶので、ページを開いただけでは鳴らない
function ensureAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return false;
  if (!audioContext) audioContext = new AudioContextClass();
  if (audioContext.state === 'suspended') audioContext.resume();
  return true;
}

// 1つの音を鳴らす（frequency：高さ、start：開始時刻、duration：長さ、volume：音量）
// endFrequency を指定すると、音の高さがなめらかに変わる
function playTone(frequency, start, duration, volume, type = 'triangle', endFrequency = null) {
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

// 「テテテテッ・ペカーン！」の部分（ふだんの音と特別な音で共通。約0.8秒）
function playPekaan(now) {
  // テテテテッ：素早く駆け上がる4つの音
  [1047, 1319, 1568, 2093].forEach((frequency, index) => {
    playTone(frequency, now + index * 0.055, 0.06, 0.12, 'square');
  });
  // ペカーン！：強く太い音でキメる（3つの音を重ねる）
  playTone(1568, now + 0.26, 0.5, 0.16, 'square');
  playTone(784, now + 0.26, 0.5, 0.1, 'sawtooth');
  playTone(3136, now + 0.26, 0.35, 0.05, 'sine');
}

// ふだんの音：「テテテテッ・ペカーン！」（約0.8秒）
function playNormalSound() {
  playPekaan(audioContext.currentTime);
}

// 特別な音：「テテテテッ・ペカーン！」＋キラキラの「ピロリロリン♪」（約1.5秒）
function playSpecialSound() {
  const now = audioContext.currentTime;
  playPekaan(now);
  [2093, 2349, 2637, 2349, 2637].forEach((frequency, index) => {
    playTone(frequency, now + 0.8 + index * 0.07, 0.08, 0.08, 'sine');
  });
  playTone(3136, now + 1.15, 0.4, 0.08, 'sine');
}

if (hobbyLampButton && hobbyLampWrap) {
  hobbyLampButton.addEventListener('click', () => {
    // 音：押したときだけ鳴らす（音が使えないブラウザでは光るだけ）
    if (ensureAudioContext()) {
      if (Math.random() < SPECIAL_CHANCE) {
        playSpecialSound();
      } else {
        playNormalSound();
      }
    }

    // 光：演出を毎回最初からやり直すため、クラスを一度外してから付け直す
    hobbyLampWrap.classList.add('is-on');
    hobbyLampWrap.classList.remove('is-flash');
    void hobbyLampWrap.offsetWidth;
    hobbyLampWrap.classList.add('is-flash');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => hobbyLampWrap.classList.remove('is-flash'), 600);
  });
}

// 6. トップのスロット台：押すとレバーが下がり、リールが回って左から順に止まる
//    止まるマークはランダム（当たりの判定は、レビュー後にミニゲームとして追加予定）
const slotMachine = document.querySelector('.slot-machine');
const slotReels = document.querySelectorAll('.reel');
const slotStatus = document.querySelector('#slot-status');
const SLOT_SYMBOLS = ['seven', 'bar', 'cherry'];
const SLOT_NAMES = { seven: '7', bar: 'BAR', cherry: 'チェリー' };
let slotBusy = false; // 回っている間は true（押しても受け付けない）

// リール1つのマークを変える
function setReelSymbol(reel, symbol) {
  reel.classList.remove('reel-seven', 'reel-bar', 'reel-cherry');
  reel.classList.add(`reel-${symbol}`);
  if (symbol === 'bar') {
    reel.innerHTML = '<span>BAR</span>';
  } else {
    reel.textContent = symbol === 'seven' ? '7' : '🍒';
  }
}

function randomSymbol() {
  return SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
}

// 「カラカラ」：回っている間の小さな音
function playReelTick() {
  if (audioContext) playTone(1400, audioContext.currentTime, 0.03, 0.03, 'square');
}

// 「カッ」：リールが止まったときの音
function playReelStop() {
  if (audioContext) playTone(520, audioContext.currentTime, 0.08, 0.08, 'square');
}

if (slotMachine && slotReels.length === 3) {
  slotMachine.addEventListener('click', () => {
    if (slotBusy) return;
    slotBusy = true;
    ensureAudioContext();

    // レバーを下げる
    slotMachine.classList.add('is-pulled');
    setTimeout(() => slotMachine.classList.remove('is-pulled'), 250);

    const results = Array.from(slotReels, () => randomSymbol());
    // ミニゲーム（mini-game.js）に「回し始めた」ことを知らせる。
    // ミニゲームは results を書きかえて、止まるマークを決められる（ミニゲームがなければ、ランダムのまま）
    slotMachine.dispatchEvent(new CustomEvent('slot-spin-start', { detail: { results } }));
    const announce = () => {
      if (slotStatus) slotStatus.textContent = `${results.map((symbol) => SLOT_NAMES[symbol]).join('・')} で止まりました`;
      slotBusy = false;
      // ミニゲームに「止まった」ことと、止まったマークを知らせる
      slotMachine.dispatchEvent(new CustomEvent('slot-spin-end', { detail: { results: results.slice() } }));
    };

    // 動きを減らす設定では回さず、すぐにマークを変える
    if (reduceMotion) {
      slotReels.forEach((reel, index) => setReelSymbol(reel, results[index]));
      playReelStop();
      announce();
      return;
    }

    // 回す：マークを素早く入れかえ続け、左のリールから順に止める
    let stoppedCount = 0;
    slotReels.forEach((reel) => reel.classList.add('is-spinning'));
    const spinTimer = setInterval(() => {
      slotReels.forEach((reel, index) => {
        if (index >= stoppedCount) setReelSymbol(reel, randomSymbol());
      });
      playReelTick();
    }, 70);

    slotReels.forEach((reel, index) => {
      setTimeout(() => {
        stoppedCount = index + 1;
        setReelSymbol(reel, results[index]);
        reel.classList.remove('is-spinning');
        playReelStop();
        if (index === slotReels.length - 1) {
          clearInterval(spinTimer);
          announce();
        }
      }, 700 + index * 350);
    });
  });
}

// 7. コーナーの小さいピエロ：押すと1回跳ねて「ポヨン」と鳴る
//    （顔が変わるのは、ミニゲームの当たりのときだけ）
const miniClowns = document.querySelectorAll('.clown-mini');

// 「ポヨン」：低い音から上がって、少し下がる
function playBoing() {
  const now = audioContext.currentTime;
  playTone(280, now, 0.12, 0.12, 'sine', 700);
  playTone(700, now + 0.12, 0.18, 0.09, 'sine', 450);
}

miniClowns.forEach((clown) => {
  let bounceTimer = null;
  clown.addEventListener('click', () => {
    if (ensureAudioContext()) playBoing();
    // 跳ねる：何度押しても最初からやり直すため、クラスを一度外してから付け直す
    clown.classList.remove('is-bounce');
    void clown.offsetWidth;
    clown.classList.add('is-bounce');
    clearTimeout(bounceTimer);
    bounceTimer = setTimeout(() => clown.classList.remove('is-bounce'), 500);
  });
});
