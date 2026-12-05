// Pure game logic, shared by the page and the tests. No DOM, no camera.

export const MOVES = ['rock', 'paper', 'scissors'];
export const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' }; // key beats value
export const COUNTER = { rock: 'paper', paper: 'scissors', scissors: 'rock' }; // what beats key

export function result(player, ai) {
  if (player === ai) return 'draw';
  return BEATS[player] === ai ? 'win' : 'loss';
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Classify a hand from MediaPipe's 21 landmarks (normalized x, y).
 * A finger counts as extended when its tip is clearly farther from the wrist
 * than its middle joint, which works whatever way the hand is rotated.
 * The thumb is ignored: it is unreliable and rock, paper and scissors don't need it.
 */
export function classifyGesture(landmarks) {
  if (!landmarks || landmarks.length < 21) return null;
  const wrist = landmarks[0];
  const fingers = [
    [8, 6], // index tip, PIP
    [12, 10], // middle
    [16, 14], // ring
    [20, 18], // pinky
  ];
  const extended = fingers.map(([tip, pip]) => dist(landmarks[tip], wrist) > dist(landmarks[pip], wrist) * 1.15);
  const [index, middle, ring, pinky] = extended;
  const count = extended.filter(Boolean).length;
  if (count === 0) return 'rock';
  if (count >= 3) return 'paper'; // a slightly bent pinky or ring finger still counts
  if (index && middle && !ring && !pinky) return 'scissors';
  return null; // unclear: show "hold your hand still"
}

/**
 * Predicts the player's next move from their history and plays what beats it.
 * Uses the most specific pattern it has seen enough of: the last two moves,
 * then the last move, then overall frequency. People are bad at being random,
 * so after a few rounds this usually wins more than a third of the time.
 */
export class MarkovOpponent {
  constructor({ minSamples = 2, randomness = 0.1, random = Math.random } = {}) {
    this.history = [];
    this.minSamples = minSamples;
    this.randomness = randomness;
    this.random = random;
  }

  counts(filter) {
    const c = { rock: 0, paper: 0, scissors: 0 };
    let n = 0;
    for (let i = 0; i < this.history.length; i++) {
      if (filter(i)) {
        c[this.history[i]]++;
        n++;
      }
    }
    return { c, n };
  }

  /** { move, confidence, basis } for the player's next move, or null with no data. */
  predict() {
    const h = this.history;
    const last = h[h.length - 1];
    const prev = h[h.length - 2];
    const options = [];
    if (h.length >= 2) options.push(['your last two moves', (i) => i >= 2 && h[i - 1] === last && h[i - 2] === prev]);
    if (h.length >= 1) options.push(['your last move', (i) => i >= 1 && h[i - 1] === last]);
    options.push(['how often you play each move', () => true]);

    for (const [basis, filter] of options) {
      const { c, n } = this.counts(filter);
      if (n >= this.minSamples || (basis.startsWith('how often') && n > 0)) {
        const move = MOVES.reduce((a, b) => (c[b] > c[a] ? b : a));
        return { move, confidence: c[move] / n, basis };
      }
    }
    return null;
  }

  /** The AI's move for the coming round, decided before seeing the player's hand. */
  choose() {
    const p = this.predict();
    if (!p || this.random() < this.randomness) {
      return { move: MOVES[Math.floor(this.random() * 3)], prediction: p };
    }
    return { move: COUNTER[p.move], prediction: p };
  }

  record(playerMove) {
    this.history.push(playerMove);
  }
}
