import assert from 'node:assert/strict';
import test from 'node:test';
import { extractInviteCode, inviteUrl } from './invite-link';

const origin = 'https://housegains.web.app';
const code = 'HG7K2P';

test('generates the canonical HTTPS invite URL and round-trips the normalized code', () => {
  assert.equal(inviteUrl(code), `${origin}/j/${code}`);
  assert.equal(inviteUrl(' hg7k2p '), inviteUrl(code));
  assert.equal(extractInviteCode(inviteUrl('hg7k2p')), code);
  assert.throws(() => inviteUrl('HGI02P'), /Invalid invite code/);
});

test('accepts raw codes and both web paths with supported URL variations', () => {
  for (const value of [
    code,
    ' hg7k2p ',
    `${origin}/j/${code}?source=qr`,
    `${origin}/join/${code}`,
    `${origin}/j/hg7k2p/`,
    `${origin}/join/hg7k2p#preview`,
    `${origin}/join/%68g7k%32p/?source=qr%20card#preview`,
    `${origin}/j/%20hg7k2p%20`,
    'HTTPS://HouseGains.Web.App:443/j/hg7k2p',
  ]) {
    assert.equal(extractInviteCode(value), code, value);
  }
});

test('rejects untrusted origins and malformed invite links or codes', () => {
  for (const value of [
    '',
    'HGI02P',
    'HG7O1P',
    'HG7K2P',
    'http://housegains.web.app/j/HG7K2P',
    'housegains://join/HG7K2P',
    'https://example.com/j/HG7K2P',
    'https://housegains.web.app.example.com/j/HG7K2P',
    'https://user:password@housegains.web.app/j/HG7K2P',
    'https://@housegains.web.app/j/HG7K2P',
    'https://housegains.web.app:444/j/HG7K2P',
    `${origin}/extra/../j/${code}`,
    `${origin}/extra/%2e%2e/j/${code}`,
    `${origin}/j/./${code}`,
    `${origin}/j/${code}/..`,
    `${origin}/j/${code}//`,
    `${origin}/join/${code}/extra`,
    `${origin}/j/%2f${code}`,
    `${origin}/j/%5c${code}`,
    `${origin}/j/%2568g7k2p`,
    `${origin}/j/%6g7k2p`,
    `${origin}/j/%FFg7k2p`,
    `${origin}/j/${code}?source=%ZZ`,
    `${origin}/j/HGI02P`,
  ]) {
    assert.equal(extractInviteCode(value), null, value);
  }
});
