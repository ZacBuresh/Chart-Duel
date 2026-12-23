import type { FeedbackTopic } from '../../services/monitoring';
import type { RankGrade } from '../../services/scoring';
import type { AppLanguage } from '../../services/storage';
import type {
  ChartRunDifficultyTierId,
  DuelCategory,
  FriendDuelBotDifficulty,
} from '../../services/types';

export type { AppLanguage };

export interface LanguageOption {
  code: AppLanguage;
  shortLabel: string;
  nativeLabel: string;
  localeTag: string;
}

export const DEFAULT_LANGUAGE: AppLanguage = 'en';

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'en',
    shortLabel: 'EN',
    nativeLabel: 'English',
    localeTag: 'en-US',
  },
  {
    code: 'es',
    shortLabel: 'ES',
    nativeLabel: 'Español',
    localeTag: 'es-ES',
  },
  {
    code: 'fr',
    shortLabel: 'FR',
    nativeLabel: 'Français',
    localeTag: 'fr-FR',
  },
] as const;

export function getLanguageOption(language: AppLanguage): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((option) => option.code === language) ?? SUPPORTED_LANGUAGES[0]
  );
}

export interface CategoryTranslation {
  label: string;
  subtitle: string;
}

export interface RankTranslation {
  label: string;
  tagline: string;
  shortTitle: string;
}

export interface FeedbackTopicTranslation {
  label: string;
  placeholder: string;
}

export interface TranslationDictionary {
  meta: {
    documentTitle: string;
  };
  languageSelector: {
    menuTitle: string;
    triggerA11y: (languageName: string) => string;
    optionA11y: (languageName: string, selected: boolean) => string;
  };
  categories: Record<DuelCategory, CategoryTranslation>;
  home: {
    logoA11y: string;
    tagline: string;
    howToPlayA11y: string;
    categoryBadge: (category: string) => string;
    statusDone: (formattedScore: string) => string;
    statusInProgress: (current: number, total: number) => string;
    statusReady: string;
    streakDaysBadge: (days: number) => string;
    streakKeepAliveHint: string;
    nextDuelCountdown: (countdown: string) => string;
    dailyDuelTitle: (category: string) => string;
    completedDescription: (category: string) => string;
    readyDescription: (subtitle: string) => string;
    chooseCategory: string;
    playedToday: (completed: number, total: number) => string;
    categoryTabA11y: (category: string, completed: boolean) => string;
    inspectDuelCta: (category: string) => string;
    resumeDuelCta: (category: string) => string;
    playDuelCta: (category: string) => string;
    comingSoon: string;
    qrModeTitle: string;
    qrModeDescription: string;
    friendDuelBadge: string;
    friendDuelPlayersBadge: string;
    friendDuelHostCta: string;
    friendDuelJoinCta: string;
    infiniteModeTitle: string;
    infiniteModeDescription: string;
    infiniteBadge: string;
    infiniteHighScore: (formattedScore: string) => string;
    infinitePlayCta: string;
    infiniteResumeCta: string;
    feedbackBannerA11y: string;
    feedbackBannerTitle: string;
    feedbackBannerSubtitle: string;
    feedbackBannerAction: string;
    privacyLinkLabel: string;
    privacyLinkA11y: string;
    followChartDuelLabel: string;
    socialOpenA11y: (platform: string, handle: string) => string;
    scrollDownA11y: string;
  };
  daily: {
    backToHomeA11y: string;
    inspectCardHeader: (current: number, total: number) => string;
    activeCardHeader: (current: number, total: number) => string;
    viewSummaryA11y: string;
    summaryScore: (formattedScore: string) => string;
    categoryLabel: (category: string) => string;
    completedReviewBadge: string;
    inspectCardA11y: (cardNumber: number) => string;
    loadingTitle: (category: string) => string;
    loadingSubtitle: string;
    loadErrorTitle: (category: string) => string;
    loadErrorHttp: (category: string, status: number) => string;
    loadErrorNetwork: string;
    loadErrorFallback: string;
    retryLoadA11y: string;
    retryLoadCta: string;
    vsBadge: string;
    playShortcuts: string;
    yourPickLabel: string;
    answerLabel: string;
    speedLabel: string;
    pickMore: string;
    pickLess: string;
    pickTimedOut: string;
    prevButton: string;
    prevCardA11y: string;
    resultsButton: string;
    openResultsA11y: string;
    nextButton: string;
    nextCardA11y: string;
    inspectShortcuts: string;
  };
  chartRun: {
    modeBadge: string;
    roundHeader: (roundNumber: number) => string;
    scoreLabel: string;
    bestLabel: (formattedScore: string) => string;
    newBestBadge: string;
    heartsA11y: (hearts: number, maxHearts: number) => string;
    heartRecoveryLabel: (current: number, target: number) => string;
    heartRestoredToast: string;
    goldHeartEarnedToast: string;
    heartLostToast: string;
    fullHeartsLabel: string;
    maxHeartsLabel: string;
    difficultyTiers: Record<ChartRunDifficultyTierId, string>;
    loadingTitle: string;
    loadingSubtitle: string;
    loadingNextBatchTitle: string;
    loadErrorTitle: string;
    loadErrorHttp: (status: number) => string;
    loadErrorNetwork: string;
    loadErrorFallback: string;
    gameOverBadge: string;
    gameOverTitle: string;
    newHighScoreTitle: string;
    finalScoreLabel: string;
    highScoreLabel: string;
    roundsSurvivedLabel: string;
    accuracyLabel: string;
    bestStreakLabel: string;
    heartsRestoredLabel: string;
    playAgainButton: string;
    playAgainA11y: string;
    shareRunButton: string;
    shareRunA11y: string;
    shareRunMessage: (params: {
      formattedScore: string;
      formattedHighScore: string;
      roundsPlayed: number;
      bestStreak: number;
    }) => string;
  };
  trackCard: {
    anchorLabel: string;
    challengerLabel: string;
    explicitA11y: string;
    pointsBadge: (formattedPoints: string) => string;
    correct: string;
    timedOut: string;
    wrong: string;
    openTrackLabel: string;
    openTrackA11y: (title: string) => string;
    popularityLabel: string;
    popularityRevealed: (popularity: number) => string;
    popularityHidden: string;
    vsAnchorScore: (anchorPopularity: number) => string;
    moreButtonTitle: string;
    lessButtonTitle: string;
    thanScoreSublabel: (anchorPopularity: number) => string;
    moreA11y: (title: string, anchorPopularity: number) => string;
    lessA11y: (title: string, anchorPopularity: number) => string;
    pausePreviewA11y: (title: string) => string;
    playPreviewA11y: (title: string) => string;
    snippetPlaying: string;
    snippetIdle: string;
  };
  volumeControl: {
    closeControlsA11y: string;
    openControlsA11y: (percent: number) => string;
    unmuteA11y: string;
    muteA11y: string;
    sliderA11y: string;
  };
  results: {
    ranks: Record<RankGrade, RankTranslation>;
    headerComplete: (playDate: string) => string;
    headerCompleteShort: (playDate: string) => string;
    categoryLabel: (category: string) => string;
    lockNotice: string;
    rankBadgeWord: string;
    finalScoreLabel: string;
    scoreLabel: string;
    accuracyLabel: string;
    comboLabel: string;
    correctCount: (correct: number, total: number) => string;
    duelsCount: (correct: number, total: number) => string;
    avgSpeedLabel: string;
    perCardLabel: string;
    streakLabel: string;
    streakBadgeLabel: (days: number) => string;
    nextDuelLabel: string;
    rankHistoryTitle: string;
    rankHistoryTotal: (count: number) => string;
    rankHistoryYAxis: string;
    rankHistoryEmptyHint: string;
    timelineTitle: string;
    inspectCardA11y: (cardNumber: number) => string;
    copiedToast: string;
    clipboardFailedToast: string;
    manualCopyTitle: string;
    manualCopyHint: string;
    manualCopyDismissA11y: string;
    copiedScorecard: string;
    shareResultsButton: string;
    shareResultsA11y: string;
    shareResultShort: string;
    inspectCardsButton: string;
    homeButton: string;
    switchCategoryTitle: string;
    switchCategoryA11y: (category: string) => string;
    moreDailyGamesTitle: string;
    moreDailyGamesBadge: string;
    moreDailyGamesPlayCta: string;
    moreDailyGamesPrevA11y: string;
    moreDailyGamesNextA11y: string;
    moreDailyGamesOpenA11y: (gameName: string) => string;
    roundBreakdownTitle: string;
    roundBreakdownShortTitle: string;
    tapRowToInspect: string;
    vsSeparator: string;
    inspectRoundA11y: (roundNumber: number, trackA: string, trackB: string) => string;
    pickedHigher: string;
    pickedLower: string;
    timedOut: string;
    timedOutZeroPts: string;
    wrongGuessZeroPts: string;
    correct: string;
    wrong: string;
    answerPrefixShort: string;
    answerPrefixFull: string;
    answerHigherShort: string;
    answerLowerShort: string;
    hitLabel: string;
    installPromptTitle: string;
    installPromptBody: string;
    installPromptButton: string;
    installPromptIosHint: string;
    installPromptDismissA11y: string;
    reportFeedbackButton: string;
    shareModalMessage: (params: {
      category: string;
      formattedScore: string;
      rankLabel: string;
      emojiRow: string;
      playStreakDays?: number;
    }) => string;
    shareViewMessage: (params: {
      playDate: string;
      themeTitle: string;
      formattedScore: string;
      correctCount: number;
      total: number;
      squares: string;
    }) => string;
  };
  howToPlay: {
    title: string;
    closeA11y: string;
    subtitle: string;
    desktopSubtitle: string;
    higherTitle: string;
    higherBody: string;
    desktopHigherBody: string;
    lowerTitle: string;
    lowerBody: string;
    desktopLowerBody: string;
    speedTitle: string;
    speedBody: string;
    scoreTitle: string;
    scoreBody: string;
    dailyTitle: string;
    dailyBody: string;
    shortcutsHint: string;
    gotItButton: string;
  };
  tutorial: {
    badge: string;
    stepCounter: (current: number, total: number) => string;
    skipButton: string;
    skipA11y: string;
    backButton: string;
    nextButton: string;
    timerPausedBadge: string;
    tryItHint: string;
    guessActionPrompt: string;
    desktopGuessActionPrompt: string;
    steps: {
      anchor: {
        title: string;
        body: (popularity: number) => string;
      };
      snippet: {
        title: string;
        body: string;
      };
      volume: {
        title: string;
        body: string;
      };
      back: {
        title: string;
        body: string;
      };
      progress: {
        title: string;
        body: (category: string, totalCards: number) => string;
      };
      scoreCombo: {
        title: string;
        body: string;
      };
      timer: {
        title: string;
        body: string;
      };
      guess: {
        title: string;
        body: (anchorPopularity: number) => string;
        desktopBody: (anchorPopularity: number) => string;
      };
    };
  };
  feedback: {
    title: string;
    subtitle: string;
    closeA11y: string;
    thanksTitle: string;
    thanksWithEmail: string;
    thanksWithoutEmail: string;
    devPreviewNote: string;
    backButton: string;
    crashAttachedNote: string;
    topicLabel: string;
    topics: Record<FeedbackTopic, FeedbackTopicTranslation>;
    messageLabel: string;
    emailLabel: string;
    emailPlaceholder: string;
    nameLabel: string;
    namePlaceholder: string;
    validationTooShort: string;
    validationInvalidEmail: string;
    errorNotConnectedWithEmail: string;
    errorNotConfigured: string;
    errorSendFailedWithEmail: string;
    errorSendFailed: string;
    errorOpenEmailApp: (email: string) => string;
    submitA11y: string;
    sendingButton: string;
    sendButton: string;
    emailDirectA11y: (email: string) => string;
    emailDirectPrefix: string;
    emailDirectSuffix: string;
    emailDefaultGreeting: string;
    copyEmailButton: string;
    copiedEmailButton: string;
    copyEmailA11y: (email: string) => string;
    devMailtoTip: string;
  };
  crashFallback: {
    title: string;
    description: string;
    reloadA11y: string;
    reloadButton: string;
    reportA11y: string;
    reportButton: string;
  };
  privacy: {
    backToHome: string;
    backToHomeA11y: string;
    badge: string;
    title: string;
    subtitle: string;
    aboutTitle: string;
    aboutBody: string;
    localStorageTitle: string;
    localStorageBody: string;
    monitoringTitle: string;
    monitoringBody: string;
    mediaTitle: string;
    mediaBody: string;
    permissionsTitle: string;
    permissionsBody: string;
    contactTitle: string;
    contactBody: string;
    contactButton: string;
    lastUpdated: string;
  };
  friendDuel: {
    screenTitle: string;
    screenSubtitle: (maxPlayers: number, matchups: number) => string;
    defaultHostName: string;
    leavePartyA11y: string;
    creatingPartyTitle: string;
    loadingPartyTitle: string;
    loadingPartySubtitle: string;
    joinHostPartyTitle: (hostName: string) => string;
    joinOrHostTitle: string;
    previewLobbySubtitle: (current: number, max: number) => string;
    previewAlreadyStarted: string;
    previewRoundFinished: string;
    previewRoomFull: string;
    joinCodeSubtitle: string;
    kickedNotice: string;
    roomCodeLabel: string;
    yourNicknameLabel: string;
    nicknamePlaceholder: string;
    joinLobbyCta: string;
    scanToJoinBadge: string;
    matchupsRuleBadge: (count: number) => string;
    scanInstructions: string;
    copyInviteLink: string;
    copyCodeLabel: string;
    copyCodeA11y: string;
    linkCopied: string;
    copyInviteA11y: string;
    lobbyMembersTitle: string;
    playerCountLabel: (current: number, max: number) => string;
    saveButton: string;
    saveNameA11y: string;
    cancelEditA11y: string;
    hostBadge: string;
    youBadge: string;
    editNameA11y: string;
    kickPlayerA11y: (name: string) => string;
    addBotCta: string;
    botDifficultyLabel: string;
    editBotDifficultyA11y: (name: string) => string;
    botDifficulties: Record<FriendDuelBotDifficulty, string>;
    waitingForFirstFriend: string;
    openSlotsHint: (remaining: number) => string;
    startDuelCta: string;
    startingDuelLabel: string;
    readyToStartHint: (playerCount: number, matchups: number) => string;
    needTwoPlayersHint: (minPlayers: number) => string;
    waitingForHostStart: (hostName: string) => string;
    guestReadySubtext: (matchups: number) => string;
    getReadyTitle: string;
    activeMatchupHeader: (current: number, total: number) => string;
    countdownSubtitle: (matchups: number) => string;
    liveFriendsFinished: (finished: number, total: number) => string;
    gameRoundBadge: (roundNumber: number) => string;
    verifyingScoreTitle: string;
    waitingForFinishersTitle: (remaining: number) => string;
    currentStandingLine: (rank: number, total: number, formattedScore: string) => string;
    youWonBanner: string;
    tiedFirstBanner: string;
    winnerSubline: (rank: number, total: number, formattedScore: string) => string;
    youLostBanner: string;
    loserSubline: (params: {
      rank: number;
      totalPlayers: number;
      pointsBehind: string;
      winnerName: string;
    }) => string;
    yourRankLabel: string;
    yourScoreLabel: string;
    leaderboardTitle: string;
    finishedCounter: (finished: number, total: number) => string;
    playingStatus: string;
    stillPlayingMatchup: (current: number, total: number) => string;
    correctShort: string;
    winnerTag: string;
    ptsSuffix: string;
    finalizeNowCta: string;
    playNewGameCta: string;
    startingNewGameLabel: string;
    backToLobbyCta: string;
    waitUntilRoundFinishedHint: string;
    hostDisconnectedNotice: (hostName: string) => string;
    claimHostCta: string;
    requiresTwoPlayersResults: (minPlayers: number) => string;
    waitingForHostNewGame: (hostName: string) => string;
    shareStandingsCta: string;
    standingsCopied: string;
    shareStandingsText: (params: { roundNumber: number; lines: string }) => string;
  };
}

