import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import semver from 'semver';

const RELEASE_TRIGGER_ROOT_FILES = new Set(['package.json', 'tsconfig.json']);
// A browser extension also ships these, and the stores reject a version they already have.
const EXTENSION_TRIGGER_PATHS = ['manifest.json', 'icons/', 'design-system/'];

function compareSemver(left, right) {
  return semver.compare(left, right);
}

export function extractChangelogNotes(changelog, version) {
  const headerPrefix = `## [${version}]`;
  const lines = changelog.split('\n');
  let collecting = false;
  const notes = [];

  for (const line of lines) {
    if (line.startsWith('## [')) {
      if (collecting) {
        break;
      }

      if (line.startsWith(headerPrefix)) {
        collecting = true;
      }

      continue;
    }

    if (collecting) {
      notes.push(line);
    }
  }

  return notes.join('\n');
}

function assertChangelogContainsVersion(changelog, version) {
  if (!changelog.includes(`## [${version}]`)) {
    throw new Error(`CHANGELOG.md must contain a section for ${version}`);
  }

  if (!extractChangelogNotes(changelog, version).trim()) {
    throw new Error(`CHANGELOG.md section for ${version} must not be empty`);
  }
}

export function validateRelease(baseVersion, currentVersion, changelog) {
  if (baseVersion === currentVersion) {
    throw new Error('package version must change');
  }

  if (compareSemver(currentVersion, baseVersion) <= 0) {
    throw new Error('package version must increase');
  }

  assertChangelogContainsVersion(changelog, currentVersion);
}

export function requiresRelease(changedFiles, { extension = false } = {}) {
  return changedFiles.some(
    (file) => RELEASE_TRIGGER_ROOT_FILES.has(file) || file.startsWith('src/')
      || (extension && EXTENSION_TRIGGER_PATHS.some((path) => file === path || file.startsWith(path)))
  );
}

export function isBrowserExtension(manifestPath = 'manifest.json') {
  try {
    return 'manifest_version' in JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return false;
  }
}

export function assertTagMatchesPackageVersion(tagName, packageVersion) {
  const tagVersion = tagName.startsWith('v') ? tagName.slice(1) : tagName;

  if (tagVersion !== packageVersion) {
    throw new Error(
      `tag ${tagVersion} does not match package.json version ${packageVersion}`
    );
  }
}

export function assertReleaseNotesPresent(releaseNotes) {
  if (!releaseNotes.trim()) {
    throw new Error('release notes must not be empty');
  }
}

export function validateTaggedRelease({
  tagName,
  packageVersion,
  changelog,
  releaseNotes
}) {
  assertTagMatchesPackageVersion(tagName, packageVersion);
  assertChangelogContainsVersion(changelog, packageVersion);
  assertReleaseNotesPresent(releaseNotes);
}

function readPackageVersion(ref) {
  try {
    const packageJson = execFileSync('git', ['show', `${ref}:package.json`], {
      encoding: 'utf8'
    });

    return JSON.parse(packageJson).version;
  } catch (error) {
    try {
      execFileSync('git', ['cat-file', '-e', `${ref}^{commit}`], {
        stdio: 'ignore'
      });
    } catch {
      throw error;
    }

    try {
      execFileSync('git', ['cat-file', '-e', `${ref}:package.json`], {
        stdio: 'ignore'
      });
    } catch {
      return undefined;
    }

    throw error;
  }
}

function readChangedFiles(baseRef) {
  return execFileSync('git', ['diff', '--name-only', `${baseRef}...HEAD`], {
    encoding: 'utf8'
  })
    .trim()
    .split('\n')
    .filter(Boolean);
}

export function runReleaseGate({
  baseRef,
  readBasePackageVersion = readPackageVersion,
  readDiffFiles = readChangedFiles,
  readIsExtension = isBrowserExtension,
  readCurrentPackageJson = () =>
    JSON.parse(readFileSync('package.json', 'utf8')),
  readChangelog = () => readFileSync('CHANGELOG.md', 'utf8')
}) {
  if (!baseRef) {
    throw new Error('BASE_REF is required');
  }

  // The first push of a branch has an all-zero "before" SHA: there is nothing to compare against.
  if (/^0+$/.test(baseRef)) {
    return;
  }

  if (!requiresRelease(readDiffFiles(baseRef), { extension: readIsExtension() })) {
    return;
  }

  const baseVersion = readBasePackageVersion(baseRef);

  if (baseVersion === undefined) {
    return;
  }

  validateRelease(baseVersion, readCurrentPackageJson().version, readChangelog());
}

function runExtractReleaseNotes(version) {
  if (!version) {
    throw new Error('release version is required');
  }

  const notes = extractChangelogNotes(
    readFileSync('CHANGELOG.md', 'utf8'),
    version
  );

  writeFileSync('release-notes.md', `${notes.trimEnd()}\n`);
}

function runTagReleaseValidation(tagName) {
  if (!tagName) {
    throw new Error('tag name is required');
  }

  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));

  validateTaggedRelease({
    tagName,
    packageVersion: packageJson.version,
    changelog: readFileSync('CHANGELOG.md', 'utf8'),
    releaseNotes: readFileSync('release-notes.md', 'utf8')
  });
}

function main() {
  const extractFlagIndex = process.argv.indexOf('--extract-release-notes');

  if (extractFlagIndex !== -1) {
    runExtractReleaseNotes(process.argv[extractFlagIndex + 1]);
    return;
  }

  const tagFlagIndex = process.argv.indexOf('--tag');

  if (tagFlagIndex !== -1) {
    runTagReleaseValidation(process.argv[tagFlagIndex + 1]);
    return;
  }

  runReleaseGate({ baseRef: process.env.BASE_REF });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
