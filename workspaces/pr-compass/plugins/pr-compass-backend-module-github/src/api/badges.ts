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

import {
  PullRequestBadges,
  type PullRequestBadge,
} from '@red-hat-developer-hub/backstage-plugin-pr-compass-common';
import {
  GithubBadgeReasons,
  GithubMergeableStates,
  GithubReviewDecisions,
  GithubReviewStates,
  GithubStatusCheckStates,
  type GithubBadgeReason,
  type GithubPullRequestNode,
} from './types';

/**
 * Classifies a GitHub pull request relative to the signed-in user, by the
 * reason it was gathered.
 *
 * - `NeedsReview` — the pull request is gathered because it requests the
 *   user's review — directly or from a team they belong to — and their
 *   change request on the current head does not stand, or because they
 *   reviewed it and their review was given on an older head.
 * - `MergeReady` — the user approved the current head and GitHub reports
 *   the pull request mergeable, with any required reviews satisfied and
 *   checks green.
 * - `InProgress` — everything else: drafts, a change request standing on
 *   the current head, other engagement with the current head, and
 *   owned-repository pull requests.
 *
 * A draft is never `NeedsReview`.
 *
 * @internal
 */
export function classifyGithubBadge(
  node: GithubPullRequestNode,
  reason: GithubBadgeReason = GithubBadgeReasons.RequestedReview,
): PullRequestBadge {
  if (node.isDraft) {
    return PullRequestBadges.InProgress;
  }

  const review = node.viewerLatestReview;
  const onCurrentHead = review?.commit?.oid === node.headRefOid;

  if (reason === GithubBadgeReasons.RequestedReview) {
    // The author may re-request a review after a change request without
    // pushing; the change request still stands and the author is not done.
    if (
      review?.state === GithubReviewStates.ChangesRequested &&
      onCurrentHead
    ) {
      return PullRequestBadges.InProgress;
    }
    return PullRequestBadges.NeedsReview;
  }

  if (review?.state === GithubReviewStates.Approved && onCurrentHead) {
    // Null means the repository requires no reviews.
    const requiredReviewsSatisfied =
      node.reviewDecision !== GithubReviewDecisions.ReviewRequired &&
      node.reviewDecision !== GithubReviewDecisions.ChangesRequested;
    const mergeReady =
      node.mergeable === GithubMergeableStates.Mergeable &&
      requiredReviewsSatisfied &&
      node.statusCheckRollup?.state === GithubStatusCheckStates.Success;
    return mergeReady
      ? PullRequestBadges.MergeReady
      : PullRequestBadges.InProgress;
  }

  // A change request, comment, or dismissal the user left on the current
  // head counts as engagement; nothing awaits them.
  if (onCurrentHead) {
    return PullRequestBadges.InProgress;
  }

  // No review, or a review given on an older head. Reviewed pull requests
  // owe a re-look; owned-repository pull requests owe nothing.
  return reason === GithubBadgeReasons.Reviewed
    ? PullRequestBadges.NeedsReview
    : PullRequestBadges.InProgress;
}
