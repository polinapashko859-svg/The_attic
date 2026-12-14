const assert = require('node:assert/strict');
const test = require('node:test');
const { isLocalDemoRequest, localDemoOnly } = require('../middleware/localDemoOnly');

const createRequest = ({ remoteAddress, host = 'localhost:3000', origin } = {}) => ({
    socket: { remoteAddress },
    get(name) {
        if (name === 'host') return host;
        if (name === 'origin') return origin;
        return undefined;
    }
});

const createResponse = () => ({
    statusCode: null,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    send(body) {
        this.body = body;
        return this;
    }
});

test('local sketch management accepts loopback requests from the same origin', () => {
    const previousEnvironment = process.env.NODE_ENV;
    delete process.env.NODE_ENV;
    try {
        const req = createRequest({
            remoteAddress: '::ffff:127.0.0.1',
            origin: 'http://localhost:3000'
        });
        const res = createResponse();
        let nextCalled = false;

        assert.equal(isLocalDemoRequest(req), true);
        localDemoOnly(req, res, () => { nextCalled = true; });
        assert.equal(nextCalled, true);
    } finally {
        if (previousEnvironment === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = previousEnvironment;
    }
});

test('local sketch management rejects non-local and cross-origin requests', () => {
    const previousEnvironment = process.env.NODE_ENV;
    delete process.env.NODE_ENV;
    try {
        const remoteResponse = createResponse();
        localDemoOnly(createRequest({ remoteAddress: '192.0.2.10' }), remoteResponse, assert.fail);
        assert.equal(remoteResponse.statusCode, 403);

        const originResponse = createResponse();
        localDemoOnly(createRequest({
            remoteAddress: '127.0.0.1',
            origin: 'https://attacker.example'
        }), originResponse, assert.fail);
        assert.equal(originResponse.statusCode, 403);

        process.env.NODE_ENV = 'production';
        assert.equal(isLocalDemoRequest(createRequest({ remoteAddress: '127.0.0.1' })), false);
    } finally {
        if (previousEnvironment === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = previousEnvironment;
    }
});
