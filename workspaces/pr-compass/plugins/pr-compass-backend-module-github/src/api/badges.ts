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
 * - `NeedsReview` — only pull requests whose review the author requests:
 *   directly, from a team the user belongs to, or by an explicit re-request
 *   after the user already reviewed.
 * - `MergeReady` — the user approved the current head and GitHub reports
 *   the pull request mergeable, with any required reviews satisfied and
 *   checks green.
 * - `InProgress` — everything else. In line with GitHub, nothing awaits the
 *   user on a pull request they already reviewed: GitHub cleared the review
 *   request when they reviewed, and the author can still be working on it.
 *   It shows up for them again once the author re-requests their review.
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

  if (reason === GithubBadgeReasons.RequestedReview) {
    // The request stands whether the user left a review or not: the author
    // may have re-requested after their review, or a team request is not
    // cleared by an individual review. This is the only path to
    // `NeedsReview` — without a request, nothing awaits the user.
    return PullRequestBadges.NeedsReview;
  }

  const review = node.viewerLatestReview;
  const onCurrentHead = review?.commit?.oid === node.headRefOid;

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

  // Everything else is `InProgress`: a change request, comment, or dismissal
  // on the current head, a review given on an older head, no review at all.
  // GitHub shows the user nothing to act on until the author re-requests
  // their review, which is gathered under `RequestedReview` instead.
  return PullRequestBadges.InProgress;
}
