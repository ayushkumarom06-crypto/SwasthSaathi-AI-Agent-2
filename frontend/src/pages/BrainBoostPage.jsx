import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import {
  Brain,
  Trophy,
  Flame,
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  Lock,
  Wand2,
  ArrowRight,
} from 'lucide-react';
import {
  fetchQuizOverview,
  fetchQuizQuestions,
  submitQuizAnswer,
  generateAiQuizQuestion,
  fetchLeaderboard,
  updateLeaderboardOptIn,
} from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import { playChime } from '../lib/sounds.js';
import { CompanionRig } from '../components/companion/CompanionRig.jsx';
import { AgentTracePanel } from '../components/health/AgentTracePanel.jsx';
import { SkeletonCard } from '../components/ui/Primitives.jsx';

export function BrainBoostPage() {
  const {
    profile,
    language,
    reduceMotion,
    soundEffects,
    addToast,
    setUserXp,
    setStreakCount,
    setCompanionState,
  } = useApp();

  const [subTab, setSubTab] = useState('quiz'); // quiz | leaderboard
  const [overview, setOverview] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [questions, setQuestions] = useState([]);
  const [isDailyMode, setIsDailyMode] = useState(false);
  const [dailyCompleted, setDailyCompleted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerResult, setAnswerResult] = useState(null);
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [sessionScore, setSessionScore] = useState({ correct: 0, xp: 0 });
  const [quizFinished, setQuizFinished] = useState(false);
  const [aiTrace, setAiTrace] = useState([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);

  // Leaderboard state
  const [boardScope, setBoardScope] = useState('all_time');
  const [boardData, setBoardData] = useState({ entries: [], myRank: null, nextRankXp: null, optedIn: false });
  const [nicknameInput, setNicknameInput] = useState('');
  const [optInChecked, setOptInChecked] = useState(false);
  const [savingOptIn, setSavingOptIn] = useState(false);

  const loadOverview = async () => {
    try {
      const ov = await fetchQuizOverview();
      setOverview(ov);
      setUserXp(ov.stats?.xp || 0);
      setStreakCount(ov.stats?.streakCount || 0);
      setNicknameInput(ov.nickname || '');
      setOptInChecked(Boolean(ov.leaderboardOptIn));
    } catch {
      // Soft fail
    }
  };

  const loadBoard = async (scope = boardScope) => {
    try {
      const b = await fetchLeaderboard(scope);
      setBoardData(b);
    } catch {
      // Soft fail
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (subTab === 'leaderboard') {
      loadBoard(boardScope);
    }
  }, [subTab, boardScope]);

  const startQuiz = async ({ daily = false, category = selectedCategory } = {}) => {
    setLoadingQuiz(true);
    setQuizFinished(false);
    setAnswerResult(null);
    setSelectedChoice(null);
    setCurrentIndex(0);
    setSessionScore({ correct: 0, xp: 0 });
    setAiTrace([]);

    try {
      const data = await fetchQuizQuestions({
        daily: daily ? 'true' : 'false',
        category,
        count: 5,
      });
      setIsDailyMode(daily);
      setDailyCompleted(Boolean(data.alreadyCompletedToday));
      setQuestions(data.questions || []);
    } catch (err) {
      addToast(err.message || 'Could not load quiz questions', 'error');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const handleGenerateAiQuestion = async () => {
    setLoadingQuiz(true);
    setCompanionState('thinking');
    try {
      const cat = selectedCategory === 'All' ? 'Human Body' : selectedCategory;
      const res = await generateAiQuizQuestion({ category: cat, difficulty: 'easy', language });
      setAiTrace(res.trace || []);
      if (res.generated) {
        setIsDailyMode(false);
        setQuizFinished(false);
        setAnswerResult(null);
        setSelectedChoice(null);
        setCurrentIndex(0);
        setQuestions([res.generated]);
        addToast('Fresh question verified by Reviewer Agent!', 'success');
      } else {
        addToast(res.reason || 'Using curated questions today.', 'info');
      }
    } catch (err) {
      addToast(err.message || 'Failed to generate AI question', 'error');
    } finally {
      setLoadingQuiz(false);
      setCompanionState('idle');
    }
  };

  const handleChooseOption = async (optIdx) => {
    if (answerResult || !questions[currentIndex]) return;
    setSelectedChoice(optIdx);

    try {
      const res = await submitQuizAnswer({
        questionId: questions[currentIndex].id,
        selectedIndex: optIdx,
        isDailyChallenge: isDailyMode,
      });
      setAnswerResult(res);
      setSessionScore((prev) => ({
        correct: prev.correct + (res.isCorrect ? 1 : 0),
        xp: prev.xp + (res.xpEarned || 0),
      }));

      if (res.stats) {
        setUserXp(res.stats.xp);
        setStreakCount(res.stats.streakCount);
        setOverview((prev) => (prev ? { ...prev, stats: res.stats } : prev));
      }

      if (res.isCorrect) {
        playChime(soundEffects, 'success');
        setCompanionState('celebrating');
      } else {
        setCompanionState('idle');
      }

      if (res.newlyEarnedBadges?.length > 0) {
        for (const b of res.newlyEarnedBadges) {
          addToast(`Badge unlocked: ${b.name}!`, 'success');
        }
        await loadOverview();
      }
    } catch (err) {
      addToast(err.message || 'Could not submit answer', 'error');
    }
  };

  const handleNext = () => {
    setCompanionState('idle');
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setAnswerResult(null);
      setSelectedChoice(null);
    } else {
      setQuizFinished(true);
      // Confetti strictly on Brain Boost achievement/completion (never on medical results)
      if (!reduceMotion && sessionScore.correct > 0) {
        confetti({ particleCount: 70, spread: 65, origin: { y: 0.7 } });
      }
    }
  };

  const handleSaveOptIn = async (e) => {
    e.preventDefault();
    setSavingOptIn(true);
    try {
      const res = await updateLeaderboardOptIn({
        optIn: optInChecked,
        nickname: nicknameInput,
        companionId: profile.companion_settings?.companionId || 'saathi-owl',
      });
      addToast(
        res.optedIn
          ? `Joined leaderboard as "${res.nickname}"!`
          : 'Leaderboard set to Private.',
        'success'
      );
      await loadBoard(boardScope);
    } catch (err) {
      addToast(err.message || 'Could not update leaderboard settings', 'error');
    } finally {
      setSavingOptIn(false);
    }
  };

  const stats = overview?.stats || { xp: 0, weeklyXp: 0, level: 1, streakCount: 0, league: 'Bronze' };
  const currentQ = questions[currentIndex];
  const progressToNextRank =
    boardData.nextRankXp && boardData.nextRankXp > 0
      ? Math.min(100, Math.round(((boardScope === 'weekly' ? stats.weeklyXp : stats.xp) / boardData.nextRankXp) * 100))
      : 100;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">Brain Boost</h1>
          <p className="text-xs font-bold text-[var(--color-text-muted)]">
            Optional general science & health-literacy trivia — just for fun, never medical advice.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('quiz')}
            className={`px-4 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 border ${
              subTab === 'quiz' ? 'btn-primary-gradient border-transparent' : 'border-[var(--color-border)]'
            }`}
          >
            <Brain className="w-4 h-4" /> Quiz Challenge
          </button>
          <button
            type="button"
            onClick={() => setSubTab('leaderboard')}
            className={`px-4 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 border ${
              subTab === 'leaderboard' ? 'btn-primary-gradient border-transparent' : 'border-[var(--color-border)]'
            }`}
          >
            <Trophy className="w-4 h-4" /> Leaderboard
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="glass-card p-4">
          <div className="text-xs font-bold text-[var(--color-text-muted)]">Total XP</div>
          <motion.div key={stats.xp} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className="text-2xl font-extrabold text-primary">
            {stats.xp} XP
          </motion.div>
        </div>
        <div className="glass-card p-4">
          <div className="text-xs font-bold text-[var(--color-text-muted)]">Level & League</div>
          <div className="text-xl font-extrabold text-secondary">
            Lv.{stats.level} · {stats.league}
          </div>
        </div>
        <div className="glass-card p-4">
          <div className="text-xs font-bold text-[var(--color-text-muted)]">Daily Streak</div>
          <div className="text-2xl font-extrabold text-accentCoral flex items-center gap-1.5">
            <Flame className="w-5 h-5" /> {stats.streakCount}d
          </div>
        </div>
        <div className="glass-card p-4">
          <div className="text-xs font-bold text-[var(--color-text-muted)]">Badges Earned</div>
          <div className="text-2xl font-extrabold text-amber-500 flex items-center gap-1.5">
            <Award className="w-5 h-5" /> {overview?.badges?.length || 0}
          </div>
        </div>
      </div>

      {subTab === 'quiz' ? (
        <div className="space-y-5">
          {/* Launchers */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-lg flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-accentYellow" /> Daily Challenge (5 Questions)
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Play once per day for +10 bonus XP per correct answer and keep your streak growing!
                </p>
              </div>
              <button
                type="button"
                onClick={() => startQuiz({ daily: true })}
                className="px-5 py-2.5 btn-primary-gradient font-bold text-sm"
              >
                {dailyCompleted ? 'Review Today’s Challenge' : 'Start Daily Challenge'}
              </button>
            </div>

            <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--color-text-muted)] mr-1">Practice Category:</span>
              {['All', ...(overview?.categories || ['Human Body', 'Nutrition', 'Hygiene and Prevention', 'Space', 'Chemistry', 'Physics', 'Nature'])].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    selectedCategory === cat
                      ? 'bg-secondary text-white border-secondary'
                      : 'border-[var(--color-border)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                type="button"
                onClick={() => startQuiz({ daily: false, category: selectedCategory })}
                className="ml-auto px-4 py-1.5 rounded-2xl border border-primary/40 text-primary text-xs font-extrabold hover:bg-primary/10"
              >
                Practice 5 Questions
              </button>
              <button
                type="button"
                onClick={handleGenerateAiQuestion}
                className="px-4 py-1.5 rounded-2xl border border-teal-500/40 text-secondary text-xs font-extrabold flex items-center gap-1 hover:bg-teal-500/10"
              >
                <Wand2 className="w-3.5 h-3.5" /> AI Question
              </button>
            </div>
          </div>

          {loadingQuiz && <SkeletonCard lines={4} />}

          {/* Active Question Card */}
          {!loadingQuiz && currentQ && !quizFinished && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between text-xs font-bold text-[var(--color-text-muted)]">
                <span>
                  {currentQ.category} · {currentQ.difficulty?.toUpperCase()}
                </span>
                <span>
                  Question {currentIndex + 1} of {questions.length}
                </span>
              </div>

              <h3 className="text-lg md:text-xl font-extrabold">{currentQ.question}</h3>

              <div className="grid gap-2.5">
                {currentQ.options.map((opt, idx) => {
                  const isPicked = selectedChoice === idx;
                  const isCorrectOpt = answerResult && answerResult.correctIndex === idx;
                  const isWrongPicked = answerResult && isPicked && !answerResult.isCorrect;

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(answerResult)}
                      onClick={() => handleChooseOption(idx)}
                      className={`p-3.5 rounded-2xl border text-left font-bold text-sm flex items-center justify-between transition ${
                        isCorrectOpt
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                          : isWrongPicked
                          ? 'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                          : 'border-[var(--color-border)] bg-white/70 dark:bg-black/20 hover:border-primary'
                      }`}
                    >
                      <span>{opt}</span>
                      {isCorrectOpt && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                      {isWrongPicked && <XCircle className="w-5 h-5 text-rose-500" />}
                    </button>
                  );
                })}
              </div>

              {answerResult && (
                <div className="rounded-2xl p-4 bg-purple-500/10 border border-primary/30 space-y-2">
                  <div className="font-extrabold text-sm">
                    {answerResult.isCorrect
                      ? `Great job! +${answerResult.xpEarned} XP`
                      : 'Good try — here is the explanation:'}
                  </div>
                  <p className="text-sm">{answerResult.explanation}</p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="px-5 py-2 btn-primary-gradient text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {currentIndex + 1 < questions.length ? 'Next Question' : 'Finish Quiz'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quiz Complete Card */}
          {quizFinished && (
            <div className="glass-card p-6 text-center space-y-3">
              <div className="text-3xl">🎉</div>
              <h3 className="text-2xl font-extrabold">Round Complete!</h3>
              <p className="text-sm font-bold">
                You got {sessionScore.correct} of {questions.length} right and earned{' '}
                <span className="text-primary">{sessionScore.xp} XP</span>!
              </p>
              <button
                type="button"
                onClick={() => startQuiz({ daily: false, category: selectedCategory })}
                className="px-5 py-2.5 btn-primary-gradient text-xs font-bold"
              >
                Play Another Round
              </button>
            </div>
          )}

          {aiTrace.length > 0 && <AgentTracePanel trace={aiTrace} />}

          {/* Badges Showcase */}
          {overview?.badges?.length > 0 && (
            <div className="glass-card p-5 space-y-3">
              <h3 className="font-extrabold text-base">Your Badges</h3>
              <div className="flex flex-wrap gap-2">
                {overview.badges.map((b) => (
                  <div
                    key={b.code}
                    className="px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/50 text-xs font-extrabold flex items-center gap-2"
                  >
                    <Award className="w-4 h-4 text-amber-500" />
                    <span>{b.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Opt-In Privacy-Safe Leaderboard */
        <div className="space-y-5">
          <form onSubmit={handleSaveOptIn} className="glass-card p-5 space-y-3">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Lock className="w-4 h-4 text-secondary" /> Privacy-First Leaderboard (Opt-In Only)
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">
              Default is private. When opted in, only your chosen nickname, companion avatar, XP, and league are shown — never your real name or any health data.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={optInChecked}
                  onChange={(e) => setOptInChecked(e.target.checked)}
                  className="w-4 h-4 accent-[#7C5CFC]"
                />
                Join Public Leaderboard
              </label>

              <input
                type="text"
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                placeholder="Clean nickname (3-20 chars)"
                disabled={!optInChecked}
                className="px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-xs font-bold disabled:opacity-50"
              />

              <button
                type="submit"
                disabled={savingOptIn}
                className="px-4 py-2 btn-primary-gradient text-xs font-bold"
              >
                {savingOptIn ? 'Saving...' : 'Save Preference'}
              </button>
            </div>
          </form>

          {/* My Rank Progress */}
          {boardData.optedIn && (
            <div className="glass-card p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>Your Rank: {boardData.myRank ? `#${boardData.myRank}` : 'Unranked'}</span>
                <span>
                  {boardData.nextRankXp
                    ? `Next rank target: ${boardData.nextRankXp} XP`
                    : 'Top of this board!'}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-purple-200/50 dark:bg-purple-900/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-secondary transition-all"
                  style={{ width: `${progressToNextRank}%` }}
                />
              </div>
            </div>
          )}

          {/* Weekly / All-Time Tabs */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-lg">Community Learners</h2>
              <div className="flex gap-1.5">
                {['weekly', 'all_time'].map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setBoardScope(sc)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      boardScope === sc
                        ? 'bg-primary text-white'
                        : 'border border-[var(--color-border)]'
                    }`}
                  >
                    {sc === 'weekly' ? 'Weekly' : 'All-Time'}
                  </button>
                ))}
              </div>
            </div>

            {boardData.entries.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                No learners have opted into the leaderboard yet.
              </p>
            ) : (
              <div className="space-y-2">
                {boardData.entries.map((entry, idx) => (
                  <div
                    key={`${entry.nickname}-${idx}`}
                    className="p-3 rounded-2xl border border-[var(--color-border)] bg-white/60 dark:bg-black/20 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 text-center font-extrabold text-sm text-primary">
                        #{idx + 1}
                      </span>
                      <CompanionRig
                        settings={{ companionId: entry.companion_id }}
                        sizeOverride={38}
                        reduceMotion={true}
                      />
                      <div>
                        <div className="font-extrabold text-sm">{entry.nickname}</div>
                        <div className="text-[11px] font-bold text-[var(--color-text-muted)]">
                          {entry.league} League
                        </div>
                      </div>
                    </div>
                    <div className="font-extrabold text-sm text-secondary">{entry.xp} XP</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
