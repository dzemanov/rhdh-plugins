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

import type { LoggerService } from '@backstage/backend-plugin-api';
import type { Config } from '@backstage/config';
import {
  SourceErrorCodes,
  type PullRequest,
  type PullRequestDetails,
} from '@red-hat-developer-hub/backstage-plugin-pr-compass-common';
import {
  PullRequestProviderError,
  type GetPullRequestOptions,
  type ListPullRequestsOptions,
  type ListPullRequestsResult,
  type PullRequestProvider,
} from '@red-hat-developer-hub/backstage-plugin-pr-compass-node';
import { GithubClient } from '../api/GithubClient';
import { toGithubPullRequestProviderError } from '../api/errors';
import {
  buildReviewedApprovedSearchQuery,
  buildReviewRequestsSearchQuery,
} from '../api/queries';
import {
  GITHUB_PROVIDER_TYPE,
  MAX_SEARCH_REQUESTS,
  SEARCH_PAGE_SIZE,
} from '../constants';

/**
 * A pull request provider for GitHub that gathers the open pull requests
 * that request the caller's review.
 *
 * @internal
 */
export class GithubPullRequestProvider implements PullRequestProvider {
  readonly type = GITHUB_PROVIDER_TYPE;

  private readonly client: GithubClient;
  private readonly logger: LoggerService;

  private constructor(options: {
    client: GithubClient;
    logger: LoggerService;
  }) {
    this.client = options.client;
    this.logger = options.logger;
  }

  static fromConfig(
    config: Config,
    options: { logger: LoggerService },
  ): GithubPullRequestProvider {
    return new GithubPullRequestProvider({
      client: new GithubClient(config),
      logger: options.logger,
    });
  }

  async listPullRequests(
    options: ListPullRequestsOptions,
  ): Promise<ListPullRequestsResult> {
    const { host, token, limit } = options;
    try {
      const login = await this.client.getViewerLogin({ host, token });
      return await this.gatherPullRequests({ host, token, login, limit });
    } catch (error) {
      throw toGithubPullRequestProviderError(error, host);
    }
  }

  async getPullRequest(
    options: GetPullRequestOptions,
  ): Promise<PullRequestDetails> {
    const { host, token, repo, number, commentsLimit } = options;
    const id = `${host}/${repo}#${number}`;
    const [owner, name, ...extraSegments] = repo.split('/');
    if (!owner || !name || extraSegments.length > 0) {
      throw new PullRequestProviderError(
        SourceErrorCodes.NOT_FOUND,
        `Pull request not found: ${id}`,
      );
    }
    try {
      const details = await this.client.getPullRequest({
        host,
        token,
        owner,
        name,
        number,
        commentsLimit,
      });
      if (!details) {
        throw new PullRequestProviderError(
          SourceErrorCodes.NOT_FOUND,
          `Pull request not found: ${id}`,
        );
      }
      return details;
    } catch (error) {
      throw toGithubPullRequestProviderError(error, host);
    }
  }

  /**
   * Gathers the caller's pull requests: the open pull requests requesting
   * their review first, then the approved ones they reviewed that may be
   * waiting on a merge. Review requests take priority for the gather cap,
   * pull requests are deduplicated across the searches, and the request
   * budget is shared.
   */
  private async gatherPullRequests(options: {
    host: string;
    token: string;
    login: string;
    limit: number;
  }): Promise<ListPullRequestsResult> {
    const { host, token, login, limit } = options;
    const items: PullRequest[] = [];
    const seenIds = new Set<string>();
    let requests = 0;

    for (const searchQuery of [
      buildReviewRequestsSearchQuery(login),
      buildReviewedApprovedSearchQuery(login),
    ]) {
      if (items.length >= limit || requests >= MAX_SEARCH_REQUESTS) {
        break;
      }

      let after: string | undefined;
      let hasNextPage = true;
      while (
        items.length < limit &&
        hasNextPage &&
        requests < MAX_SEARCH_REQUESTS
      ) {
        const page = await this.client.searchPullRequests({
          host,
          token,
          searchQuery,
          first: Math.min(SEARCH_PAGE_SIZE, limit - items.length),
          after,
        });
        requests += 1;

        let skippedCount = page.skippedCount;
        for (const pullRequest of page.items) {
          if (seenIds.has(pullRequest.id)) {
            skippedCount += 1;
            continue;
          }
          if (items.length >= limit) {
            break;
          }
          seenIds.add(pullRequest.id);
          items.push(pullRequest);
        }
        if (skippedCount > 0) {
          this.logger.warn(
            `Skipped ${skippedCount} unusable or duplicate pull request(s) from GitHub host '${host}'`,
          );
        }

        hasNextPage = page.hasNextPage;
        after = page.endCursor;
      }

      // The search has more matches than were gathered.
      if (hasNextPage) {
        this.logger.info(
          `GitHub search '${searchQuery}' for host '${host}' was truncated after ${items.length} gathered pull requests`,
        );
        return { items, truncated: true };
      }
    }

    return { items, truncated: false };
  }
}
