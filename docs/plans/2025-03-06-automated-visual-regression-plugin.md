# Automated Visual Regression Testing Plugin — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A plug-and-play GitHub Action that captures screenshots of staging and production URLs, diffs them with Pixelmatch, and posts the diff image and pass/fail to the Pull Request so UI regressions are caught before merge.

**Architecture:** A Node.js Dockerized script (Puppeteer + Pixelmatch) runs in the user’s CI; a composite GitHub Action invokes that script (or a pre-built Docker image), collects the diff output, and uses the GitHub API to comment on the PR. No backend required for MVP; everything runs in the runner.

**Tech Stack:** Node.js 20, TypeScript, Puppeteer, Pixelmatch, PNGJS, Docker, GitHub Actions (composite action + workflow), @actions/github, @actions/core.

---

## Phase 1: Project and diff script (TDD)

### Task 1: Repo and package setup

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`

**Step 1: Create `package.json`**

```json
{
  "name": "visual-regression-action",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc",
    "diff": "node dist/diff.js",
    "test": "node --experimental-vm-modules node_modules/jest/bin/jest.js"
  },
  "dependencies": {
    "pixelmatch": "^5.3.0",
    "pngjs": "^7.0.0",
    "puppeteer": "^23.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.10.0",
    "@types/pixelmatch": "^5.2.6",
    "@types/pngjs": "^6.0.4",
    "jest": "^29.7.0",
    "ts-jest": "^29.1.1",
    "typescript": "^5.3.0"
  }
}
```

**Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*"]
}
```

**Step 3: Create `.gitignore`**

```
node_modules/
dist/
*.png
.env
.DS_Store
```

**Step 4: Install and verify**

Run: `cd /Users/jerry-poon/dev/visual-regression && npm install`  
Expected: dependencies installed, no errors.

**Step 5: Commit**

```bash
git add package.json tsconfig.json .gitignore
git commit -m "chore: init package and TypeScript config"
```

---

### Task 2: Screenshot module — failing test

**Files:**
- Create: `src/screenshot.ts`
- Create: `tests/screenshot.test.ts`

**Step 1: Write the failing test**

In `tests/screenshot.test.ts`:

```typescript
import { captureScreenshot } from '../src/screenshot.js';

describe('captureScreenshot', () => {
  it('returns a Buffer of PNG bytes for a given URL', async () => {
    const buffer = await captureScreenshot('https://example.com', { width: 1280, height: 720 });
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 8).toString()).toBe('\x89PNG\r\n\x1a\n');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test`  
Expected: FAIL — `captureScreenshot` not defined / module not found.

**Step 3: Stub implementation**

In `src/screenshot.ts`:

```typescript
import puppeteer from 'puppeteer';

export interface ScreenshotOptions {
  width?: number;
  height?: number;
}

export async function captureScreenshot(
  url: string,
  options: ScreenshotOptions = {}
): Promise<Buffer> {
  const { width = 1280, height = 720 } = options;
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    const buffer = await page.screenshot({ type: 'png', fullPage: false });
    return Buffer.from(buffer as ArrayBuffer);
  } finally {
    await browser.close();
  }
}
```

**Step 4: Add Jest config**

Create `jest.config.js`:

```javascript
export default {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  testMatch: ['**/tests/**/*.test.ts'],
};
```

**Step 5: Run test**

Run: `npm test`  
Expected: PASS (may need network for first run; consider mocking in a later task if flaky).

**Step 6: Commit**

```bash
git add src/screenshot.ts tests/screenshot.test.ts jest.config.js
git commit -m "feat: add captureScreenshot with Puppeteer"
```

---

### Task 3: Image diff module — failing test

**Files:**
- Create: `src/diff.ts`
- Create: `tests/diff.test.ts`

**Step 1: Write the failing test**

In `tests/diff.test.ts`:

