# Roadmap

Seshat checks whether a new build still emits the signals needed to detect known incidents. The [stable CLI](https://github.com/lekovvv-cmd/seshat/releases/latest) supports offline replay, semantic comparisons, coverage scoring and release gating. See the [changelog](CHANGELOG.md) for shipped changes.

## Next priorities

| Priority | Outcome | Acceptance test |
| --- | --- | --- |
| Recording provenance | CI reports identify the build and input files used for verification. | Replacing a recording without changing its filename can be detected from the recorded digests. |
| Stale recordings | A gate can require evidence from a particular build. | Reusing an older passing set against another revision blocks the check and identifies the mismatch. |
| Console navigation | Inspect an incident from the library on narrow screens or with a keyboard. | Selecting a result exposes its details, and returning to the list preserves the filter and focus. |

## Compatibility

Keep existing version 1 incidents replayable. Preserve [CLI exit codes and JSON semantics](docs/versioning.md). Keep local verification independent of hosted services. Changes to classification must pass the [scenario checks](docs/ci.md) and include a reproducible example.

[Contribute](CONTRIBUTING.md) · [Open an issue](https://github.com/lekovvv-cmd/seshat/issues/new/choose)
