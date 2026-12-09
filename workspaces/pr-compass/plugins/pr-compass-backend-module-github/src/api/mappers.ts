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
  PullRequestCIStates,
  ScmUserAccountTypes,
  type PullRequest,
  type PullRequestCIState,
  type PullRequestComment,
  type PullRequestDetails,
  type ScmUser,
} from '@red-hat-developer-hub/backstage-plugin-pr-compass-common';
import { classifyGithubBadge } from './badges';
import { GITHUB_PROVIDER_TYPE } from '../constants';
import {
  GithubActorTypes,
  GithubStatusCheckStates,
  type GithubActor,
  type GithubPullRequestDetailsNode,
  type GithubPullRequestNode,
  type GithubStatusCheckState,
} from './types';

/** Stand-in for authors GitHub no longer resolves. */
function ghostUser(host: string): ScmUser {
  return {
    id: `${host}/ghost`,
    username: 'ghost',
    accountType: ScmUserAccountTypes.User,
  };
}

/**
 * Maps a GitHub actor to an SCM user. The id is the host-qualified login,
 * unique across sources. Deleted or unresolved authors map to the GitHub
 * `ghost` user.
 *
 * @internal
 */
export function toScmUser(
  author: GithubActor | null | undefined,
  host: string,
): ScmUser {
  const login = author?.login;
  if (!login) {
    return ghostUser(host);
  }
  return {
    id: `${host}/${login}`,
    username: login,
    accountType:
      author?.__typename === GithubActorTypes.Bot
        ? ScmUserAccountTypes.Bot
        : ScmUserAccountTypes.User,
    displayName: author?.name ?? undefined,
    avatarUrl: author?.avatarUrl ?? undefined,
  };
}

/**
 * Maps an aggregated GitHub check state to a CI state.
 *
 * @internal
 */
export function toCIState(
  state?: GithubStatusCheckState | null,
): PullRequestCIState {
  switch (state) {
    case GithubStatusCheckStates.Success:
      return PullRequestCIStates.Success;
    case GithubStatusCheckStates.Failure:
    case GithubStatusCheckStates.Error:
      return PullRequestCIStates.Failure;
    case GithubStatusCheckStates.Pending:
    case GithubStatusCheckStates.Expected:
      return PullRequestCIStates.Pending;
    default:
      return PullRequestCIStates.Unknown;
  }
}

/**
 * Maps a GitHub pull request node, or `null` when its repository cannot be
 * resolved.
 *
 * @internal
 */
export function toPullRequest(
  node: GithubPullRequestNode,
  host: string,
): PullRequest | null {
  const repo = node.repository?.nameWithOwner;
  if (!repo || !node.number) {
    return null;
  }
  return {
    id: `${host}/${repo}#${node.number}`,
    provider: GITHUB_PROVIDER_TYPE,
    host,
    url: node.url,
    title: node.title,
    repo,
    number: node.number,
    updatedAt: node.updatedAt,
    badge: classifyGithubBadge(node),
    author: toScmUser(node.author, host),
  };
}

/**
 * Maps a GitHub pull request node with comments to pull request details, or
 * `null` when its repository cannot be resolved. Comments without an ID or
 * creation timestamp are dropped.
 *
 * @internal
 */
export function toPullRequestDetails(
  node: GithubPullRequestDetailsNode,
  host: string,
): PullRequestDetails | null {
  const pullRequest = toPullRequest(node, host);
  if (!pullRequest) {
    return null;
  }

  const commentNodes = node.comments?.nodes ?? [];
  const comments: PullRequestComment[] = [];
  for (const comment of commentNodes) {
    if (!comment?.databaseId || !comment.createdAt) {
      continue;
    }
    comments.push({
      id: String(comment.databaseId),
      author: toScmUser(comment.author, host),
      body: comment.body ?? '',
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt ?? undefined,
    });
  }

  return {
    ...pullRequest,
    description: node.body ?? '',
    ciStatus: { state: toCIState(node.statusCheckRollup?.state) },
    comments,
    commentsTruncated:
      (node.comments?.totalCount ?? comments.length) > comments.length,
  };
}
