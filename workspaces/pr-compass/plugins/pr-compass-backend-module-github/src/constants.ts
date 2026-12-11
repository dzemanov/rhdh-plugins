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

/** SCM provider type of the GitHub pull request provider. */
export const GITHUB_PROVIDER_TYPE = 'github';

/** Pull requests fetched per GitHub search request. */
export const SEARCH_PAGE_SIZE = 50;

/** Upper bound on gather requests per list call, shared across the searches and the owned repository batches. */
export const MAX_GATHER_REQUESTS = 20;

/** GitHub caps connection page sizes at 100 items. */
export const MAX_COMMENTS_PAGE_SIZE = 100;

/** Owned repositories queried per request. */
export const OWNED_REPOSITORIES_PER_REQUEST = 25;

/** Open pull requests fetched per owned repository. */
export const OPEN_PULL_REQUESTS_PER_REPOSITORY = 10;
