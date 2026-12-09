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

import type { Config } from '@backstage/config';
import { ScmIntegrations } from '@backstage/integration';
import { graphql } from '@octokit/graphql';
import type {
  PullRequest,
  PullRequestDetails,
} from '@red-hat-developer-hub/backstage-plugin-pr-compass-common';
import { toPullRequest, toPullRequestDetails } from './mappers';
import { MAX_COMMENTS_PAGE_SIZE } from '../constants';
import {
  PULL_REQUEST_QUERY,
  REVIEW_REQUESTS_QUERY,
  VIEWER_LOGIN_QUERY,
  buildReviewRequestsSearchQuery,
} from './queries';
import type {
  GithubPullRequestResponse,
  GithubReviewRequestsResponse,
  GithubViewerResponse,
} from './types';

type GithubGraphqlClient = typeof graphql;

/** Options for a GitHub request. */
export type GithubRequestOptions = {
  /** Hostname of the configured GitHub integration. */
  host: string;
  /** Access token of the caller. Used for this request only. */
  token: string;
};

/** Options for a review requests search. */
export type GithubReviewRequestsOptions = GithubRequestOptions & {
  /** Login of the caller, to search their review requests. */
  login: string;
  /** Number of pull requests to fetch, at most the search page size. */
  first: number;
  /** Cursor of the page to continue from. */
  after?: string;
};

/** A page of mapped review requests. */
export type GithubReviewRequestsPage = {
  /** Mapped pull requests of the page. */
  items: PullRequest[];
  /** Nodes that could not be mapped, e.g. without a resolvable repository. */
  skippedCount: number;
  /** Whether the search reports more matching pull requests. */
  hasNextPage: boolean;
  /** Cursor of the next page, when {@link hasNextPage} is set. */
  endCursor?: string;
};

/** Options for fetching a single pull request. */
export type GithubPullRequestOptions = GithubRequestOptions & {
  owner: string;
  name: string;
  number: number;
  /** Number of recent comments to fetch. */
  commentsLimit: number;
};

/**
 * PR Compass GraphQL client against the configured integration of each host with the caller's token.
 *
 * @internal
 */
export class GithubClient {
  private readonly integrations: ScmIntegrations;

  constructor(config: Config) {
    this.integrations = ScmIntegrations.fromConfig(config);
  }

  /** Resolves the login of the caller. */
  async getViewerLogin(options: GithubRequestOptions): Promise<string> {
    const client = this.createClient(options);
    const response = await client<GithubViewerResponse>(VIEWER_LOGIN_QUERY);
    const login = response.viewer?.login;
    if (!login) {
      throw new Error(
        `GitHub did not return a login for host '${options.host}'`,
      );
    }
    return login;
  }

  /** Searches the open pull requests that directly request the login's review. */
  async getReviewRequests(
    options: GithubReviewRequestsOptions,
  ): Promise<GithubReviewRequestsPage> {
    const { host, token, login, first, after } = options;
    const client = this.createClient({ host, token });
    const response = await client<GithubReviewRequestsResponse>(
      REVIEW_REQUESTS_QUERY,
      {
        searchQuery: buildReviewRequestsSearchQuery(login),
        first,
        after,
      },
    );

    const items: PullRequest[] = [];
    let skippedCount = 0;
    for (const node of response.search?.nodes ?? []) {
      const pullRequest = node ? toPullRequest(node, host) : null;
      if (pullRequest) {
        items.push(pullRequest);
      } else {
        skippedCount += 1;
      }
    }
    return {
      items,
      skippedCount,
      hasNextPage: Boolean(response.search?.pageInfo?.hasNextPage),
      endCursor: response.search?.pageInfo?.endCursor ?? undefined,
    };
  }

  /**
   * Fetches a single pull request with its recent comments, or `null` when
   * it does not exist or cannot be mapped.
   */
  async getPullRequest(
    options: GithubPullRequestOptions,
  ): Promise<PullRequestDetails | null> {
    const { host, token, owner, name, number, commentsLimit } = options;
    const client = this.createClient({ host, token });
    const commentsFirst = Math.min(
      Math.max(commentsLimit, 1),
      MAX_COMMENTS_PAGE_SIZE,
    );
    const response = await client<GithubPullRequestResponse>(
      PULL_REQUEST_QUERY,
      {
        owner,
        name,
        number,
        commentsFirst,
      },
    );
    const node = response.repository?.pullRequest;
    return node ? toPullRequestDetails(node, host) : null;
  }

  private createClient({
    host,
    token,
  }: GithubRequestOptions): GithubGraphqlClient {
    const integration = this.integrations.github.byHost(host);
    if (!integration) {
      throw new Error(`No GitHub integration configured for host '${host}'`);
    }
    const baseUrl =
      integration.config.apiBaseUrl ??
      (host === 'github.com'
        ? 'https://api.github.com'
        : `https://${host}/api/v3`);
    return graphql.defaults({
      baseUrl,
      headers: { authorization: `Bearer ${token}` },
    });
  }
}
