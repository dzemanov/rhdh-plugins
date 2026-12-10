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
  GithubMergeableStates,
  GithubReviewDecisions,
  GithubReviewStates,
  GithubStatusCheckStates,
  type GithubPullRequestNode,
} from './types';

/**
 * Classifies a GitHub pull request relative to the signed-in user.
 *
 * - `NeedsReview` — the user still owes a review on the current head: the
 *   pull request directly requests their review and their latest review is
 *   neither an approval nor a change request on the current head. A draft is
 *   never `NeedsReview`.
 * - `MergeReady` — the user does not owe a review, the pull request is not a
 *   draft, GitHub reports it mergeable, any required reviews are satisfied,
 *   and checks are green.
 * - `InProgress` — everything else, including drafts and pull requests where
 *   the user's change request on the current head still stands.
 *
 * @internal
 */
export function classifyGithubBadge(
  node: GithubPullRequestNode,
): PullRequestBadge {
  if (node.isDraft) {
    return PullRequestBadges.InProgress;
  }

  // A review counts only while the head it was given on is still current.
  const review = node.viewerLatestReview;
  const onCurrentHead = review?.commit?.oid === node.headRefOid;
  if (review?.state === GithubReviewStates.ChangesRequested && onCurrentHead) {
    return PullRequestBadges.InProgress;
  }

  const approvedCurrentHead =
    review?.state === GithubReviewStates.Approved && onCurrentHead;
  if (!approvedCurrentHead) {
    return PullRequestBadges.NeedsReview;
  }

  // A null review decision means the repository requires no reviews, so
  // the requirement is satisfied by definition.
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
