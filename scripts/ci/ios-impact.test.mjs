import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shouldBuild } from './ios-impact.mjs';

const pr = { GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'main', GITHUB_HEAD_REF: 'fix/button' };
const screen = 'apps/mobile/features/chores/Button.tsx';

test('ordinary app code, docs and non-iOS apps stay on Linux', () => {
  assert.equal(shouldBuild(pr, () => [
    screen, 'apps/mobile/app/screens/home.tsx', 'apps/mobile/housegains-app/_layout.tsx',
    'apps/mobile/components/Chip.tsx', 'apps/mobile/localization/en.ts',
    'apps/mobile/tests/home.test.ts', 'apps/mobile/android/build.gradle',
    'apps/firebase/functions/src/index.ts', 'apps/admin/src/page.tsx', 'README.md',
  ]), false);
});

test('a single native, configuration, dependency or unknown input requires Xcode', () => {
  for (const file of [
    'apps/mobile/ios/Podfile.lock', 'apps/mobile/ios/HouseGains/Info.plist',
    'apps/mobile/app.config.ts', 'apps/mobile/app.json', 'apps/mobile/react-native.config.js',
    'apps/mobile/package.json', 'apps/mobile/assets/images/icon.png',
    'apps/mobile/features/Chores.ios.tsx', 'apps/mobile/components/Call.native.ts',
    'apps/mobile/features/Bridge.swift', 'apps/mobile/unknown/file.ts', 'new-build-input',
    '.github/workflows/ios.yml', 'scripts/ci/ios-impact.mjs', '.bun-version', 'bun.lock', 'package.json',
  ]) {
    assert.equal(shouldBuild(pr, () => [screen, file]), true, file);
  }
});

test('manual, release, incomplete and unavailable comparisons always build', () => {
  for (const event of [
    { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { ...pr, GITHUB_HEAD_REF: 'release/1.0' },
    { ...pr, GITHUB_BASE_REF: 'hotfix/login' },
    { ...pr, GITHUB_BASE_REF: '' },
  ]) {
    assert.equal(shouldBuild(event, () => [screen]), true);
  }
  assert.equal(shouldBuild(pr, () => []), true);
  assert.equal(shouldBuild(pr, () => { throw new Error('shallow checkout'); }), true);
});

test('the merge diff counts both sides of a rename, including unusual filenames', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ios-impact-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', ...args], { cwd });
  const classify = () => execFileSync(process.execPath, [fileURLToPath(new URL('ios-impact.mjs', import.meta.url))],
    { cwd, env: { ...process.env, ...pr }, encoding: 'utf8' }).trim();
  git('init', '--quiet');
  mkdirSync(join(cwd, 'apps/mobile/ios'), { recursive: true });
  mkdirSync(join(cwd, 'apps/mobile/features'));
  writeFileSync(join(cwd, 'apps/mobile/ios/native.ts'), 'source');
  git('add', '.');
  git('commit', '-qm', 'base');
  writeFileSync(join(cwd, 'apps/mobile/features/new\nfile.ts'), 'ordinary');
  git('add', '.');
  git('commit', '-qm', 'ordinary');
  assert.equal(classify(), 'build=false');
  renameSync(join(cwd, 'apps/mobile/ios/native.ts'), join(cwd, 'apps/mobile/features/Button.tsx'));
  git('add', '.');
  git('commit', '-qm', 'moved');
  assert.equal(classify(), 'build=true');
});
