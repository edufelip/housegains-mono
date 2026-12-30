import { expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = new URL('../../.github/workflows/', import.meta.url);
const workflows = Object.fromEntries(
  readdirSync(directory)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => [file, Bun.YAML.parse(readFileSync(new URL(file, directory), 'utf8'))]),
);

test('only the five manual workflows are available', () => {
  expect(Object.keys(workflows).sort()).toEqual([
    'ashnazg-android.yml',
    'ashnazg-ios.yml',
    'ci.yml',
    'firebase-app-distribution.yml',
    'production-candidate.yml',
  ]);
  for (const workflow of Object.values(workflows)) {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
  }
});

test('store releases require a build number and explicit upload', () => {
  const { on, jobs } = workflows['production-candidate.yml'];
  const { platform, build_number, play_release, upload } = on.workflow_dispatch.inputs;
  expect(play_release.default).toBe('internal-draft');
  expect(platform.options.sort()).toEqual(['android', 'both', 'ios']);
  expect(build_number.required).toBe(true);
  expect(upload.type).toBe('boolean');
  expect(upload.default).toBe(false);
  for (const target of ['android', 'ios']) {
    const job = jobs[target];
    expect(job.needs).toBe('validate');
    expect(job.if).toContain("inputs.platform == 'both'");
    expect(job.if).toContain(`inputs.platform == '${target}'`);
    const publish = job.steps.find((step) =>
      target === 'android'
        ? step.uses?.startsWith('r0adkll/upload-google-play@')
        : step.run?.includes('xcodebuild -exportArchive'),
    );
    expect(publish.if).toBe('inputs.upload');
  }
});

// Exercise only the input validation step, without credentials or native builds.
function validate(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'store-release-'));
  const output = join(dir, 'output');
  try {
    const { jobs } = workflows['production-candidate.yml'];
    const { exitCode } = Bun.spawnSync(['bash', '-c', jobs.validate.steps[0].run], {
      cwd: dir,
      env: {
        GITHUB_REF: 'refs/heads/main',
        GITHUB_SHA: 'test',
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: join(dir, 'summary'),
        BUILD_NUMBER: '42',
        APP_VARIANT: 'prod',
        PLATFORM: 'both',
        PLAY_RELEASE: 'internal-draft',
        ...overrides,
      },
    });
    if (exitCode !== 0) return null;
    return Object.fromEntries(readFileSync(output, 'utf8').trim().split('\n').map((line) => line.split('=')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('store destinations match the signed app variant', () => {
  expect(validate()).toEqual({
    app_id: 'com.housegains.app',
    app_name: 'HouseGains',
    flavor: 'production',
    play_track: 'internal',
    play_status: 'draft',
  });
  expect(validate({ APP_VARIANT: 'dev', GITHUB_REF: 'refs/heads/qa', PLAY_RELEASE: 'internal' })).toEqual({
    app_id: 'com.housegains.app.dev',
    app_name: 'HouseGains Dev',
    flavor: 'dev',
    play_track: 'internal',
    play_status: 'completed',
  });
  expect(validate({ PLATFORM: 'android', PLAY_RELEASE: 'production' })).toMatchObject({
    play_track: 'production',
    play_status: 'completed',
  });
  expect(validate({ PLATFORM: 'ios' })).not.toBeNull();
});

test('reject unsafe store inputs before signing', () => {
  for (const invalid of [
    { APP_VARIANT: 'dev', PLAY_RELEASE: 'production' },
    { GITHUB_REF: 'refs/heads/qa' },
    { PLATFORM: 'ios', PLAY_RELEASE: 'production' },
    { PLATFORM: 'invalid' },
    { PLAY_RELEASE: 'invalid' },
    { APP_VARIANT: 'invalid' },
    { BUILD_NUMBER: '0' },
    { BUILD_NUMBER: '2100000001' },
    { BUILD_NUMBER: '1+1' },
  ]) {
    expect(validate(invalid)).toBeNull();
  }
});
