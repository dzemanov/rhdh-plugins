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

/**
 * Pull request fields shared by the list and single pull request queries.
 *
 * @internal
 */
const PULL_REQUEST_FIELDS = `
  fragment pullRequestFields on PullRequest {
    number
    url
    title
    updatedAt
    isDraft
    headRefOid
    mergeable
    reviewDecision
    viewerLatestReview {
      state
      commit {
        oid
      }
    }
    statusCheckRollup {
      state
    }
    repository {
      nameWithOwner
    }
    author {
      __typename
      login
      avatarUrl
      ... on User {
        name
      }
    }
  }
`;

/**
 * Resolves the login of the caller.
 *
 * @internal
 */
export const VIEWER_LOGIN_QUERY = `
  query viewerLogin {
    viewer {
      login
    }
  }
`;

/**
 * Searches the open pull requests matching a search query. Every field
 * needed to classify a badge is part of the same response.
 *
 * @internal
 */
export const PULL_REQUESTS_SEARCH_QUERY = `
  query searchPullRequests(
    $searchQuery: String!
    $first: Int!
    $after: String
  ) {
    search(query: $searchQuery, type: ISSUE, first: $first, after: $after) {
      issueCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ... on PullRequest {
          ...pullRequestFields
        }
      }
    }
  }
  ${PULL_REQUEST_FIELDS}
`;

/**
 * Fetches a single pull request with its recent comments.
 *
 * @internal
 */
export const PULL_REQUEST_QUERY = `
  query pullRequest(
    $owner: String!
    $name: String!
    $number: Int!
    $commentsFirst: Int!
  ) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        ...pullRequestFields
        body
        comments(last: $commentsFirst) {
          totalCount
          nodes {
            databaseId
            body
            createdAt
            updatedAt
            author {
              __typename
              login
              avatarUrl
              ... on User {
                name
              }
            }
          }
        }
      }
    }
  }
  ${PULL_REQUEST_FIELDS}
`;

/**
 * Builds the GitHub search query for the open pull requests that directly
 * request the given user's review, most recently updated first.
 *
 * @internal
 */
export function buildReviewRequestsSearchQuery(login: string): string {
  return `is:pr is:open archived:false sort:updated-desc user-review-requested:${login}`;
}

/**
 * Builds the GitHub search query for the open, approved pull requests the
 * given user has reviewed — the pull requests that may be waiting on a
 * merge — most recently updated first.
 *
 * @internal
 */
export function buildReviewedApprovedSearchQuery(login: string): string {
  return `is:pr is:open archived:false sort:updated-desc reviewed-by:${login} review:approved`;
}
