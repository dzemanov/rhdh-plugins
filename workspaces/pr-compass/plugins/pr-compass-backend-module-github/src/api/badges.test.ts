/*
 * Copyright Red Hat, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { PullRequestBadges } from '@red-hat-developer-hub/backstage-plugin-pr-compass-common';
import {
  githubPullRequestNode,
  viewerReview,
} from '../../__fixtures__/githubNode';
import { classifyGithubBadge } from './badges';
import {
  GithubMergeableStates,
  GithubReviewDecisions,
  GithubReviewStates,
  GithubStatusCheckStates,
} from './types';

const MERGE_READY = {
  mergeable: GithubMergeableStates.Mergeable,
  reviewDecision: GithubReviewDecisions.Approved,
  statusCheckRollup: { state: GithubStatusCheckStates.Success },
};

describe('classifyGithubBadge', () => {
  describe('NeedsReview', () => {
    it('classifies a pending direct request without a viewer review', () => {
      expect(classifyGithubBadge(githubPullRequestNode())).toBe(
        PullRequestBadges.NeedsReview,
      );
    });

    it('classifies an unsubmitted (pending) viewer review', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Pending),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies a comment-only viewer review', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Commented),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies a dismissed viewer review', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Dismissed),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies an approval of an older head as still owed', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved, {
              onCurrentHead: false,
            }),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies a change request on an older head as owed again', () => {
      // The author claims to have addressed the feedback, often with a
      // re-request, which is why the pull request is in the gather set.
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(
              GithubReviewStates.ChangesRequested,
              { onCurrentHead: false },
            ),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies an approval without a commit', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: {
              state: GithubReviewStates.Approved,
              commit: null,
            },
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });
  });

  describe('InProgress', () => {
    it('classifies a draft even with a pending request', () => {
      expect(
        classifyGithubBadge(githubPullRequestNode({ isDraft: true })),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies a draft even when otherwise merge ready', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            isDraft: true,
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies a viewer change request on the current head', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(
              GithubReviewStates.ChangesRequested,
            ),
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request with merge conflicts', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            mergeable: GithubMergeableStates.Conflicting,
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request with an unknown merge state', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            mergeable: GithubMergeableStates.Unknown,
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request with required reviews missing', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            reviewDecision: GithubReviewDecisions.ReviewRequired,
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request with failing checks', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            statusCheckRollup: { state: GithubStatusCheckStates.Failure },
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request with pending checks', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            statusCheckRollup: { state: GithubStatusCheckStates.Pending },
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request without checks', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            statusCheckRollup: null,
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });
  });

  describe('not awaiting review (owned repositories)', () => {
    it('classifies a pull request without a viewer review as InProgress', () => {
      expect(classifyGithubBadge(githubPullRequestNode(), false)).toBe(
        PullRequestBadges.InProgress,
      );
    });

    it('classifies a stale approval as InProgress', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved, {
              onCurrentHead: false,
            }),
          }),
          false,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved, green pull request as MergeReady', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
          }),
          false,
        ),
      ).toBe(PullRequestBadges.MergeReady);
    });
  });

  describe('MergeReady', () => {
    it('classifies an approved, mergeable pull request with satisfied reviews and checks', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
          }),
        ),
      ).toBe(PullRequestBadges.MergeReady);
    });

    it('classifies an approved pull request in a repository without required reviews', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            reviewDecision: null,
          }),
        ),
      ).toBe(PullRequestBadges.MergeReady);
    });

    it('classifies an approved pull request with an outstanding change request from someone else', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            reviewDecision: GithubReviewDecisions.ChangesRequested,
          }),
        ),
      ).toBe(PullRequestBadges.InProgress);
    });
  });
});
