import { reddit } from '@devvit/web/server';
import type { Comment, Post } from '@devvit/web/server';
import type { T3 } from '@devvit/shared-types/tid.js';

const STOP_WORDS = new Set([
  'about',
  'after',
  'again',
  'also',
  'because',
  'before',
  'being',
  'could',
  'from',
  'have',
  'here',
  'just',
  'like',
  'more',
  'some',
  'that',
  'their',
  'there',
  'this',
  'what',
  'when',
  'where',
  'which',
  'with',
  'would',
  'your',
]);

const PROMOTION_TERMS = new Set([
  'buy',
  'code',
  'deal',
  'discount',
  'download',
  'join',
  'product',
  'promo',
  'sale',
  'signup',
  'subscribe',
]);

const PROMOTION_ACTION_TERMS = new Set([
  'buy',
  'download',
  'install',
  'join',
  'order',
  'purchase',
  'signup',
  'subscribe',
  'try',
  'use',
]);

const HOSTILITY_TERMS = new Set([
  'attack',
  'boycott',
  'hate',
  'idiot',
  'report',
  'spam',
  'trash',
]);

const IGNORED_DOMAINS = new Set([
  'i.redd.it',
  'old.reddit.com',
  'preview.redd.it',
  'redd.it',
  'reddit.com',
  'redditmedia.com',
  'redditstatic.com',
  'v.redd.it',
  'www.reddit.com',
]);

const FLAGGED_TERMS = new Set([
  'downvote',
  'upvote them',
  'report them',
  'go vote',
  'everyone vote',
  'report this post',
  'brigade',
  'raid',
  'coordinated',
  'come from',
  'go to',
  'send them',
  'they deserve',
  'lets go',
  'all go',
  'everyone go',
  'found the post',
  'linked here',
  'came from',
  'from another sub',
]);

const COORDINATION_PHRASES = [
  'go downvote',
  'go upvote',
  'lets all downvote',
  'everyone report',
  'lets brigade',
  'raid this',
  'go to this',
  'vote this down',
  'vote this up',
  'downvote this movie',
  'check this sub',
  'everyone should buy',
  'everyone buy',
  'go buy',
  'link in bio',
  'link in comments',
  'use code',
];

const GENERIC_SIGNAL_TERMS = new Set([
  ...PROMOTION_TERMS,
  ...PROMOTION_ACTION_TERMS,
  ...HOSTILITY_TERMS,
  ...FLAGGED_TERMS,
  'called',
  'comments',
  'everyone',
  'thing',
]);

export type CommentData = {
  id: string;
  parentId: string;
  rootCommentId: string;
  depth: number;
  isReply: boolean;
  authorName: string;
  accountAgeDays: number;
  accountKarma: number;
  isFirstTimeInSub: boolean;
  body: string;
  createdAt: Date;
  externalDomains: string[];
  hasExternalLink: boolean;
};

export type ActivityWindow = {
  commentCount: number;
  startTime: string;
  endTime: string;
  commentsPerMinute: number;
};

export type ReplyActivitySignals = {
  replyCount: number;
  replyVelocityPerMinute: number;
  topReplyChainSize: number;
  topReplyChainPercent: number;
  topReplyChainDepth: number;
  topReplyTargetUser: string;
  topReplyTargetCount: number;
  topReplyTargetWindowMinutes: number;
  topCommentReplyCount: number;
  signals: string[];
};

export type SignalWeight = 'Low' | 'Moderate' | 'High';

export type ThreadSnapshot = {
  postTitle: string;
  subredditName: string;
  postPermalink: string;
  totalComments: number;
  commentsAnalysed: number;
  signalStrength: SignalWeight;
  activitySignal: SignalWeight;
  participationSignal: SignalWeight;
  concentrationSignal: SignalWeight;
  coordinationSignal: SignalWeight;
  replySignal: SignalWeight;
  driftSignal: SignalWeight;
  primaryDetectedPattern: string;
  strongestPatterns: string[];
  whyFlagged: string[];
  velocityPerMinute: number;
  peakCommentsPerMinute: number;
  firstSpikeTime: string;
  burstWindows: ActivityWindow[];
  newAccountPercent: number;
  lowKarmaPercent: number;
  outsiderPercent: number;
  outsiderCount: number;
  uniqueCommenters: number;
  topCommenterCommentCount: number;
  topCommenterPercent: number;
  replyActivity: ReplyActivitySignals;
  linkDensityPercent: number;
  repeatedPhrases: [string, number][];
  repeatedTerms: [string, number][];
  promotionPatterns: [string, number][];
  repeatedDomains: [string, number][];
  flaggedTermMatches: string[];
  topicDrift: string;
  whatChanged: string;
  exampleComments: string[];
  flags: string[];
  summary: string;
  moderatorSummary: string;
  exportSummary: string;
};

function extractDomains(text: string): string[] {
  const urls = text.match(/\bhttps?:\/\/[^\s<>)\]]+/gi) ?? [];

  return urls.flatMap((url) => {
    try {
      const domain = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
      return IGNORED_DOMAINS.has(domain) ? [] : [domain];
    } catch {
      return [];
    }
  });
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\bhttps?:\/\/[^\s<>)\]]+/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 3 && !STOP_WORDS.has(token));
}

