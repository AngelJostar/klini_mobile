import assert from 'node:assert/strict';
import test from 'node:test';
import { createNotificationDemo, receivedNotice, updateInbox, type Inbox } from '../src/domain/notificationDemo';

test('viewing the inbox clears the bell without removing notices or changing another profile', () => {
  const initial: Inbox = { notices: createNotificationDemo('2026-11-09'), hasNew: true };
  const viewed = updateInbox(initial, 'seen');
  assert.equal(viewed.hasNew, false);
  assert.equal(initial.hasNew, true);
  assert.equal(viewed.notices, initial.notices);
  assert.equal(updateInbox(viewed, 'seen'), viewed);
});

test('a new delivery reactivates the bell but a second event for the same delivery does not', () => {
  const viewed: Inbox = { notices: [], hasNew: false };
  const first = receivedNotice('first', new Date(2026, 10, 9, 20, 0), true);
  const delivered = updateInbox(viewed, first);
  assert.equal(delivered.hasNew, true);
  const seen = updateInbox(delivered, 'seen');
  assert.equal(updateInbox(seen, { ...first }), seen);
  const next = receivedNotice('next', new Date(2026, 10, 10, 0, 5));
  const inbox = updateInbox(seen, next);
  assert.equal(inbox.hasNew, true);
  assert.deepEqual(inbox.notices.map(item => [item.id, item.date, item.time]), [
    ['next', '2026-11-10', '00:05'], ['first', '2026-11-09', '20:00'],
  ]);
});
