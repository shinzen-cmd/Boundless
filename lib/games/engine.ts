export type InteractiveGameType =
  | 'hearts_grid'
  | 'know_me_quiz'
  | 'this_or_that'
  | 'truth_dare';

export type GameSessionStatus = 'active' | 'completed';

export interface QuizQuestion {
  id: string;
  category: string;
  prompt: string;
  options: [string, string, string, string];
}

export interface ThisOrThatCard {
  id: string;
  category: string;
  optionA: string;
  optionB: string;
}

export interface TruthDarePrompt {
  id: string;
  kind: 'truth' | 'dare';
  category: string;
  prompt: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q-1',
    category: 'Mornings',
    prompt: 'What kind of morning feels most restorative when we are together?',
    options: [
      'Slow coffee in bed with quiet conversation',
      'Early walk outside before the neighborhood wakes',
      'Making a warm breakfast together with music playing',
      'Sleeping in late with nowhere we need to be',
    ],
  },
  {
    id: 'q-2',
    category: 'Affection',
    prompt: 'Which small gesture makes you feel most deeply thought of during a busy week?',
    options: [
      'A surprise voice note recorded on a commute',
      'A handwritten letter saved for a quiet evening',
      'Ordering my favorite comfort tea or snack from afar',
      'A sudden check-in text just saying I am on your mind',
    ],
  },
  {
    id: 'q-3',
    category: 'Reunion',
    prompt: 'On the very first evening we reunite, what sounds best?',
    options: [
      'A long quiet dinner at home with phones tucked away',
      'Walking through the city lights hand in hand',
      'Curled up on the couch catching up until midnight',
      'Dressing up for a warm corner-table reservation',
    ],
  },
  {
    id: 'q-4',
    category: 'Comfort',
    prompt: 'When distance feels heaviest after a long day, what helps most?',
    options: [
      'Falling asleep together on a quiet voice call',
      'Talking through everything honestly without rushing',
      'Laughing over something light to shift the mood',
      'Quiet reassurance that our timeline is solid',
    ],
  },
  {
    id: 'q-5',
    category: 'Traditions',
    prompt: 'Which weekend ritual would you keep forever once we live in the same city?',
    options: [
      'Sunday market strolls and fresh pastries',
      'Friday night homemade dinner and a classic film',
      'Reading side by side on rainy afternoons',
      'Spontaneous day trips by train every month',
    ],
  },
  {
    id: 'q-6',
    category: 'Memories',
    prompt: 'Which kind of keepsake means the most to look back on?',
    options: [
      'Candid photos taken when neither of us was posing',
      'Saved ticket stubs and pressed flowers in a notebook',
      'Voice recordings of ordinary conversations',
      'Sealed letters written during chapters apart',
    ],
  },
  {
    id: 'q-7',
    category: 'Communication',
    prompt: 'When there is a small misunderstanding over text, what is the best way through?',
    options: [
      'Switching immediately to a two-minute voice call',
      'Taking a breath and naming how we feel gently',
      'Sending a reassuring reminder before discussing details',
      'Setting aside ten uninterrupted minutes that evening',
    ],
  },
  {
    id: 'q-8',
    category: 'Home',
    prompt: 'What detail matters most in the future home we share?',
    options: [
      'Warm afternoon sunlight in the living room',
      'A long dining table for slow dinners and friends',
      'A cozy reading corner with books and soft lamps',
      'A kitchen big enough for both of us to cook together',
    ],
  },
  {
    id: 'q-9',
    category: 'Travel',
    prompt: 'If we had four unscheduled days to travel together, where would we lean?',
    options: [
      'A quiet coastal town with sea air and cafes',
      'A mountain cabin with a fireplace and crisp mornings',
      'A walkable historic city full of bookshops and museums',
      'A calm countryside stay with zero itinerary',
    ],
  },
  {
    id: 'q-10',
    category: 'Celebration',
    prompt: 'How do you like to mark an anniversary or milestone?',
    options: [
      'Exchanging thoughtful letters we read aloud',
      'Revisiting the place or meal from our earliest memory',
      'Planning an unforgettable trip together',
      'A quiet evening reflecting on how far we have come',
    ],
  },
  {
    id: 'q-11',
    category: 'Everyday Joy',
    prompt: 'Which shared activity makes hours fly by fastest for us?',
    options: [
      'Cooking a meal from scratch while talking',
      'Getting lost on a long evening walk',
      'Sharing playlists and stories late at night',
      'Playing light games and teasing each other',
    ],
  },
  {
    id: 'q-12',
    category: 'Support',
    prompt: 'Right before a big presentation or stressful moment, what helps you most from me?',
    options: [
      'A calm pep talk reminding me I am ready',
      'A short encouraging note to read right before',
      'Distracting me with warmth and humor beforehand',
      'Simply knowing you are cheering quietly on the other end',
    ],
  },
  {
    id: 'q-13',
    category: 'Sensory',
    prompt: 'What instantly brings the other person to mind during an ordinary day?',
    options: [
      'A particular song coming on unexpectedly',
      'Warm coffee or tea at our usual call time',
      'Passing a spot we talked about visiting together',
      'Evening light just before dusk settles',
    ],
  },
  {
    id: 'q-14',
    category: 'Closeness',
    prompt: 'When we are sitting side by side in silence, what does it feel like?',
    options: [
      'Complete ease without needing to fill the air',
      'Warm grounding after weeks of screens',
      'Quiet gratitude for finally being in the same room',
      'Playful closeness where small glances say everything',
    ],
  },
  {
    id: 'q-15',
    category: 'Future',
    prompt: 'What ordinary weekday moment are you most excited to share in person?',
    options: [
      'Grocery shopping together after work',
      'Making evening tea and debriefing the day in the kitchen',
      'Saying goodnight without hanging up a call',
      'Waking up to the same alarm and morning light',
    ],
  },
  {
    id: 'q-16',
    category: 'Playfulness',
    prompt: 'What kind of gentle surprise never fails to make you smile?',
    options: [
      'A candid screenshot from a video call with a sweet note',
      'A postcard or letter tucked into luggage',
      'An unexpected midday call just to hear my laugh',
      'A planned countdown date already on our calendar',
    ],
  },
];

