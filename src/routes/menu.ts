import { Hono } from 'hono';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import type { FormField } from '@devvit/shared-types/shared/form.js';
import { buildThreadSnapshot } from '../core/threadScan';

export const menu = new Hono();

type ActivityWindowSummary = {
  startTime: string;
  endTime: string;
  commentCount: number;
  commentsPerMinute: number;
};

function truncate(text: string, length: number): string {
  return text.length <= length ? text : text.slice(0, length);
}

function stringField(name: string, label: string, value: string): FormField {
  return {
    name,
    label,
    type: 'string',
    defaultValue: value,
    disabled: true,
  };
}

function paragraphField(name: string, label: string, value: string): FormField {
  return {
    name,
    label,
    type: 'paragraph',
    defaultValue: value,
    disabled: true,
  };
}

function section(label: string, fields: FormField[]): FormField | undefined {
  if (fields.length === 0) {
    return undefined;
  }

  return {
    type: 'group',
    label,
    fields,
  };
}

function formatList(items: string[]): string {
  return items.map((item) => `• ${item}`).join('\n');
}

function formatPairs(pairs: [string, number][], suffix: string): string {
  return pairs
    .map(([text, count]) => `${text} — ${count} ${suffix}`)
    .join('\n');
}

function formatTimeline(windows: ActivityWindowSummary[]): string {
  return windows
    .map(
      (window) =>
        `${window.startTime}-${window.endTime} UTC: ${window.commentCount} comments (${window.commentsPerMinute}/min)`
    )
    .join('\n');
}

function addSection(fields: FormField[], nextSection: FormField | undefined) {
  if (nextSection) {
    fields.push(nextSection);
  }
}