function tokenizeRaw(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\bhttps?:\/\/[^\s<>)\]]+/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function truncate(text: string, length: number): string {
  return text.length <= length ? text : text.slice(0, length);
}

function getRepeatedTerms(comments: CommentData[]): [string, number][] {
  const termCommentIndices = new Map<string, Set<number>>();

  comments.forEach((comment, index) => {
    const uniqueTerms = new Set(tokenize(comment.body));
    for (const term of uniqueTerms) {
      const indices = termCommentIndices.get(term) ?? new Set<number>();
      indices.add(index);
      termCommentIndices.set(term, indices);
    }
  });

  return [...termCommentIndices.entries()]
    .map<[string, number]>(([term, indices]) => [term, indices.size])
    .filter(([term, count]) => count > 2 && !GENERIC_SIGNAL_TERMS.has(term))
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);
}

function getPromotionPatterns(
  comments: CommentData[],
  repeatedTerms: [string, number][]
): [string, number][] {
  const repeatedEntities = new Set(repeatedTerms.map(([term]) => term));
  const patternCommentIndices = new Map<string, Set<number>>();

  comments.forEach((comment, index) => {
    const tokens = tokenizeRaw(comment.body);
    const actions = tokens.filter((token) => PROMOTION_ACTION_TERMS.has(token));
    const entities = tokens.filter((token) => repeatedEntities.has(token));
    const hasUseCode = comment.body.toLowerCase().includes('use code');

    for (const action of actions) {
      for (const entity of entities) {
        const pattern = `${action} ${entity}`;
        const indices = patternCommentIndices.get(pattern) ?? new Set<number>();
        indices.add(index);
        patternCommentIndices.set(pattern, indices);
      }
    }

    if (hasUseCode) {
      for (const entity of entities) {
        const pattern = `use code ${entity}`;
        const indices = patternCommentIndices.get(pattern) ?? new Set<number>();
        indices.add(index);
        patternCommentIndices.set(pattern, indices);
      }
    }
  });

  return [...patternCommentIndices.entries()]
    .map<[string, number]>(([pattern, indices]) => [pattern, indices.size])
    .filter(([, count]) => count > 1)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);
}

function getParticipantStats(comments: CommentData[]) {
  const authorCounts = new Map<string, number>();

  for (const comment of comments) {
    const author = comment.authorName.toLowerCase();
    authorCounts.set(author, (authorCounts.get(author) ?? 0) + 1);
  }

  const topCommenterCommentCount = Math.max(0, ...authorCounts.values());

  return {
    uniqueCommenters: authorCounts.size,
    topCommenterCommentCount,
    topCommenterPercent: getPercent(topCommenterCommentCount, comments.length),
  };
}

function getMaxWindowCount(comments: CommentData[], windowMs: number): number {
  const sortedTimes = comments
    .map((comment) => comment.createdAt.getTime())
    .sort((a, b) => a - b);
  let maxCount = 0;
  let startIndex = 0;

  for (let endIndex = 0; endIndex < sortedTimes.length; endIndex += 1) {
    const endTime = sortedTimes[endIndex];
    if (endTime === undefined) {
      continue;
    }

    let startTime = sortedTimes[startIndex];
    while (startTime !== undefined && endTime - startTime > windowMs) {
      startIndex += 1;
      startTime = sortedTimes[startIndex];
    }

    maxCount = Math.max(maxCount, endIndex - startIndex + 1);
  }

  return maxCount;
}

function getReplyActivitySignals(
  comments: CommentData[]
): ReplyActivitySignals {
  const replies = comments.filter((comment) => comment.isReply);
  const commentById = new Map(comments.map((comment) => [comment.id, comment]));
  const chainCounts = new Map<string, number>();
  const parentReplyCounts = new Map<string, number>();
  const targetUserReplies = new Map<string, CommentData[]>();

  for (const reply of replies) {
    chainCounts.set(
      reply.rootCommentId,
      (chainCounts.get(reply.rootCommentId) ?? 0) + 1
    );
    parentReplyCounts.set(
      reply.parentId,
      (parentReplyCounts.get(reply.parentId) ?? 0) + 1
    );

    const parentComment = commentById.get(reply.parentId);
    if (parentComment && parentComment.authorName !== reply.authorName) {
      const targetKey = parentComment.authorName.toLowerCase();
      const targetReplies = targetUserReplies.get(targetKey) ?? [];
      targetReplies.push(reply);
      targetUserReplies.set(targetKey, targetReplies);
    }
  }

  const topReplyChainSize = Math.max(0, ...chainCounts.values());
  const topCommentReplyCount = Math.max(0, ...parentReplyCounts.values());
  const topReplyChainDepth = Math.max(
    0,
    ...comments.map((comment) => comment.depth)
  );
  const topReplyTarget = [...targetUserReplies.entries()].sort(
    ([, a], [, b]) => b.length - a.length
  )[0];
  const topReplyTargetUser = topReplyTarget?.[0] ?? '';
  const topReplyTargetReplies = topReplyTarget?.[1] ?? [];
  const topReplyTargetWindowCount = getMaxWindowCount(
    topReplyTargetReplies,
    300_000
  );
  const replyVelocityPerMinute = getVelocityPerMinute(replies);
  const signals: string[] = [];

  if (topReplyTargetWindowCount >= 5) {
    signals.push(
      `${topReplyTargetWindowCount} replies targeting one user within 5 minutes`
    );
  }

  if (
    topReplyChainSize > 0 &&
    getPercent(topReplyChainSize, comments.length) >= 50
  ) {
    signals.push('unusually concentrated reply-chain activity detected');
  }

  if (topCommentReplyCount >= 6) {
    signals.push('rapid reply swarm around one comment chain');
  }

  if (topReplyChainDepth >= 8) {
    signals.push(`deep reply chain detected: ${topReplyChainDepth} levels`);
  }

  return {
    replyCount: replies.length,
    replyVelocityPerMinute,
    topReplyChainSize,
    topReplyChainPercent: getPercent(topReplyChainSize, comments.length),
    topReplyChainDepth,
    topReplyTargetUser,
    topReplyTargetCount: topReplyTargetReplies.length,
    topReplyTargetWindowMinutes: topReplyTargetWindowCount > 0 ? 5 : 0,
    topCommentReplyCount,
    signals,
  };
}

