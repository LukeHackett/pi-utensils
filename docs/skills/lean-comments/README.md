# lean-comments

`lean-comments` helps Pi decide when a source-code comment is worth writing, so a codebase keeps only the commentary that helps. The default is no comment.

## Use it when

You are adding, editing, reviewing, or cleaning up comments, doc comments, docstrings, or markers such as `TODO` and `FIXME`. It also applies while Pi changes code and decides whether a comment is needed.

## What it does

- Keeps a comment only when it records something meaningful that the code and its surroundings cannot show.
- Removes low-value commentary, and prefers self-explanatory code.
- Sets out rules for implementation comments, declaration documentation, and module documentation.
- Sets out rules for `TODO` and `FIXME` markers, commented-out code, suppressions and other directives, and links.
- Works across languages.

## Not for

Language-specific Javadoc detail. See [java-docs](../java-docs/README.md).

## More detail

See the [SKILL.md](../../../skills/lean-comments/SKILL.md) file.
