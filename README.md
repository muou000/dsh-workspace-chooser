# @muou000/dsh-workspace-chooser

Unified workspace creation surface for DeepSeek Harness. It provides local folder picking and a provider registry used by SSH and WSL integrations.

## Release

```sh
npm ci
npm run build:client
npm run check
npm publish --access public
```

GitHub Actions publishes a matching `v*` tag to npm using the repository `NPM_TOKEN` secret.