function getRepeatedPhrases(comments: CommentData[]): [string, number][] {
  const phraseCommentIndices = new Map<string, Set<number>>();

  comments.forEach((comment, index) => {
    const tokens = tokenize(comment.body);
    for (let i = 0; i <= tokens.length - 3; i += 1) {
      const phrase = tokens.slice(i, i + 3).join(' ');
      const indices = phraseCommentIndices.get(phrase) ?? new Set<number>();
      indices.add(index);
      phraseCommentIndices.set(phrase, indices);
    }
  });

  return [...phraseCommentIndices.entries()]
    .map<[string, number]>(([phrase, indices]) => [phrase, indices.size])
    .filter(([, count]) => count > 2)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);
}

function getRepeatedDomains(comments: CommentData[]): [string, number][] {
  const domainCommenters = new Map<string, Set<string>>();

  for (const comment of comments) {
    for (const domain of comment.externalDomains) {
      const commenters = domainCommenters.get(domain) ?? new Set<string>();
      commenters.add(comment.authorName.toLowerCase());
      domainCommenters.set(domain, commenters);
    }
  }

  return [...domainCommenters.entries()]
    .map<[string, number]>(([domain, commenters]) => [domain, commenters.size])
    .filter(([, count]) => count > 1)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);
}

function getFlaggedTermMatches(comments: CommentData[]): string[] {
  const terms = [...FLAGGED_TERMS, ...COORDINATION_PHRASES];
  const matches = new Set<string>();

  for (const comment of comments) {
    const body = comment.body.toLowerCase();
    for (const term of terms) {
      if (body.includes(term.toLowerCase())) {
        matches.add(term);
      }
    }
  }

  return [...matches].slice(0, 5);
}

function getActivityWindows(comments: CommentData[]): ActivityWindow[] {
  if (comments.length === 0) {
    return [];
  }

  const sortedComments = [...comments].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
  );

  return sortedComments
    .map<ActivityWindow>((comment, index) => {
      const start = comment.createdAt.getTime();
      const end = start + 180_000;
      const commentCount = sortedComments
        .slice(index)
        .filter((candidate) => candidate.createdAt.getTime() <= end).length;

      return {
        commentCount,
        startTime: new Date(start).toISOString().slice(11, 16),
        endTime: new Date(end).toISOString().slice(11, 16),
        commentsPerMinute: Math.round((commentCount / 3) * 10) / 10,
      };
    })
    .filter((window) => window.commentCount >= 3)
    .sort((a, b) => b.commentsPerMinute - a.commentsPerMinute)
    .slice(0, 3);
}

async function hasRecentActivityInSub(
  authorName: string,
  subredditName: string
): Promise<boolean> {
  const recentActivity = await reddit
    .getCommentsAndPostsByUser({
      username: authorName,
      limit: 25,
      pageSize: 25,
      sort: 'new',
    })
    .all();

  return recentActivity.some(
    (item: Comment | Post) =>
      item.subredditName.toLowerCase() === subredditName.toLowerCase()
  );
}

async function buildCommentData(
  comment: Comment,
  subredditName: string,
  depth: number,
  rootCommentId: string
): Promise<CommentData> {
  const author = await comment.getAuthor();
  const accountAgeDays = author
    ? Math.floor((Date.now() - author.createdAt.getTime()) / 86_400_000)
    : 0;
  const accountKarma = author ? author.commentKarma + author.linkKarma : 0;
  const isFirstTimeInSub = author
    ? !(await hasRecentActivityInSub(author.username, subredditName))
    : true;
  const externalDomains = extractDomains(comment.body);

  return {
    id: comment.id,
    parentId: comment.parentId,
    rootCommentId,
    depth,
    isReply: depth > 0,
    authorName: comment.authorName,
    accountAgeDays,
    accountKarma,
    isFirstTimeInSub,
    body: comment.body,
    createdAt: comment.createdAt,
    externalDomains,
    hasExternalLink: externalDomains.length > 0,
  };
}