```typescript
import { compareImages } from '../src/diff.js';
import { PNG } from 'pngjs';

function createSolidPng(width: number, height: number, r: number, g: number, b: number): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height * 4; i += 4) {
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

describe('compareImages', () => {
  it('returns zero pixel diff for identical images', async () => {
    const img = createSolidPng(10, 10, 100, 150, 200);
    const { diffCount, diffImageBuffer } = await compareImages(img, img);
    expect(diffCount).toBe(0);
    expect(Buffer.isBuffer(diffImageBuffer)).toBe(true);
  });

  it('returns positive pixel diff for different images', async () => {
    const a = createSolidPng(10, 10, 0, 0, 0);
    const b = createSolidPng(10, 10, 255, 255, 255);
    const { diffCount } = await compareImages(a, b);
    expect(diffCount).toBeGreaterThan(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/diff.test.ts`  
Expected: FAIL — `compareImages` not defined.

**Step 3: Implement `compareImages`**

In `src/diff.ts`:

```typescript
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

export interface CompareResult {
  diffCount: number;
  diffImageBuffer: Buffer;
}

export async function compareImages(imgA: Buffer, imgB: Buffer): Promise<CompareResult> {
  const pngA = PNG.sync.read(imgA);
  const pngB = PNG.sync.read(imgB);
  const { width, height } = pngA;
  if (pngB.width !== width || pngB.height !== height) {
    throw new Error('Image dimensions must match');
  }
  const diff = new PNG({ width, height });
  const diffCount = pixelmatch(
    pngA.data,
    pngB.data,
    diff.data,
    width,
    height,
    { threshold: 0.1 }
  );
  const diffImageBuffer = PNG.sync.write(diff);
  return { diffCount, diffImageBuffer };
}
```

**Step 4: Run test**

Run: `npm test -- tests/diff.test.ts`  
Expected: PASS.

**Step 5: Commit**

```bash
git add src/diff.ts tests/diff.test.ts
git commit -m "feat: add compareImages with Pixelmatch"
```

---

### Task 4: CLI entrypoint (staging vs production)

**Files:**
- Create: `src/diff.js` (or keep as TS and reference `dist/diff.js` from package.json)
- Modify: `package.json` (script already points to `dist/diff.js`)

Use TypeScript; entrypoint `src/cli.ts` compiles to `dist/cli.js`. Update script in package.json to `node dist/cli.js`.

**Step 1: Add CLI script in package.json**

Change `"diff": "node dist/diff.js"` to `"diff": "node dist/cli.js"`.

**Step 2: Write CLI that reads env and writes outputs**

Create `src/cli.ts`:

```typescript
import { captureScreenshot } from './screenshot.js';
import { compareImages } from './diff.js';
import { writeFileSync } from 'fs';
import { join } from 'path';

async function main(): Promise<void> {
  const stagingUrl = process.env.STAGING_URL ?? process.argv[2];
  const productionUrl = process.env.PRODUCTION_URL ?? process.argv[3];
  const outputDir = process.env.OUTPUT_DIR ?? process.env.GITHUB_WORKSPACE ?? process.cwd();

  if (!stagingUrl || !productionUrl) {
    console.error('Usage: STAGING_URL and PRODUCTION_URL env vars, or pass two URLs as args');
    process.exit(1);
  }

  const width = parseInt(process.env.VIEWPORT_WIDTH ?? '1280', 10);
  const height = parseInt(process.env.VIEWPORT_HEIGHT ?? '720', 10);
  const threshold = parseInt(process.env.DIFF_THRESHOLD ?? '0', 10);

  console.log('Capturing staging...', stagingUrl);
  const stagingBuffer = await captureScreenshot(stagingUrl, { width, height });
  console.log('Capturing production...', productionUrl);
  const productionBuffer = await captureScreenshot(productionUrl, { width, height });

  const { diffCount, diffImageBuffer } = await compareImages(stagingBuffer, productionBuffer);

  const stagingPath = join(outputDir, 'staging.png');
  const productionPath = join(outputDir, 'production.png');
  const diffPath = join(outputDir, 'diff.png');
  writeFileSync(stagingPath, stagingBuffer);
  writeFileSync(productionPath, productionBuffer);
  writeFileSync(diffPath, diffImageBuffer);

  console.log(`Diff pixels: ${diffCount}`);
  if (diffCount > threshold) {
    console.log(`::set-output name=diff_count::${diffCount}`);
    console.log(`::set-output name=diff_path::${diffPath}`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

**Step 3: Use GitHub Actions output syntax in a way that works**

For composite actions, use `core.setOutput`. In CLI we only write to stdout; the action script will parse or use env. Simplify: write `diff_count` to a file and exit 1 if over threshold. Create `src/cli.ts` to write `diff_count.txt` and `diff.png`; action reads these.

Revised `src/cli.ts` (excerpt for exit and outputs):

- Write `diff_count.txt` with one line: `diffCount`.
- If `diffCount > threshold` then `process.exit(1)`, else `process.exit(0)`.

**Step 4: Add file output for count**

After writing diff image, add:

```typescript
writeFileSync(join(outputDir, 'diff_count.txt'), String(diffCount));
```

**Step 5: Build and run manually**

Run: `npm run build`  
Run: `STAGING_URL=https://example.com PRODUCTION_URL=https://example.com npm run diff`  
Expected: exits 0, creates `staging.png`, `production.png`, `diff.png`, `diff_count.txt` in cwd.

