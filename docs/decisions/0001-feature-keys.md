# 0001: Feature keys

Decided 2026-12-02. Answers sprint 0 task 4 and review blocking issue 9.

## Decision

- A feature key is the instance's prefix, a hyphen and a number: `SHP-142`.
- The prefix is 2 to 6 letters or digits, starting with a letter. An admin picks it when setting
  up the organization. It can change until the first key is issued, then never.
- Numbers come from a counter on the organization row, inside the transaction that creates the
  feature, so two features created at once never share a key.
- Keys carry no product group. Features move between groups, and a key never changes.
- Initiatives use the same prefix with an `I`: `SHP-I7`. Linking only looks for feature keys.
- Other references to a feature, such as its Aha number after import, go in `feature_key_alias`.
  Looking up a feature by key also finds it by alias.

## Where a key goes

Linking (LNK-1) looks for the key in, first match wins: the spec folder or frontmatter, the
branch name, the PR title or description, a work item field or tag. Matching ignores case, so a
branch like `shp-142-sso` links to `SHP-142`. `findFeatureKeys` in `@shipped/planning` is that
matcher.

## Not chosen

- A prefix per product group (`PLAT-142`): breaks when a feature moves.
- A bare number (`#142`): collides with GitHub issue and PR numbers and ADO `AB#` mentions.
- One fixed prefix for every instance (`F-142`): a short prefix matches noise in PR text.

## Still open

Review question 12: whether an imported feature keeps its Aha reference as its key. This design
keeps it as an alias and issues a new key, which the import can change if the answer is
different.
