import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUIZ_QUESTIONS,
  THIS_OR_THAT_CARDS,
  TRUTH_OR_DARE_PROMPTS,
  applyHeartsGridMove,
  applyTruthDareTurn,
  buildCoupleKey,
  checkHeartsGridOutcome,
  computeQuizAlignment,
  computeThisOrThatAlignment,
  createInitialGameSession,
  mergeConcurrentGameState,
  pickTruthOrDarePrompt,
  resetHeartsGridRound,
  simulatePartnerGameAction,
  submitKnowMeQuizAnswers,
  submitThisOrThatAnswers,
  type GameSessionRecord,
  type HeartsGridState,
  type KnowMeQuizState,
  type ThisOrThatState,
  type TruthDareState,
} from '../../lib/games/engine';

const P1 = 'user-alpha';
const P2 = 'user-beta';

describe('lib/games/engine — couple games engine', () => {
  it('exposes rich curated content counts across quiz, this_or_that, and truth_dare', () => {
    assert.ok(QUIZ_QUESTIONS.length >= 16, `Expected >= 16 quiz questions, got ${QUIZ_QUESTIONS.length}`);
    assert.ok(THIS_OR_THAT_CARDS.length >= 14, `Expected >= 14 this-or-that cards, got ${THIS_OR_THAT_CARDS.length}`);
    assert.ok(TRUTH_OR_DARE_PROMPTS.length >= 20, `Expected >= 20 truth/dare prompts, got ${TRUTH_OR_DARE_PROMPTS.length}`);
    assert.equal(buildCoupleKey(P2, P1), buildCoupleKey(P1, P2));
  });

  describe('hearts_grid', () => {
    it('alternates turns, detects winning lines, updates scores, and resets cleanly', () => {
      let session = createInitialGameSession({
        id: 'hg-1',
        createdBy: P1,
        partnerId: P2,
        gameType: 'hearts_grid',
      }) as GameSessionRecord<HeartsGridState>;

      assert.equal(session.current_turn_user_id, P1);
      session = applyHeartsGridMove(session, P1, 0);
      assert.equal(session.current_turn_user_id, P2);
      session = applyHeartsGridMove(session, P2, 3);
      session = applyHeartsGridMove(session, P1, 1);
      session = applyHeartsGridMove(session, P2, 4);
      session = applyHeartsGridMove(session, P1, 2);

      assert.equal(session.status, 'completed');
      assert.equal(session.winner_id, P1);
      assert.equal(session.current_turn_user_id, null);
      assert.deepEqual(session.state.winningLine, [0, 1, 2]);
      assert.equal(session.state.scores.p1, 1);
      assert.equal(session.state.scores.p2, 0);

      const nextRound = resetHeartsGridRound(session);
      assert.equal(nextRound.status, 'active');
      assert.equal(nextRound.winner_id, null);
      assert.equal(nextRound.current_turn_user_id, P2);
      assert.ok(nextRound.state.board.every((cell) => cell === null));
      assert.equal(nextRound.state.scores.p1, 1);
    });

    it('detects draw outcomes when the board fills without a winning line', () => {
      const outcome = checkHeartsGridOutcome([
        'p1', 'p2', 'p1',
        'p1', 'p2', 'p2',
        'p2', 'p1', 'p1',
      ]);
      assert.equal(outcome.winnerSlot, null);
      assert.equal(outcome.winningLine, null);
      assert.equal(outcome.isDraw, true);

      let session = createInitialGameSession({
        id: 'hg-draw',
        createdBy: P1,
        partnerId: P2,
        gameType: 'hearts_grid',
      }) as GameSessionRecord<HeartsGridState>;

      const sequence: [string, number][] = [
        [P1, 0], [P2, 1], [P1, 2],
        [P2, 4], [P1, 3], [P2, 5],
        [P1, 7], [P2, 6], [P1, 8],
      ];
      for (const [uid, cell] of sequence) {
        session = applyHeartsGridMove(session, uid, cell);
      }

      assert.equal(session.status, 'completed');
      assert.equal(session.winner_id, null);
      assert.equal(session.state.isDraw, true);
      assert.equal(session.state.scores.draws, 1);
    });

    it('rejects out-of-turn, occupied, out-of-bounds, and post-completion moves', () => {
      let session = createInitialGameSession({
        id: 'hg-err',
        createdBy: P1,
        partnerId: P2,
        gameType: 'hearts_grid',
      }) as GameSessionRecord<HeartsGridState>;

      assert.throws(() => applyHeartsGridMove(session, P2, 0), /partner’s turn/i);
      assert.throws(() => applyHeartsGridMove(session, P1, -1), /Invalid board square/i);
      assert.throws(() => applyHeartsGridMove(session, P1, 9), /Invalid board square/i);

      session = applyHeartsGridMove(session, P1, 4);
      assert.throws(() => applyHeartsGridMove(session, P2, 4), /already been claimed/i);

      session = applyHeartsGridMove(session, P2, 1);
      session = applyHeartsGridMove(session, P1, 0);
      session = applyHeartsGridMove(session, P2, 2);
      session = applyHeartsGridMove(session, P1, 8);
      assert.equal(session.status, 'completed');
      assert.throws(() => applyHeartsGridMove(session, P2, 3), /already finished/i);
    });
  });

  describe('know_me_quiz', () => {
    it('supports dual-partner non-clobbering answers, guesses, alignment score, and completion', () => {
      const session = createInitialGameSession({
        id: 'quiz-1',
        createdBy: P1,
        partnerId: P2,
        gameType: 'know_me_quiz',
        seed: 42,
      }) as GameSessionRecord<KnowMeQuizState>;

      assert.equal(session.state.questionIds.length, 5);

      const p1Answers: Record<string, number> = {};
      const p1Guesses: Record<string, number> = {};
      const p2Answers: Record<string, number> = {};
      const p2Guesses: Record<string, number> = {};

      session.state.questionIds.forEach((qId, idx) => {
        p1Answers[qId] = idx % 4;
        p2Answers[qId] = (idx + 1) % 4;
        // P1 guesses all 5 of P2's answers correctly; P2 guesses 3 of P1's correctly -> 8/10 = 80%
        p1Guesses[qId] = p2Answers[qId];
        p2Guesses[qId] = idx < 3 ? p1Answers[qId] : (p1Answers[qId] + 2) % 4;
      });

      const afterP1 = submitKnowMeQuizAnswers(session.state, P1, p1Answers, p1Guesses);
      assert.deepEqual(afterP1.completedUsers, [P1]);
      assert.equal(afterP1.alignmentPercent, null);

      const afterP2 = submitKnowMeQuizAnswers(afterP1, P2, p2Answers, p2Guesses);
      assert.deepEqual(afterP2.completedUsers.sort(), [P1, P2].sort());
      assert.equal(afterP2.alignmentPercent, 80);

      const details = computeQuizAlignment(afterP2);
      assert.equal(details.correctGuessesByUser[P1], 5);
      assert.equal(details.correctGuessesByUser[P2], 3);
      assert.equal(details.totalGuesses, 10);
    });
  });

  describe('this_or_that', () => {
    it('calculates alignment percentage and identifies surprise differences', () => {
      const session = createInitialGameSession({
        id: 'tot-1',
        createdBy: P1,
        partnerId: P2,
        gameType: 'this_or_that',
        seed: 77,
      }) as GameSessionRecord<ThisOrThatState>;

      assert.equal(session.state.cardIds.length, 8);

      const p1Choices: Record<string, 'A' | 'B'> = {};
      const p2Choices: Record<string, 'A' | 'B'> = {};
      session.state.cardIds.forEach((cId, idx) => {
        p1Choices[cId] = 'A';
        p2Choices[cId] = idx < 6 ? 'A' : 'B';
      });

      const s1 = submitThisOrThatAnswers(session.state, P1, p1Choices);
      const s2 = submitThisOrThatAnswers(s1, P2, p2Choices);

      assert.equal(s2.alignmentPercent, 75);
      const summary = computeThisOrThatAlignment(s2);
      assert.equal(summary.matchedCount, 6);
      assert.equal(summary.totalCards, 8);
      assert.equal(summary.surprises.length, 2);
    });
  });

  describe('truth_dare', () => {
    it('picks unused prompts, progresses turns, and rejects empty replies', () => {
      let session = createInitialGameSession({
        id: 'td-1',
        createdBy: P1,
        partnerId: P2,
        gameType: 'truth_dare',
      }) as GameSessionRecord<TruthDareState>;

      const p1Prompt = pickTruthOrDarePrompt(session.state, 'truth', 3);
      assert.equal(p1Prompt.kind, 'truth');

      assert.throws(
        () => applyTruthDareTurn(session, P1, 'truth', p1Prompt.id, p1Prompt.prompt, '   '),
        /Share a brief reply/i
      );

      session = applyTruthDareTurn(
        session,
        P1,
        'truth',
        p1Prompt.id,
        p1Prompt.prompt,
        'When I saw the evening sky and wanted to send a photo right away.'
      );
      assert.equal(session.current_turn_user_id, P2);
      assert.equal(session.round_number, 2);
      assert.ok(session.state.usedPromptIds.includes(p1Prompt.id));
      assert.equal(session.state.history.length, 1);

      const p2Prompt = pickTruthOrDarePrompt(session.state, 'dare', 5);
      assert.equal(p2Prompt.kind, 'dare');
      assert.notEqual(p2Prompt.id, p1Prompt.id);

      session = applyTruthDareTurn(
        session,
        P2,
        'dare',
        p2Prompt.id,
        p2Prompt.prompt,
        'Sent a 20-second voice note in chat.'
      );
      assert.equal(session.current_turn_user_id, P1);
      assert.equal(session.state.history.length, 2);
    });
  });

  describe('mergeConcurrentGameState & simulatePartnerGameAction', () => {
    it('merges simultaneous partner quiz and this_or_that submissions without clobbering', () => {
      const quizSession = createInitialGameSession({
        id: 'merge-quiz',
        createdBy: P1,
        partnerId: P2,
        gameType: 'know_me_quiz',
        seed: 10,
      }) as GameSessionRecord<KnowMeQuizState>;

      const p1Ans: Record<string, number> = {};
      const p1Guess: Record<string, number> = {};
      const p2Ans: Record<string, number> = {};
      const p2Guess: Record<string, number> = {};
      quizSession.state.questionIds.forEach((id) => {
        p1Ans[id] = 1;
        p1Guess[id] = 2;
        p2Ans[id] = 2;
        p2Guess[id] = 1;
      });

      const latestFromDb = submitKnowMeQuizAnswers(quizSession.state, P1, p1Ans, p1Guess);
      const staleIncoming = submitKnowMeQuizAnswers(quizSession.state, P2, p2Ans, p2Guess);

      const merged = mergeConcurrentGameState(latestFromDb, staleIncoming, P2) as KnowMeQuizState;
      assert.deepEqual(merged.answers[P1], p1Ans);
      assert.deepEqual(merged.answers[P2], p2Ans);
      assert.equal(merged.alignmentPercent, 100);

      const totSession = createInitialGameSession({
        id: 'merge-tot',
        createdBy: P1,
        partnerId: P2,
        gameType: 'this_or_that',
        seed: 12,
      }) as GameSessionRecord<ThisOrThatState>;
      const p1Tot: Record<string, 'A' | 'B'> = {};
      const p2Tot: Record<string, 'A' | 'B'> = {};
      totSession.state.cardIds.forEach((id) => {
        p1Tot[id] = 'A';
        p2Tot[id] = 'A';
      });
      const totLatest = submitThisOrThatAnswers(totSession.state, P1, p1Tot);
      const totIncoming = submitThisOrThatAnswers(totSession.state, P2, p2Tot);
      const totMerged = mergeConcurrentGameState(totLatest, totIncoming, P2) as ThisOrThatState;
      assert.deepEqual(totMerged.answers[P1], p1Tot);
      assert.deepEqual(totMerged.answers[P2], p2Tot);
      assert.equal(totMerged.alignmentPercent, 100);
    });

    it('simulates partner actions cleanly across all 4 interactive games', () => {
      // 1. hearts_grid
      let hg = createInitialGameSession({
        createdBy: P1,
        partnerId: P2,
        gameType: 'hearts_grid',
      }) as GameSessionRecord<HeartsGridState>;
      hg = applyHeartsGridMove(hg, P1, 0);
      const hgSim = simulatePartnerGameAction(hg, P2, 1) as GameSessionRecord<HeartsGridState>;
      assert.equal(hgSim.current_turn_user_id, P1);
      assert.ok(hgSim.state.board.some((c) => c === 'p2'));

      // 2. know_me_quiz
      const quiz = createInitialGameSession({
        createdBy: P1,
        partnerId: P2,
        gameType: 'know_me_quiz',
        seed: 5,
      }) as GameSessionRecord<KnowMeQuizState>;
      const qAnswers: Record<string, number> = {};
      const qGuesses: Record<string, number> = {};
      quiz.state.questionIds.forEach((id) => {
        qAnswers[id] = 0;
        qGuesses[id] = 0;
      });
      const quizAfterP1: GameSessionRecord<KnowMeQuizState> = {
        ...quiz,
        state: submitKnowMeQuizAnswers(quiz.state, P1, qAnswers, qGuesses),
      };
      const quizSim = simulatePartnerGameAction(quizAfterP1, P2, 2) as GameSessionRecord<KnowMeQuizState>;
      assert.equal(quizSim.status, 'completed');
      assert.notEqual(quizSim.state.alignmentPercent, null);

      // 3. this_or_that
      const tot = createInitialGameSession({
        createdBy: P1,
        partnerId: P2,
        gameType: 'this_or_that',
        seed: 9,
      }) as GameSessionRecord<ThisOrThatState>;
      const totChoices: Record<string, 'A' | 'B'> = {};
      tot.state.cardIds.forEach((id) => {
        totChoices[id] = 'A';
      });
      const totAfterP1: GameSessionRecord<ThisOrThatState> = {
        ...tot,
        state: submitThisOrThatAnswers(tot.state, P1, totChoices),
      };
      const totSim = simulatePartnerGameAction(totAfterP1, P2, 3) as GameSessionRecord<ThisOrThatState>;
      assert.equal(totSim.status, 'completed');
      assert.notEqual(totSim.state.alignmentPercent, null);

      // 4. truth_dare
      let td = createInitialGameSession({
        createdBy: P1,
        partnerId: P2,
        gameType: 'truth_dare',
      }) as GameSessionRecord<TruthDareState>;
      const p = pickTruthOrDarePrompt(td.state, 'truth', 1);
      td = applyTruthDareTurn(td, P1, 'truth', p.id, p.prompt, 'Thinking of you today.');
      const tdSim = simulatePartnerGameAction(td, P2, 4) as GameSessionRecord<TruthDareState>;
      assert.equal(tdSim.current_turn_user_id, P1);
      assert.equal(tdSim.state.history.length, 2);
    });
  });
});