**Step 6: Commit**

```bash
git add src/cli.ts package.json
git commit -m "feat: add CLI for staging vs production diff"
```

---

### Task 5: Docker image for the script

**Files:**
- Create: `Dockerfile`
- Create: `.dockerignore`

**Step 1: Create `.dockerignore`**

```
node_modules
dist
*.png
.git
.env
```

**Step 2: Create `Dockerfile`**

```dockerfile
FROM node:20-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
  chromium \
  fonts-liberation \
  && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

ENTRYPOINT ["node", "dist/cli.js"]
```

**Step 3: Build image**

Run: `docker build -t visual-regression-diff .`  
Expected: build succeeds.

**Step 4: Run container**

Run:  
`docker run --rm -e STAGING_URL=https://example.com -e PRODUCTION_URL=https://example.com -v $(pwd)/out:/app/out -e OUTPUT_DIR=/app/out visual-regression-diff`  
(Ensure CLI supports OUTPUT_DIR; default in cli is GITHUB_WORKSPACE or cwd; inside container use `-v $(pwd)/out:/out` and `-e OUTPUT_DIR=/out`.)

**Step 5: Commit**

```bash
git add Dockerfile .dockerignore
git commit -m "chore: add Docker image for diff script"
```

---

## Phase 2: GitHub Action

### Task 6: Composite action that runs Docker and uploads diff

**Files:**
- Create: `action.yml`
- Create: `scripts/run-diff.sh` (optional; can use `docker run` from action.yml)

**Step 1: Create `action.yml`**

```yaml
name: 'Visual Regression Diff'
description: 'Capture staging vs production screenshots and diff; comment on PR'
inputs:
  staging-url:
    description: 'Staging base URL'
    required: true
  production-url:
    description: 'Production base URL'
    required: true
  viewport-width:
    description: 'Viewport width'
    default: '1280'
  viewport-height:
    description: 'Viewport height'
    default: '720'
  diff-threshold:
    description: 'Max allowed diff pixels (fail if exceeded)'
    default: '0'
outputs:
  diff_count:
    description: 'Number of differing pixels'
  failed:
    description: 'Whether diff exceeded threshold'
runs:
  using: 'composite'
  steps:
    - name: Run visual diff
      id: diff
      run: |
        docker run --rm \
          -e STAGING_URL="${{ inputs.staging-url }}" \
          -e PRODUCTION_URL="${{ inputs.production-url }}" \
          -e VIEWPORT_WIDTH="${{ inputs.viewport-width }}" \
          -e VIEWPORT_HEIGHT="${{ inputs.viewport-height }}" \
          -e DIFF_THRESHOLD="${{ inputs.diff-threshold }}" \
          -e OUTPUT_DIR=/out \
          -v "${{ github.workspace }}/vrdiff-out:/out" \
          visual-regression-diff || true
        echo "diff_count=$(cat ${{ github.workspace }}/vrdiff-out/diff_count.txt 2>/dev/null || echo 0)" >> $GITHUB_OUTPUT
        echo "failed=$([ -f ${{ github.workspace }}/vrdiff-out/diff_count.txt ] && [ $(cat ${{ github.workspace }}/vrdiff-out/diff_count.txt) -gt ${{ inputs.diff-threshold }} ]; echo $?)" >> $GITHUB_OUTPUT
      shell: bash
```

