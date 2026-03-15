# Visual Regression Action

GitHub Action that captures full-page screenshots of staging and production URLs, diffs them, and reports visual changes on pull requests.

## Usage

Add the action to your workflow:

```yaml
- uses: your-org/visual-regression-action@v0.1
  with:
    staging-url: 'https://staging.example.com'
    production-url: 'https://example.com'
    paths: '/, /about, /pricing'
    viewports: '1280x720, 375x667'
    hide-selectors: '#cookie-banner, .ads'
```

### Required inputs

| Input | Description |
|-------|-------------|
| `staging-url` | URL of the staging environment to capture |
| `production-url` | URL of the production (baseline) environment to capture |

### Optional inputs

| Input | Default | Description |
|-------|---------|-------------|
| `paths` | `/` | Comma-separated list of paths to check (e.g., `/,/about,/pricing`) |
| `viewports` | `1280x720` | Comma-separated list of viewports (e.g., `1280x720,375x667`) |
| `hide-selectors` | `''` | Comma-separated list of CSS selectors to hide to prevent false positives (e.g., `.cookie-banner, #ads`) |
| `diff-threshold` | `0` | Maximum allowed total diff pixel count; above this the run is considered failed |

### Outputs

- `diff_count` — Total number of differing pixels across all paths and viewports
- `failed` — `true` if total diff pixel count exceeds `diff-threshold`, otherwise `false`

The action writes the `vrdiff-out` directory containing all screenshots and diff images for each path and viewport (e.g., `_-1280x720-staging.png`, `_about-1280x720-production.png`, `_about-1280x720-diff.png`, `diff_count.txt`). In a typical setup, your workflow uploads this as an artifact and comments on the PR with the result and a link to the artifacts.

### Example workflow

The repo includes an example workflow at `.github/workflows/visual-regression.yml`. Set repository variables (or secrets) **STAGING_URL** and **PRODUCTION_URL** for that workflow to run.

## License

[MIT](LICENSE)
