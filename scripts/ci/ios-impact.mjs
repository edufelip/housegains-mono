import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Only skip known non-native inputs. New folders, assets, Expo settings,
// dependency manifests and the routing code itself all take the build path.
function needsXcode(file) {
  if (/^(docs|apps\/(admin|firebase)|apps\/mobile\/(android|docs))\//.test(file)) return false;
  if (/^(apps\/mobile\/)?(README|AGENTS)\.md$/.test(file)) return false;
  if (/\.(ios|native)\.[jt]sx?$/.test(file)) return true;
  return !/^apps\/mobile\/(app|housegains-app|components|features|localization|tests)\//.test(file)
    || !/\.[jt]sx?$/.test(file);
}

function changedFiles() {
  // PR checkout is the proposed merge. Its first parent is the current base.
  // Disable rename detection so moving a native input out still counts.
  return execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', 'HEAD^1', 'HEAD'], {
    encoding: 'utf8',
  }).split('\0').filter(Boolean);
}

export function shouldBuild(env, files = changedFiles) {
  if (env.GITHUB_EVENT_NAME !== 'pull_request') return true;
  for (const branch of [env.GITHUB_HEAD_REF, env.GITHUB_BASE_REF]) {
    if (!branch || /^(release|hotfix)\//.test(branch)) return true;
  }
  try {
    const paths = files();
    return paths.length === 0 || paths.some(needsXcode);
  } catch {
    console.warn('Unable to compare the PR merge with its base. Running the iOS build.');
    return true;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`build=${shouldBuild(process.env)}`);
}
