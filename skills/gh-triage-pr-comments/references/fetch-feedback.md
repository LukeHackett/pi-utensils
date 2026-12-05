# Fetch feedback

A pull request carries two kinds of review feedback:

- **Threads**: comments on lines of code. A thread can hold replies, and it can be resolved.
- **Review summaries**: the text that a reviewer writes when they submit a review, for example "Changes requested". This text is not tied to a line.

The REST endpoint `/pulls/<n>/comments` returns every comment, including replies and resolved threads, and it does not say which threads are resolved. Use the GraphQL queries below. They report `isResolved`, `isOutdated`, and the node `id` that is needed to resolve a thread later.

`--paginate` follows only one connection for each query, so threads and review summaries use two queries.

## Find the repository

```bash
gh repo view --json owner,name --jq '.owner.login, .name'
```

The first line is `<OWNER>` and the second line is `<REPO>`.

## Threads

Save this query to a temporary file, for example `$THREADS_QUERY_FILE`.

```graphql
query ($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviewThreads(first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          isResolved
          isOutdated
          path
          line
          startLine
          originalLine
          originalStartLine
          comments(first: 100) {
            nodes {
              databaseId
              author {
                login
              }
              body
              diffHunk
            }
          }
        }
      }
    }
  }
}
```

Run it and keep the unresolved threads:

```bash
THREADS="$(gh api graphql --paginate \
  -F owner="<OWNER>" -F repo="<REPO>" -F number=<PR_NUMBER> \
  -f query="$(cat "$THREADS_QUERY_FILE")" \
  --jq '.data.repository.pullRequest.reviewThreads.nodes[]' \
  | jq --slurp '
    map(select(.isResolved | not))
    | map({
        thread_id:  .id,
        path:       .path,
        line:       (.line // .originalLine),
        start_line: (.startLine // .originalStartLine // .line // .originalLine),
        outdated:   .isOutdated,
        reply_to:   .comments.nodes[0].databaseId,
        diff_hunk:  .comments.nodes[0].diffHunk,
        comments:   (.comments.nodes | map({
          id:         .databaseId,
          author:     (.author.login // "ghost"),
          body:       .body,
          suggestion: (
            .body
            | try (capture("```suggestion\\r?\\n(?P<code>[\\s\\S]*?)\\r?\\n```"; "m") | .code) catch ""
          )
        }))
      })
  ')"
```

## Review summaries

Save this query to a temporary file, for example `$REVIEWS_QUERY_FILE`.

```graphql
query ($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviews(first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          databaseId
          state
          body
          author {
            login
          }
        }
      }
    }
  }
}
```

Run it and keep the reviews that have text. A review that has no text only carries line comments, and the threads query already covers those. Drop pending reviews, which belong to the person who runs the command.

```bash
REVIEWS="$(gh api graphql --paginate \
  -F owner="<OWNER>" -F repo="<REPO>" -F number=<PR_NUMBER> \
  -f query="$(cat "$REVIEWS_QUERY_FILE")" \
  --jq '.data.repository.pullRequest.reviews.nodes[]' \
  | jq --slurp '
    map(select(.state != "PENDING" and (.body | gsub("\\s"; "") != "")))
    | map({
        id:     .databaseId,
        author: (.author.login // "ghost"),
        state:  .state,
        body:   .body
      })
  ')"
```

## Combine

```bash
jq -n --argjson threads "$THREADS" --argjson reviews "$REVIEWS" \
  '{threads: $threads, reviews: $reviews}'
```

If both arrays are empty, there is nothing to review.

## Output

The result is a JSON object with a `threads` array and a `reviews` array.

Each element of `threads` has:

| Field        | Description                                                           |
| ------------ | --------------------------------------------------------------------- |
| `thread_id`  | GraphQL node ID of the thread. Used only to resolve the thread        |
| `path`       | Repo-relative path of the file that the thread targets                |
| `line`       | Last line of the highlighted range (1-based)                          |
| `start_line` | First line of the highlighted range (equals `line` for one line)      |
| `outdated`   | `true` when later commits changed the lines that the thread points at |
| `reply_to`   | ID of the first comment of the thread. Used as the target of a reply  |
| `diff_hunk`  | The diff hunk that GitHub shows next to the first comment             |
| `comments`   | The comments of the thread, oldest first                              |

Each element of `comments` has:

| Field        | Description                                                              |
| ------------ | ------------------------------------------------------------------------ |
| `id`         | Comment ID                                                               |
| `author`     | Login of the user or bot. Bots have no `[bot]` suffix in GraphQL results |
| `body`       | Raw comment body                                                         |
| `suggestion` | Code from a `suggestion` block, or an empty string when there is none    |

Each element of `reviews` has:

| Field    | Description                                                  |
| -------- | ------------------------------------------------------------ |
| `id`     | Review ID                                                    |
| `author` | Login of the user or bot                                     |
| `state`  | `APPROVED`, `CHANGES_REQUESTED`, `COMMENTED`, or `DISMISSED` |
| `body`   | Raw text of the review                                       |

A thread can hold replies. Read the whole thread before you decide what to do, because a later reply can withdraw the request or change it.