async function collectCommentTree(
  comment: Comment,
  subredditName: string,
  depth = 0,
  rootCommentId = comment.id
): Promise<CommentData[]> {
  const currentComment = await buildCommentData(
    comment,
    subredditName,
    depth,
    rootCommentId
  );
  const replies = await comment.replies.all();
  const nestedReplies = await Promise.all(
    replies.map((reply) =>
      collectCommentTree(reply, subredditName, depth + 1, rootCommentId)
    )
  );

  return [currentComment, ...nestedReplies.flat()];
}

function getPercent(count: number, total: number): number {
  if (total === 0) {
    return 0;
  }

  return Math.round((count / total) * 100);
}

function getVelocityPerMinute(comments: CommentData[]): number {
  if (comments.length === 0) {
    return 0;
  }

  const recentComments = [...comments]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(-20);
  const oldest = recentComments[0];
  const newest = recentComments.at(-1);

  if (!oldest || !newest) {
    return 0;
  }

  const spanMinutes = Math.max(
    (newest.createdAt.getTime() - oldest.createdAt.getTime()) / 60_000,
    1
  );

  return Math.round((recentComments.length / spanMinutes) * 10) / 10;
}

function getDriftedComments(
  postTitle: string,
  comments: CommentData[]
): CommentData[] {
  const titleTokens = new Set(tokenize(postTitle));

  return comments.filter((comment) => {
    const commentTokens = tokenize(comment.body);
    const rawCommentTokens = tokenizeRaw(comment.body);
    const overlapsTitle = commentTokens.some((token) => titleTokens.has(token));
    const hasPromotion = rawCommentTokens.some(
      (token) => PROMOTION_TERMS.has(token) || PROMOTION_ACTION_TERMS.has(token)
    );
    const hasHostility = commentTokens.some((token) =>
      HOSTILITY_TERMS.has(token)
    );
    const hasCoordination = [...FLAGGED_TERMS, ...COORDINATION_PHRASES].some(
      (term) => comment.body.toLowerCase().includes(term.toLowerCase())
    );

    return !overlapsTitle && (hasPromotion || hasHostility || hasCoordination);
  });
}

function getTopicDrift(postTitle: string, comments: CommentData[]): string {
  if (comments.length === 0) {
    return 'No comment activity available to assess drift.';
  }

  const driftPercent = getPercent(
    getDriftedComments(postTitle, comments).length,
    comments.length
  );

  if (driftPercent >= 30) {
    return `${driftPercent}% of scanned comments use promotion, hostility, or coordination language without clear title overlap.`;
  }

  if (driftPercent > 0) {
    return `Minor drift indicators in ${driftPercent}% of scanned comments.`;
  }

  return 'No clear promotion, hostility, or swarm-behavior drift detected.';
}

function getWhatChanged(
  postTitle: string,
  comments: CommentData[],
  repeatedTerms: [string, number][],
  promotionPatterns: [string, number][],
  flaggedTermMatches: string[]
): string {
  const driftedComments = getDriftedComments(postTitle, comments);
  const topPromotionPattern = promotionPatterns[0];
  const topTerm = repeatedTerms[0]?.[0];

  if (topPromotionPattern) {
    return `Thread shifted from "${truncate(
      postTitle,
      48
    )}" toward coordinated product promotion around "${topPromotionPattern[0]}".`;
  }

  if (driftedComments.length > 0 && topTerm) {
    return `Thread shifted from "${truncate(
      postTitle,
      48
    )}" toward repeated "${topTerm}" mentions.`;
  }

  if (flaggedTermMatches.length > 0) {
    return `Thread includes coordination-style phrasing: ${flaggedTermMatches
      .slice(0, 3)
      .join(', ')}.`;
  }

  if (topTerm) {
    return `Thread contains repeated "${topTerm}" mentions across separate comments.`;
  }

  return 'No clear topic shift detected in the scanned comments.';
}

function getSuspiciousCommentScore(comment: CommentData): number {
  const body = comment.body.toLowerCase();
  const tokens = tokenizeRaw(comment.body);
  const hasCoordinationLanguage = [
    ...FLAGGED_TERMS,
    ...COORDINATION_PHRASES,
  ].some((term) => body.includes(term.toLowerCase()));
  const hasPromotion = tokens.some((token) => PROMOTION_TERMS.has(token));
  const hasHostility = tokens.some((token) => HOSTILITY_TERMS.has(token));

  return [
    hasCoordinationLanguage ? 4 : 0,
    hasPromotion ? 3 : 0,
    comment.hasExternalLink ? 2 : 0,
    hasHostility ? 2 : 0,
    comment.isFirstTimeInSub ? 1 : 0,
    comment.accountKarma < 100 ? 1 : 0,
  ].reduce((total, value) => total + value, 0);
}