Note: Composite action cannot easily build Docker in-place; recommend building image in workflow and passing image name, or use a pre-built image from a registry. Simplify: have workflow build Docker image first, then run the composite step that only runs the container.

**Step 2: Use pre-built or workflow-built image**

In the plan, assume the workflow builds the image and the action runs it. Then the action needs an input `docker-image` or the workflow passes the built image. Simpler: **workflow** (in example) builds Docker, then runs a single job that (1) builds image (2) runs container (3) comments on PR. The “action” can be a single reusable workflow or a composite that expects the image to exist. For “custom GitHub Action that comments the diff image”, we’ll have:

- Option A: Composite action that only runs `node dist/cli.js` (no Docker) when used with `actions/checkout` and `actions/setup-node` in the same job; it writes artifacts; then a second step or separate job comments.  
- Option B: Workflow builds Docker, runs it, then a step posts the comment.

Use Option B for clarity: **workflow** builds image, runs container, uploads `diff.png` as artifact, then comments on PR. The “action” is the reusable piece: a composite that runs the Node script (after checkout and setup-node) and sets outputs; the caller workflow uploads artifacts and comments. So we need:

1. Composite action that checks out repo, sets up Node, runs `npm ci && npm run build && npm run diff` with inputs for URLs and viewport; outputs diff_count and failed; artifacts are written to workspace.
2. Example workflow that uses this action, then uploads `vrdiff-out/diff.png` and posts a comment.

**Step 3: Composite action without Docker (simpler for MVP)**

Create `action.yml` that uses Node in the runner (no Docker in action):

```yaml
name: 'Visual Regression Diff'
description: 'Capture staging vs production and diff; output diff image to workspace'
inputs:
  staging-url:
    required: true
  production-url:
    required: true
  viewport-width:
    default: '1280'
  viewport-height:
    default: '720'
  diff-threshold:
    default: '0'
outputs:
  diff_count:
    value: ${{ steps.diff.outputs.diff_count }}
  failed:
    value: ${{ steps.diff.outputs.failed }}
runs:
  using: 'composite'
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with:
        node-version: '20'
        cache: 'npm'
    - name: Install and build
      run: npm ci && npm run build
    - name: Run visual diff
      id: diff
      env:
        STAGING_URL: ${{ inputs.staging-url }}
        PRODUCTION_URL: ${{ inputs.production-url }}
        VIEWPORT_WIDTH: ${{ inputs.viewport-width }}
        VIEWPORT_HEIGHT: ${{ inputs.viewport-height }}
        DIFF_THRESHOLD: ${{ inputs.diff-threshold }}
        OUTPUT_DIR: ${{ github.workspace }}/vrdiff-out
      run: |
        mkdir -p "$OUTPUT_DIR"
        npm run diff || true
        DC=$(cat "$OUTPUT_DIR/diff_count.txt" 2>/dev/null || echo "0")
        echo "diff_count=$DC" >> $GITHUB_OUTPUT
        [ "$DC" -gt "${{ inputs.diff-threshold }}" ] && echo "failed=true" >> $GITHUB_OUTPUT || echo "failed=false" >> $GITHUB_OUTPUT
```

**Step 4: Commit**

