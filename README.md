# Visual Regression Action

GitHub Action that captures full-page screenshots of staging and production URLs, diffs them, and reports visual changes on pull requests.

## Usage

Add the action to your workflow:

```yaml
- uses: your-org/visual-regression-action@v0.1
  with:
    staging-url: 'https://staging.example.com'
    production-url: 'https://example.com'
```

### Required inputs

| Input | Description |
|-------|-------------|
| `staging-url` | URL of the staging environment to capture |
| `production-url` | URL of the production (baseline) environment to capture |

### Optional inputs

| Input | Default | Description |
|-------|---------|-------------|
| `viewport-width` | `1280` | Viewport width in pixels |
| `viewport-height` | `720` | Viewport height in pixels |
| `diff-threshold` | `0` | Maximum allowed diff pixel count; above this the run is considered failed |

### Outputs

- `diff_count` — Number of differing pixels
- `failed` — `true` if diff pixel count exceeds `diff-threshold`, otherwise `false`

The action writes the `vrdiff-out` directory (e.g. `staging.png`, `production.png`, `diff.png`, `diff_count.txt`). In a typical setup, your workflow uploads this as an artifact and comments on the PR with the result and a link to the artifacts.

### Example workflow

The repo includes an example workflow at `.github/workflows/visual-regression.yml`. Set repository variables (or secrets) **STAGING_URL** and **PRODUCTION_URL** for that workflow to run.

## License

[MIT](LICENSE)