function getExampleComments(comments: CommentData[]): string[] {
  return [...comments]
    .map((comment) => ({
      body: comment.body.trim().replace(/\s+/g, ' '),
      score: getSuspiciousCommentScore(comment),
    }))
    .filter((comment) => comment.body && comment.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((comment) => truncate(comment.body, 140));
}

function getActivitySignal(
  velocityPerMinute: number,
  peakCommentsPerMinute: number,
  burstWindows: ActivityWindow[]
): SignalWeight {
  if (
    velocityPerMinute > 3 ||
    peakCommentsPerMinute > 3 ||
    burstWindows.length >= 2
  ) {
    return 'High';
  }

  if (
    velocityPerMinute > 1.5 ||
    peakCommentsPerMinute > 1.5 ||
    burstWindows.length > 0
  ) {
    return 'Moderate';
  }

  return 'Low';
}

function getParticipationSignal(
  newAccountPercent: number,
  lowKarmaPercent: number,
  outsiderPercent: number
): SignalWeight {
  if (newAccountPercent > 50 || lowKarmaPercent > 60 || outsiderPercent > 70) {
    return 'High';
  }

  if (newAccountPercent > 25 || lowKarmaPercent > 40 || outsiderPercent > 40) {
    return 'Moderate';
  }

  return 'Low';
}

function getConcentrationSignal(
  uniqueCommenters: number,
  commentsAnalysed: number,
  topCommenterPercent: number
): SignalWeight {
  if (commentsAnalysed < 4) {
    return 'Low';
  }

  if (uniqueCommenters <= 2 || topCommenterPercent >= 60) {
    return 'High';
  }

  if (uniqueCommenters <= 4 || topCommenterPercent >= 40) {
    return 'Moderate';
  }

  return 'Low';
}

function getReplySignal(replyActivity: ReplyActivitySignals): SignalWeight {
  if (
    replyActivity.topReplyTargetCount >= 10 ||
    replyActivity.topReplyChainPercent >= 60 ||
    replyActivity.topReplyChainDepth >= 10 ||
    replyActivity.topCommentReplyCount >= 10
  ) {
    return 'High';
  }

  if (
    replyActivity.topReplyTargetCount >= 5 ||
    replyActivity.topReplyChainPercent >= 40 ||
    replyActivity.topReplyChainDepth >= 6 ||
    replyActivity.topCommentReplyCount >= 5
  ) {
    return 'Moderate';
  }

  return 'Low';
}

function getCoordinationSignal(
  repeatedTerms: [string, number][],
  promotionPatterns: [string, number][],
  repeatedPhrases: [string, number][],
  repeatedDomains: [string, number][],
  flaggedTermMatches: string[]
): SignalWeight {
  if (
    promotionPatterns.length > 0 ||
    repeatedPhrases.length > 0 ||
    repeatedDomains.length > 0 ||
    flaggedTermMatches.length >= 2 ||
    repeatedTerms.some(([, count]) => count >= 5)
  ) {
    return 'High';
  }

  if (repeatedTerms.length > 0 || flaggedTermMatches.length > 0) {
    return 'Moderate';
  }

  return 'Low';
}

function getDriftSignal(topicDrift: string): SignalWeight {
  const match = topicDrift.match(/^(\d+)%/);
  const driftPercent = match ? Number(match[1]) : 0;

  if (driftPercent >= 60) {
    return 'High';
  }

  if (driftPercent >= 30) {
    return 'Moderate';
  }

  return 'Low';
}

function getSignalStrength(weights: SignalWeight[]): SignalWeight {
  const highCount = weights.filter((weight) => weight === 'High').length;
  const moderateCount = weights.filter(
    (weight) => weight === 'Moderate'
  ).length;

  if (highCount >= 2 || (highCount === 1 && moderateCount >= 1)) {
    return 'High';
  }

  if (highCount === 1 || moderateCount >= 2) {
    return 'Moderate';
  }

  return 'Low';
}

function getStrongestPatterns(
  snapshot: Pick<
    ThreadSnapshot,
    | 'activitySignal'
    | 'coordinationSignal'
    | 'participationSignal'
    | 'concentrationSignal'
    | 'replySignal'
    | 'driftSignal'
    | 'velocityPerMinute'
    | 'peakCommentsPerMinute'
    | 'lowKarmaPercent'
    | 'outsiderPercent'
    | 'topCommenterCommentCount'
    | 'topCommenterPercent'
    | 'uniqueCommenters'
    | 'replyActivity'
    | 'repeatedTerms'
    | 'promotionPatterns'
    | 'repeatedPhrases'
    | 'repeatedDomains'
    | 'flaggedTermMatches'
  >
): string[] {
  const patterns: string[] = [];

  if (snapshot.coordinationSignal !== 'Low') {
    const topPromotionPattern = snapshot.promotionPatterns[0];
    const topTerm = snapshot.repeatedTerms[0];
    const topPhrase = snapshot.repeatedPhrases[0];
    const topDomain = snapshot.repeatedDomains[0];

    if (topPromotionPattern) {
      patterns.push(`repeated promotion pattern: "${topPromotionPattern[0]}"`);
    } else if (topTerm) {
      patterns.push(`repeated term cluster: "${topTerm[0]}"`);
    } else if (topPhrase) {
      patterns.push(`repeated phrase cluster: "${topPhrase[0]}"`);
    } else if (snapshot.flaggedTermMatches.length > 0) {
      patterns.push('coordination-style phrasing detected');
    } else if (topDomain) {
      patterns.push(`repeated external domain: ${topDomain[0]}`);
    }
  }

  if (snapshot.activitySignal !== 'Low') {
    patterns.push(
      `activity burst: ${Math.max(
        snapshot.velocityPerMinute,
        snapshot.peakCommentsPerMinute
      )} comments/min`
    );
  }

  if (snapshot.concentrationSignal !== 'Low') {
    patterns.push(
      snapshot.uniqueCommenters === 1
        ? `1 participant generated ${snapshot.topCommenterPercent}% of thread activity`
        : `activity concentrated among ${snapshot.uniqueCommenters} participants`
    );
  }

  if (
    snapshot.participationSignal !== 'Low' &&
    snapshot.concentrationSignal === 'Low'
  ) {
    patterns.push(
      snapshot.lowKarmaPercent >= snapshot.outsiderPercent
        ? `${snapshot.lowKarmaPercent}% low-karma participation`
        : `${snapshot.outsiderPercent}% no recent subreddit activity`
    );
  }

  if (snapshot.replySignal !== 'Low') {
    patterns.push('possible coordinated reply activity');
  }

  if (snapshot.driftSignal !== 'Low') {
    patterns.push('topic drift signal');
  }

  return patterns.slice(0, 3);
}

function getPrimaryDetectedPattern(
  snapshot: Pick<
    ThreadSnapshot,
    | 'promotionPatterns'
    | 'flaggedTermMatches'
    | 'replySignal'
    | 'concentrationSignal'
    | 'coordinationSignal'
    | 'activitySignal'
    | 'driftSignal'
    | 'uniqueCommenters'
  >
): string {
  const hasVoteOrReportLanguage = snapshot.flaggedTermMatches.some((term) =>
    /downvote|upvote|vote|report/.test(term)
  );

  if (snapshot.replySignal !== 'Low') {
    return 'Possible reply-chain dogpiling behavior';
  }

  if (snapshot.promotionPatterns.length > 0) {
    if (snapshot.uniqueCommenters <= 1) {
      return 'Repetitive spam burst';
    }

    return snapshot.concentrationSignal !== 'Low'
      ? 'Coordinated promotion / flooding'
      : 'Coordinated promotion pattern';
  }

  if (hasVoteOrReportLanguage) {
    return 'Possible vote manipulation';
  }

  if (snapshot.concentrationSignal !== 'Low') {
    return snapshot.uniqueCommenters <= 1
      ? 'Repetitive spam burst'
      : 'High participant concentration';
  }

  if (snapshot.coordinationSignal !== 'Low') {
    return 'Repeated slogan coordination';
  }

  if (snapshot.activitySignal !== 'Low') {
    return 'Unusual engagement burst';
  }

  if (snapshot.driftSignal !== 'Low') {
    return 'Topic drift / concentrated messaging';
  }

  return 'No dominant anomaly pattern detected';
}

function buildWhyFlagged(
  snapshot: Pick<
    ThreadSnapshot,
    | 'activitySignal'
    | 'coordinationSignal'
    | 'concentrationSignal'
    | 'replySignal'
    | 'driftSignal'
    | 'peakCommentsPerMinute'
    | 'promotionPatterns'
    | 'repeatedTerms'
    | 'flaggedTermMatches'
    | 'replyActivity'
  >
): string[] {
  const reasons: string[] = [];

  if (snapshot.activitySignal !== 'Low') {
    reasons.push('unusually high short-window engagement');
  }

  if (snapshot.promotionPatterns.length > 0) {
    reasons.push('repeated promotion term cluster detected');
  } else if (snapshot.repeatedTerms.length > 0) {
    reasons.push(`repeated term cluster: "${snapshot.repeatedTerms[0]?.[0]}"`);
  }

  if (
    snapshot.coordinationSignal !== 'Low' &&
    snapshot.flaggedTermMatches.length > 0
  ) {
    reasons.push('coordination-style phrasing detected');
  }

  if (snapshot.concentrationSignal !== 'Low') {
    reasons.push('activity concentrated among a very small participant set');
  }

  if (snapshot.replySignal !== 'Low') {
    reasons.push('possible dogpiling or reply-swarm pattern detected');
  }

  if (snapshot.driftSignal !== 'Low') {
    reasons.push('rapid topic drift away from original discussion');
  }

  return reasons;
}

function buildFlags(
  snapshot: Pick<
    ThreadSnapshot,
    | 'activitySignal'
    | 'coordinationSignal'
    | 'participationSignal'
    | 'driftSignal'
    | 'concentrationSignal'
    | 'replySignal'
  >
): string[] {
  const flags: string[] = [];

  if (snapshot.activitySignal !== 'Low') {
    flags.push(`${snapshot.activitySignal} activity anomaly detected`);
  }

  if (snapshot.coordinationSignal !== 'Low') {
    flags.push(`${snapshot.coordinationSignal} coordination signals detected`);
  }

  if (snapshot.participationSignal !== 'Low') {
    flags.push(
      `${snapshot.participationSignal} participation anomaly detected`
    );
  }

  if (snapshot.concentrationSignal !== 'Low') {
    flags.push(
      `${snapshot.concentrationSignal} participant concentration detected`
    );
  }

  if (snapshot.replySignal !== 'Low') {
    flags.push(`${snapshot.replySignal} reply-chain concentration detected`);
  }

  if (snapshot.driftSignal !== 'Low') {
    flags.push(`${snapshot.driftSignal} topic drift signal detected`);
  }

  return flags;
}

function buildSummary(
  signalStrength: SignalWeight,
  strongestPatterns: string[],
  commentsAnalysed: number,
  primaryDetectedPattern: string,
  uniqueCommenters: number
): string {
  if (signalStrength === 'Low' && strongestPatterns.length === 0) {
    return `${commentsAnalysed} comments scanned. No strong abnormal activity pattern detected.`;
  }

  const headline =
    uniqueCommenters <= 1 ||
    primaryDetectedPattern === 'Repetitive spam burst' ||
    primaryDetectedPattern === 'High participant concentration'
      ? `${signalStrength} abnormal activity signal detected.`
      : `${signalStrength} possible coordinated activity signal detected.`;

  return `${headline} ${primaryDetectedPattern}. May warrant moderator review.`;
}

function buildModeratorSummary(
  signalStrength: SignalWeight,
  commentsAnalysed: number,
  strongestPatterns: string[],
  whyFlagged: string[],
  primaryDetectedPattern: string,
  uniqueCommenters: number
): string {
  if (strongestPatterns.length === 0) {
    return `${commentsAnalysed} comments scanned. No strong abnormal activity or coordinated activity pattern detected.`;
  }

  const signalLabel =
    uniqueCommenters <= 1 ||
    primaryDetectedPattern === 'Repetitive spam burst' ||
    primaryDetectedPattern === 'High participant concentration'
      ? `${signalStrength} abnormal activity signal`
      : `${signalStrength} possible coordinated activity signal`;

  return `${signalLabel} based on ${whyFlagged
    .slice(0, 4)
    .join(
      ', '
    )}. A rapid influx combined with repeated promotion phrasing, vote/report language, or topic drift may warrant moderator review.`;
}

function formatList(items: string[]): string {
  if (items.length === 0) {
    return '• None detected';
  }

  return items.map((item) => `• ${item}`).join('\n');
}

function formatQuotedList(items: string[]): string {
  if (items.length === 0) {
    return '• No suspicious example comments surfaced';
  }

  return items.map((item) => `• "${item}"`).join('\n');
}

function formatPairs(pairs: [string, number][]): string {
  if (pairs.length === 0) {
    return '• None detected';
  }

  return pairs
    .map(([text, count]) => `• "${text}" — ${count} mentions`)
    .join('\n');
}

function buildExportSummary(
  snapshot: Omit<ThreadSnapshot, 'exportSummary'>
): string {
  return `Possible coordinated activity review

Thread: ${snapshot.postTitle}
Permalink: ${snapshot.postPermalink}
Subreddit: r/${snapshot.subredditName}
Signal strength: ${snapshot.signalStrength}
Primary detected pattern: ${snapshot.primaryDetectedPattern}

Strongest detected patterns:
${formatList(snapshot.strongestPatterns)}

Why flagged:
${formatList(snapshot.whyFlagged)}

What changed:
${snapshot.whatChanged}

Activity:
• ${snapshot.velocityPerMinute} comments/min current rate
• ${snapshot.peakCommentsPerMinute} comments/min peak short-window rate
• ${snapshot.burstWindows[0]?.commentCount ?? 0} comments within 3 minutes
• ${snapshot.commentsAnalysed} of ${snapshot.totalComments} comments scanned

Signal weighting:
• Activity: ${snapshot.activitySignal}
• Coordination: ${snapshot.coordinationSignal}
• Participation: ${snapshot.participationSignal}
• Concentration: ${snapshot.concentrationSignal}
• Reply chains: ${snapshot.replySignal}
• Drift: ${snapshot.driftSignal}

Reply activity:
• ${snapshot.replyActivity.replyCount} replies included in scan
• ${snapshot.replyActivity.topReplyChainPercent}% of thread activity occurred inside one reply chain
• Top reply chain depth: ${snapshot.replyActivity.topReplyChainDepth}
${formatList(snapshot.replyActivity.signals)}

Repeated terms / phrases:
${formatPairs([
  ...snapshot.promotionPatterns,
  ...snapshot.repeatedTerms,
  ...snapshot.repeatedPhrases,
])}

Example comments:
${formatQuotedList(snapshot.exampleComments)}

Moderator summary:
${snapshot.moderatorSummary}

This is not a definitive accusation, but the thread may warrant moderator review.`;
}

export async function buildThreadSnapshot(
  postId: string
): Promise<ThreadSnapshot> {
  const post = await reddit.getPostById(postId as T3);
  const redditComments = await reddit
    .getComments({
      postId: postId as T3,
      limit: 100,
      depth: 1,
    })
    .all();
  const commentTrees = await Promise.all(
    redditComments.map((comment) =>
      collectCommentTree(comment, post.subredditName)
    )
  );
  const comments = commentTrees.flat();
  const commentsAnalysed = comments.length;
  const velocityPerMinute = getVelocityPerMinute(comments);
  const burstWindows = getActivityWindows(comments);
  const peakCommentsPerMinute = burstWindows[0]?.commentsPerMinute ?? 0;
  const firstSpikeTime =
    [...burstWindows].sort((a, b) => a.startTime.localeCompare(b.startTime))[0]
      ?.startTime ?? '';
  const newAccountPercent = getPercent(
    comments.filter((comment) => comment.accountAgeDays < 30).length,
    commentsAnalysed
  );
  const lowKarmaPercent = getPercent(
    comments.filter((comment) => comment.accountKarma < 100).length,
    commentsAnalysed
  );
  const outsiderCount = comments.filter(
    (comment) => comment.isFirstTimeInSub
  ).length;
  const outsiderPercent = getPercent(outsiderCount, commentsAnalysed);
  const participantStats = getParticipantStats(comments);
  const replyActivity = getReplyActivitySignals(comments);
  const linkDensityPercent = getPercent(
    comments.filter((comment) => comment.hasExternalLink).length,
    commentsAnalysed
  );
  const repeatedPhrases = getRepeatedPhrases(comments);
  const repeatedTerms = getRepeatedTerms(comments);
  const promotionPatterns = getPromotionPatterns(comments, repeatedTerms);
  const repeatedDomains = getRepeatedDomains(comments);
  const flaggedTermMatches = getFlaggedTermMatches(comments);
  const topicDrift = getTopicDrift(post.title, comments);
  const whatChanged = getWhatChanged(
    post.title,
    comments,
    repeatedTerms,
    promotionPatterns,
    flaggedTermMatches
  );
  const exampleComments = getExampleComments(comments);
  const activitySignal = getActivitySignal(
    velocityPerMinute,
    peakCommentsPerMinute,
    burstWindows
  );
  const participationSignal = getParticipationSignal(
    newAccountPercent,
    lowKarmaPercent,
    outsiderPercent
  );
  const concentrationSignal = getConcentrationSignal(
    participantStats.uniqueCommenters,
    commentsAnalysed,
    participantStats.topCommenterPercent
  );
  const replySignal = getReplySignal(replyActivity);
  const coordinationSignal = getCoordinationSignal(
    repeatedTerms,
    promotionPatterns,
    repeatedPhrases,
    repeatedDomains,
    flaggedTermMatches
  );
  const driftSignal = getDriftSignal(topicDrift);
  const signalStrength = getSignalStrength([
    activitySignal,
    participationSignal,
    concentrationSignal,
    replySignal,
    coordinationSignal,
    driftSignal,
  ]);
  const partialSnapshot = {
    postTitle: post.title,
    subredditName: post.subredditName,
    postPermalink: post.permalink,
    totalComments: post.numberOfComments,
    commentsAnalysed,
    signalStrength,
    activitySignal,
    participationSignal,
    concentrationSignal,
    replySignal,
    coordinationSignal,
    driftSignal,
    primaryDetectedPattern: 'No dominant anomaly pattern detected',
    strongestPatterns: [],
    whyFlagged: [],
    velocityPerMinute,
    peakCommentsPerMinute,
    firstSpikeTime,
    burstWindows,
    newAccountPercent,
    lowKarmaPercent,
    outsiderPercent,
    outsiderCount,
    uniqueCommenters: participantStats.uniqueCommenters,
    topCommenterCommentCount: participantStats.topCommenterCommentCount,
    topCommenterPercent: participantStats.topCommenterPercent,
    replyActivity,
    linkDensityPercent,
    repeatedPhrases,
    repeatedTerms,
    promotionPatterns,
    repeatedDomains,
    flaggedTermMatches,
    topicDrift,
    whatChanged,
    exampleComments,
  };
  const strongestPatterns = getStrongestPatterns(partialSnapshot);
  const primaryDetectedPattern = getPrimaryDetectedPattern(partialSnapshot);
  const whyFlagged = buildWhyFlagged(partialSnapshot);
  const flags = buildFlags(partialSnapshot);
  const moderatorSummary = buildModeratorSummary(
    signalStrength,
    commentsAnalysed,
    strongestPatterns,
    whyFlagged,
    primaryDetectedPattern,
    participantStats.uniqueCommenters
  );
  const snapshot = {
    ...partialSnapshot,
    primaryDetectedPattern,
    strongestPatterns,
    whyFlagged,
    flags,
    summary: buildSummary(
      signalStrength,
      strongestPatterns,
      commentsAnalysed,
      primaryDetectedPattern,
      participantStats.uniqueCommenters
    ),
    moderatorSummary,
  };

  return {
    ...snapshot,
    exportSummary: buildExportSummary(snapshot),
  };
}
