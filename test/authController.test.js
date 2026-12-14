const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const authController = require('../controllers/authController');

const createResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

const createController = (overrides = {}) => {
    const state = {
        created: [],
        existingUser: null
    };
    const User = {
        findOne: async () => state.existingUser,
        create: async (values) => {
            state.created.push(values);
            return {
                id: state.created.length,
                ...values,
                createdAt: new Date('2026-12-11T00:00:00Z')
            };
        },
        ...overrides.User
    };
    const controller = authController.createAuthController({
        User,
        bcrypt: overrides.bcrypt || bcrypt,
        jwt: overrides.jwt || jwt,
        getJwtSecret: () => 'test-only-secret-with-sufficient-length'
    });
    return { controller, state };
};

test('registration stores a salted bcrypt hash and does not accept a client role', async () => {
    const { controller, state } = createController();
    const res = createResponse();
    const password = 'correct horse battery staple';

    await controller.register({
        body: {
            email: '  Attic.User@Example.COM ',
            password,
            role: 'admin'
        }
    }, res, assert.fail);

    assert.equal(res.statusCode, 201);
    assert.equal(state.created.length, 1);
    assert.equal(state.created[0].email, 'attic.user@example.com');
    assert.equal(state.created[0].role, 'user');
    assert.notEqual(state.created[0].passwordHash, password);
    const material = authController.createCredentialMaterial(state.created[0].email, password);
    assert.equal(await bcrypt.compare(material, state.created[0].passwordHash), true);
    assert.equal(await bcrypt.compare(password, state.created[0].passwordHash), false);
    assert.equal(await bcrypt.compare(
        authController.createCredentialMaterial('another@example.com', password),
        state.created[0].passwordHash
    ), false);
    assert.equal(Object.prototype.hasOwnProperty.call(res.body.user, 'passwordHash'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(res.body, 'password'), false);

    await controller.register({
        body: { email: 'another@example.com', password }
    }, createResponse(), assert.fail);
    assert.notEqual(state.created[0].passwordHash, state.created[1].passwordHash);
});

test('registration rejects invalid credentials and passwords exceeding bcrypt byte limit', async () => {
    const { controller, state } = createController();
    const invalidBodies = [
        { email: 'not-an-email', password: 'long-enough-password' },
        { email: 'valid@example.com', password: 'short' },
        { email: 'valid@example.com', password: 'я'.repeat(37) }
    ];

    for (const body of invalidBodies) {
        const res = createResponse();
        await controller.register({ body }, res, assert.fail);
        assert.equal(res.statusCode, 400);
        assert.equal(typeof res.body.error, 'string');
    }
    assert.equal(state.created.length, 0);
});

test('registration returns conflict for an existing email and a unique-index race', async () => {
    const duplicate = createController({
        User: { findOne: async () => ({ id: 1 }) }
    });
    const duplicateResponse = createResponse();
    await duplicate.controller.register({
        body: { email: 'person@example.com', password: 'long-enough-password' }
    }, duplicateResponse, assert.fail);
    assert.equal(duplicateResponse.statusCode, 409);

    const race = createController({
        User: {
            create: async () => {
                const error = new Error('duplicate');
                error.name = 'SequelizeUniqueConstraintError';
                throw error;
            }
        }
    });
    const raceResponse = createResponse();
    await race.controller.register({
        body: { email: 'person@example.com', password: 'long-enough-password' }
    }, raceResponse, assert.fail);
    assert.equal(raceResponse.statusCode, 409);
});

test('login normalizes email, verifies the stored hash and returns a JWT', async () => {
    const password = 'correct horse battery staple';
    const email = 'attic.user@example.com';
    const user = {
        id: 7,
        email,
        role: 'user',
        passwordHash: await bcrypt.hash(
            authController.createCredentialMaterial(email, password),
            4
        ),
        save: async () => {}
    };
    const { controller } = createController({
        User: { findOne: async ({ where }) => {
            assert.deepEqual(where, { email: user.email });
            return user;
        } }
    });
    const res = createResponse();

    await controller.login({
        body: { email: ' ATTIC.USER@example.com ', password }
    }, res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(jwt.verify(res.body.token, 'test-only-secret-with-sufficient-length').id, 7);
    assert.equal(Object.prototype.hasOwnProperty.call(res.body.user, 'passwordHash'), false);
});

test('login upgrades a legacy password-only bcrypt hash after successful authentication', async () => {
    const password = 'correct horse battery staple';
    const user = {
        id: 8,
        email: 'legacy@example.com',
        role: 'user',
        passwordHash: await bcrypt.hash(password, 4),
        save: async function save() {
            this.saved = true;
        }
    };
    const { controller } = createController({
        User: { findOne: async () => user }
    });
    const res = createResponse();

    await controller.login({
        body: { email: 'legacy@example.com', password }
    }, res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(user.saved, true);
    assert.equal(await bcrypt.compare(
        authController.createCredentialMaterial(user.email, password),
        user.passwordHash
    ), true);
});