const en: TranslationDictionary = {
  meta: {
    documentTitle: 'Chart Duel — The Daily Music Popularity Battle',
  },
  languageSelector: {
    menuTitle: 'Language',
    triggerA11y: (languageName) => `Language: ${languageName}. Change app language`,
    optionA11y: (languageName, selected) =>
      selected ? `${languageName}, selected` : `Switch language to ${languageName}`,
  },
  categories: {
    general: {
      label: 'General',
      subtitle: 'All-genre chart hits',
    },
    pop: {
      label: 'Pop',
      subtitle: 'Chart-topping pop anthems',
    },
    rap: {
      label: 'Rap',
      subtitle: 'Hip-hop & rap heavyweights',
    },
    rock: {
      label: 'Rock',
      subtitle: 'Iconic rock classics & anthems',
    },
  },
  home: {
    logoA11y: 'Chart Duel logo',
    tagline: 'The Daily Music Popularity Battle',
    howToPlayA11y: 'How to play',
    categoryBadge: (category) => `Category: ${category}`,
    statusDone: (formattedScore) => `DONE • ${formattedScore} PTS`,
    statusInProgress: (current, total) => `Card ${current}/${total}`,
    statusReady: 'Ready to Play',
    streakDaysBadge: (days) => `${days}-Day Streak`,
    streakKeepAliveHint: 'Play today to keep it',
    nextDuelCountdown: (countdown) => `Next daily in ${countdown}`,
    dailyDuelTitle: (category) => `Daily Duel - ${category}`,
    completedDescription: (category) =>
      `You completed today’s ${category} run. Replays are locked until tomorrow, but you can inspect every matchup.`,
    readyDescription: (subtitle) =>
      `${subtitle}. Beat 10 matchups in 10 seconds per card and stack your combo up to 1.2x.`,
    chooseCategory: 'Choose Category',
    playedToday: (completed, total) => `${completed}/${total} played today`,
    categoryTabA11y: (category, completed) =>
      completed ? `${category} category, completed` : `${category} category`,
    inspectDuelCta: (category) => `Inspect ${category} Duel`,
    resumeDuelCta: (category) => `Resume ${category} Duel`,
    playDuelCta: (category) => `Play ${category} Duel`,
    comingSoon: 'COMING SOON',
    qrModeTitle: 'Friend Duel',
    qrModeDescription:
      'Host a live QR lobby, invite friends on their phones, and battle through 25 matchups. Highest score wins!',
    friendDuelBadge: 'QR PARTY',
    friendDuelPlayersBadge: '2–8 Players',
    friendDuelHostCta: 'Host Party',
    friendDuelJoinCta: 'Join',
    infiniteModeTitle: 'Chart Run - Infinite Survival',
    infiniteModeDescription:
      'Unlimited all-genre survival with 3 hearts, no timer, and tighter matchups as you climb. Heal a heart every 5 correct guesses.',
    infiniteBadge: 'UNLIMITED PLAY',
    infiniteHighScore: (formattedScore) => `High Score: ${formattedScore}`,
    infinitePlayCta: 'Play Chart Run',
    infiniteResumeCta: 'Resume Run',
    feedbackBannerA11y: 'Send feedback or report a bug',
    feedbackBannerTitle: 'Send Feedback or Report a Bug',
    feedbackBannerSubtitle: 'Share ideas, song issues, or bugs directly with the creator',
    feedbackBannerAction: 'Write',
    privacyLinkLabel: 'About & Privacy',
    privacyLinkA11y: 'Read About Chart Duel and Privacy Policy',
    followChartDuelLabel: 'Follow Chart Duel',
    socialOpenA11y: (platform, handle) => `Follow Chart Duel on ${platform} (${handle})`,
    scrollDownA11y: 'Scroll down for more',
  },
  daily: {
    backToHomeA11y: 'Back to Home',
    inspectCardHeader: (current, total) => `Inspect ${current}/${total}`,
    activeCardHeader: (current, total) => `Card ${current}/${total}`,
    viewSummaryA11y: 'View Results Summary',
    summaryScore: (formattedScore) => `Summary • ${formattedScore}`,
    categoryLabel: (category) => `Category: ${category}`,
    completedReviewBadge: 'Completed • Review Only',
    inspectCardA11y: (cardNumber) => `Inspect card ${cardNumber}`,
    loadingTitle: (category) => `Loading ${category} Deck...`,
    loadingSubtitle: 'Fetching live tracks, artwork & audio snippets',
    loadErrorTitle: (category) => `Couldn't Load Today's ${category} Deck`,
    loadErrorHttp: (category, status) =>
      `Could not load today's ${category} deck (HTTP ${status}).`,
    loadErrorNetwork: 'Network error while fetching today’s live track deck.',
    loadErrorFallback: 'No tracks returned from the live daily music API.',
    retryLoadA11y: 'Retry Loading Deck',
    retryLoadCta: 'Retry Live Fetch',
    vsBadge: 'VS',
    playShortcuts: 'Shortcuts: ↑ / W for MORE • ↓ / S for LESS',
    yourPickLabel: 'Your Pick',
    answerLabel: 'Answer',
    speedLabel: 'Speed',
    pickMore: 'MORE 📈',
    pickLess: 'LESS 📉',
    pickTimedOut: 'Timed Out ⏱️',
    prevButton: 'Prev',
    prevCardA11y: 'Previous Card',
    resultsButton: 'Results',
    openResultsA11y: 'Open Results Summary',
    nextButton: 'Next',
    nextCardA11y: 'Next Card',
    inspectShortcuts: 'Shortcuts: ← / A Prev • → / D Next • R Summary',
  },
  chartRun: {
    modeBadge: 'All-Genre Survival',
    roundHeader: (roundNumber) => `Round #${roundNumber}`,
    scoreLabel: 'Score',
    bestLabel: (formattedScore) => `Best ${formattedScore}`,
    newBestBadge: 'NEW RECORD',
    heartsA11y: (hearts, maxHearts) => `${hearts} of ${maxHearts} hearts remaining`,
    heartRecoveryLabel: (current, target) => `${current}/${target} to heal`,
    heartRestoredToast: '+1 Heart!',
    goldHeartEarnedToast: '+1 Gold Heart!',
    heartLostToast: '-1 Heart',
    fullHeartsLabel: 'Full Health',
    maxHeartsLabel: 'Max Hearts',
    difficultyTiers: {
      warmup: 'Warm-Up',
      rising: 'Rising Heat',
      veteran: 'Chart Veteran',
      tight: 'Tight Race',
      razor: 'Razor Thin',
      sudden: 'Sudden Margin',
    },
    loadingTitle: 'Loading Chart Run...',
    loadingSubtitle: 'Shuffling brand-new tracks across global charts',
    loadingNextBatchTitle: 'Loading Next Wave of Tracks...',
    loadErrorTitle: "Couldn't Load Chart Run",
    loadErrorHttp: (status) => `Could not load Chart Run tracks (HTTP ${status}).`,
    loadErrorNetwork: 'Network error while fetching fresh Chart Run tracks.',
    loadErrorFallback: 'No tracks returned for Chart Run right now.',
    gameOverBadge: 'Run Complete',
    gameOverTitle: 'Out of Hearts',
    newHighScoreTitle: 'New High Score!',
    finalScoreLabel: 'Run Score',
    highScoreLabel: 'High Score',
    roundsSurvivedLabel: 'Rounds',
    accuracyLabel: 'Accuracy',
    bestStreakLabel: 'Best Streak',
    heartsRestoredLabel: 'Healed',
    playAgainButton: 'Play Again',
    playAgainA11y: 'Start a brand-new Chart Run',
    shareRunButton: 'Share Run',
    shareRunA11y: 'Share Chart Run score',
    shareRunMessage: ({ formattedScore, formattedHighScore, roundsPlayed, bestStreak }) =>
      `Chart Duel — Chart Run (Infinite Survival)\nScore: ${formattedScore} • High Score: ${formattedHighScore}\nRounds: ${roundsPlayed} • Best Streak: ${bestStreak}\nhttps://chartduel.app`,
  },
  trackCard: {
    anchorLabel: 'Anchor Track',
    challengerLabel: 'Challenger Track',
    explicitA11y: 'Explicit content',
    pointsBadge: (formattedPoints) => `+${formattedPoints} PTS`,
    correct: 'Correct',
    timedOut: 'Timed Out',
    wrong: 'Wrong',
    openTrackLabel: 'Listen',
    openTrackA11y: (title) => `Listen to ${title}`,
    popularityLabel: 'Popularity',
    popularityRevealed: (popularity) => `Popularity: ${popularity}/100`,
    popularityHidden: 'Popularity: ???',
    vsAnchorScore: (anchorPopularity) => `vs. ${anchorPopularity}/100`,
    moreButtonTitle: 'MORE',
    lessButtonTitle: 'LESS',
    thanScoreSublabel: (anchorPopularity) => `than ${anchorPopularity}`,
    moreA11y: (title, anchorPopularity) =>
      `More than ${anchorPopularity}: guess ${title} is more popular`,
    lessA11y: (title, anchorPopularity) =>
      `Less than ${anchorPopularity}: guess ${title} is less popular`,
    pausePreviewA11y: (title) => `Pause ${title} preview`,
    playPreviewA11y: (title) => `Play ${title} preview`,
    snippetPlaying: 'Playing',
    snippetIdle: 'Snippet',
  },
  volumeControl: {
    closeControlsA11y: 'Close volume controls',
    openControlsA11y: (percent) => `Volume ${percent} percent, open volume controls`,
    unmuteA11y: 'Unmute song snippets',
    muteA11y: 'Mute song snippets',
    sliderA11y: 'Song snippet volume',
  },
  results: {
    ranks: {
      S: {
        label: 'S-Rank',
        tagline: 'Chart Oracle • Untouchable Run',
        shortTitle: 'Chart Oracle',
      },
      A: {
        label: 'A-Rank',
        tagline: 'Platinum A&R • Elite Instincts',
        shortTitle: 'Platinum A&R',
      },
      B: {
        label: 'B-Rank',
        tagline: 'Hitmaker • Sharp Chart Sense',
        shortTitle: 'Hitmaker',
      },
      C: {
        label: 'C-Rank',
        tagline: 'Playlist Curator • Solid Pace',
        shortTitle: 'Playlist Curator',
      },
      D: {
        label: 'D-Rank',
        tagline: 'Crate Digger • Back Tomorrow',
        shortTitle: 'Crate Digger',
      },
      F: {
        label: 'F-Rank',
        tagline: 'Off the Charts • Try Again Tomorrow',
        shortTitle: 'Off the Charts',
      },
    },
    headerComplete: (playDate) => `Daily Duel Complete • ${playDate}`,
    headerCompleteShort: (playDate) => `Daily Clash Complete • ${playDate}`,
    categoryLabel: (category) => `Category: ${category}`,
    lockNotice: '1 Run Per Category/Day • Locked Until Tomorrow',
    rankBadgeWord: 'Rank',
    finalScoreLabel: 'Final Score',
    scoreLabel: 'Score',
    accuracyLabel: 'Accuracy',
    comboLabel: 'Combo',
    correctCount: (correct, total) => `${correct}/${total} correct`,
    duelsCount: (correct, total) => `${correct}/${total} duels`,
    avgSpeedLabel: 'Avg Speed',
    perCardLabel: 'per card',
    streakLabel: 'Daily Streak',
    streakBadgeLabel: (days) => (days === 1 ? '1 day streak' : `${days} day streak`),
    nextDuelLabel: 'Next Daily Duel',
    rankHistoryTitle: 'Career Daily Ranks',
    rankHistoryTotal: (count) => (count === 1 ? '1 duel' : `${count} duels`),
    rankHistoryYAxis: 'Runs',
    rankHistoryEmptyHint: 'Finish a Daily Duel to start tracking your S–F career ranks',
    timelineTitle: 'Deck Timeline • Tap a Card to Inspect',
    inspectCardA11y: (cardNumber) => `Inspect card ${cardNumber}`,
    copiedToast: 'Copied to clipboard!',
    clipboardFailedToast: 'Could not copy automatically — please check browser permissions.',
    manualCopyTitle: 'Copy your scorecard manually',
    manualCopyHint: 'Clipboard access is restricted here. Select the text below to copy it.',
    manualCopyDismissA11y: 'Close manual copy box',
    copiedScorecard: 'Copied Scorecard!',
    shareResultsButton: 'Share Results 📋',
    shareResultsA11y: 'Share Results',
    shareResultShort: 'Share Result',
    inspectCardsButton: 'Inspect Cards',
    homeButton: 'Home',
    switchCategoryTitle: "Switch Today's Category",
    switchCategoryA11y: (category) => `Switch to ${category} category`,
    moreDailyGamesTitle: 'More Daily Games',
    moreDailyGamesBadge: 'Try Next',
    moreDailyGamesPlayCta: 'Play Free',
    moreDailyGamesPrevA11y: 'Scroll previous daily games',
    moreDailyGamesNextA11y: 'Scroll more daily games',
    moreDailyGamesOpenA11y: (gameName) => `Play ${gameName} in a new tab`,
    roundBreakdownTitle: 'Round-by-Round Breakdown',
    roundBreakdownShortTitle: 'Round Breakdown',
    tapRowToInspect: 'Tap row to inspect',
    vsSeparator: 'vs',
    inspectRoundA11y: (roundNumber, trackA, trackB) =>
      `Inspect round ${roundNumber}: ${trackA} vs ${trackB}`,
    pickedHigher: 'Picked MORE',
    pickedLower: 'Picked LESS',
    timedOut: 'Timed Out',
    timedOutZeroPts: 'Timed Out (0 pts)',
    wrongGuessZeroPts: 'Wrong Guess (0 pts)',
    correct: 'Correct',
    wrong: 'Wrong',
    answerPrefixShort: 'Ans:',
    answerPrefixFull: 'Answer:',
    answerHigherShort: 'MORE',
    answerLowerShort: 'LESS',
    hitLabel: 'Hit',
    installPromptTitle: 'Save Chart Duel to Your Home Screen',
    installPromptBody: 'Launch tomorrow’s daily duel in 1 tap so you never lose your 🔥 streak.',
    installPromptButton: 'Add to Home Screen',
    installPromptIosHint: 'Tap Share (↑) in Safari, then choose “Add to Home Screen”.',
    installPromptDismissA11y: 'Dismiss Add to Home Screen prompt',
    reportFeedbackButton: 'Report Song / Send Feedback',
    shareModalMessage: ({ category, formattedScore, rankLabel, emojiRow, playStreakDays }) => {
      const streakLine =
        playStreakDays && playStreakDays >= 1 ? `🔥 ${playStreakDays}-Day Streak\n` : '';
      return `Chart Duel Daily ⚡ [${category}]\nScore: ${formattedScore} (${rankLabel})\n${streakLine}${emojiRow}\nPlay at: https://chartduelgame.com`;
    },
    shareViewMessage: ({ playDate, themeTitle, formattedScore, correctCount, total, squares }) =>
      `Chart Duel • ${playDate}\n${themeTitle}\nScore: ${formattedScore} / 10,000 (${correctCount}/${total})\n${squares}`,
  },
  howToPlay: {
    title: 'How to Play',
    closeA11y: 'Close modal',
    subtitle:
      'Two songs go head-to-head. Guess if the bottom Challenger song has more or less popularity than the top song.',
    desktopSubtitle:
      'Two songs go head-to-head. Guess if the Challenger song (right) has more or less popularity than the Anchor.',
    higherTitle: 'MORE',
    higherBody: 'Challenger (bottom) is more popular',
    desktopHigherBody: 'Challenger (right) is more popular',
    lowerTitle: 'LESS',
    lowerBody: 'Challenger (bottom) is less popular',
    desktopLowerBody: 'Challenger (right) is less popular',
    speedTitle: '10s Timer w/ Combo Multipliers',
    speedBody: 'Answer faster for more points. Correct guesses in a row grow your combo multiplier.',
    scoreTitle: '10 Rounds • 10,000 Max',
    scoreBody: 'Go 10/10 for S-Rank across 4 daily categories.',
    dailyTitle: '1 Run per Category Daily',
    dailyBody: 'No replays once finished, but you can review every card.',
    shortcutsHint: 'Keys: ↑ / W More • ↓ / S Less • ← / → Review',
    gotItButton: 'Got It',
  },
  tutorial: {
    badge: 'Interactive Tutorial',
    stepCounter: (current, total) => `Step ${current} of ${total}`,
    skipButton: 'Skip',
    skipA11y: 'Skip interactive tutorial',
    backButton: 'Back',
    nextButton: 'Next',
    timerPausedBadge: 'Paused',
    tryItHint: 'Tip: You can tap Snippet right now to try it!',
    guessActionPrompt: 'Press MORE or LESS below now to finish the tutorial and start!',
    desktopGuessActionPrompt: 'Click MORE or LESS (or press ↑ / ↓) now to finish the tutorial and start!',
    steps: {
      anchor: {
        title: 'The Anchor Track (Known Score)',
        body: (popularity) =>
          `This is your reference song. Its real Popularity score (${popularity}/100) is already revealed at the bottom—just use this number to compare. You don’t need to press anything here.`,
      },
      snippet: {
        title: 'Optional 30s Audio Preview',
        body: 'Don’t recognize a song? You can optionally tap Snippet on either card to hear a 30-second clip—never required to play.',
      },
      volume: {
        title: 'Volume & Mute',
        body: 'Adjust the song preview volume or mute audio anytime right here.',
      },
      back: {
        title: 'Back to Home',
        body: 'Return to the Home menu anytime to switch daily categories or try other game modes.',
      },
      progress: {
        title: 'Round Counter',
        body: (category, totalCards) =>
          `Track your progress through all ${totalCards} matchups in today’s ${category} Duel.`,
      },
      scoreCombo: {
        title: 'Score & Combo Multiplier',
        body: 'Earn up to 10,000 points. Consecutive correct picks grow your combo multiplier up to 1.2×—a miss resets it.',
      },
      timer: {
        title: '10-Second Timer',
        body: 'You get 10 seconds per card—faster guesses earn bonus points! The clock is paused during this tutorial.',
      },
      guess: {
        title: 'The Challenger Track — MORE or LESS',
        body: (anchorPopularity) =>
          `This is the mystery song you’re guessing on. Is its popularity MORE or LESS than the Anchor’s ${anchorPopularity}/100? MORE and LESS are the only buttons you ever need to press to play!`,
        desktopBody: (anchorPopularity) =>
          `This is the mystery song you’re guessing on. Is its popularity MORE or LESS than the Anchor’s ${anchorPopularity}/100? MORE (↑ / W) and LESS (↓ / S) are the only buttons you ever need to press to play!`,
      },
    },
  },
  feedback: {
    title: 'Send Feedback',
    subtitle: 'Report a bug, song issue, or feature idea',
    closeA11y: 'Close feedback modal',
    thanksTitle: 'Thanks for the note!',
    thanksWithEmail:
      'Your feedback was logged with device context. We can follow up at the email you provided.',
    thanksWithoutEmail:
      'Your feedback was logged with device context so we can improve Chart Duel.',
    devPreviewNote:
      'Dev preview mode: add EXPO_PUBLIC_SENTRY_DSN in .env to deliver live reports to your Sentry inbox.',
    backButton: 'Back to Chart Duel',
    crashAttachedNote: 'Attached automatically to your recent crash report.',
    topicLabel: 'Topic',
    topics: {
      bug: {
        label: 'Bug',
        placeholder: 'What went wrong? Mention the category or card if you remember.',
      },
      idea: {
        label: 'Idea',
        placeholder: 'Share a mode, feature, or tweak you would love to see in Chart Duel.',
      },
      song: {
        label: 'Song / Chart',
        placeholder: 'Spotted a broken snippet, wrong artist, or weird matchup? Let us know.',
      },
      other: {
        label: 'Other',
        placeholder: 'Say hi or share any thoughts about Chart Duel.',
      },
    },
    messageLabel: 'Message',
    emailLabel: 'Your Email (Optional)',
    emailPlaceholder: "you@example.com — if you'd like a reply",
    nameLabel: 'Name or Handle (Optional)',
    namePlaceholder: 'Optional',
    validationTooShort: 'Please enter at least a few words before sending.',
    validationInvalidEmail: 'That reply email looks invalid — fix it or leave it blank.',
    errorNotConnectedWithEmail:
      'In-app feedback is not connected yet. Use the direct email button below instead.',
    errorNotConfigured:
      'In-app feedback is not configured yet. Add EXPO_PUBLIC_SENTRY_DSN or EXPO_PUBLIC_FEEDBACK_EMAIL.',
    errorSendFailedWithEmail:
      'Could not send feedback right now. Try again or use the email button below.',
    errorSendFailed: 'Could not send feedback right now. Please try again in a moment.',
    errorOpenEmailApp: (email) =>
      `Could not open your email app. You can write to ${email} directly.`,
    submitA11y: 'Submit feedback',
    sendingButton: 'Sending...',
    sendButton: 'Send Feedback',
    emailDirectA11y: (email) => `Email ${email} directly`,
    emailDirectPrefix: 'Or email ',
    emailDirectSuffix: ' directly',
    emailDefaultGreeting: 'Hi Chart Duel team,',
    copyEmailButton: 'Copy',
    copiedEmailButton: 'Copied',
    copyEmailA11y: (email) => `Copy email address ${email}`,
    devMailtoTip: 'Tip: set EXPO_PUBLIC_FEEDBACK_EMAIL in .env to also show a direct mailto link.',
  },
  crashFallback: {
    title: 'Something Hit a Sour Note',
    description:
      'Chart Duel ran into an unexpected error. Your daily progress is saved locally — try reloading or let us know what happened.',
    reloadA11y: 'Reload Chart Duel',
    reloadButton: 'Reload Game',
    reportA11y: 'Report what happened',
    reportButton: 'Tell Us What Happened',
  },
  privacy: {
    backToHome: 'Back to Chart Duel',
    backToHomeA11y: 'Return to Chart Duel home screen',
    badge: 'About & Privacy',
    title: 'Chart Duel — About & Privacy Policy',
    subtitle: 'Free daily higher-or-lower music trivia. No account, no ads, and no personal tracking.',
    aboutTitle: 'What is Chart Duel?',
    aboutBody:
      'Chart Duel is a free daily music trivia game where you compare two songs and guess which track has a higher global streaming popularity score. Each day features four 10-round decks across General, Pop, Rap, and Rock.',
    localStorageTitle: 'What stays on your device',
    localStorageBody:
      'Chart Duel does not require an account or login. Your daily game progress, scores, audio volume, and language preference are stored locally in your browser (localStorage) and stay on your device.',
    monitoringTitle: 'Crash & reliability diagnostics',
    monitoringBody:
      'To fix bugs and broken song snippets, Chart Duel uses Sentry with default personal data collection disabled (sendDefaultPii: false) and a random anonymous session ID. If you choose to send feedback, only the details you enter are submitted.',
    mediaTitle: 'Music previews & artwork',
    mediaBody:
      'Track metadata, album cover artwork, and 30-second song previews are loaded from public music catalogs (Deezer, Spotify, and Apple iTunes). Chart Duel never sells user data and displays no third-party ad networks.',
    permissionsTitle: 'Browser permissions',
    permissionsBody:
      'Chart Duel never requests access to your camera, microphone, location, or local files. Standard clipboard copy is only used when you tap Share Results, with a manual copy fallback if clipboard access is restricted.',
    contactTitle: 'Questions or feedback?',
    contactBody:
      'Have a privacy question, spotted a song issue, or want to reach the creator? Send a note anytime using the in-app feedback form.',
    contactButton: 'Send Feedback',
    lastUpdated: 'Last updated: December 2026',
  },
  friendDuel: {
    screenTitle: 'Friend Duel',
    screenSubtitle: (maxPlayers, matchups) => `Up to ${maxPlayers} players • ${matchups} matchups`,
    defaultHostName: 'Host',
    leavePartyA11y: 'Leave party and return home',
    creatingPartyTitle: 'Creating Party Lobby...',
    loadingPartyTitle: 'Loading Party Lobby...',
    loadingPartySubtitle: 'Connecting to your live room',
    joinHostPartyTitle: (hostName) => `Join ${hostName}'s Party`,
    joinOrHostTitle: 'Join a Friend Duel',
    previewLobbySubtitle: (current, max) => `${current}/${max} players in lobby • Enter your nickname to join`,
    previewAlreadyStarted: 'This duel has already started — wait for the host to return to the lobby.',
    previewRoundFinished: 'This round just finished — wait for the host to return to the lobby.',
    previewRoomFull: 'This party lobby is currently full.',
    joinCodeSubtitle: 'Enter a 6-character party code from your host or scan their QR code.',
    kickedNotice: 'You were removed from the party lobby by the host.',
    roomCodeLabel: 'Party Code',
    yourNicknameLabel: 'Your Nickname',
    nicknamePlaceholder: 'e.g. Alex',
    joinLobbyCta: 'Join Lobby',
    scanToJoinBadge: 'SCAN TO JOIN',
    matchupsRuleBadge: (count) => `${count} Matchups • 10s`,
    scanInstructions: 'Friends can scan this QR code with their phone camera to join instantly.',
    copyInviteLink: 'Copy Link',
    copyCodeLabel: 'Copy Code',
    copyCodeA11y: 'Copy party code',
    linkCopied: 'Copied!',
    copyInviteA11y: 'Copy party invite link',
    lobbyMembersTitle: 'Lobby Members',
    playerCountLabel: (current, max) => `${current} / ${max} Players`,
    saveButton: 'Save',
    saveNameA11y: 'Save nickname',
    cancelEditA11y: 'Cancel nickname edit',
    hostBadge: 'Host',
    youBadge: 'You',
    editNameA11y: 'Edit your nickname',
    kickPlayerA11y: (name) => `Remove ${name} from lobby`,
    addBotCta: '+ Add Bot',
    botDifficultyLabel: 'Difficulty',
    editBotDifficultyA11y: (name) => `Adjust ${name}'s difficulty`,
    botDifficulties: {
      easy: 'Easy',
      medium: 'Medium',
      hard: 'Hard',
    },
    waitingForFirstFriend: 'Waiting for friends to scan the QR code...',
    openSlotsHint: (remaining) => `${remaining} open spot${remaining === 1 ? '' : 's'} left in this party`,
    startDuelCta: 'Start Duel',
    startingDuelLabel: 'Loading 25 Matchups...',
    readyToStartHint: (playerCount, matchups) =>
      `All ${playerCount} players will race through ${matchups} fresh matchups.`,
    needTwoPlayersHint: (minPlayers) =>
      `Need at least ${minPlayers} players in the lobby to start.`,
    waitingForHostStart: (hostName) => `Waiting for ${hostName} to start the duel...`,
    guestReadySubtext: (matchups) => `Get ready for ${matchups} head-to-head matchups (10s each).`,
    getReadyTitle: 'Duel Starting!',
    activeMatchupHeader: (current, total) => `Matchup ${current}/${total}`,
    countdownSubtitle: (matchups) => `${matchups} matchups • 10.0s per matchup • Highest score wins`,
    liveFriendsFinished: (finished, total) => `${finished}/${total} done`,
    gameRoundBadge: (roundNumber) => `Friend Duel • Game #${roundNumber}`,
    verifyingScoreTitle: 'Locking in your score...',
    waitingForFinishersTitle: (remaining) =>
      `Waiting for ${remaining} friend${remaining === 1 ? '' : 's'} to finish...`,
    currentStandingLine: (rank, total, formattedScore) =>
      `Currently #${rank} of ${total} with ${formattedScore} pts`,
    youWonBanner: 'YOU WON!',
    tiedFirstBanner: 'TIED FOR 1ST!',
    winnerSubline: (rank, total, formattedScore) =>
      `Placed #${rank} of ${total} players with ${formattedScore} pts`,
    youLostBanner: 'YOU LOST',
    loserSubline: ({ rank, totalPlayers, pointsBehind, winnerName }) =>
      `You ranked #${rank} of ${totalPlayers} • ${pointsBehind} pts behind ${winnerName}`,
    yourRankLabel: 'Your Rank',
    yourScoreLabel: 'Your Score',
    leaderboardTitle: 'Party Standings',
    finishedCounter: (finished, total) => `${finished}/${total} finished`,
    playingStatus: 'Playing...',
    stillPlayingMatchup: (current, total) => `Matchup ${current}/${total}`,
    correctShort: 'correct',
    winnerTag: 'Winner',
    ptsSuffix: 'pts',
    finalizeNowCta: 'End Wait & Finalize Standings Now',
    playNewGameCta: 'Play New Game',
    startingNewGameLabel: 'Loading 25 New Matchups...',
    backToLobbyCta: 'Back to Lobby (QR & Bots)',
    waitUntilRoundFinishedHint:
      'Wait for everyone to finish (or finalize standings above) before starting a new round.',
    hostDisconnectedNotice: (hostName) => `${hostName} appears to have disconnected.`,
    claimHostCta: 'Claim Host',
    requiresTwoPlayersResults: (minPlayers) =>
      `Requires at least ${minPlayers} players to play — head back to the lobby to invite friends or add bots.`,
    waitingForHostNewGame: (hostName) =>
      `Waiting for ${hostName} to start a new game with 25 fresh matchups...`,
    shareStandingsCta: 'Share Standings',
    standingsCopied: 'Copied!',
    shareStandingsText: ({ roundNumber, lines }) =>
      `🎵 Chart Duel — Friend Duel (Game #${roundNumber})\n${lines}\nPlay at chartduelgame.com`,
  },
};