```bash
git add action.yml
git commit -m "feat: add composite GitHub Action for visual diff"
```

---

### Task 7: Comment diff image on PR

**Files:**
- Create: `scripts/comment-diff.js` (or `.ts` and build)
- Modify: `action.yml` to add a step that runs this script

**Step 1: Add dependency**

In `package.json` dependencies add: `"@actions/github": "^6.0.0", "@actions/core": "^1.10.0"`.

**Step 2: Write script that posts comment with image**

Create `scripts/comment-diff.js` (ESM, run with node):

```javascript
import { getOctokit } from '@actions/github';
import core from '@actions/core';
import { readFileSync } from 'fs';

const token = core.getInput('github-token') || process.env.GITHUB_TOKEN;
const diffPath = core.getInput('diff-path') || process.env.DIFF_PATH;
const diffCount = core.getInput('diff-count') || process.env.DIFF_COUNT;
const failed = core.getInput('failed') === 'true';

if (!token) throw new Error('GITHUB_TOKEN required');
const octokit = getOctokit(token);
const payload = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
const repo = payload.repository;
const prNum = payload.pull_request?.number;
if (!repo || !prNum) throw new Error('Not a PR event');

const body = failed
  ? `## Visual regression failed\nDiff pixels: **${diffCount}**\n\n![diff](${diffPath})`
  : `## Visual regression passed\nDiff pixels: ${diffCount}`;
```

Posting an image: GitHub comment API doesn’t accept raw binary; we must upload the image somewhere (e.g. artifact URL or external host) or embed as base64 in a link. For MVP, upload `diff.png` as an artifact and link to the run’s artifact URL, or use a data URL (often huge). Simpler: **upload artifact** in workflow, then comment with a link to the workflow run’s “Artifacts” section and optionally attach the diff as a check-run output. So: (1) Upload `vrdiff-out` as artifact in workflow. (2) Comment: “Visual regression: X pixels diff. See [Artifacts](run URL) for diff image.”

Implement: In workflow, after running the action, use `actions/upload-artifact` for `vrdiff-out`, then run a small script that uses GitHub API to create a comment with body: “## Visual regression\nDiff pixels: N\n\nDownload the diff image from the [workflow Artifacts](link).” The link can be `${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}`.

**Step 3: Create comment script (no inline image)**

Create `scripts/comment-diff.mjs`:

```javascript
import { getOctokit } from '@actions/github';
import core from '@actions/core';
import { readFileSync } from 'fs';

const token = core.getInput('github-token') || process.env.GITHUB_TOKEN;
const diffCount = core.getInput('diff-count') || process.env.DIFF_COUNT ?? '0';
const failed = core.getInput('failed') === 'true' || process.env.FAILED === 'true';
const runId = process.env.GITHUB_RUN_ID;
const repo = process.env.GITHUB_REPOSITORY;
const server = process.env.GITHUB_SERVER_URL || 'https://github.com';
const runUrl = `${server}/${repo}/actions/runs/${runId}`;

const octokit = getOctokit(token);
const payload = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const prNum = payload.pull_request?.number;
if (!prNum) throw new Error('Not a PR event');

const body = failed
  ? `## Visual regression failed\n\nDiff pixels: **${diffCount}**\n\nDownload the diff image from [workflow Artifacts](${runUrl}).`
  : `## Visual regression passed\n\nDiff pixels: ${diffCount}`;

await octokit.rest.issues.createComment({
  owner: payload.repository.owner.login,
  repo: payload.repository.name,
  issue_number: prNum,
  body,
});
```

**Step 4: Add step in action or in example workflow**

Keep the action focused on producing outputs and files; let the **example workflow** do: run action → upload artifact → comment. So we need an example workflow that comments. Add to action a **optional step** that comments only when running in a PR and when a secret or input is set; or document that users should add the upload-artifact + comment step. Prefer: **example workflow** in repo that demonstrates full flow including comment.

**Step 5: Create example workflow**

Create `.github/workflows/visual-regression.yml` (example for this repo):

```yaml
on:
  pull_request:
    branches: [main]
