process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'the-attic-test-secret-with-enough-length';
process.env.CLIENT_URL = 'https://the-attic-test.example';

const assert = require('node:assert/strict');
const { after, before, describe, it } = require('node:test');
const request = require('supertest');
const app = require('../app');
const { sequelize, Sketch, SketchLike, User } = require('../models');

const marker = `attic-test-${Date.now()}`;
const ownerEmail = `${marker}-owner@example.com`;
const secondEmail = `${marker}-second@example.com`;
const password = 'Test-password-123!';
let owner;
let ownerToken;
let secondToken;
let sketch;

describe('REST API', () => {
    before(async () => {
        await sequelize.authenticate();

        const ownerRegistration = await request(app)
            .post('/auth/register')
            .send({ name: 'API Tester', email: ownerEmail, password, role: 'admin' });
        assert.equal(ownerRegistration.status, 201);

        owner = await User.findOne({ where: { email: ownerEmail } });
        assert.equal(owner.role, 'user');

        const ownerLogin = await request(app)
            .post('/auth/login')
            .send({ email: ownerEmail, password });
        assert.equal(ownerLogin.status, 200);
        ownerToken = ownerLogin.body.token;

        await request(app)
            .post('/auth/register')
            .send({ name: 'Second Tester', email: secondEmail, password });
        const secondLogin = await request(app)
            .post('/auth/login')
            .send({ email: secondEmail, password });
        assert.equal(secondLogin.status, 200);
        secondToken = secondLogin.body.token;
    });

    after(async () => {
        if (owner) {
            await SketchLike.destroy({ where: { userId: owner.id } });
            await Sketch.destroy({ where: { userId: owner.id } });
        }
        const testUsers = await User.findAll({
            where: { email: [ownerEmail, secondEmail] },
            attributes: ['id']
        });
        const testUserIds = testUsers.map(({ id }) => id);
        if (testUserIds.length) {
            await SketchLike.destroy({ where: { userId: testUserIds } });
            await Sketch.destroy({ where: { userId: testUserIds } });
            await User.destroy({ where: { id: testUserIds } });
        }
        await sequelize.close();
    });

    it('requires authentication for publication writes and validates pagination', async () => {
        const unauthenticated = await request(app)
            .post('/sketches')
            .send({ title: 'API test post', content: 'A sufficiently long test body.' });
        assert.equal(unauthenticated.status, 401);

        const invalidPage = await request(app).get('/sketches?page=0');
        assert.equal(invalidPage.status, 400);
        assert.match(invalidPage.body.error, /page и limit/);
    });

    it('creates a publication and returns a paginated feed', async () => {
        const created = await request(app)
            .post('/sketches')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                title: `${marker} story`,
                content: 'A sufficiently long test publication for the API.',
                paperType: 'parchment',
                inspirationBook: {
                    key: '/works/OL123W',
                    title: 'The attic book',
                    authors: ['A. Writer'],
                    firstPublishYear: 1960,
                    coverId: 456
                }
            });

        assert.equal(created.status, 201);
        assert.equal(created.body.likesCount, 0);
        assert.deepEqual(created.body.inspirationBook, {
            key: '/works/OL123W',
            title: 'The attic book',
            authors: ['A. Writer'],
            firstPublishYear: 1960,
            coverId: 456,
            url: 'https://openlibrary.org/works/OL123W',
            coverUrl: 'https://covers.openlibrary.org/b/id/456-M.jpg?default=false'
        });
        sketch = created.body;

        const feed = await request(app)
            .get('/sketches')
            .query({ search: marker, page: 1, limit: 1 })
            .set('Authorization', `Bearer ${ownerToken}`);

        assert.equal(feed.status, 200);
        assert.equal(feed.body.items.length, 1);
        assert.equal(feed.body.items[0].id, sketch.id);
        assert.deepEqual(feed.body.pagination, {
            page: 1,
            limit: 1,
            total: 1,
            totalPages: 1
        });
    });

    it('stores likes once, exposes the current user state, and removes likes', async () => {
        const likeUrl = `/sketches/${sketch.id}/like`;
        const firstLike = await request(app)
            .put(likeUrl)
            .set('Authorization', `Bearer ${ownerToken}`);
        const duplicateLike = await request(app)
            .put(likeUrl)
            .set('Authorization', `Bearer ${ownerToken}`);

        assert.equal(firstLike.status, 200);
        assert.deepEqual(firstLike.body, { likedByMe: true, likesCount: 1 });
        assert.deepEqual(duplicateLike.body, firstLike.body);

        const feed = await request(app)
            .get('/sketches')
            .query({ search: marker })
            .set('Authorization', `Bearer ${ownerToken}`);
        assert.equal(feed.body.items[0].likedByMe, true);

        const unlike = await request(app)
            .delete(likeUrl)
            .set('Authorization', `Bearer ${ownerToken}`);
        assert.deepEqual(unlike.body, { likedByMe: false, likesCount: 0 });
    });

    it('rejects invalid IDs and prevents another user from deleting a publication', async () => {
        const invalidLike = await request(app)
            .put('/sketches/not-an-id/like')
            .set('Authorization', `Bearer ${ownerToken}`);
        assert.equal(invalidLike.status, 400);

        const forbiddenDelete = await request(app)
            .delete(`/sketches/${sketch.id}`)
            .set('Authorization', `Bearer ${secondToken}`);
        assert.equal(forbiddenDelete.status, 403);
    });

    it('allows the owner to update and delete a publication', async () => {
        const updated = await request(app)
            .put(`/sketches/${sketch.id}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                title: `${marker} updated`,
                content: 'Updated test publication remains long enough.',
                paperType: 'linen'
            });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.title, `${marker} updated`);

        const deleted = await request(app)
            .delete(`/sketches/${sketch.id}`)
            .set('Authorization', `Bearer ${ownerToken}`);
        assert.equal(deleted.status, 200);

        const missing = await request(app).get(`/sketches/${sketch.id}`);
        assert.equal(missing.status, 404);
    });

    it('returns a JSON 404 for unknown API routes', async () => {
        const unknownRoute = await request(app).get('/route-that-does-not-exist');
        const removedRecoveryRoute = await request(app).post('/auth/forgot-password');
        const removedResetRoute = await request(app).post('/auth/reset-password');
        assert.equal(unknownRoute.status, 404);
        assert.equal(typeof unknownRoute.body.error, 'string');
        assert.equal(removedRecoveryRoute.status, 404);
        assert.equal(removedResetRoute.status, 404);
    });

    it('allows the configured browser origin and rejects other origins', async () => {
        const allowed = await request(app)
            .get('/auth/profile')
            .set('Origin', process.env.CLIENT_URL);
        assert.equal(allowed.headers['access-control-allow-origin'], process.env.CLIENT_URL);

        const rejected = await request(app)
            .get('/auth/profile')
            .set('Origin', 'https://unexpected.example');
        assert.equal(rejected.status, 403);
    });

    it('requires authentication and validates the external book search query', async () => {
        const anonymous = await request(app).get('/inspiration/books?q=history');
        assert.equal(anonymous.status, 401);

        const invalidQuery = await request(app)
            .get('/inspiration/books?q=a')
            .set('Authorization', `Bearer ${ownerToken}`);
        assert.equal(invalidQuery.status, 400);
    });
});