export const THIS_OR_THAT_CARDS: ThisOrThatCard[] = [
  {
    id: 'tot-1',
    category: 'Mornings',
    optionA: 'Quiet Sunday coffee at home',
    optionB: 'Spontaneous weekend train trip',
  },
  {
    id: 'tot-2',
    category: 'Letters',
    optionA: 'Handwritten letter on your pillow',
    optionB: 'Five-minute late-night voice note',
  },
  {
    id: 'tot-3',
    category: 'Evenings',
    optionA: 'Candlelit dinner cooked at home',
    optionB: 'Midnight street food walk in a new city',
  },
  {
    id: 'tot-4',
    category: 'Seasons',
    optionA: 'Rainy autumn indoors with tea',
    optionB: 'Warm summer evening walk by the water',
  },
  {
    id: 'tot-5',
    category: 'Calls',
    optionA: 'Falling asleep together on voice call',
    optionB: 'Two-hour Sunday video picnic',
  },
  {
    id: 'tot-6',
    category: 'Keepsakes',
    optionA: 'Printed photo album on a shelf',
    optionB: 'Private digital yearbook archive',
  },
  {
    id: 'tot-7',
    category: 'Travel',
    optionA: 'Cozy cabin in quiet mountains',
    optionB: 'Boutique stay in a walkable old city',
  },
  {
    id: 'tot-8',
    category: 'Music',
    optionA: 'Sharing wired headphones on a train',
    optionB: 'Playing music aloud while cooking dinner',
  },
  {
    id: 'tot-9',
    category: 'Pace',
    optionA: 'Every hour thoughtfully planned out',
    optionB: 'Zero schedule and wandering freely',
  },
  {
    id: 'tot-10',
    category: 'Milestones',
    optionA: 'Small monthly ritual celebrations',
    optionB: 'One unforgettable yearly getaway',
  },
  {
    id: 'tot-11',
    category: 'Nights',
    optionA: 'Early sunrise walk together',
    optionB: 'Stargazing past midnight',
  },
  {
    id: 'tot-12',
    category: 'Cinema',
    optionA: 'Rewatching our comfort favorite film',
    optionB: 'Discovering a new indie cinema classic',
  },
  {
    id: 'tot-13',
    category: 'Home',
    optionA: 'Reading side by side on the sofa',
    optionB: 'Long lively debate over board games',
  },
  {
    id: 'tot-14',
    category: 'Surprises',
    optionA: 'Surprise 24-hour visit',
    optionB: 'Counting down together to a full week',
  },
];

