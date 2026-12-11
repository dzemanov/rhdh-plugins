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
  GithubBadgeReasons,
  GithubMergeableStates,
  GithubReviewDecisions,
  GithubReviewStates,
  GithubStatusCheckStates,
} from './types';

const { Reviewed, OwnedRepository } = GithubBadgeReasons;

const MERGE_READY = {
  mergeable: GithubMergeableStates.Mergeable,
  reviewDecision: GithubReviewDecisions.Approved,
  statusCheckRollup: { state: GithubStatusCheckStates.Success },
};

describe('classifyGithubBadge', () => {
  describe('requested review', () => {
    it('classifies a request without a viewer review as NeedsReview', () => {
      expect(classifyGithubBadge(githubPullRequestNode())).toBe(
        PullRequestBadges.NeedsReview,
      );
    });

    it('classifies a request standing after an approval of the current head as NeedsReview', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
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

    it('classifies a request standing over a change request on the current head as NeedsReview', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(
              GithubReviewStates.ChangesRequested,
            ),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies a request with a comment on the current head as NeedsReview', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Commented),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies a request with a dismissal on the current head as NeedsReview', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Dismissed),
          }),
        ),
      ).toBe(PullRequestBadges.NeedsReview);
    });

    it('classifies a draft even with a pending request', () => {
      expect(
        classifyGithubBadge(githubPullRequestNode({ isDraft: true })),
      ).toBe(PullRequestBadges.InProgress);
    });
  });

  describe('reviewed', () => {
    it('classifies an approved, green pull request as MergeReady', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
          }),
          Reviewed,
        ),
      ).toBe(PullRequestBadges.MergeReady);
    });

    it('classifies an approved pull request in a repository without required reviews as MergeReady', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            reviewDecision: null,
          }),
          Reviewed,
        ),
      ).toBe(PullRequestBadges.MergeReady);
    });

    it('classifies an approved pull request with an outstanding change request from someone else as InProgress', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
            reviewDecision: GithubReviewDecisions.ChangesRequested,
          }),
          Reviewed,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it.each([
      ['merge conflicts', { mergeable: GithubMergeableStates.Conflicting }],
      ['an unknown merge state', { mergeable: GithubMergeableStates.Unknown }],
      [
        'required reviews missing',
        { reviewDecision: GithubReviewDecisions.ReviewRequired },
      ],
      [
        'failing checks',
        { statusCheckRollup: { state: GithubStatusCheckStates.Failure } },
      ],
      [
        'pending checks',
        { statusCheckRollup: { state: GithubStatusCheckStates.Pending } },
      ],
      ['no checks', { statusCheckRollup: null }],
    ])(
      'classifies an approved pull request with %s as InProgress',
      (_name, overrides) => {
        expect(
          classifyGithubBadge(
            githubPullRequestNode({
              viewerLatestReview: viewerReview(GithubReviewStates.Approved),
              ...MERGE_READY,
              ...overrides,
            }),
            Reviewed,
          ),
        ).toBe(PullRequestBadges.InProgress);
      },
    );

    it('classifies a comment on the current head as InProgress', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Commented),
          }),
          Reviewed,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies a change request on the current head as InProgress', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(
              GithubReviewStates.ChangesRequested,
            ),
          }),
          Reviewed,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies a stale approval as InProgress until a re-request', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved, {
              onCurrentHead: false,
            }),
          }),
          Reviewed,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies a stale change request as InProgress until a re-request', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(
              GithubReviewStates.ChangesRequested,
              { onCurrentHead: false },
            ),
          }),
          Reviewed,
        ),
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
          Reviewed,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });
  });

  describe('owned repository', () => {
    it('classifies a pull request without a viewer review as InProgress', () => {
      expect(
        classifyGithubBadge(githubPullRequestNode(), OwnedRepository),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies a stale approval as InProgress', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved, {
              onCurrentHead: false,
            }),
          }),
          OwnedRepository,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });

    it('classifies an approved pull request as MergeReady when it is ready', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(GithubReviewStates.Approved),
            ...MERGE_READY,
          }),
          OwnedRepository,
        ),
      ).toBe(PullRequestBadges.MergeReady);
    });

    it('classifies a change request on the current head as InProgress', () => {
      expect(
        classifyGithubBadge(
          githubPullRequestNode({
            viewerLatestReview: viewerReview(
              GithubReviewStates.ChangesRequested,
            ),
          }),
          OwnedRepository,
        ),
      ).toBe(PullRequestBadges.InProgress);
    });
  });
});
