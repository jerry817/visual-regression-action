import { getOctokit } from '@actions/github';
import core from '@actions/core';
import { readFileSync } from 'fs';

const token = core.getInput('github-token') || process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN or input github-token is required');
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
  ? `## Visual regression failed\n\nTotal diff pixels: **${diffCount}** across all pages/viewports.\n\nDownload the diff images from [workflow Artifacts](${runUrl}).`
  : `## Visual regression passed\n\nTotal diff pixels: ${diffCount} across all pages/viewports.`;

await octokit.rest.issues.createComment({
  owner: payload.repository.owner.login,
  repo: payload.repository.name,
  issue_number: prNum,
  body,
});
