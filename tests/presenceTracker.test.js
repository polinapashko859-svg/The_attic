const assert = require('node:assert/strict');
const test = require('node:test');
const PresenceTracker = require('../sockets/presenceTracker');

test('keeps a user online while any of their sockets remain connected', () => {
    const tracker = new PresenceTracker();

    assert.equal(tracker.connect(42, 'tab-one'), true);
    assert.equal(tracker.connect(42, 'tab-two'), false);
    assert.deepEqual(tracker.getOnlineUserIds(), [42]);
    assert.equal(tracker.disconnect(42, 'tab-one'), false);
    assert.deepEqual(tracker.getOnlineUserIds(), [42]);
    assert.equal(tracker.disconnect(42, 'tab-two'), true);
    assert.deepEqual(tracker.getOnlineUserIds(), []);
});