export const TRUTH_OR_DARE_PROMPTS: TruthDarePrompt[] = [
  {
    id: 'td-t1',
    kind: 'truth',
    category: 'Honesty',
    prompt: 'What tiny moment this week made you immediately wish I were standing beside you?',
  },
  {
    id: 'td-t2',
    kind: 'truth',
    category: 'Tenderness',
    prompt: 'What is one thing I say or do that calms your nerves faster than I probably realize?',
  },
  {
    id: 'td-t3',
    kind: 'truth',
    category: 'Memories',
    prompt: 'If you could replay one quiet minute from the last time we saw each other, which minute is it?',
  },
  {
    id: 'td-t4',
    kind: 'truth',
    category: 'Reassurance',
    prompt: 'When distance feels heavy, what honest reassurance from me lands deepest for you?',
  },
  {
    id: 'td-t5',
    kind: 'truth',
    category: 'Future',
    prompt: 'What ordinary Tuesday evening together do you picture most vividly?',
  },
  {
    id: 'td-t6',
    kind: 'truth',
    category: 'Admiration',
    prompt: 'What quality in me makes you quietly proud when you talk about us?',
  },
  {
    id: 'td-t7',
    kind: 'truth',
    category: 'Playful',
    prompt: 'What silly habit of mine did you notice early on and secretly grow fond of?',
  },
  {
    id: 'td-t8',
    kind: 'truth',
    category: 'Trust',
    prompt: 'What is one hope or quiet worry about our next chapter you would like to share gently?',
  },
  {
    id: 'td-t9',
    kind: 'truth',
    category: 'Affection',
    prompt: 'Which compliment from me has stayed in your mind longest?',
  },
  {
    id: 'td-t10',
    kind: 'truth',
    category: 'Closeness',
    prompt: 'What non-physical everyday detail do you miss most about sharing the same space?',
  },
  {
    id: 'td-t11',
    kind: 'truth',
    category: 'Promise',
    prompt: 'What one promise would you write into a letter for us to open one year from tonight?',
  },
  {
    id: 'td-d1',
    kind: 'dare',
    category: 'Voice',
    prompt: 'Record a 20-second voice note in Chat sharing three reasons you appreciate your partner today.',
  },
  {
    id: 'td-d2',
    kind: 'dare',
    category: 'Handwritten',
    prompt: 'Open the Doodle canvas and write a short handwritten keepsake note to send right now.',
  },
  {
    id: 'td-d3',
    kind: 'dare',
    category: 'Letters',
    prompt: 'Seal a short Love Letter in Memories titled for the next evening your partner misses you.',
  },
  {
    id: 'td-d4',
    kind: 'dare',
    category: 'Snapshot',
    prompt: 'Share a warm photo of whatever is right in front of you at this moment with a one-line caption.',
  },
  {
    id: 'td-d5',
    kind: 'dare',
    category: 'Whisper',
    prompt: 'Send a Whisper message in Chat telling your partner something you want to do on your next reunion.',
  },
  {
    id: 'td-d6',
    kind: 'dare',
    category: 'Future Plan',
    prompt: 'Add one brand-new shared dream to your Bucket List and tell your partner why you picked it.',
  },
  {
    id: 'td-d7',
    kind: 'dare',
    category: 'Playlist',
    prompt: 'Send your partner the exact song title that matches how you feel about them tonight.',
  },
  {
    id: 'td-d8',
    kind: 'dare',
    category: 'Gratitude',
    prompt: 'Write a 3-sentence tribute describing your favorite memory from your favorite photo together.',
  },
  {
    id: 'td-d9',
    kind: 'dare',
    category: 'Presence',
    prompt: 'Send a Heartbeat pulse and follow it with a genuine check-in asking what they need most today.',
  },
  {
    id: 'td-d10',
    kind: 'dare',
    category: 'Toast',
    prompt: 'Make a warm cup of tea or water, take a calm breath, and send a cheers message across the miles.',
  },
];

