import assert from 'node:assert/strict';
import test from 'node:test';
import { transitionFor, type Route } from './transitions';

test('dock travel follows visual order, while Add pushes management from every tab', () => {
  const order: Route[] = ['today', 'feed', 'ranks', 'settings'];
  for (const [i, from] of order.entries()) {
    for (const [j, to] of order.entries()) {
      assert.equal(transitionFor(from, to), i === j ? 'none' : i < j ? 'forward' : 'back');
    }
    assert.equal(transitionFor(from, 'chore-list'), 'forward');
  }
});

test('child pages slide in and Back, Cancel and Save reverse the travel', () => {
  const paths: [Route, Route][] = [
    ['theme-picker', 'create-household'],
    ['create-household', 'catalog'],
    ['create-household', 'join'],
    ['create-household', 'delete-account'],
    ['catalog', 'invite'],
    ['invite', 'assignments'],
    ['today', 'invite'],
    ['today', 'chore-detail'],
    ['today', 'wallet'],
    ['wallet', 'streak'],
    ['settings', 'reports'],
    ['settings', 'household-edit'],
    ['settings', 'invite'],
    ['settings', 'delete-account'],
    ['settings', 'chore-list'],
    ['today', 'chore-list'],
    ['chore-list', 'catalog'],
    ['chore-list', 'builder'],
    ['chore-list', 'catalog-detail'],
    ['catalog', 'catalog-detail'],
    ['catalog', 'builder'],
  ];
  for (const [from, to] of paths) {
    assert.equal(transitionFor(from, to), 'forward', from + ' → ' + to);
    assert.equal(transitionFor(to, from), 'back', to + ' → ' + from);
  }
  assert.equal(transitionFor('celebration', 'today'), 'back');
  assert.equal(transitionFor('celebration', 'feed'), 'forward');
  assert.equal(transitionFor('catalog-detail', 'builder'), 'forward');
  assert.equal(transitionFor('assignments', 'today'), 'forward');
  assert.equal(transitionFor('today', 'join'), 'forward');
});

test('hydration, household loss, completion and peer reversal fade in place', () => {
  assert.equal(transitionFor(null, 'today'), 'fade');
  assert.equal(transitionFor('settings', 'create-household'), 'fade');
  assert.equal(transitionFor('chore-detail', 'celebration'), 'fade');
  assert.equal(transitionFor('celebration', 'chore-detail'), 'fade');
  assert.equal(transitionFor('builder', 'builder'), 'none');
});