const es: TranslationDictionary = {
  meta: {
    documentTitle: 'Chart Duel — La batalla diaria de popularidad musical',
  },
  languageSelector: {
    menuTitle: 'Idioma',
    triggerA11y: (languageName) => `Idioma: ${languageName}. Cambiar idioma de la aplicación`,
    optionA11y: (languageName, selected) =>
      selected ? `${languageName}, seleccionado` : `Cambiar idioma a ${languageName}`,
  },
  categories: {
    general: {
      label: 'General',
      subtitle: 'Éxitos de todos los géneros',
    },
    pop: {
      label: 'Pop',
      subtitle: 'Himnos pop en lo más alto',
    },
    rap: {
      label: 'Rap',
      subtitle: 'Pesos pesados del hip-hop y rap',
    },
    rock: {
      label: 'Rock',
      subtitle: 'Clásicos e himnos icónicos del rock',
    },
  },
  home: {
    logoA11y: 'Logotipo de Chart Duel',
    tagline: 'La batalla diaria de popularidad musical',
    howToPlayA11y: 'Cómo jugar',
    categoryBadge: (category) => `Categoría: ${category}`,
    statusDone: (formattedScore) => `HECHO • ${formattedScore} PTS`,
    statusInProgress: (current, total) => `Carta ${current}/${total}`,
    statusReady: 'Listo para jugar',
    streakDaysBadge: (days) => (days === 1 ? 'Racha de 1 día' : `Racha de ${days} días`),
    streakKeepAliveHint: 'Juega hoy para mantenerla',
    nextDuelCountdown: (countdown) => `Próximo en ${countdown}`,
    dailyDuelTitle: (category) => `Duelo diario - ${category}`,
    completedDescription: (category) =>
      `Completaste la partida de ${category} de hoy. Las repeticiones están bloqueadas hasta mañana, pero puedes revisar cada duelo.`,
    readyDescription: (subtitle) =>
      `${subtitle}. Supera 10 duelos con 10 segundos por carta y acumula tu combo hasta 1,2x.`,
    chooseCategory: 'Elige categoría',
    playedToday: (completed, total) => `${completed}/${total} jugadas hoy`,
    categoryTabA11y: (category, completed) =>
      completed ? `Categoría ${category}, completada` : `Categoría ${category}`,
    inspectDuelCta: (category) => `Revisar duelo ${category}`,
    resumeDuelCta: (category) => `Reanudar duelo ${category}`,
    playDuelCta: (category) => `Jugar duelo ${category}`,
    comingSoon: 'PRÓXIMAMENTE',
    qrModeTitle: 'Duelo con amigos',
    qrModeDescription:
      'Crea una sala QR en vivo, invita a tus amigos desde sus teléfonos y compitan en 25 duelos. ¡Gana el puntaje más alto!',
    friendDuelBadge: 'SALA QR',
    friendDuelPlayersBadge: '2–8 Jugadores',
    friendDuelHostCta: 'Crear sala',
    friendDuelJoinCta: 'Unirse',
    infiniteModeTitle: 'Chart Run - Supervivencia Infinita',
    infiniteModeDescription:
      'Supervivencia ilimitada de todos los géneros con 3 corazones, sin reloj y duelos cada vez más cerrados. Recupera 1 corazón cada 5 aciertos.',
    infiniteBadge: 'JUEGO ILIMITADO',
    infiniteHighScore: (formattedScore) => `Récord: ${formattedScore}`,
    infinitePlayCta: 'Jugar Chart Run',
    infiniteResumeCta: 'Reanudar partida',
    feedbackBannerA11y: 'Enviar comentarios o reportar un error',
    feedbackBannerTitle: 'Enviar comentarios o reportar un error',
    feedbackBannerSubtitle:
      'Comparte ideas, problemas con canciones o errores directamente con el creador',
    feedbackBannerAction: 'Escribir',
    privacyLinkLabel: 'Acerca de y Privacidad',
    privacyLinkA11y: 'Leer información sobre Chart Duel y política de privacidad',
    followChartDuelLabel: 'Sigue a Chart Duel',
    socialOpenA11y: (platform, handle) => `Seguir a Chart Duel en ${platform} (${handle})`,
    scrollDownA11y: 'Desliza hacia abajo para ver más',
  },
  daily: {
    backToHomeA11y: 'Volver al inicio',
    inspectCardHeader: (current, total) => `Revisar ${current}/${total}`,
    activeCardHeader: (current, total) => `Carta ${current}/${total}`,
    viewSummaryA11y: 'Ver resumen de resultados',
    summaryScore: (formattedScore) => `Resumen • ${formattedScore}`,
    categoryLabel: (category) => `Categoría: ${category}`,
    completedReviewBadge: 'Completado • Solo revisión',
    inspectCardA11y: (cardNumber) => `Revisar carta ${cardNumber}`,
    loadingTitle: (category) => `Cargando mazo de ${category}...`,
    loadingSubtitle: 'Obteniendo canciones, portadas y fragmentos de audio',
    loadErrorTitle: (category) => `No se pudo cargar el mazo de ${category} de hoy`,
    loadErrorHttp: (category, status) =>
      `No se pudo cargar el mazo de ${category} de hoy (HTTP ${status}).`,
    loadErrorNetwork: 'Error de red al obtener las canciones de hoy.',
    loadErrorFallback: 'La API diaria de música no devolvió canciones.',
    retryLoadA11y: 'Reintentar cargar el mazo',
    retryLoadCta: 'Reintentar carga',
    vsBadge: 'CONTRA',
    playShortcuts: 'Atajos: ↑ / W para MÁS • ↓ / S para MENOS',
    yourPickLabel: 'Tu elección',
    answerLabel: 'Respuesta',
    speedLabel: 'Tiempo',
    pickMore: 'MÁS 📈',
    pickLess: 'MENOS 📉',
    pickTimedOut: 'Sin tiempo ⏱️',
    prevButton: 'Ant.',
    prevCardA11y: 'Carta anterior',
    resultsButton: 'Resultados',
    openResultsA11y: 'Abrir resumen de resultados',
    nextButton: 'Sig.',
    nextCardA11y: 'Siguiente carta',
    inspectShortcuts: 'Atajos: ← / A Ant. • → / D Sig. • R Resumen',
  },
  chartRun: {
    modeBadge: 'Supervivencia Global',
    roundHeader: (roundNumber) => `Ronda #${roundNumber}`,
    scoreLabel: 'Puntos',
    bestLabel: (formattedScore) => `Récord ${formattedScore}`,
    newBestBadge: 'NUEVO RÉCORD',
    heartsA11y: (hearts, maxHearts) => `${hearts} de ${maxHearts} corazones restantes`,
    heartRecoveryLabel: (current, target) => `${current}/${target} para curar`,
    heartRestoredToast: '¡+1 Corazón!',
    goldHeartEarnedToast: '¡+1 Corazón Dorado!',
    heartLostToast: '-1 Corazón',
    fullHeartsLabel: 'Salud completa',
    maxHeartsLabel: 'Corazones máx.',
    difficultyTiers: {
      warmup: 'Calentamiento',
      rising: 'Subiendo el ritmo',
      veteran: 'Veterano',
      tight: 'Duelo cerrado',
      razor: 'Al límite',
      sudden: 'Margen mínimo',
    },
    loadingTitle: 'Cargando Chart Run...',
    loadingSubtitle: 'Mezclando canciones nuevas de las listas globales',
    loadingNextBatchTitle: 'Cargando nueva tanda de canciones...',
    loadErrorTitle: 'No se pudo cargar Chart Run',
    loadErrorHttp: (status) => `No se pudieron cargar las canciones de Chart Run (HTTP ${status}).`,
    loadErrorNetwork: 'Error de red al obtener nuevas canciones para Chart Run.',
    loadErrorFallback: 'No se devolvieron canciones para Chart Run.',
    gameOverBadge: 'Partida terminada',
    gameOverTitle: 'Sin corazones',
    newHighScoreTitle: '¡Nuevo récord!',
    finalScoreLabel: 'Puntuación',
    highScoreLabel: 'Récord',
    roundsSurvivedLabel: 'Rondas',
    accuracyLabel: 'Precisión',
    bestStreakLabel: 'Mejor racha',
    heartsRestoredLabel: 'Curados',
    playAgainButton: 'Jugar otra vez',
    playAgainA11y: 'Empezar una nueva partida de Chart Run',
    shareRunButton: 'Compartir',
    shareRunA11y: 'Compartir puntuación de Chart Run',
    shareRunMessage: ({ formattedScore, formattedHighScore, roundsPlayed, bestStreak }) =>
      `Chart Duel — Chart Run (Supervivencia Infinita)\nPuntuación: ${formattedScore} • Récord: ${formattedHighScore}\nRondas: ${roundsPlayed} • Mejor racha: ${bestStreak}\nhttps://chartduel.app`,
  },
  trackCard: {
    anchorLabel: 'Canción base',
    challengerLabel: 'Canción retadora',
    explicitA11y: 'Contenido explícito',
    pointsBadge: (formattedPoints) => `+${formattedPoints} PTS`,
    correct: 'Correcto',
    timedOut: 'Sin tiempo',
    wrong: 'Incorrecto',
    openTrackLabel: 'Escuchar',
    openTrackA11y: (title) => `Escuchar ${title}`,
    popularityLabel: 'Popularidad',
    popularityRevealed: (popularity) => `Popularidad: ${popularity}/100`,
    popularityHidden: 'Popularidad: ???',
    vsAnchorScore: (anchorPopularity) => `vs. ${anchorPopularity}/100`,
    moreButtonTitle: 'MÁS',
    lessButtonTitle: 'MENOS',
    thanScoreSublabel: (anchorPopularity) => `que ${anchorPopularity}`,
    moreA11y: (title, anchorPopularity) =>
      `Más que ${anchorPopularity}: apostar que ${title} es más popular`,
    lessA11y: (title, anchorPopularity) =>
      `Menos que ${anchorPopularity}: apostar que ${title} es menos popular`,
    pausePreviewA11y: (title) => `Pausar adelanto de ${title}`,
    playPreviewA11y: (title) => `Reproducir adelanto de ${title}`,
    snippetPlaying: 'Sonando',
    snippetIdle: 'Adelanto',
  },
  volumeControl: {
    closeControlsA11y: 'Cerrar controles de volumen',
    openControlsA11y: (percent) => `Volumen al ${percent} por ciento, abrir controles de volumen`,
    unmuteA11y: 'Activar sonido de adelantos',
    muteA11y: 'Silenciar adelantos',
    sliderA11y: 'Volumen de adelantos',
  },
  results: {
    ranks: {
      S: {
        label: 'Rango S',
        tagline: 'Oráculo de las listas • Partida impecable',
        shortTitle: 'Oráculo de las listas',
      },
      A: {
        label: 'Rango A',
        tagline: 'Cazatalentos de platino • Instinto de élite',
        shortTitle: 'Cazatalentos de platino',
      },
      B: {
        label: 'Rango B',
        tagline: 'Creador de éxitos • Gran oído musical',
        shortTitle: 'Creador de éxitos',
      },
      C: {
        label: 'Rango C',
        tagline: 'Curador de listas • Buen ritmo',
        shortTitle: 'Curador de listas',
      },
      D: {
        label: 'Rango D',
        tagline: 'Buscador de vinilos • Inténtalo mañana',
        shortTitle: 'Buscador de vinilos',
      },
      F: {
        label: 'Rango F',
        tagline: 'Fuera de las listas • Inténtalo mañana',
        shortTitle: 'Fuera de las listas',
      },
    },
    headerComplete: (playDate) => `Duelo diario completado • ${playDate}`,
    headerCompleteShort: (playDate) => `Choque diario completado • ${playDate}`,
    categoryLabel: (category) => `Categoría: ${category}`,
    lockNotice: '1 partida por categoría/día • Bloqueado hasta mañana',
    rankBadgeWord: 'Rango',
    finalScoreLabel: 'Puntuación final',
    scoreLabel: 'Puntos',
    accuracyLabel: 'Precisión',
    comboLabel: 'Combo',
    correctCount: (correct, total) => `${correct}/${total} aciertos`,
    duelsCount: (correct, total) => `${correct}/${total} duelos`,
    avgSpeedLabel: 'Tiempo medio',
    perCardLabel: 'por carta',
    streakLabel: 'Racha diaria',
    streakBadgeLabel: (days) => (days === 1 ? 'Racha de 1 día' : `Racha de ${days} días`),
    nextDuelLabel: 'Próximo duelo',
    rankHistoryTitle: 'Historial de rangos',
    rankHistoryTotal: (count) => (count === 1 ? '1 duelo' : `${count} duelos`),
    rankHistoryYAxis: 'Veces',
    rankHistoryEmptyHint: 'Completa un Duelo Diario para registrar tus rangos S–F',
    timelineTitle: 'Resumen del mazo • Toca una carta para revisar',
    inspectCardA11y: (cardNumber) => `Revisar carta ${cardNumber}`,
    copiedToast: '¡Copiado al portapapeles!',
    clipboardFailedToast: 'No se pudo copiar automáticamente — revisa los permisos del navegador.',
    manualCopyTitle: 'Copia tu resultado manualmente',
    manualCopyHint: 'El acceso al portapapeles está restringido aquí. Selecciona el texto de abajo para copiarlo.',
    manualCopyDismissA11y: 'Cerrar cuadro de copia manual',
    copiedScorecard: '¡Resultado copiado!',
    shareResultsButton: 'Compartir resultados 📋',
    shareResultsA11y: 'Compartir resultados',
    shareResultShort: 'Compartir resultado',
    inspectCardsButton: 'Revisar cartas',
    homeButton: 'Inicio',
    switchCategoryTitle: 'Cambiar categoría de hoy',
    switchCategoryA11y: (category) => `Cambiar a la categoría ${category}`,
    moreDailyGamesTitle: 'Más juegos diarios',
    moreDailyGamesBadge: 'Siguiente',
    moreDailyGamesPlayCta: 'Jugar gratis',
    moreDailyGamesPrevA11y: 'Ver juegos diarios anteriores',
    moreDailyGamesNextA11y: 'Ver más juegos diarios',
    moreDailyGamesOpenA11y: (gameName) => `Jugar ${gameName} en una nueva pestaña`,
    roundBreakdownTitle: 'Desglose ronda por ronda',
    roundBreakdownShortTitle: 'Desglose de rondas',
    tapRowToInspect: 'Toca para revisar',
    vsSeparator: 'contra',
    inspectRoundA11y: (roundNumber, trackA, trackB) =>
      `Revisar ronda ${roundNumber}: ${trackA} contra ${trackB}`,
    pickedHigher: 'Elegiste MÁS',
    pickedLower: 'Elegiste MENOS',
    timedOut: 'Sin tiempo',
    timedOutZeroPts: 'Sin tiempo (0 pts)',
    wrongGuessZeroPts: 'Respuesta incorrecta (0 pts)',
    correct: 'Correcto',
    wrong: 'Incorrecto',
    answerPrefixShort: 'Resp.:',
    answerPrefixFull: 'Respuesta:',
    answerHigherShort: 'MÁS',
    answerLowerShort: 'MENOS',
    hitLabel: 'Acierto',
    installPromptTitle: 'Guarda Chart Duel en tu pantalla de inicio',
    installPromptBody: 'Abre el duelo diario de mañana en 1 toque para no perder tu 🔥 racha.',
    installPromptButton: 'Añadir a inicio',
    installPromptIosHint: 'Toca Compartir (↑) en Safari y elige «Añadir a pantalla de inicio».',
    installPromptDismissA11y: 'Cerrar aviso de añadir a pantalla de inicio',
    reportFeedbackButton: 'Reportar canción o enviar comentarios',
    shareModalMessage: ({ category, formattedScore, rankLabel, emojiRow, playStreakDays }) => {
      const streakLine =
        playStreakDays && playStreakDays >= 1
          ? `🔥 ${playStreakDays === 1 ? 'Racha de 1 día' : `Racha de ${playStreakDays} días`}\n`
          : '';
      return `Chart Duel Diario ⚡ [${category}]\nPuntuación: ${formattedScore} (${rankLabel})\n${streakLine}${emojiRow}\nJuega en: https://chartduelgame.com`;
    },
    shareViewMessage: ({ playDate, themeTitle, formattedScore, correctCount, total, squares }) =>
      `Chart Duel • ${playDate}\n${themeTitle}\nPuntuación: ${formattedScore} / 10.000 (${correctCount}/${total})\n${squares}`,
  },
  howToPlay: {
    title: 'Cómo jugar',
    closeA11y: 'Cerrar ventana',
    subtitle:
      'Dos canciones se enfrentan. Adivina si la Retadora (abajo) tiene más o menos popularidad que la de arriba.',
    desktopSubtitle:
      'Dos canciones se enfrentan. Adivina si la Retadora (derecha) tiene más o menos popularidad que la Base.',
    higherTitle: 'MÁS',
    higherBody: 'La Retadora (abajo) es más popular',
    desktopHigherBody: 'La Retadora (derecha) es más popular',
    lowerTitle: 'MENOS',
    lowerBody: 'La Retadora (abajo) es menos popular',
    desktopLowerBody: 'La Retadora (derecha) es menos popular',
    speedTitle: 'Temporizador de 10s con multiplicadores',
    speedBody:
      'Responde rápido para más puntos. Varios aciertos seguidos aumentan tu multiplicador de combo.',
    scoreTitle: '10 rondas • Máx. 10.000',
    scoreBody: 'Haz 10/10 para Rango S en 4 categorías diarias.',
    dailyTitle: '1 partida al día por categoría',
    dailyBody: 'Sin repeticiones, pero puedes revisar cada carta.',
    shortcutsHint: 'Teclas: ↑ / W Más • ↓ / S Menos • ← / → Revisar',
    gotItButton: 'Entendido',
  },
  tutorial: {
    badge: 'Tutorial interactivo',
    stepCounter: (current, total) => `Paso ${current} de ${total}`,
    skipButton: 'Omitir',
    skipA11y: 'Omitir tutorial interactivo',
    backButton: 'Atrás',
    nextButton: 'Siguiente',
    timerPausedBadge: 'Pausado',
    tryItHint: 'Consejo: ¡puedes tocar Adelanto ahora mismo para probarlo!',
    guessActionPrompt: '¡Pulsa MÁS o MENOS abajo para terminar el tutorial y empezar!',
    desktopGuessActionPrompt: '¡Haz clic en MÁS o MENOS (o pulsa ↑ / ↓) para terminar el tutorial y empezar!',
    steps: {
      anchor: {
        title: 'La canción base (puntuación visible)',
        body: (popularity) =>
          `Esta es tu canción de referencia. Su popularidad real (${popularity}/100) ya aparece abajo: solo usa ese número para comparar. No tienes que pulsar nada aquí.`,
      },
      snippet: {
        title: 'Adelanto de 30s (opcional)',
        body: '¿No reconoces una canción? Puedes tocar Adelanto en cualquier carta para oír 30 segundos, pero nunca es obligatorio para jugar.',
      },
      volume: {
        title: 'Volumen y silencio',
        body: 'Ajusta el volumen de los adelantos o silencia el audio en cualquier momento desde aquí.',
      },
      back: {
        title: 'Volver al inicio',
        body: 'Regresa al menú principal en cualquier momento para cambiar de categoría diaria o probar otros modos.',
      },
      progress: {
        title: 'Contador de rondas',
        body: (category, totalCards) =>
          `Sigue tu avance por los ${totalCards} duelos de la categoría ${category} de hoy.`,
      },
      scoreCombo: {
        title: 'Puntuación y multiplicador',
        body: 'Gana hasta 10.000 puntos. Los aciertos seguidos suben tu combo hasta 1,2×; un fallo lo reinicia.',
      },
      timer: {
        title: 'Temporizador de 10 segundos',
        body: 'Tienes 10 segundos por carta: responder más rápido da puntos extra. El reloj está pausado durante este tutorial.',
      },
      guess: {
        title: 'La canción retadora: MÁS o MENOS',
        body: (anchorPopularity) =>
          `Esta es la canción misteriosa que debes adivinar. ¿Su popularidad es MÁS o MENOS que el ${anchorPopularity}/100 de la base? ¡MÁS y MENOS son los únicos botones que necesitas pulsar para jugar!`,
        desktopBody: (anchorPopularity) =>
          `Esta es la canción misteriosa que debes adivinar. ¿Su popularidad es MÁS o MENOS que el ${anchorPopularity}/100 de la base? ¡MÁS (↑ / W) y MENOS (↓ / S) son los únicos botones que necesitas pulsar para jugar!`,
      },
    },
  },
  feedback: {
    title: 'Enviar comentarios',
    subtitle: 'Reporta un error, problema con una canción o idea',
    closeA11y: 'Cerrar formulario de comentarios',
    thanksTitle: '¡Gracias por tu mensaje!',
    thanksWithEmail:
      'Tus comentarios se registraron con el contexto del dispositivo. Podremos responderte al correo que indicaste.',
    thanksWithoutEmail:
      'Tus comentarios se registraron con el contexto del dispositivo para ayudarnos a mejorar Chart Duel.',
    devPreviewNote:
      'Modo de vista previa en desarrollo: añade EXPO_PUBLIC_SENTRY_DSN en .env para enviar reportes reales a tu bandeja de Sentry.',
    backButton: 'Volver a Chart Duel',
    crashAttachedNote: 'Adjuntado automáticamente a tu informe de error reciente.',
    topicLabel: 'Tema',
    topics: {
      bug: {
        label: 'Error',
        placeholder: '¿Qué falló? Indica la categoría o la carta si la recuerdas.',
      },
      idea: {
        label: 'Idea',
        placeholder: 'Comparte un modo, función o mejora que te gustaría ver en Chart Duel.',
      },
      song: {
        label: 'Canción / Lista',
        placeholder:
          '¿Viste un adelanto roto, un artista incorrecto o un duelo extraño? Cuéntanoslo.',
      },
      other: {
        label: 'Otro',
        placeholder: 'Saluda o comparte cualquier comentario sobre Chart Duel.',
      },
    },
    messageLabel: 'Mensaje',
    emailLabel: 'Tu correo electrónico (Opcional)',
    emailPlaceholder: 'tu@ejemplo.com — si deseas una respuesta',
    nameLabel: 'Nombre o usuario (Opcional)',
    namePlaceholder: 'Opcional',
    validationTooShort: 'Por favor, escribe al menos unas palabras antes de enviar.',
    validationInvalidEmail:
      'Ese correo de respuesta no parece válido — corrígelo o déjalo en blanco.',
    errorNotConnectedWithEmail:
      'Los comentarios en la app aún no están conectados. Usa el botón de correo directo de abajo.',
    errorNotConfigured:
      'Los comentarios en la app aún no están configurados. Añade EXPO_PUBLIC_SENTRY_DSN o EXPO_PUBLIC_FEEDBACK_EMAIL.',
    errorSendFailedWithEmail:
      'No se pudieron enviar tus comentarios ahora mismo. Inténtalo de nuevo o usa el botón de correo de abajo.',
    errorSendFailed:
      'No se pudieron enviar tus comentarios ahora mismo. Inténtalo de nuevo en un momento.',
    errorOpenEmailApp: (email) =>
      `No se pudo abrir tu aplicación de correo. Puedes escribir directamente a ${email}.`,
    submitA11y: 'Enviar comentarios',
    sendingButton: 'Enviando...',
    sendButton: 'Enviar comentarios',
    emailDirectA11y: (email) => `Enviar correo directo a ${email}`,
    emailDirectPrefix: 'O escribe a ',
    emailDirectSuffix: ' directamente',
    emailDefaultGreeting: 'Hola equipo de Chart Duel,',
    copyEmailButton: 'Copiar',
    copiedEmailButton: 'Copiado',
    copyEmailA11y: (email) => `Copiar dirección de correo ${email}`,
    devMailtoTip:
      'Consejo: configura EXPO_PUBLIC_FEEDBACK_EMAIL en .env para mostrar también un enlace de correo directo.',
  },
  crashFallback: {
    title: 'Algo desafinó',
    description:
      'Chart Duel encontró un error inesperado. Tu progreso diario está guardado localmente — prueba a recargar o cuéntanos qué pasó.',
    reloadA11y: 'Recargar Chart Duel',
    reloadButton: 'Recargar juego',
    reportA11y: 'Reportar lo ocurrido',
    reportButton: 'Cuéntanos qué pasó',
  },
  privacy: {
    backToHome: 'Volver a Chart Duel',
    backToHomeA11y: 'Volver a la pantalla de inicio de Chart Duel',
    badge: 'Acerca de y Privacidad',
    title: 'Chart Duel — Acerca de y Política de Privacidad',
    subtitle: 'Juego diario gratuito de trivia musical. Sin cuenta, sin anuncios y sin rastreo personal.',
    aboutTitle: '¿Qué es Chart Duel?',
    aboutBody:
      'Chart Duel es un juego diario gratuito de trivia musical donde comparas dos canciones y adivinas cuál tiene mayor popularidad en streaming global. Cada día incluye cuatro mazos de 10 rondas: General, Pop, Rap y Rock.',
    localStorageTitle: 'Qué se guarda en tu dispositivo',
    localStorageBody:
      'Chart Duel no requiere cuenta ni inicio de sesión. Tu progreso diario, puntuaciones, volumen e idioma se guardan localmente en tu navegador (localStorage) y permanecen en tu dispositivo.',
    monitoringTitle: 'Diagnóstico de errores y fiabilidad',
    monitoringBody:
      'Para corregir errores y adelantos rotos, Chart Duel usa Sentry sin recopilar datos personales por defecto (sendDefaultPii: false) y con un identificador anónimo aleatorio. Si envías comentarios, solo se envían los datos que tú escribas.',
    mediaTitle: 'Adelantos musicales y portadas',
    mediaBody:
      'Los metadatos de canciones, portadas y adelantos de 30 segundos se cargan desde catálogos musicales públicos (Deezer, Spotify y Apple iTunes). Chart Duel nunca vende datos ni usa redes publicitarias de terceros.',
    permissionsTitle: 'Permisos del navegador',
    permissionsBody:
      'Chart Duel nunca solicita acceso a tu cámara, micrófono, ubicación ni archivos locales. El portapapeles solo se usa cuando tocas Compartir resultados, con copia manual si está restringido.',
    contactTitle: '¿Preguntas o comentarios?',
    contactBody:
      '¿Tienes alguna duda de privacidad, viste un problema con una canción o quieres contactar con el creador? Envía un mensaje con el formulario integrado.',
    contactButton: 'Enviar comentarios',
    lastUpdated: 'Última actualización: diciembre de 2026',
  },
  friendDuel: {
    screenTitle: 'Duelo con amigos',
    screenSubtitle: (maxPlayers, matchups) => `Hasta ${maxPlayers} jugadores • ${matchups} duelos`,
    defaultHostName: 'Anfitrión',
    leavePartyA11y: 'Salir de la sala y volver al inicio',
    creatingPartyTitle: 'Creando sala...',
    loadingPartyTitle: 'Cargando sala...',
    loadingPartySubtitle: 'Conectando con tu sala en vivo',
    joinHostPartyTitle: (hostName) => `Únete a la sala de ${hostName}`,
    joinOrHostTitle: 'Unirse a un duelo',
    previewLobbySubtitle: (current, max) => `${current}/${max} jugadores en sala • Ingresa tu apodo`,
    previewAlreadyStarted: 'Este duelo ya comenzó — espera a que el anfitrión vuelva a la sala.',
    previewRoundFinished: 'Esta partida acaba de terminar — espera a que el anfitrión vuelva a la sala.',
    previewRoomFull: 'Esta sala está llena en este momento.',
    joinCodeSubtitle: 'Ingresa el código de 6 caracteres del anfitrión o escanea su código QR.',
    kickedNotice: 'El anfitrión te retiró de la sala.',
    roomCodeLabel: 'Código de sala',
    yourNicknameLabel: 'Tu apodo',
    nicknamePlaceholder: 'ej. Alex',
    joinLobbyCta: 'Unirse a la sala',
    scanToJoinBadge: 'ESCANEA PARA UNIRTE',
    matchupsRuleBadge: (count) => `${count} duelos • 10s`,
    scanInstructions: 'Tus amigos pueden escanear este QR con la cámara del teléfono para entrar.',
    copyInviteLink: 'Copiar enlace',
    copyCodeLabel: 'Copiar código',
    copyCodeA11y: 'Copiar código de sala',
    linkCopied: '¡Copiado!',
    copyInviteA11y: 'Copiar enlace de invitación',
    lobbyMembersTitle: 'Jugadores en sala',
    playerCountLabel: (current, max) => `${current} / ${max} Jugadores`,
    saveButton: 'Guardar',
    saveNameA11y: 'Guardar apodo',
    cancelEditA11y: 'Cancelar edición',
    hostBadge: 'Anfitrión',
    youBadge: 'Tú',
    editNameA11y: 'Editar tu apodo',
    kickPlayerA11y: (name) => `Expulsar a ${name} de la sala`,
    addBotCta: '+ Añadir bot',
    botDifficultyLabel: 'Dificultad',
    editBotDifficultyA11y: (name) => `Ajustar la dificultad de ${name}`,
    botDifficulties: {
      easy: 'Fácil',
      medium: 'Medio',
      hard: 'Difícil',
    },
    waitingForFirstFriend: 'Esperando a que tus amigos escaneen el código QR...',
    openSlotsHint: (remaining) => `Queda${remaining === 1 ? '' : 'n'} ${remaining} lugar${remaining === 1 ? '' : 'es'} libre${remaining === 1 ? '' : 's'}`,
    startDuelCta: 'Iniciar duelo',
    startingDuelLabel: 'Cargando 25 duelos...',
    readyToStartHint: (playerCount, matchups) =>
      `Los ${playerCount} jugadores competirán en ${matchups} duelos nuevos.`,
    needTwoPlayersHint: (minPlayers) =>
      `Se necesitan al menos ${minPlayers} jugadores en la sala para empezar.`,
    waitingForHostStart: (hostName) => `Esperando a que ${hostName} inicie el duelo...`,
    guestReadySubtext: (matchups) => `Prepárate para ${matchups} duelos (10s cada uno).`,
    getReadyTitle: '¡El duelo comienza!',
    activeMatchupHeader: (current, total) => `Duelo ${current}/${total}`,
    countdownSubtitle: (matchups) => `${matchups} duelos • 10,0s por duelo • Gana el puntaje más alto`,
    liveFriendsFinished: (finished, total) => `${finished}/${total} listos`,
    gameRoundBadge: (roundNumber) => `Duelo con amigos • Partida #${roundNumber}`,
    verifyingScoreTitle: 'Verificando tu puntaje...',
    waitingForFinishersTitle: (remaining) =>
      `Esperando a ${remaining} amigo${remaining === 1 ? '' : 's'} más...`,
    currentStandingLine: (rank, total, formattedScore) =>
      `Posición actual #${rank} de ${total} con ${formattedScore} pts`,
    youWonBanner: '¡GANASTE!',
    tiedFirstBanner: '¡EMPATE EN 1.º!',
    winnerSubline: (rank, total, formattedScore) =>
      `Quedaste #${rank} de ${total} jugadores con ${formattedScore} pts`,
    youLostBanner: 'PERDISTE',
    loserSubline: ({ rank, totalPlayers, pointsBehind, winnerName }) =>
      `Quedaste #${rank} de ${totalPlayers} • a ${pointsBehind} pts de ${winnerName}`,
    yourRankLabel: 'Tu puesto',
    yourScoreLabel: 'Tu puntaje',
    leaderboardTitle: 'Clasificación',
    finishedCounter: (finished, total) => `${finished}/${total} terminaron`,
    playingStatus: 'Jugando...',
    stillPlayingMatchup: (current, total) => `Duelo ${current}/${total}`,
    correctShort: 'aciertos',
    winnerTag: 'Ganador',
    ptsSuffix: 'pts',
    finalizeNowCta: 'Finalizar espera y cerrar resultados',
    playNewGameCta: 'Jugar nueva partida',
    startingNewGameLabel: 'Cargando 25 duelos nuevos...',
    backToLobbyCta: 'Volver a la sala (QR y bots)',
    waitUntilRoundFinishedHint:
      'Espera a que todos terminen (o cierra los resultados arriba) antes de iniciar otra partida.',
    hostDisconnectedNotice: (hostName) => `Parece que ${hostName} se desconectó.`,
    claimHostCta: 'Tomar control de anfitrión',
    requiresTwoPlayersResults: (minPlayers) =>
      `Se necesitan al menos ${minPlayers} jugadores para jugar: vuelve a la sala para invitar amigos o añadir bots.`,
    waitingForHostNewGame: (hostName) =>
      `Esperando a que ${hostName} inicie una nueva partida con 25 canciones nuevas...`,
    shareStandingsCta: 'Compartir tabla',
    standingsCopied: '¡Copiado!',
    shareStandingsText: ({ roundNumber, lines }) =>
      `🎵 Chart Duel — Duelo con amigos (Partida #${roundNumber})\n${lines}\nJuega en chartduelgame.com`,
  },
};