export interface HeartsGridState {
  kind: 'hearts_grid';
  p1UserId: string;
  p2UserId: string;
  board: (null | 'p1' | 'p2')[];
  scores: { p1: number; p2: number; draws: number };
  winningLine: number[] | null;
  isDraw: boolean;
  lastMoveIndex: number | null;
}

export interface KnowMeQuizState {
  kind: 'know_me_quiz';
  p1UserId: string;
  p2UserId: string;
  questionIds: string[];
  answers: Record<string, Record<string, number>>;
  guesses: Record<string, Record<string, number>>;
  completedUsers: string[];
  alignmentPercent: number | null;
}

export interface ThisOrThatState {
  kind: 'this_or_that';
  p1UserId: string;
  p2UserId: string;
  cardIds: string[];
  answers: Record<string, Record<string, 'A' | 'B'>>;
  completedUsers: string[];
  alignmentPercent: number | null;
}

export interface TruthDareTurnEntry {
  id: string;
  playerId: string;
  kind: 'truth' | 'dare';
  promptId: string;
  promptText: string;
  responseText: string;
  createdAt: string;
}

export interface TruthDareState {
  kind: 'truth_dare';
  p1UserId: string;
  p2UserId: string;
  usedPromptIds: string[];
  activePromptId: string | null;
  activeKind: 'truth' | 'dare' | null;
  history: TruthDareTurnEntry[];
}

export type GameState =
  | HeartsGridState
  | KnowMeQuizState
  | ThisOrThatState
  | TruthDareState;

export interface GameSessionRecord<T extends GameState = GameState> {
  id: string;
  couple_key: string;
  created_by: string;
  partner_id: string;
  game_type: InteractiveGameType;
  status: GameSessionStatus;
  state: T;
  current_turn_user_id: string | null;
  winner_id: string | null;
  round_number: number;
  updated_at: string;
  created_at: string;
}