menu.post('/crowd-watch', async (c) => {
  try {
    const request = await c.req.json<MenuItemRequest>();
    const snapshot = await buildThreadSnapshot(request.targetId);
    const fields: FormField[] = [];
    const topSignals =
      snapshot.strongestPatterns.length > 0
        ? snapshot.strongestPatterns
        : snapshot.whyFlagged;

    addSection(
      fields,
      section('──────── Key Signals ────────', [
        stringField(
          'signalStrength',
          'Signal strength',
          snapshot.signalStrength
        ),
        stringField(
          'primaryDetectedPattern',
          'Primary detected pattern',
          snapshot.primaryDetectedPattern
        ),
        paragraphField(
          'keySignals',
          'Why flagged',
          topSignals.length > 0
            ? `${formatList(topSignals)}\n\nMay warrant moderator review.`
            : 'No strong possible coordinated activity signal detected.'
        ),
      ])
    );

    addSection(
      fields,
      section(
        '──────── Activity ────────',
        [
          snapshot.activitySignal !== 'Low'
            ? stringField(
                'burstCount',
                'Short-window burst',
                snapshot.burstWindows[0]
                  ? `${snapshot.burstWindows[0].commentCount} comments within 3 minutes`
                  : `${snapshot.peakCommentsPerMinute} comments/min peak`
              )
            : undefined,
          snapshot.peakCommentsPerMinute > 0
            ? stringField(
                'peakVelocity',
                'Peak activity',
                `${snapshot.peakCommentsPerMinute} comments/min`
              )
            : undefined,
          stringField(
            'scanned',
            'Scanned',
            `${snapshot.commentsAnalysed} of ${snapshot.totalComments} comments`
          ),
        ].filter((field): field is FormField => Boolean(field))
      )
    );

    addSection(
      fields,
      section(
        '──────── Participation ────────',
        [
          snapshot.lowKarmaPercent > 0
            ? stringField(
                'lowKarma',
                'Low-karma participation',
                `${snapshot.lowKarmaPercent}% under 100 combined karma`
              )
            : undefined,
          snapshot.outsiderCount > 0
            ? stringField(
                'outsiders',
                'No recent subreddit activity',
                `${snapshot.outsiderCount} users (${snapshot.outsiderPercent}%)`
              )
            : undefined,
          snapshot.newAccountPercent > 0
            ? stringField(
                'newAccounts',
                'New accounts',
                `${snapshot.newAccountPercent}% under 30 days old`
              )
            : undefined,
          snapshot.concentrationSignal !== 'Low'
            ? stringField(
                'participantConcentration',
                'Participant concentration',
                snapshot.uniqueCommenters === 1
                  ? `1 participant generated ${snapshot.topCommenterPercent}% of thread activity`
                  : `${snapshot.uniqueCommenters} participants; top participant posted ${snapshot.topCommenterCommentCount} comments (${snapshot.topCommenterPercent}%)`
              )
            : undefined,
        ].filter((field): field is FormField => Boolean(field))
      )
    );

    addSection(
      fields,
      section(
        '──────── Reply Chains ────────',
        [
          snapshot.replySignal !== 'Low' &&
          snapshot.replyActivity.signals.length > 0
            ? paragraphField(
                'replySignals',
                'Possible dogpiling patterns',
                formatList(snapshot.replyActivity.signals)
              )
            : undefined,
          snapshot.replySignal !== 'Low'
            ? stringField(
                'topReplyChainPercent',
                'Top reply chain share',
                `${snapshot.replyActivity.topReplyChainPercent}% of thread activity`
              )
            : undefined,
          snapshot.replySignal !== 'Low'
            ? stringField(
                'topReplyChainDepth',
                'Top reply chain depth',
                `${snapshot.replyActivity.topReplyChainDepth} levels`
              )
            : undefined,
          snapshot.replySignal !== 'Low' &&
          snapshot.replyActivity.topReplyTargetUser
            ? stringField(
                'topReplyTarget',
                'Most-targeted participant',
                `${snapshot.replyActivity.topReplyTargetCount} replies toward one participant`
              )
            : undefined,
        ].filter((field): field is FormField => Boolean(field))
      )
    );

    addSection(
      fields,
      section(
        '──────── Repeated Patterns ────────',
        [
          snapshot.promotionPatterns.length > 0
            ? paragraphField(
                'promotionPatterns',
                'Promotion patterns',
                formatPairs(snapshot.promotionPatterns, 'comments')
              )
            : undefined,
          snapshot.repeatedTerms.length > 0
            ? paragraphField(
                'repeatedTerms',
                'Terms',
                formatPairs(snapshot.repeatedTerms, 'mentions')
              )
            : undefined,
          snapshot.repeatedPhrases.length > 0
            ? paragraphField(
                'repeatedPhrases',
                'Phrases',
                formatPairs(snapshot.repeatedPhrases, 'comments')
              )
            : undefined,
          snapshot.repeatedDomains.length > 0
            ? paragraphField(
                'repeatedDomains',
                'Domains',
                formatPairs(snapshot.repeatedDomains, 'users')
              )
            : undefined,
          snapshot.flaggedTermMatches.length > 0
            ? paragraphField(
                'coordinationLanguage',
                'Coordination-style phrasing',
                snapshot.flaggedTermMatches.join('\n')
              )
            : undefined,
        ].filter((field): field is FormField => Boolean(field))
      )
    );

    addSection(
      fields,
      section(
        '──────── Topic Shift ────────',
        snapshot.driftSignal !== 'Low' ||
          snapshot.whatChanged.includes('shifted')
          ? [
              paragraphField(
                'whatChanged',
                'Observed shift',
                snapshot.whatChanged
              ),
              paragraphField('topicDrift', 'Topic drift', snapshot.topicDrift),
            ]
          : []
      )
    );

    addSection(
      fields,
      section(
        '──────── Example Evidence ────────',
        snapshot.exampleComments.map((comment, index) =>
          paragraphField(
            `exampleComment${index + 1}`,
            'Suspicious example',
            comment
          )
        )
      )
    );

    addSection(
      fields,
      section(
        '──────── Activity Timeline ────────',
        snapshot.burstWindows.length > 0
          ? [
              paragraphField(
                'burstTimeline',
                'Burst windows',
                formatTimeline(snapshot.burstWindows)
              ),
            ]
          : []
      )
    );

    addSection(
      fields,
      section('──────── Exportable Summary ────────', [
        stringField(
          'exportGuidance',
          'Export note',
          'Use the field below to copy the full structured report. Scroll inside the field to view more evidence.'
        ),
        paragraphField(
          'exportSummary',
          'Copy Structured Report',
          snapshot.exportSummary
        ),
      ])
    );

    addSection(
      fields,
      section('──────── Scope ────────', [
        stringField(
          'safeUse',
          'Review note',
          'Crowd Watch surfaces possible coordinated activity signals only. It does not auto-ban, auto-remove, auto-report, or make definitive accusations.'
        ),
      ])
    );

    return c.json<UiResponse>(
      {
        showForm: {
          name: 'crowdWatch',
          form: {
            title: `Crowd Watch: ${truncate(snapshot.postTitle, 40)}`,
            description: snapshot.summary,
            acceptLabel: 'Close',
            fields,
          },
        },
      },
      200
    );
  } catch (err: unknown) {
    console.error(err);

    return c.json<UiResponse>(
      {
        showToast: 'Crowd Watch could not scan this thread.',
      },
      200
    );
  }
});
