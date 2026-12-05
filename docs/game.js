import { MarkovOpponent, classifyGesture, result } from './logic.js';

const MP_VERSION = '1.3.0';
const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const EMOJI = { rock: '✊', paper: '✋', scissors: '✌️' };
const NAME = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };

const $ = (id) => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const ctx = overlay.getContext('2d');

const ai = new MarkovOpponent();
const score = { win: 0, draw: 0, loss: 0 };
const rounds = [];
let landmarker = null;
let currentGesture = null; // what the camera sees right now
let busy = false;

// ---------- Camera and hand tracking ----------

async function startCamera() {
  $('camBtn').disabled = true;
  $('camBtn').textContent = 'Loading hand tracking…';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
    video.srcObject = stream;
    await video.play();

    const { FilesetResolver, HandLandmarker } = await import(`${MP_URL}/vision_bundle.mjs`);
    const fileset = await FilesetResolver.forVisionTasks(`${MP_URL}/wasm`);
    const create = (delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
      });
    // GPU is faster; some devices only support the CPU
    landmarker = await create('GPU').catch(() => create('CPU'));
    $('camMsg').hidden = true;
    $('seen').hidden = false;
    $('playBtn').disabled = false;
    $('hint').textContent = 'Press Play, then show rock, paper or scissors on “Shoot!”.';
    requestAnimationFrame(track);
  } catch (err) {
    console.error(err);
    // Release the camera if it started but hand tracking didn't
    if (video.srcObject) {
      for (const track of video.srcObject.getTracks()) track.stop();
      video.srcObject = null;
    }
    landmarker = null;
    $('camBtn').disabled = false;
    $('camBtn').textContent = 'Try again';
    $('camMsg').querySelector('p').textContent =
      err && err.name === 'NotAllowedError'
        ? 'Camera access was blocked. Allow it in the browser, or play with the buttons below.'
        : 'Hand tracking could not start on this device. You can still play with the buttons below.';
  }
}

let lastVideoTime = -1;
function track() {
  try {
    if (landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const res = landmarker.detectForVideo(video, performance.now());
      const hand = res.landmarks && res.landmarks[0];
      currentGesture = hand ? classifyGesture(hand) : null;
      draw(hand);
      $('seen').textContent = hand ? (currentGesture ? `${EMOJI[currentGesture]} ${NAME[currentGesture]}` : 'Hand found, gesture unclear') : 'No hand in view';
    }
  } catch (err) {
    // One bad frame (for example a lost GPU context) shouldn't stop tracking
    console.error(err);
    currentGesture = null;
  } finally {
    requestAnimationFrame(track);
  }
}

const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function draw(hand) {
  overlay.width = video.videoWidth || 640;
  overlay.height = video.videoHeight || 480;
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  if (!hand) return;
  const P = (p) => [p.x * overlay.width, p.y * overlay.height];
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  for (const [a, b] of BONES) {
    ctx.beginPath();
    ctx.moveTo(...P(hand[a]));
    ctx.lineTo(...P(hand[b]));
    ctx.stroke();
  }
  ctx.fillStyle = '#2f6fdb';
  for (const p of hand) {
    ctx.beginPath();
    ctx.arc(...P(p), 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- Rounds ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function setCall(text, cls = '') {
  $('call').textContent = text;
  $('call').className = `call ${cls}`;
}

function hideAi() {
  $('aiHand').textContent = '?';
  $('aiHand').classList.remove('reveal');
  $('aiHand').style.color = '';
}

async function cameraRound() {
  if (busy || !landmarker) return;
  busy = true;
  $('playBtn').disabled = true;
  hideAi();
  // The AI commits to its move before the countdown, so it can't react to your hand
  const choice = ai.choose();
  for (const word of ['Rock…', 'Paper…', 'Scissors…']) {
    setCall(word);
    await sleep(600);
  }
  setCall('Shoot!');
  // Take the gesture seen most often over the next half second
  const seen = [];
  const until = performance.now() + 500;
  while (performance.now() < until) {
    if (currentGesture) seen.push(currentGesture);
    await sleep(40);
  }
  const move = mostCommon(seen);
  if (!move) {
    setCall('Missed it');
    $('hint').textContent = 'No clear hand on “Shoot!”. Hold it up a bit longer and try again.';
  } else {
    finish(move, choice);
  }
  busy = false;
  $('playBtn').disabled = false;
}

function buttonRound(move) {
  if (busy) return;
  hideAi();
  finish(move, ai.choose());
}

function mostCommon(list) {
  if (!list.length) return null;
  const c = {};
  for (const m of list) c[m] = (c[m] || 0) + 1;
  return Object.keys(c).reduce((a, b) => (c[b] > c[a] ? b : a));
}

function finish(move, { move: aiMove, prediction }) {
  const outcome = result(move, aiMove);
  score[outcome]++;
  const guessedRight = prediction ? prediction.move === move : null;
  rounds.unshift({ move, aiMove, outcome, guessedRight });
  ai.record(move);

  $('aiHand').textContent = EMOJI[aiMove];
  $('aiHand').style.color = 'inherit';
  $('aiHand').classList.add('reveal');
  setCall(outcome === 'win' ? 'You win' : outcome === 'loss' ? 'AI wins' : 'Draw', outcome);
  $('sWin').textContent = score.win;
  $('sDraw').textContent = score.draw;
  $('sLoss').textContent = score.loss;

  $('thought').textContent = prediction
    ? `The AI guessed you'd play ${NAME[prediction.move].toLowerCase()} (${Math.round(prediction.confidence * 100)}%, from ${prediction.basis})${guessedRight ? ', and it was right.' : ', but you played ' + NAME[move].toLowerCase() + '.'}`
    : `The AI played at random: it knows nothing about you yet.`;

  renderHistory();
}

function renderHistory() {
  const list = $('history');
  list.replaceChildren(
    ...rounds.slice(0, 12).map((r) => {
      const li = document.createElement('li');
      li.className = r.outcome;
      li.textContent = `${EMOJI[r.move]} vs ${EMOJI[r.aiMove]}`;
      li.title = `You ${r.move}, AI ${r.aiMove}: ${r.outcome}`;
      return li;
    })
  );
  const guesses = rounds.filter((r) => r.guessedRight !== null);
  if (guesses.length >= 5) {
    const right = guesses.filter((r) => r.guessedRight).length;
    const pct = Math.round((right / guesses.length) * 100);
    $('stat').textContent = `The AI predicted your move ${right} of ${guesses.length} times (${pct}%). Random guessing gets about 33%.`;
  }
}

// ---------- Wiring ----------

$('camBtn').addEventListener('click', startCamera);
$('playBtn').addEventListener('click', cameraRound);
for (const b of document.querySelectorAll('.move-btn')) {
  b.addEventListener('click', () => {
    buttonRound(b.dataset.move);
    b.blur(); // so Space starts a camera round instead of pressing this button again
  });
}
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; // holding a key would play dozens of rounds
  if (e.code === 'Space') {
    e.preventDefault();
    cameraRound();
  }
  const key = { r: 'rock', p: 'paper', s: 'scissors' }[e.key.toLowerCase()];
  if (key) buttonRound(key);
});
if (!navigator.mediaDevices?.getUserMedia) {
  $('camMsg').querySelector('p').textContent = 'This browser has no camera access. Play with the buttons below.';
  $('camBtn').hidden = true;
}
