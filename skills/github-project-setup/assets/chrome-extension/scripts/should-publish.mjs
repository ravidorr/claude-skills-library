import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

// Everything the build copies into the package. Extend when the build reads other paths.
const shippedFiles = new Set();
const shippedDirectories = ['src/', 'icons/', 'design-system/'];

function withoutVersion(manifest) {
  const rest = { ...manifest };

  delete rest.version;

  return rest;
}

export function shouldPublish({ changedFiles, baseManifest, headManifest }) {
  const shipsFiles = changedFiles.some(
    (file) => shippedFiles.has(file) || shippedDirectories.some((directory) => file.startsWith(directory))
  );

  if (shipsFiles) {
    return true;
  }

  return changedFiles.includes('manifest.json') &&
    !isDeepStrictEqual(withoutVersion(baseManifest), withoutVersion(headManifest));
}

function gitOutput(args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

// False for the pull request that adds the extension to the repository.
function existsAt(revision, file) {
  return gitOutput(['ls-tree', '--name-only', revision, '--', file]).trim() !== '';
}

function runCli() {
  const mergeSha = process.env.MERGE_SHA;
  const headSha = process.env.HEAD_SHA;

  if (!mergeSha || !headSha) {
    throw new Error('MERGE_SHA and HEAD_SHA are required');
  }

  // pull_request.base.sha can be stale, so find where the pull request actually branched from main:
  // the merge base of the pull request head and the main commit that preceded the merge.
  const mergeBase = gitOutput([
    'merge-base',
    gitOutput(['rev-parse', `${mergeSha}^1`]).trim(),
    headSha
  ]).trim();
  const changedFiles = gitOutput(['diff', '--name-only', mergeBase, headSha])
    .trim()
    .split('\n')
    .filter(Boolean);
  // Missing from both revisions is a setup error, not a new extension: let the reads below fail loudly.
  const isNewExtension = !existsAt(mergeBase, 'manifest.json') && existsAt(headSha, 'manifest.json');
  const result = !isNewExtension && shouldPublish({
    changedFiles,
    baseManifest: JSON.parse(gitOutput(['show', `${mergeBase}:manifest.json`])),
    headManifest: JSON.parse(gitOutput(['show', `${headSha}:manifest.json`]))
  });

  if (isNewExtension) {
    process.stdout.write('::notice::New extension: the first store submission is manual; skipping store publish.\n');
  } else if (!result) {
    process.stdout.write('::notice::No shipped extension files changed; skipping store publish.\n');
  }

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `publish=${result}\n`);
  }

  process.stdout.write(`publish=${result}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
