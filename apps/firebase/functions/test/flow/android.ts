import { execFileSync, spawn } from 'node:child_process';
import { resolve } from 'node:path';

const out = process.env.FLOW_OUT!;
const pkg = 'com.housegains.app.flow';
function device(...args: string[]) {
  process.stdout.write('Device ' + args.slice(0, 2).join(' ') + '\n');
  return execFileSync(process.env.AGENT_DEVICE!, args, { cwd: out, encoding: 'utf8', timeout: 130000 });
}
const selector = (id: string) => 'id="' + id + '"';
function see(id: string, timeout = 35000) {
  device('wait', selector(id), String(timeout));
}
function visible(id: string) {
  const { data } = JSON.parse(device('snapshot', '--json'));
  const node = data.nodes.find((item: { identifier?: string }) => item.identifier === id);
  if (!node?.visibleToUser) throw new Error('Expected visible ' + id);
  return node;
}
function dismissWarning() {
  const overlay = 'logbox_dismiss_button_warn';
  if (device('snapshot', '--json').includes(overlay)) device('press', selector(overlay));
}
function press(id: string) {
  see(id);
  device('press', selector(id));
}

export async function openChore(email: string, instanceId: string) {
  const card = 'housegains.dashboard.chore.' + instanceId;
  const metro = spawn('./node_modules/.bin/expo', ['start', '--localhost', '--port', '8098'], {
    cwd: resolve('../../mobile'),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const startup = AbortSignal.timeout(90000);
  try {
    await new Promise<void>((ready, reject) => {
      startup.addEventListener('abort', () => reject(new Error('Metro startup timed out')), { once: true });
      metro.on('error', reject);
      metro.on('exit', (code) => reject(new Error('Metro exited ' + code)));
      metro.stdout.on('data', (chunk) => {
        process.stdout.write(chunk);
        if (chunk.toString().includes('Waiting on')) ready();
      });
    });
    device('reinstall', pkg, process.env.FLOW_APK!);
    device('open', pkg, '--relaunch', '--metro-port', '8098');
    see('housegains.auth.email', 115000);
    device('fill', selector('housegains.auth.email'), email);
    device('fill', selector('housegains.auth.password'), 'correct-horse-battery');
    device('keyboard', 'enter');
    press(card);
    see('housegains.choreDetail.done.wipe');
    dismissWarning();
    device('record', 'start', '--scope', 'device', out + '/flow.mp4');
    return {
      complete() {
        see('housegains.choreDetail.subtask.wash.receipt');
        press('housegains.choreDetail.done.wipe');
        see('housegains.celebration.bonus');
        device('screenshot', out + '/celebration.png');
        const headline = visible('housegains.celebration.bonus').label;
        if (!/\+3\b/.test(headline)) throw new Error('Wrong member bonus: ' + headline);
      },
      undo() {
        // Check that the completed chore survives a cold app restart with the same user.
        device('open', pkg, '--relaunch', '--metro-port', '8098');
        press(card);
        const undo = 'housegains.choreDetail.undo.wipe';
        see('housegains.choreDetail.subtask.wash.receipt');
        device('scroll', 'down', '--until', selector(undo), '--max-passes', '5');
        const receipt = visible('housegains.choreDetail.subtask.wipe.receipt');
        if (receipt.rect.width <= 0 || !receipt.label.includes('Sam')) throw new Error('Missing Sam receipt');
        device('screenshot', out + '/before-undo.png');
        press(undo);
        see('housegains.choreDetail.done.wipe');
        device('screenshot', out + '/undo.png');
      },
      stop() {
        try {
          device('record', 'stop');
        } finally {
          metro.kill();
        }
      },
    };
  } catch (error) {
    metro.kill();
    throw error;
  }
}
