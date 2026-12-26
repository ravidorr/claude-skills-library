import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const skillDirectory = dirname(scriptDirectory);
const verifierPath = join(scriptDirectory, 'verify-baseline.sh');

function withTempDir(run) {
  const root = mkdtempSync(join(tmpdir(), 'verify-baseline-'));

  try {
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function runGit(root, args) {
  execFileSync('git', args, { cwd: root, stdio: 'ignore' });
}

function createGitRepository(root, initialBranch) {
  runGit(root, ['init', `--initial-branch=${initialBranch}`]);
  runGit(root, ['config', 'user.email', 'tests@example.com']);
  runGit(root, ['config', 'user.name', 'Test User']);
  writeFileSync(join(root, 'README.md'), '# Test repository\n');
  runGit(root, ['add', 'README.md']);
  runGit(root, ['commit', '-m', 'initial repository']);
}

function runVerifier(root) {
  return spawnSync('bash', [verifierPath, root, 'nonweb'], {
    encoding: 'utf8'
  });
}

function assertVerifierCheck(result, status, name) {
  assert.match(result.stdout, new RegExp(`${status}\\s+${name}`));
}

test('the app Lighthouse template uses a concrete, matching server port', () => {
  const template = JSON.parse(
    readFileSync(join(skillDirectory, 'assets/lighthouserc.app.json'), 'utf8')
  );
  const collect = template.ci.collect;

  assert.match(collect.startServerCommand, /--port 4173/);
  assert.deepEqual(collect.url, ['http://localhost:4173/']);
});

test('baseline verification detects workflow placeholders', () => {
  withTempDir((root) => {
    createGitRepository(root, 'main');
    const workflowDirectory = join(root, '.github', 'workflows');

    mkdirSync(workflowDirectory, { recursive: true });
    writeFileSync(join(workflowDirectory, 'ci.yml'), 'cache: {{PM}}\n');

    const result = runVerifier(root);

    assertVerifierCheck(result, 'FAIL', 'no unfilled placeholders');
  });
});

test('baseline verification accepts a detached HEAD when the local main ref exists', () => {
  withTempDir((root) => {
    createGitRepository(root, 'main');
    runGit(root, ['checkout', '--detach']);

    const result = runVerifier(root);

    assertVerifierCheck(result, 'ok', 'default branch is main');
  });
});

test('baseline verification accepts a remote main ref without a local main ref', () => {
  withTempDir((root) => {
    createGitRepository(root, 'baseline');
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8'
    }).trim();

    runGit(root, ['update-ref', 'refs/remotes/origin/main', commit]);
    const result = runVerifier(root);

    assertVerifierCheck(result, 'ok', 'default branch is main');
  });
});

test('baseline verification rejects repositories without a main ref', () => {
  withTempDir((root) => {
    createGitRepository(root, 'baseline');

    const result = runVerifier(root);

    assertVerifierCheck(result, 'FAIL', 'default branch is main');
  });
});

test('installing through a link to the skill copies the files, not the link', () => {
  withTempDir((root) => {
    const linkedSkill = join(root, 'linked-skill');
    const project = join(root, 'project');

    mkdirSync(project);
    symlinkSync(skillDirectory, linkedSkill);
    execFileSync('bash', [join(linkedSkill, 'scripts/install-into-project.sh'), project], {
      stdio: 'ignore'
    });
    const installed = join(project, '.claude', 'skills', 'github-project-setup');

    assert.equal(lstatSync(installed).isSymbolicLink(), false);
    assert.ok(readFileSync(join(installed, 'SKILL.md'), 'utf8').length > 0);
  });
});

test('extension files are required only when there is an extension manifest', () => {
  withTempDir((root) => {
    assert.doesNotMatch(runVerifier(root).stdout, /extension file/);
    writeFileSync(join(root, 'manifest.json'), '{"manifest_version": 3}\n');
    assertVerifierCheck(runVerifier(root), 'FAIL', 'extension file CHROMEWEBSTORE.md');
    writeFileSync(join(root, 'CHROMEWEBSTORE.md'), '# Listing\n');
    assertVerifierCheck(runVerifier(root), 'ok', 'extension file CHROMEWEBSTORE.md');
    assert.match(runVerifier(root).stdout, /info\s+no publish-stores\.yml/);
    assertVerifierCheck(runVerifier(root), 'FAIL', 'CI runs check-version');
    assertVerifierCheck(runVerifier(root), 'FAIL', 'package.json defines check-version');
    writeFileSync(join(root, 'package.json'), '{"scripts":{"check-version":"node x.mjs"}}\n');
    assertVerifierCheck(runVerifier(root), 'ok', 'package.json defines check-version');
  });
});