jobs:
  visual-diff:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ./
        id: vrdiff
        with:
          staging-url: ${{ vars.STAGING_URL }}
          production-url: ${{ vars.PRODUCTION_URL }}
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: visual-diff
          path: vrdiff-out/
      - name: Comment on PR
        if: github.event_name == 'pull_request'
        uses: actions/github-script@v7
        with:
          script: |
            const fs = require('fs');
            const diffCount = fs.readFileSync(process.env.GITHUB_WORKSPACE + '/vrdiff-out/diff_count.txt', 'utf8').trim();
            const failed = process.exitCode === 1;
            const runUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`;
            const body = failed
              ? `## Visual regression failed\n\nDiff pixels: **${diffCount}**\n\n[View Artifacts](${runUrl})`
              : `## Visual regression passed\n\nDiff pixels: ${diffCount}`;
            await github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              body,
            });
```

Fix: exit code is from previous step; use `steps.vrdiff.outputs.failed`. So:

```yaml
- name: Comment on PR
  if: github.event_name == 'pull_request'
  uses: actions/github-script@v7
  with:
    script: |
      const diffCount = '${{ steps.vrdiff.outputs.diff_count }}';
      const failed = '${{ steps.vrdiff.outputs.failed }}' === 'true';
      const runUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`;
      const body = failed
        ? `## Visual regression failed\n\nDiff pixels: **${diffCount}**\n\n[View Artifacts](${runUrl})`
        : `## Visual regression passed\n\nDiff pixels: ${diffCount}`;
      await github.rest.issues.createComment({
        owner: context.repo.owner,
        repo: context.repo.repo,
        issue_number: context.issue.number,
        body,
      });
```

**Step 6: Commit**

```bash
git add .github/workflows/visual-regression.yml
git commit -m "feat: example workflow with PR comment"
```

---

### Task 8: README and open-source polish

**Files:**
- Create: `README.md`

**Step 1: Write README**

Include: name, one-line description, how to add the action to a workflow (uses: your-org/visual-regression-action@v0.1), required inputs (staging-url, production-url), optional inputs (viewport, threshold), that the action produces an artifact and comments on PR, link to LICENSE.

**Step 2: Add LICENSE**

Create `LICENSE` (MIT).

**Step 3: Commit**

```bash
git add README.md LICENSE
git commit -m "docs: README and LICENSE for open-source"
```

---

## Phase 3: MVP verification

### Task 9: End-to-end test (manual or workflow dispatch)

**Files:**
- Modify: `.github/workflows/visual-regression.yml` — add `workflow_dispatch` and ensure vars or env are documented for STAGING_URL / PRODUCTION_URL.

**Step 1: Trigger a run**

Push to a branch, open a PR, or use workflow_dispatch. Ensure the job runs, artifact is uploaded, and (on PR) comment appears.

**Step 2: Document required repo vars**

In README, add: “Set repository variables (or secrets) STAGING_URL and PRODUCTION_URL for the example workflow.”

**Step 3: Commit**

```bash
git add .github/workflows/visual-regression.yml README.md
git commit -m "ci: add workflow_dispatch and document vars"
```

---

## Execution summary

| Phase   | Tasks | Focus |
|---------|--------|--------|
| Phase 1 | 1–5   | Package, screenshot, diff, CLI, Docker |
| Phase 2 | 6–8   | Composite action, PR comment, README |
| Phase 3 | 9     | E2E and docs |

**References:** Use @superpowers:test-driven-development for each new behavior; use @superpowers:verification-before-completion before claiming a task done. For running the plan task-by-task, use @superpowers:executing-plans.

---

## Premium / later (out of scope for this plan)

- Cross-browser testing (multiple Puppeteer/Playwright browsers).
- Historical dashboards (persist diffs in a paid API and serve a UI).
- Gating the above behind a paid API and keeping the basic action open-source.
