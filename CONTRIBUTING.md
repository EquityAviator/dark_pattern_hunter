# Contributing

## Set up

You need Node.js ≥ 18.19 and pnpm 9.3.

```bash
corepack enable
pnpm install     # also builds every workspace package
pnpm test
```

## Make a change

1. Branch from `main`: `git checkout -b feat/short-name`
2. Make the change, with tests for new behaviour in the package's `tests/` folder.
3. Run `pnpm build` and `pnpm test`.
4. Open a pull request against `main`.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/), and a **scope is required** (checked by commitlint):

```
feat(detection): suppress overlapping boxes per viewport
docs(readme): add model results
```

## Where things go

| Change | Location |
|---|---|
| Extension screens | `apps/chrome-extension/src/extension/` |
| Pattern categories | `packages/domain/src/taxonomy/` |
| AI providers, prompts, response parsing | `packages/inference/src/` |
| Scan pipeline | `packages/detection/src/` |
| Journey agent, scripts and rule-based checks | `packages/agent/src/` |
| Lab shop and evaluation scripts | `apps/eval-lab/` |
| Scoring | `packages/eval/src/` |
| Export formats | `packages/dataset/src/export/` |
| Model download, export and training | `model/` |
| Python collector | `dataset-collector/` |
| Documentation | `docs/` (add it to `docs/README.md`) |

## Never commit

API keys, tokens, `.env` files, model weights, or collected datasets. The usual locations are already in `.gitignore`.