const WINNING_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function seededPick<T>(items: readonly T[], count: number, seed: number): T[] {
  const pool = [...items];
  let s = Math.abs(Math.floor(seed)) || 1;
  for (let i = pool.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export function buildCoupleKey(userA: string, userB: string): string {
  return [userA, userB].sort().join('_');
}

export function createInitialGameState(
  gameType: InteractiveGameType,
  p1UserId: string,
  p2UserId: string,
  seed: number = Date.now()
): GameState {
  switch (gameType) {
    case 'hearts_grid':
      return {
        kind: 'hearts_grid',
        p1UserId,
        p2UserId,
        board: Array(9).fill(null),
        scores: { p1: 0, p2: 0, draws: 0 },
        winningLine: null,
        isDraw: false,
        lastMoveIndex: null,
      };
    case 'know_me_quiz': {
      const picked = seededPick(QUIZ_QUESTIONS, 5, seed);
      return {
        kind: 'know_me_quiz',
        p1UserId,
        p2UserId,
        questionIds: picked.map((q) => q.id),
        answers: {},
        guesses: {},
        completedUsers: [],
        alignmentPercent: null,
      };
    }
    case 'this_or_that': {
      const picked = seededPick(THIS_OR_THAT_CARDS, 8, seed);
      return {
        kind: 'this_or_that',
        p1UserId,
        p2UserId,
        cardIds: picked.map((c) => c.id),
        answers: {},
        completedUsers: [],
        alignmentPercent: null,
      };
    }
    case 'truth_dare':
      return {
        kind: 'truth_dare',
        p1UserId,
        p2UserId,
        usedPromptIds: [],
        activePromptId: null,
        activeKind: null,
        history: [],
      };
  }
}

export function createInitialGameSession(params: {
  id?: string;
  createdBy: string;
  partnerId: string;
  gameType: InteractiveGameType;
  seed?: number;
  nowIso?: string;
}): GameSessionRecord {
  const nowIso = params.nowIso || new Date().toISOString();
  const state = createInitialGameState(
    params.gameType,
    params.createdBy,
    params.partnerId,
    params.seed
  );
  const needsTurn =
    params.gameType === 'hearts_grid' || params.gameType === 'truth_dare';
  return {
    id:
      params.id ||
      `game-${params.gameType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    couple_key: buildCoupleKey(params.createdBy, params.partnerId),
    created_by: params.createdBy,
    partner_id: params.partnerId,
    game_type: params.gameType,
    status: 'active',
    state,
    current_turn_user_id: needsTurn ? params.createdBy : null,
    winner_id: null,
    round_number: 1,
    updated_at: nowIso,
    created_at: nowIso,
  };
}

export function checkHeartsGridOutcome(board: (null | 'p1' | 'p2')[]): {
  winnerSlot: 'p1' | 'p2' | null;
  winningLine: number[] | null;
  isDraw: boolean;
} {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return {
        winnerSlot: board[a],
        winningLine: line,
        isDraw: false,
      };
    }
  }
  const isFull = board.every((cell) => cell !== null);
  return {
    winnerSlot: null,
    winningLine: null,
    isDraw: isFull,
  };
}

export function applyHeartsGridMove(
  session: GameSessionRecord<HeartsGridState>,
  userId: string,
  cellIndex: number,
  nowIso: string = new Date().toISOString()
): GameSessionRecord<HeartsGridState> {
  if (session.game_type !== 'hearts_grid' || session.state.kind !== 'hearts_grid') {
    throw new Error('Invalid game type for Hearts Grid move.');
  }
  if (session.status === 'completed') {
    throw new Error('This round is already finished. Start a new round to continue.');
  }
  if (session.current_turn_user_id !== userId) {
    throw new Error('It is your partner’s turn right now.');
  }
  if (cellIndex < 0 || cellIndex >= 9 || !Number.isInteger(cellIndex)) {
    throw new Error('Invalid board square.');
  }
  if (session.state.board[cellIndex] !== null) {
    throw new Error('That square has already been claimed.');
  }

  const slot: 'p1' | 'p2' =
    userId === session.state.p1UserId ? 'p1' : 'p2';
  const nextBoard = [...session.state.board];
  nextBoard[cellIndex] = slot;

  const outcome = checkHeartsGridOutcome(nextBoard);
  const nextScores = { ...session.state.scores };
  let nextStatus: GameSessionStatus = 'active';
  let nextWinnerId: string | null = null;
  let nextTurnUserId: string | null =
    slot === 'p1' ? session.state.p2UserId : session.state.p1UserId;

  if (outcome.winnerSlot === 'p1') {
    nextScores.p1 += 1;
    nextStatus = 'completed';
    nextWinnerId = session.state.p1UserId;
    nextTurnUserId = null;
  } else if (outcome.winnerSlot === 'p2') {
    nextScores.p2 += 1;
    nextStatus = 'completed';
    nextWinnerId = session.state.p2UserId;
    nextTurnUserId = null;
  } else if (outcome.isDraw) {
    nextScores.draws += 1;
    nextStatus = 'completed';
    nextTurnUserId = null;
  }

  return {
    ...session,
    status: nextStatus,
    winner_id: nextWinnerId,
    current_turn_user_id: nextTurnUserId,
    round_number: session.round_number + 1,
    updated_at: nowIso,
    state: {
      ...session.state,
      board: nextBoard,
      scores: nextScores,
      winningLine: outcome.winningLine,
      isDraw: outcome.isDraw,
      lastMoveIndex: cellIndex,
    },
  };
}

export function resetHeartsGridRound(
  session: GameSessionRecord<HeartsGridState>,
  startingUserId?: string,
  nowIso: string = new Date().toISOString()
): GameSessionRecord<HeartsGridState> {
  const starter =
    startingUserId ||
    (session.winner_id === session.state.p1UserId
      ? session.state.p2UserId
      : session.state.p1UserId);
  return {
    ...session,
    status: 'active',
    winner_id: null,
    current_turn_user_id: starter,
    round_number: session.round_number + 1,
    updated_at: nowIso,
    state: {
      ...session.state,
      board: Array(9).fill(null),
      winningLine: null,
      isDraw: false,
      lastMoveIndex: null,
    },
  };
}

export function computeQuizAlignment(state: KnowMeQuizState): {
  alignmentPercent: number;
  correctGuessesByUser: Record<string, number>;
  totalGuesses: number;
  perQuestion: {
    questionId: string;
    p1Answer?: number;
    p2Answer?: number;
    p1GuessCorrect: boolean;
    p2GuessCorrect: boolean;
  }[];
} {
  const p1 = state.p1UserId;
  const p2 = state.p2UserId;
  let p1Correct = 0;
  let p2Correct = 0;

  const perQuestion = state.questionIds.map((qId) => {
    const p1Ans = state.answers[p1]?.[qId];
    const p2Ans = state.answers[p2]?.[qId];
    const p1Guess = state.guesses[p1]?.[qId];
    const p2Guess = state.guesses[p2]?.[qId];
    const p1GuessCorrect =
      p1Guess !== undefined && p2Ans !== undefined && p1Guess === p2Ans;
    const p2GuessCorrect =
      p2Guess !== undefined && p1Ans !== undefined && p2Guess === p1Ans;
    if (p1GuessCorrect) p1Correct += 1;
    if (p2GuessCorrect) p2Correct += 1;
    return {
      questionId: qId,
      p1Answer: p1Ans,
      p2Answer: p2Ans,
      p1GuessCorrect,
      p2GuessCorrect,
    };
  });

  const totalPossible = state.questionIds.length * 2;
  const alignmentPercent =
    totalPossible > 0
      ? Math.round(((p1Correct + p2Correct) / totalPossible) * 100)
      : 0;

  return {
    alignmentPercent,
    correctGuessesByUser: {
      [p1]: p1Correct,
      [p2]: p2Correct,
    },
    totalGuesses: totalPossible,
    perQuestion,
  };
}

function getQuizCompletedUsers(state: KnowMeQuizState): string[] {
  const completed: string[] = [];
  for (const uid of [state.p1UserId, state.p2UserId]) {
    const ans = state.answers[uid] || {};
    const guess = state.guesses[uid] || {};
    const done = state.questionIds.every(
      (qId) => ans[qId] !== undefined && guess[qId] !== undefined
    );
    if (done) completed.push(uid);
  }
  return completed;
}

export function submitKnowMeQuizAnswers(
  state: KnowMeQuizState,
  userId: string,
  userAnswers: Record<string, number>,
  userGuesses: Record<string, number>
): KnowMeQuizState {
  const nextState: KnowMeQuizState = {
    ...state,
    answers: {
      ...state.answers,
      [userId]: {
        ...(state.answers[userId] || {}),
        ...userAnswers,
      },
    },
    guesses: {
      ...state.guesses,
      [userId]: {
        ...(state.guesses[userId] || {}),
        ...userGuesses,
      },
    },
    completedUsers: [...state.completedUsers],
    alignmentPercent: state.alignmentPercent,
  };

  nextState.completedUsers = getQuizCompletedUsers(nextState);
  if (
    nextState.completedUsers.includes(state.p1UserId) &&
    nextState.completedUsers.includes(state.p2UserId)
  ) {
    nextState.alignmentPercent = computeQuizAlignment(nextState).alignmentPercent;
  }

  return nextState;
}

export function computeThisOrThatAlignment(state: ThisOrThatState): {
  alignmentPercent: number;
  matchedCount: number;
  totalCards: number;
  surprises: ThisOrThatCard[];
} {
  const p1Ans = state.answers[state.p1UserId] || {};
  const p2Ans = state.answers[state.p2UserId] || {};
  let matchedCount = 0;
  const surprises: ThisOrThatCard[] = [];

  for (const cardId of state.cardIds) {
    const a = p1Ans[cardId];
    const b = p2Ans[cardId];
    if (a && b) {
      if (a === b) {
        matchedCount += 1;
      } else {
        const card = THIS_OR_THAT_CARDS.find((c) => c.id === cardId);
        if (card) surprises.push(card);
      }
    }
  }

  const totalCards = state.cardIds.length;
  const alignmentPercent =
    totalCards > 0 ? Math.round((matchedCount / totalCards) * 100) : 0;

  return {
    alignmentPercent,
    matchedCount,
    totalCards,
    surprises,
  };
}

function getThisOrThatCompletedUsers(state: ThisOrThatState): string[] {
  const completed: string[] = [];
  for (const uid of [state.p1UserId, state.p2UserId]) {
    const ans = state.answers[uid] || {};
    const done = state.cardIds.every(
      (cId) => ans[cId] === 'A' || ans[cId] === 'B'
    );
    if (done) completed.push(uid);
  }
  return completed;
}

export function submitThisOrThatAnswers(
  state: ThisOrThatState,
  userId: string,
  userChoices: Record<string, 'A' | 'B'>
): ThisOrThatState {
  const nextState: ThisOrThatState = {
    ...state,
    answers: {
      ...state.answers,
      [userId]: {
        ...(state.answers[userId] || {}),
        ...userChoices,
      },
    },
    completedUsers: [...state.completedUsers],
    alignmentPercent: state.alignmentPercent,
  };

  nextState.completedUsers = getThisOrThatCompletedUsers(nextState);
  if (
    nextState.completedUsers.includes(state.p1UserId) &&
    nextState.completedUsers.includes(state.p2UserId)
  ) {
    nextState.alignmentPercent =
      computeThisOrThatAlignment(nextState).alignmentPercent;
  }

  return nextState;
}

export function pickTruthOrDarePrompt(
  state: TruthDareState,
  kind: 'truth' | 'dare',
  seed: number = Date.now()
): TruthDarePrompt {
  const candidates = TRUTH_OR_DARE_PROMPTS.filter(
    (p) => p.kind === kind && !state.usedPromptIds.includes(p.id)
  );
  const pool =
    candidates.length > 0
      ? candidates
      : TRUTH_OR_DARE_PROMPTS.filter((p) => p.kind === kind);
  const safeSeed = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  const idx = safeSeed % pool.length;
  return pool[idx];
}

export function applyTruthDareTurn(
  session: GameSessionRecord<TruthDareState>,
  userId: string,
  kind: 'truth' | 'dare',
  promptId: string,
  promptText: string,
  responseText: string,
  nowIso: string = new Date().toISOString()
): GameSessionRecord<TruthDareState> {
  if (session.game_type !== 'truth_dare' || session.state.kind !== 'truth_dare') {
    throw new Error('Invalid game type for Truth or Tender Dare.');
  }
  if (session.current_turn_user_id !== userId) {
    throw new Error('It is your partner’s turn right now.');
  }
  const cleanResponse = responseText.trim();
  if (!cleanResponse) {
    throw new Error('Share a brief reply or mark the dare complete before passing the turn.');
  }

  const nextPlayer =
    userId === session.state.p1UserId
      ? session.state.p2UserId
      : session.state.p1UserId;

  const entry: TruthDareTurnEntry = {
    id: `td-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playerId: userId,
    kind,
    promptId,
    promptText,
    responseText: cleanResponse,
    createdAt: nowIso,
  };

  const usedPromptIds = session.state.usedPromptIds.includes(promptId)
    ? session.state.usedPromptIds
    : [...session.state.usedPromptIds, promptId];

  return {
    ...session,
    status: 'active',
    current_turn_user_id: nextPlayer,
    round_number: session.round_number + 1,
    updated_at: nowIso,
    state: {
      ...session.state,
      usedPromptIds,
      activePromptId: null,
      activeKind: null,
      history: [entry, ...session.state.history],
    },
  };
}

export function mergeConcurrentGameState(
  latestState: GameState,
  incomingState: GameState,
  actorUserId: string
): GameState {
  if (
    latestState.kind === 'know_me_quiz' &&
    incomingState.kind === 'know_me_quiz'
  ) {
    return submitKnowMeQuizAnswers(
      latestState,
      actorUserId,
      incomingState.answers[actorUserId] || {},
      incomingState.guesses[actorUserId] || {}
    );
  }
  if (
    latestState.kind === 'this_or_that' &&
    incomingState.kind === 'this_or_that'
  ) {
    return submitThisOrThatAnswers(
      latestState,
      actorUserId,
      incomingState.answers[actorUserId] || {}
    );
  }
  return incomingState;
}

export function simulatePartnerGameAction(
  session: GameSessionRecord,
  partnerId: string,
  seed: number = Date.now()
): GameSessionRecord {
  const nowIso = new Date().toISOString();

  if (session.game_type === 'hearts_grid' && session.state.kind === 'hearts_grid') {
    const s = session as GameSessionRecord<HeartsGridState>;
    if (s.status === 'completed' || s.current_turn_user_id !== partnerId) {
      return session;
    }
    const emptyCells = s.state.board
      .map((val, idx) => (val === null ? idx : -1))
      .filter((idx) => idx >= 0);
    if (emptyCells.length === 0) return session;
    const preferred = [4, 0, 2, 6, 8, 1, 3, 5, 7].find((idx) =>
      emptyCells.includes(idx)
    );
    const chosen = preferred !== undefined ? preferred : emptyCells[0];
    return applyHeartsGridMove(s, partnerId, chosen, nowIso);
  }

  if (session.game_type === 'know_me_quiz' && session.state.kind === 'know_me_quiz') {
    const s = session as GameSessionRecord<KnowMeQuizState>;
    const answers: Record<string, number> = {};
    const guesses: Record<string, number> = {};
    s.state.questionIds.forEach((qId, idx) => {
      answers[qId] = (seed + idx) % 4;
      guesses[qId] = (seed + idx + 1) % 4;
    });
    const nextState = submitKnowMeQuizAnswers(s.state, partnerId, answers, guesses);
    const bothDone =
      nextState.completedUsers.includes(nextState.p1UserId) &&
      nextState.completedUsers.includes(nextState.p2UserId);
    return {
      ...s,
      state: nextState,
      status: bothDone ? 'completed' : 'active',
      round_number: s.round_number + 1,
      updated_at: nowIso,
    };
  }

  if (session.game_type === 'this_or_that' && session.state.kind === 'this_or_that') {
    const s = session as GameSessionRecord<ThisOrThatState>;
    const choices: Record<string, 'A' | 'B'> = {};
    s.state.cardIds.forEach((cId, idx) => {
      choices[cId] = (seed + idx) % 2 === 0 ? 'A' : 'B';
    });
    const nextState = submitThisOrThatAnswers(s.state, partnerId, choices);
    const bothDone =
      nextState.completedUsers.includes(nextState.p1UserId) &&
      nextState.completedUsers.includes(nextState.p2UserId);
    return {
      ...s,
      state: nextState,
      status: bothDone ? 'completed' : 'active',
      round_number: s.round_number + 1,
      updated_at: nowIso,
    };
  }

  if (session.game_type === 'truth_dare' && session.state.kind === 'truth_dare') {
    const s = session as GameSessionRecord<TruthDareState>;
    if (s.current_turn_user_id !== partnerId) {
      return session;
    }
    const kind: 'truth' | 'dare' = seed % 2 === 0 ? 'truth' : 'dare';
    const prompt = pickTruthOrDarePrompt(s.state, kind, seed);
    const reply =
      kind === 'truth'
        ? 'Honestly, hearing your voice before sleeping makes the distance feel half its size.'
        : 'Done — sent a quiet note and saved it for tonight.';
    return applyTruthDareTurn(
      s,
      partnerId,
      kind,
      prompt.id,
      prompt.prompt,
      reply,
      nowIso
    );
  }

  return session;
}