const fr: TranslationDictionary = {
  meta: {
    documentTitle: 'Chart Duel — Le duel quotidien de popularité musicale',
  },
  languageSelector: {
    menuTitle: 'Langue',
    triggerA11y: (languageName) => `Langue : ${languageName}. Changer la langue de l'application`,
    optionA11y: (languageName, selected) =>
      selected ? `${languageName}, sélectionnée` : `Passer la langue en ${languageName}`,
  },
  categories: {
    general: {
      label: 'Général',
      subtitle: 'Succès tous genres confondus',
    },
    pop: {
      label: 'Pop',
      subtitle: 'Hymnes pop au sommet des classements',
    },
    rap: {
      label: 'Rap',
      subtitle: 'Poids lourds du hip-hop et du rap',
    },
    rock: {
      label: 'Rock',
      subtitle: 'Classiques et hymnes rock cultes',
    },
  },
  home: {
    logoA11y: 'Logo Chart Duel',
    tagline: 'Le duel quotidien de popularité musicale',
    howToPlayA11y: 'Comment jouer',
    categoryBadge: (category) => `Catégorie : ${category}`,
    statusDone: (formattedScore) => `TERMINÉ • ${formattedScore} PTS`,
    statusInProgress: (current, total) => `Carte ${current}/${total}`,
    statusReady: 'Prêt à jouer',
    streakDaysBadge: (days) => (days === 1 ? 'Série de 1 jour' : `Série de ${days} jours`),
    streakKeepAliveHint: "Joue aujourd'hui pour la garder",
    nextDuelCountdown: (countdown) => `Prochain dans ${countdown}`,
    dailyDuelTitle: (category) => `Duel quotidien - ${category}`,
    completedDescription: (category) =>
      `Vous avez terminé le duel ${category} du jour. Les nouvelles parties sont verrouillées jusqu'à demain, mais vous pouvez consulter chaque duel.`,
    readyDescription: (subtitle) =>
      `${subtitle}. Remportez 10 duels en 10 secondes par carte et montez votre combo jusqu'à 1,2x.`,
    chooseCategory: 'Choisir une catégorie',
    playedToday: (completed, total) => `${completed}/${total} jouées aujourd'hui`,
    categoryTabA11y: (category, completed) =>
      completed ? `Catégorie ${category}, terminée` : `Catégorie ${category}`,
    inspectDuelCta: (category) => `Voir le duel ${category}`,
    resumeDuelCta: (category) => `Reprendre le duel ${category}`,
    playDuelCta: (category) => `Jouer au duel ${category}`,
    comingSoon: 'BIENTÔT',
    qrModeTitle: 'Duel entre amis',
    qrModeDescription:
      "Créez un salon QR en direct, invitez vos amis sur leur téléphone et affrontez-vous sur 25 manches. Le meilleur score l'emporte !",
    friendDuelBadge: 'SALON QR',
    friendDuelPlayersBadge: '2–8 Joueurs',
    friendDuelHostCta: 'Créer un salon',
    friendDuelJoinCta: 'Rejoindre',
    infiniteModeTitle: 'Chart Run - Survie Infinie',
    infiniteModeDescription:
      'Survie illimitée tous genres avec 3 cœurs, sans chrono et des écarts de plus en plus serrés. Gagnez 1 cœur toutes les 5 bonnes réponses.',
    infiniteBadge: 'JEU ILLIMITÉ',
    infiniteHighScore: (formattedScore) => `Record : ${formattedScore}`,
    infinitePlayCta: 'Jouer à Chart Run',
    infiniteResumeCta: 'Reprendre la partie',
    feedbackBannerA11y: 'Envoyer un avis ou signaler un problème',
    feedbackBannerTitle: 'Envoyer un avis ou signaler un problème',
    feedbackBannerSubtitle:
      'Partagez vos idées, problèmes de titres ou anomalies directement avec le créateur',
    feedbackBannerAction: 'Écrire',
    privacyLinkLabel: 'À propos et Confidentialité',
    privacyLinkA11y: 'Consulter la page À propos et la politique de confidentialité de Chart Duel',
    followChartDuelLabel: 'Suivre Chart Duel',
    socialOpenA11y: (platform, handle) => `Suivre Chart Duel sur ${platform} (${handle})`,
    scrollDownA11y: 'Faites défiler vers le bas pour voir plus',
  },
  daily: {
    backToHomeA11y: "Retour à l'accueil",
    inspectCardHeader: (current, total) => `Aperçu ${current}/${total}`,
    activeCardHeader: (current, total) => `Carte ${current}/${total}`,
    viewSummaryA11y: 'Voir le résumé des résultats',
    summaryScore: (formattedScore) => `Résumé • ${formattedScore}`,
    categoryLabel: (category) => `Catégorie : ${category}`,
    completedReviewBadge: 'Terminé • Consultation',
    inspectCardA11y: (cardNumber) => `Voir la carte ${cardNumber}`,
    loadingTitle: (category) => `Chargement de la série ${category}...`,
    loadingSubtitle: 'Récupération des titres, pochettes et extraits audio',
    loadErrorTitle: (category) => `Impossible de charger la série ${category} du jour`,
    loadErrorHttp: (category, status) =>
      `Impossible de charger la série ${category} du jour (HTTP ${status}).`,
    loadErrorNetwork: 'Erreur réseau lors de la récupération des titres du jour.',
    loadErrorFallback: "Aucun titre renvoyé par l'API musicale quotidienne.",
    retryLoadA11y: 'Réessayer de charger la série',
    retryLoadCta: 'Réessayer',
    vsBadge: 'CONTRE',
    playShortcuts: 'Raccourcis : ↑ / W / Z pour PLUS • ↓ / S pour MOINS',
    yourPickLabel: 'Votre choix',
    answerLabel: 'Réponse',
    speedLabel: 'Vitesse',
    pickMore: 'PLUS 📈',
    pickLess: 'MOINS 📉',
    pickTimedOut: 'Temps écoulé ⏱️',
    prevButton: 'Préc.',
    prevCardA11y: 'Carte précédente',
    resultsButton: 'Résultats',
    openResultsA11y: 'Ouvrir le résumé des résultats',
    nextButton: 'Suiv.',
    nextCardA11y: 'Carte suivante',
    inspectShortcuts: 'Raccourcis : ← / A / Q Préc. • → / D Suiv. • R Résumé',
  },
  chartRun: {
    modeBadge: 'Survie Tous Genres',
    roundHeader: (roundNumber) => `Manche #${roundNumber}`,
    scoreLabel: 'Score',
    bestLabel: (formattedScore) => `Record ${formattedScore}`,
    newBestBadge: 'NOUVEAU RECORD',
    heartsA11y: (hearts, maxHearts) => `${hearts} cœurs sur ${maxHearts} restants`,
    heartRecoveryLabel: (current, target) => `${current}/${target} pour soigner`,
    heartRestoredToast: '+1 Cœur !',
    goldHeartEarnedToast: '+1 Cœur doré !',
    heartLostToast: '-1 Cœur',
    fullHeartsLabel: 'Vie complète',
    maxHeartsLabel: 'Cœurs max',
    difficultyTiers: {
      warmup: 'Échauffement',
      rising: 'Montée en tension',
      veteran: 'Vétéran',
      tight: 'Duel serré',
      razor: 'Sur le fil',
      sudden: 'Marge infime',
    },
    loadingTitle: 'Chargement de Chart Run...',
    loadingSubtitle: 'Sélection de nouveaux titres à travers les classements mondiaux',
    loadingNextBatchTitle: 'Chargement de la vague suivante...',
    loadErrorTitle: 'Impossible de charger Chart Run',
    loadErrorHttp: (status) => `Impossible de charger les titres de Chart Run (HTTP ${status}).`,
    loadErrorNetwork: 'Erreur réseau lors de la récupération de nouveaux titres.',
    loadErrorFallback: 'Aucun titre renvoyé pour Chart Run pour le moment.',
    gameOverBadge: 'Partie terminée',
    gameOverTitle: 'Plus de cœurs',
    newHighScoreTitle: 'Nouveau record !',
    finalScoreLabel: 'Score',
    highScoreLabel: 'Record',
    roundsSurvivedLabel: 'Manches',
    accuracyLabel: 'Précision',
    bestStreakLabel: 'Meilleure série',
    heartsRestoredLabel: 'Soignés',
    playAgainButton: 'Rejouer',
    playAgainA11y: 'Lancer une nouvelle partie de Chart Run',
    shareRunButton: 'Partager',
    shareRunA11y: 'Partager le score de Chart Run',
    shareRunMessage: ({ formattedScore, formattedHighScore, roundsPlayed, bestStreak }) =>
      `Chart Duel — Chart Run (Survie Infinie)\nScore : ${formattedScore} • Record : ${formattedHighScore}\nManches : ${roundsPlayed} • Meilleure série : ${bestStreak}\nhttps://chartduel.app`,
  },
  trackCard: {
    anchorLabel: 'Titre de référence',
    challengerLabel: 'Titre adversaire',
    explicitA11y: 'Contenu explicite',
    pointsBadge: (formattedPoints) => `+${formattedPoints} PTS`,
    correct: 'Juste',
    timedOut: 'Temps écoulé',
    wrong: 'Incorrect',
    openTrackLabel: 'Écouter',
    openTrackA11y: (title) => `Écouter ${title}`,
    popularityLabel: 'Popularité',
    popularityRevealed: (popularity) => `Popularité : ${popularity}/100`,
    popularityHidden: 'Popularité : ???',
    vsAnchorScore: (anchorPopularity) => `vs ${anchorPopularity}/100`,
    moreButtonTitle: 'PLUS',
    lessButtonTitle: 'MOINS',
    thanScoreSublabel: (anchorPopularity) => `que ${anchorPopularity}`,
    moreA11y: (title, anchorPopularity) =>
      `Plus que ${anchorPopularity} : deviner que ${title} est plus populaire`,
    lessA11y: (title, anchorPopularity) =>
      `Moins que ${anchorPopularity} : deviner que ${title} est moins populaire`,
    pausePreviewA11y: (title) => `Mettre en pause l'extrait de ${title}`,
    playPreviewA11y: (title) => `Écouter l'extrait de ${title}`,
    snippetPlaying: 'En cours',
    snippetIdle: 'Extrait',
  },
  volumeControl: {
    closeControlsA11y: 'Fermer les contrôles de volume',
    openControlsA11y: (percent) => `Volume à ${percent} pour cent, ouvrir les contrôles de volume`,
    unmuteA11y: 'Réactiver le son des extraits',
    muteA11y: 'Couper le son des extraits',
    sliderA11y: 'Volume des extraits',
  },
  results: {
    ranks: {
      S: {
        label: 'Rang S',
        tagline: 'Oracle des classements • Parcours sans faute',
        shortTitle: 'Oracle des classements',
      },
      A: {
        label: 'Rang A',
        tagline: "Dénicheur Platine • Instinct d'élite",
        shortTitle: 'Dénicheur Platine',
      },
      B: {
        label: 'Rang B',
        tagline: 'Faiseur de tubes • Fin connaisseur',
        shortTitle: 'Faiseur de tubes',
      },
      C: {
        label: 'Rang C',
        tagline: 'Sélecteur musical • Rythme solide',
        shortTitle: 'Sélecteur musical',
      },
      D: {
        label: 'Rang D',
        tagline: 'Chineur de vinyles • À demain',
        shortTitle: 'Chineur de vinyles',
      },
      F: {
        label: 'Rang F',
        tagline: 'Hors classement • Retentez demain',
        shortTitle: 'Hors classement',
      },
    },
    headerComplete: (playDate) => `Duel quotidien terminé • ${playDate}`,
    headerCompleteShort: (playDate) => `Duel du jour terminé • ${playDate}`,
    categoryLabel: (category) => `Catégorie : ${category}`,
    lockNotice: "1 partie par catégorie/jour • Verrouillé jusqu'à demain",
    rankBadgeWord: 'Rang',
    finalScoreLabel: 'Score final',
    scoreLabel: 'Score',
    accuracyLabel: 'Précision',
    comboLabel: 'Combo',
    correctCount: (correct, total) => `${correct}/${total} bonnes réponses`,
    duelsCount: (correct, total) => `${correct}/${total} duels`,
    avgSpeedLabel: 'Vitesse moy.',
    perCardLabel: 'par carte',
    streakLabel: 'Série quotidienne',
    streakBadgeLabel: (days) => (days === 1 ? 'Série de 1 jour' : `Série de ${days} jours`),
    nextDuelLabel: 'Prochain duel',
    rankHistoryTitle: 'Historique des rangs',
    rankHistoryTotal: (count) => (count === 1 ? '1 duel' : `${count} duels`),
    rankHistoryYAxis: 'Duels',
    rankHistoryEmptyHint: 'Terminez un Duel Quotidien pour suivre vos rangs S–F',
    timelineTitle: 'Chronologie des cartes • Touchez une carte pour voir',
    inspectCardA11y: (cardNumber) => `Voir la carte ${cardNumber}`,
    copiedToast: 'Copié dans le presse-papiers !',
    clipboardFailedToast: 'Impossible de copier automatiquement — vérifiez les permissions du navigateur.',
    manualCopyTitle: 'Copiez votre score manuellement',
    manualCopyHint: 'Le presse-papiers est restreint ici. Sélectionnez le texte ci-dessous pour le copier.',
    manualCopyDismissA11y: 'Fermer la zone de copie manuelle',
    copiedScorecard: 'Score copié !',
    shareResultsButton: 'Partager les résultats 📋',
    shareResultsA11y: 'Partager les résultats',
    shareResultShort: 'Partager le résultat',
    inspectCardsButton: 'Voir les cartes',
    homeButton: 'Accueil',
    switchCategoryTitle: 'Changer la catégorie du jour',
    switchCategoryA11y: (category) => `Passer à la catégorie ${category}`,
    moreDailyGamesTitle: 'Plus de jeux quotidiens',
    moreDailyGamesBadge: 'À tester',
    moreDailyGamesPlayCta: 'Jouer gratuit',
    moreDailyGamesPrevA11y: 'Voir les jeux précédents',
    moreDailyGamesNextA11y: 'Voir plus de jeux quotidiens',
    moreDailyGamesOpenA11y: (gameName) => `Jouer à ${gameName} dans un nouvel onglet`,
    roundBreakdownTitle: 'Détail manche par manche',
    roundBreakdownShortTitle: 'Détail des manches',
    tapRowToInspect: 'Touchez pour voir',
    vsSeparator: 'contre',
    inspectRoundA11y: (roundNumber, trackA, trackB) =>
      `Voir la manche ${roundNumber} : ${trackA} contre ${trackB}`,
    pickedHigher: 'Choisi PLUS',
    pickedLower: 'Choisi MOINS',
    timedOut: 'Temps écoulé',
    timedOutZeroPts: 'Temps écoulé (0 pt)',
    wrongGuessZeroPts: 'Mauvaise réponse (0 pt)',
    correct: 'Juste',
    wrong: 'Incorrect',
    answerPrefixShort: 'Rép. :',
    answerPrefixFull: 'Réponse :',
    answerHigherShort: 'PLUS',
    answerLowerShort: 'MOINS',
    hitLabel: 'Réussi',
    installPromptTitle: "Ajouter Chart Duel à l'écran d'accueil",
    installPromptBody:
      'Lancez le duel de demain en 1 clic pour ne jamais perdre votre 🔥 série.',
    installPromptButton: "Ajouter à l'écran d'accueil",
    installPromptIosHint: "Touchez Partager (↑) dans Safari, puis « Sur l'écran d'accueil ».",
    installPromptDismissA11y: "Fermer la suggestion d'ajout à l'écran d'accueil",
    reportFeedbackButton: 'Signaler un titre ou envoyer un avis',
    shareModalMessage: ({ category, formattedScore, rankLabel, emojiRow, playStreakDays }) => {
      const streakLine =
        playStreakDays && playStreakDays >= 1
          ? `🔥 ${playStreakDays === 1 ? 'Série de 1 jour' : `Série de ${playStreakDays} jours`}\n`
          : '';
      return `Chart Duel Quotidien ⚡ [${category}]\nScore : ${formattedScore} (${rankLabel})\n${streakLine}${emojiRow}\nJouez sur : https://chartduelgame.com`;
    },
    shareViewMessage: ({ playDate, themeTitle, formattedScore, correctCount, total, squares }) =>
      `Chart Duel • ${playDate}\n${themeTitle}\nScore : ${formattedScore} / 10 000 (${correctCount}/${total})\n${squares}`,
  },
  howToPlay: {
    title: 'Comment jouer',
    closeA11y: 'Fermer la fenêtre',
    subtitle:
      'Deux titres s’affrontent. Devinez si le titre adversaire (en bas) est plus ou moins populaire que celui du haut.',
    desktopSubtitle:
      'Deux titres s’affrontent. Devinez si le titre adversaire (à droite) est plus ou moins populaire que la référence.',
    higherTitle: 'PLUS',
    higherBody: 'Le titre adversaire (en bas) est plus populaire',
    desktopHigherBody: 'Le titre adversaire (à droite) est plus populaire',
    lowerTitle: 'MOINS',
    lowerBody: 'Le titre adversaire (en bas) est moins populaire',
    desktopLowerBody: 'Le titre adversaire (à droite) est moins populaire',
    speedTitle: 'Chrono de 10 s avec multiplicateurs',
    speedBody:
      'Répondez vite pour plus de points. Les bonnes réponses d’affilée augmentent votre multiplicateur de combo.',
    scoreTitle: '10 manches • Max 10 000',
    scoreBody: 'Faites 10/10 pour le Rang S dans 4 catégories quotidiennes.',
    dailyTitle: '1 partie par jour et catégorie',
    dailyBody: 'Pas de reprise, mais chaque carte reste consultable.',
    shortcutsHint: 'Touches : ↑ / W / Z Plus • ↓ / S Moins • ← / → Revoir',
    gotItButton: 'Compris',
  },
  tutorial: {
    badge: 'Tutoriel interactif',
    stepCounter: (current, total) => `Étape ${current} sur ${total}`,
    skipButton: 'Passer',
    skipA11y: 'Passer le tutoriel interactif',
    backButton: 'Retour',
    nextButton: 'Suivant',
    timerPausedBadge: 'En pause',
    tryItHint: 'Astuce : appuyez sur Extrait dès maintenant pour essayer !',
    guessActionPrompt: 'Appuyez sur PLUS ou MOINS ci-dessous pour terminer le tutoriel et commencer !',
    desktopGuessActionPrompt: 'Cliquez sur PLUS ou MOINS (ou ↑ / ↓) pour terminer le tutoriel et commencer !',
    steps: {
      anchor: {
        title: 'Le titre de référence (score connu)',
        body: (popularity) =>
          `C’est votre titre repère. Son vrai score de popularité (${popularity}/100) est déjà affiché en bas : servez-vous-en simplement pour comparer. Vous n’avez rien à appuyer ici.`,
      },
      snippet: {
        title: 'Extrait de 30 s (optionnel)',
        body: 'Un doute sur un morceau ? Vous pouvez appuyer sur Extrait pour écouter 30 secondes, mais ce n’est jamais obligatoire pour jouer.',
      },
      volume: {
        title: 'Volume et muet',
        body: 'Réglez le volume des extraits musicaux ou coupez le son à tout moment ici.',
      },
      back: {
        title: 'Retour à l’accueil',
        body: 'Revenez à l’accueil à tout moment pour changer de catégorie du jour ou essayer un autre mode.',
      },
      progress: {
        title: 'Compteur de manches',
        body: (category, totalCards) =>
          `Suivez votre progression sur les ${totalCards} duels de la catégorie ${category} du jour.`,
      },
      scoreCombo: {
        title: 'Score et multiplicateur',
        body: 'Visez jusqu’à 10 000 points. Les bonnes réponses d’affilée augmentent votre combo jusqu’à 1,2× ; une erreur le réinitialise.',
      },
      timer: {
        title: 'Chrono de 10 secondes',
        body: 'Vous avez 10 secondes par carte : répondre vite rapporte plus de points ! Le chrono est en pause pendant ce tutoriel.',
      },
      guess: {
        title: 'Le titre adversaire : PLUS ou MOINS',
        body: (anchorPopularity) =>
          `C’est le titre mystère à deviner. Sa popularité est-elle PLUS ou MOINS élevée que le ${anchorPopularity}/100 de la référence ? PLUS et MOINS sont les seuls boutons sur lesquels vous devez appuyer pour jouer !`,
        desktopBody: (anchorPopularity) =>
          `C’est le titre mystère à deviner. Sa popularité est-elle PLUS ou MOINS élevée que le ${anchorPopularity}/100 de la référence ? PLUS (↑ / Z) et MOINS (↓ / S) sont les seuls boutons sur lesquels vous devez appuyer pour jouer !`,
      },
    },
  },
  feedback: {
    title: 'Envoyer un avis',
    subtitle: 'Signalez un problème, un souci de titre ou une idée',
    closeA11y: "Fermer la fenêtre d'avis",
    thanksTitle: 'Merci pour votre message !',
    thanksWithEmail:
      "Votre avis a été enregistré avec les informations de l'appareil. Nous pourrons vous répondre à l'adresse indiquée.",
    thanksWithoutEmail:
      "Votre avis a été enregistré avec les informations de l'appareil afin d'améliorer Chart Duel.",
    devPreviewNote:
      'Mode aperçu développement : ajoutez EXPO_PUBLIC_SENTRY_DSN dans .env pour envoyer les rapports en direct vers votre boîte Sentry.',
    backButton: 'Retour à Chart Duel',
    crashAttachedNote: 'Joint automatiquement à votre dernier rapport de plantage.',
    topicLabel: 'Sujet',
    topics: {
      bug: {
        label: 'Problème',
        placeholder: 'Que s’est-il passé ? Mentionnez la catégorie ou la carte si vous vous en souvenez.',
      },
      idea: {
        label: 'Idée',
        placeholder:
          'Partagez un mode, une fonctionnalité ou une amélioration que vous aimeriez voir dans Chart Duel.',
      },
      song: {
        label: 'Titre / Classement',
        placeholder:
          'Un extrait cassé, un mauvais artiste ou un duel étrange ? Faites-le-nous savoir.',
      },
      other: {
        label: 'Autre',
        placeholder: 'Dites bonjour ou partagez vos impressions sur Chart Duel.',
      },
    },
    messageLabel: 'Message',
    emailLabel: 'Votre e-mail (Optionnel)',
    emailPlaceholder: 'vous@exemple.com — si vous souhaitez une réponse',
    nameLabel: 'Nom ou pseudo (Optionnel)',
    namePlaceholder: 'Optionnel',
    validationTooShort: 'Veuillez saisir au moins quelques mots avant d’envoyer.',
    validationInvalidEmail:
      'Cette adresse e-mail semble invalide — corrigez-la ou laissez le champ vide.',
    errorNotConnectedWithEmail:
      "L'envoi d'avis dans l'application n'est pas encore connecté. Utilisez le bouton e-mail direct ci-dessous.",
    errorNotConfigured:
      "L'envoi d'avis dans l'application n'est pas encore configuré. Ajoutez EXPO_PUBLIC_SENTRY_DSN ou EXPO_PUBLIC_FEEDBACK_EMAIL.",
    errorSendFailedWithEmail:
      "Impossible d'envoyer votre avis pour le moment. Réessayez ou utilisez le bouton e-mail ci-dessous.",
    errorSendFailed:
      "Impossible d'envoyer votre avis pour le moment. Veuillez réessayer dans un instant.",
    errorOpenEmailApp: (email) =>
      `Impossible d'ouvrir votre application e-mail. Vous pouvez écrire directement à ${email}.`,
    submitA11y: "Envoyer l'avis",
    sendingButton: 'Envoi...',
    sendButton: 'Envoyer un avis',
    emailDirectA11y: (email) => `Envoyer un e-mail directement à ${email}`,
    emailDirectPrefix: 'Ou écrivez directement à ',
    emailDirectSuffix: '',
    emailDefaultGreeting: "Bonjour l'équipe Chart Duel,",
    copyEmailButton: 'Copier',
    copiedEmailButton: 'Copié',
    copyEmailA11y: (email) => `Copier l'adresse e-mail ${email}`,
    devMailtoTip:
      'Astuce : définissez EXPO_PUBLIC_FEEDBACK_EMAIL dans .env pour afficher aussi un lien de messagerie direct.',
  },
  crashFallback: {
    title: "Une fausse note s'est produite",
    description:
      'Chart Duel a rencontré une erreur inattendue. Votre progression quotidienne est enregistrée localement — essayez de recharger ou dites-nous ce qui s’est passé.',
    reloadA11y: 'Recharger Chart Duel',
    reloadButton: 'Recharger le jeu',
    reportA11y: 'Signaler ce qui s’est passé',
    reportButton: 'Dites-nous ce qui s’est passé',
  },
  privacy: {
    backToHome: 'Retour à Chart Duel',
    backToHomeA11y: "Retourner à l'écran d'accueil de Chart Duel",
    badge: 'À propos et Confidentialité',
    title: 'Chart Duel — À propos et Confidentialité',
    subtitle: 'Jeu quotidien gratuit de culture musicale. Sans compte, sans publicité et sans suivi personnel.',
    aboutTitle: "Qu'est-ce que Chart Duel ?",
    aboutBody:
      "Chart Duel est un jeu quotidien gratuit où vous comparez deux chansons pour deviner laquelle a la plus forte popularité mondiale en streaming. Chaque jour propose quatre séries de 10 manches : Général, Pop, Rap et Rock.",
    localStorageTitle: 'Ce qui reste sur votre appareil',
    localStorageBody:
      'Chart Duel ne demande aucun compte ni connexion. Votre progression du jour, vos scores, votre volume audio et votre langue sont enregistrés localement dans votre navigateur (localStorage) sur votre appareil.',
    monitoringTitle: 'Diagnostics de fiabilité',
    monitoringBody:
      "Pour corriger les bugs et les extraits défectueux, Chart Duel utilise Sentry sans collecte de données personnelles par défaut (sendDefaultPii: false) avec un identifiant anonyme aléatoire. Si vous envoyez un avis, seules les informations que vous saisissez sont transmises.",
    mediaTitle: 'Extraits audio et pochettes',
    mediaBody:
      "Les informations des titres, pochettes d'album et extraits de 30 secondes proviennent de catalogues musicaux publics (Deezer, Spotify et Apple iTunes). Chart Duel ne vend jamais vos données et n'affiche aucune régie publicitaire.",
    permissionsTitle: 'Autorisations du navigateur',
    permissionsBody:
      "Chart Duel ne demande jamais l'accès à votre caméra, microphone, position ou fichiers locaux. Le presse-papiers est utilisé uniquement lorsque vous touchez Partager les résultats, avec une option de copie manuelle si l'accès est restreint.",
    contactTitle: 'Des questions ou un avis ?',
    contactBody:
      "Une question sur la confidentialité, un souci de chanson ou un message pour le créateur ? Utilisez le formulaire d'avis intégré à tout moment.",
    contactButton: 'Envoyer un avis',
    lastUpdated: 'Dernière mise à jour : décembre 2026',
  },
  friendDuel: {
    screenTitle: 'Duel entre amis',
    screenSubtitle: (maxPlayers, matchups) => `Jusqu'à ${maxPlayers} joueurs • ${matchups} manches`,
    defaultHostName: 'Hôte',
    leavePartyA11y: "Quitter le salon et retourner à l'accueil",
    creatingPartyTitle: 'Création du salon...',
    loadingPartyTitle: 'Chargement du salon...',
    loadingPartySubtitle: 'Connexion à votre salon en direct',
    joinHostPartyTitle: (hostName) => `Rejoindre le salon de ${hostName}`,
    joinOrHostTitle: 'Rejoindre un duel',
    previewLobbySubtitle: (current, max) => `${current}/${max} joueurs dans le salon • Entrez votre pseudo`,
    previewAlreadyStarted: "Ce duel a déjà commencé — attendez que l'hôte retourne au salon.",
    previewRoundFinished: "Cette partie vient de se terminer — attendez que l'hôte retourne au salon.",
    previewRoomFull: 'Ce salon est actuellement complet.',
    joinCodeSubtitle: "Saisissez le code à 6 caractères de l'hôte ou scannez son QR code.",
    kickedNotice: "Vous avez été retiré du salon par l'hôte.",
    roomCodeLabel: 'Code du salon',
    yourNicknameLabel: 'Votre pseudo',
    nicknamePlaceholder: 'ex. Alex',
    joinLobbyCta: 'Rejoindre le salon',
    scanToJoinBadge: 'SCANNEZ POUR REJOINDRE',
    matchupsRuleBadge: (count) => `${count} manches • 10s`,
    scanInstructions: 'Vos amis peuvent scanner ce QR code avec la caméra de leur téléphone.',
    copyInviteLink: 'Copier le lien',
    copyCodeLabel: 'Copier le code',
    copyCodeA11y: 'Copier le code du salon',
    linkCopied: 'Copié !',
    copyInviteA11y: "Copier le lien d'invitation",
    lobbyMembersTitle: 'Joueurs du salon',
    playerCountLabel: (current, max) => `${current} / ${max} Joueurs`,
    saveButton: 'Valider',
    saveNameA11y: 'Enregistrer le pseudo',
    cancelEditA11y: 'Annuler la modification',
    hostBadge: 'Hôte',
    youBadge: 'Vous',
    editNameA11y: 'Modifier votre pseudo',
    kickPlayerA11y: (name) => `Retirer ${name} du salon`,
    addBotCta: '+ Ajouter un bot',
    botDifficultyLabel: 'Difficulté',
    editBotDifficultyA11y: (name) => `Ajuster la difficulté de ${name}`,
    botDifficulties: {
      easy: 'Facile',
      medium: 'Moyen',
      hard: 'Difficile',
    },
    waitingForFirstFriend: 'En attente des amis scannant le QR code...',
    openSlotsHint: (remaining) => `${remaining} place${remaining === 1 ? '' : 's'} disponible${remaining === 1 ? '' : 's'}`,
    startDuelCta: 'Lancer le duel',
    startingDuelLabel: 'Chargement des 25 manches...',
    readyToStartHint: (playerCount, matchups) =>
      `Les ${playerCount} joueurs vont s'affronter sur ${matchups} nouvelles manches.`,
    needTwoPlayersHint: (minPlayers) =>
      `Il faut au moins ${minPlayers} joueurs dans le salon pour commencer.`,
    waitingForHostStart: (hostName) => `En attente que ${hostName} lance le duel...`,
    guestReadySubtext: (matchups) => `Préparez-vous pour ${matchups} manches (10s par carte).`,
    getReadyTitle: 'Le duel commence !',
    activeMatchupHeader: (current, total) => `Manche ${current}/${total}`,
    countdownSubtitle: (matchups) => `${matchups} manches • 10,0s par manche • Le meilleur score gagne`,
    liveFriendsFinished: (finished, total) => `${finished}/${total} terminés`,
    gameRoundBadge: (roundNumber) => `Duel entre amis • Partie #${roundNumber}`,
    verifyingScoreTitle: 'Validation de votre score...',
    waitingForFinishersTitle: (remaining) =>
      `En attente de ${remaining} joueur${remaining === 1 ? '' : 's'}...`,
    currentStandingLine: (rank, total, formattedScore) =>
      `Actuellement #${rank} sur ${total} avec ${formattedScore} pts`,
    youWonBanner: 'VICTOIRE !',
    tiedFirstBanner: '1ER EX ÆQUO !',
    winnerSubline: (rank, total, formattedScore) =>
      `Classé #${rank} sur ${total} joueurs avec ${formattedScore} pts`,
    youLostBanner: 'DÉFAITE',
    loserSubline: ({ rank, totalPlayers, pointsBehind, winnerName }) =>
      `Vous êtes #${rank} sur ${totalPlayers} • ${pointsBehind} pts derrière ${winnerName}`,
    yourRankLabel: 'Votre rang',
    yourScoreLabel: 'Votre score',
    leaderboardTitle: 'Classement',
    finishedCounter: (finished, total) => `${finished}/${total} terminés`,
    playingStatus: 'En cours...',
    stillPlayingMatchup: (current, total) => `Manche ${current}/${total}`,
    correctShort: 'bonnes réponses',
    winnerTag: 'Gagnant',
    ptsSuffix: 'pts',
    finalizeNowCta: 'Clôturer le classement maintenant',
    playNewGameCta: 'Nouvelle partie',
    startingNewGameLabel: 'Chargement de 25 nouvelles manches...',
    backToLobbyCta: 'Retour au salon (QR et bots)',
    waitUntilRoundFinishedHint:
      'Attendez que tout le monde termine (ou clôturez le classement ci-dessus) avant de relancer.',
    hostDisconnectedNotice: (hostName) => `${hostName} semble s'être déconnecté.`,
    claimHostCta: 'Devenir hôte',
    requiresTwoPlayersResults: (minPlayers) =>
      `Il faut au moins ${minPlayers} joueurs pour rejouer : retournez au salon pour inviter des amis ou ajouter des bots.`,
    waitingForHostNewGame: (hostName) =>
      `En attente que ${hostName} lance une nouvelle partie avec 25 nouveaux titres...`,
    shareStandingsCta: 'Partager le classement',
    standingsCopied: 'Copié !',
    shareStandingsText: ({ roundNumber, lines }) =>
      `🎵 Chart Duel — Duel entre amis (Partie #${roundNumber})\n${lines}\nJouez sur chartduelgame.com`,
  },
};

export const TRANSLATIONS: Record<AppLanguage, TranslationDictionary> = {
  en,
  es,
  fr,
};
