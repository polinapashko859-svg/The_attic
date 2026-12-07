const assert = require('node:assert/strict');
const test = require('node:test');
const { OpenLibraryError, searchOpenLibrary } = require('./openLibrary');

test('requests a small set of Open Library fields and caches the mapped books', async () => {
    const query = `attic-api-test-${Date.now()}`;
    let requestCount = 0;
    let requestedUrl;
    let requestOptions;
    const fetchImpl = async (url, options) => {
        requestCount += 1;
        requestedUrl = new URL(url);
        requestOptions = options;
        return {
            ok: true,
            status: 200,
            json: async () => ({
                numFound: 1,
                docs: [{
                    key: '/works/OL123W',
                    title: 'The Attic Book',
                    author_name: ['A. Author'],
                    first_publish_year: 1950,
                    cover_i: 789
                }]
            })
        };
    };

    const result = await searchOpenLibrary(query, { fetchImpl });
    const cached = await searchOpenLibrary(query.toUpperCase(), { fetchImpl });

    assert.equal(requestCount, 1);
    assert.equal(requestedUrl.hostname, 'openlibrary.org');
    assert.equal(requestedUrl.pathname, '/search.json');
    assert.equal(requestedUrl.searchParams.get('limit'), '8');
    assert.match(requestOptions.headers['User-Agent'], /^TheAttic\//);
    assert.deepEqual(result, cached);
    assert.deepEqual(result.books[0], {
        key: '/works/OL123W',
        title: 'The Attic Book',
        authors: ['A. Author'],
        firstPublishYear: 1950,
        coverId: 789,
        url: 'https://openlibrary.org/works/OL123W',
        coverUrl: 'https://covers.openlibrary.org/b/id/789-M.jpg?default=false'
    });
});

test('surfaces upstream errors and request timeouts', async () => {
    await assert.rejects(
        searchOpenLibrary(`upstream-${Date.now()}`, {
            fetchImpl: async () => ({ ok: false, status: 503 })
        }),
        OpenLibraryError
    );

    await assert.rejects(
        searchOpenLibrary(`timeout-${Date.now()}`, {
            fetchImpl: async () => {
                throw Object.assign(new Error('Timed out'), { name: 'TimeoutError' });
            }
        }),
        { name: 'TimeoutError' }
    );
});
