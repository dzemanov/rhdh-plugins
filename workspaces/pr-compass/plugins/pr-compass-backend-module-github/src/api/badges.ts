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
 * - `NeedsReview` — the user still owes a review: the pull request is
 *   gathered because it requests their review, and they have no review on
 *   the current head — none at all, a stale one given on an older head, or
 *   an approval the author explicitly re-requested.
 * - `MergeReady` — the user approved the current head and GitHub reports
 *   the pull request mergeable, with any required reviews satisfied and
 *   checks green.
 * - `InProgress` — everything else: drafts, a change request, comment, or
 *   dismissal standing on the current head, and owned-repository pull
 *   requests that do not request the user's review.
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
  const approvedCurrentHead =
    review?.state === GithubReviewStates.Approved && onCurrentHead;

  if (approvedCurrentHead) {
    if (reason === GithubBadgeReasons.RequestedReview) {
      // The author re-requested the review after the approval.
      return PullRequestBadges.NeedsReview;
    }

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

  // A change request, comment, or dismissal on the current head means the
  // user engaged; nothing awaits them.
  if (onCurrentHead) {
    return PullRequestBadges.InProgress;
  }

  // No review, an unsubmitted draft, or a review given on an older head.
  if (reason === GithubBadgeReasons.OwnedRepository) {
    return PullRequestBadges.InProgress;
  }
  return PullRequestBadges.NeedsReview;
}
