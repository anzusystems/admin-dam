# Releasing

How a new version of admin-dam is released. It is an application: nothing goes to npm. A version is its tag and its GitHub Release; prereleases and dev builds are GitHub Pre-releases.

Releases are made with [`anzusystems/release-tools`](https://github.com/anzusystems/release-tools). This page is a short summary; **all situations, checks and what happens in detail are in its [release guide](https://github.com/anzusystems/release-tools/blob/main/docs/guide.md)**.

## Commands

| Command | What it does |
|---|---|
| `yarn release:start` | starts a release or a hotfix of an older version in its own folder next to the repository, with an empty changelog file |
| `yarn release:publish` | publishes a prerelease or a dev build (the branch stays), or the final version (merges it into `main`, removes the branch and the folder unless they hold work that is not released) |
| `yarn release:cleanup` | deletes dev builds and tags that never became a release |

Every release starts with a pushed version tag. GitHub Actions checks and builds exactly the tagged commit and creates the GitHub Release, never your machine. You need Node 22.14+, git 2.38+, `gh` logged in with the scopes `repo` and `workflow`, and a git e-mail that GitHub knows.

## Arguments

Without arguments each command asks in the terminal. Arguments answer its questions instead; that is how an agent or a script runs it. Without a terminal, a question that no argument answers stops the command and names the argument to add; run it again with that argument. `yarn release:publish --help` lists all arguments, the guide explains them in [Arguments](https://github.com/anzusystems/release-tools/blob/main/docs/guide.md#arguments).

| What | Command |
|---|---|
| start a release from `main` | `yarn release:start minor` (`patch`, `major`, `X.Y.Z`) |
| start a hotfix of an older version | `yarn release:start hotfix 2.30.2` |
| an rc (`beta`, `alpha`), in the release folder | `yarn release:publish rc` |
| the final, in the release folder | `yarn release:publish final` |
| the same from the main checkout | add `--release 3.1.0`: `yarn release:publish final --release 3.1.0` |
| a dev build of the current branch | `yarn release:publish dev`, or with a name: `yarn release:publish dev new-filter` |
| cancel an open release | `yarn release:start cancel 3.1.0` |
| clean up | `yarn release:cleanup 30 --confirm-delete` (or `all`) |

Questions in the middle of a command take `--x` (yes), `--no-x` (no) or `--x <value>`. The usual ones:

- `--bypass`: the final goes on without the approval of the release pull request, when only the approval is missing and you may bypass; `--no-bypass` waits for the approval.
- `--open-prs close`: closes open pull requests into the branch that is finished or cancelled (`stop` stops, `release/X.Y.Z` retargets them).
- `--confirm-delete`: `release:cleanup` and `release:start delete` delete what they listed.

### For an agent

- Run every command with its arguments. When it stops on a question, add the argument it names and run the same command again; it continues where it stopped.
- `yarn release:publish final` waits for the approval of the release pull request (it prints the link) and then for GitHub Actions: minutes, or hours until someone approves. Run it in the background and wait until it ends.
- When a command stops, its last lines say what to do, with the exact command (for example `yarn release:publish finish 3.1.0`). Run that command; anything else they ask for (a fix, a comparison, a decision) is for the person. Never create tags, branches or GitHub Releases yourself.
- `--bypass`, `--tag-main`, `--discard`, `--delete-folder` and `--confirm-delete` skip an approval or throw work away: pass them only when the person asked for it.
- Merges and the changelog of a release go into the folder `release:start` prints (`../admin-dam-release-3.1.0`). `release:publish` with `--release 3.1.0` also runs from the main checkout.

## Rules

- `main` holds the latest released version. **Don't merge into `main`**, and don't merge a release pull request yourself: `release:publish` merges it after the version is released (the tool never pushes to `main`). Changes outside the application (`.github/`, `doc/`) are the only exception.
- **Merge into the release branch** whatever belongs in the release. Commit messages do not matter.
- **Write the changelog yourself** in `doc/changelog/<version>.md`. The tool adds its line to `CHANGELOG.md`.
- **An rc is optional.** Publish one when the version should be tested before the final; a final can also be published without it.
- **Never merge `main` into a hotfix branch.**
- **Something failed?** Run the same command again; it continues where it stopped or tells you exactly what to do.

## Examples

### New version

`main` is at 3.0.0, you want 3.1.0.

```
yarn release:start minor       opens ../admin-dam-release-3.1.0
                               merge what belongs in 3.1.0, write doc/changelog/3.1.0.md, push
yarn release:publish rc        optional: 3.1.0-rc.1, a GitHub Pre-release; test it
yarn release:publish final     3.1.0, the Latest GitHub Release, merged into main; the branch and the folder are removed
                               (they stay if they hold unreleased commits or uncommitted changes)
```

For the final, the command opens the release pull request and waits for its approval (it prints the link; `--bypass` goes on without it when you may bypass). Then it tags the approved commit; GitHub Actions runs the checks, builds it and creates the GitHub Release. Only after that is the released commit merged into `main`.

### Hotfix of an older version

The latest is 3.0.0, 2.30.1 needs a fix.

```
yarn release:start hotfix 2.30.2    opens ../admin-dam-hotfix-2.30.2
                                    put the fix in, write doc/changelog/2.30.2.md, push
yarn release:publish final          2.30.2, a GitHub Release that is not Latest
```

The changelog then reaches `main` through the pull request `docs: changelog 2.30.2`; the branch and the folder are removed once it is merged.

### Dev build

On any branch, to try something out: `yarn release:publish dev` gives a GitHub Pre-release like `3.0.0-dev.20260923143000`, or with a name, `yarn release:publish dev new-filter` gives `3.0.0-dev.new-filter`. `yarn release:cleanup` deletes old ones.
