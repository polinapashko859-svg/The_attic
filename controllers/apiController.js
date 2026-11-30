const limits = require('../config/limits.json');

const fieldRules = {
    sketches: {
        title: { type: 'string', min: 3, max: 50 },
        author: { type: 'string', min: 2, max: 30 },
        content: { type: 'string', min: 5, max: 500 },
        paperType: { type: 'enum', values: limits.paperTypes },
        imageUrl: { type: 'url', optional: true, max: limits.imageUrl.maxLength }
    },
    comments: {
        author: { type: 'string', min: 2, max: 30 },
        text: { type: 'string', min: 1, max: 500 },
        sketchId: { type: 'id' }
    },
    messages: {
        fromUser: { type: 'string', min: 1, max: 30 },
        toUser: { type: 'string', min: 1, max: 30 },
        messageText: { type: 'string', min: 1, max: 1000 }
    }
};

const errorResponse = (res, status, code, message, details) => {
    const error = { code, message };
    if (details) {
        error.details = details;
    }
    return res.status(status).json({ error });
};

const validateResource = (resource, input, { partial = false, existing = {}, store } = {}) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { error: 'Тело запроса должно быть JSON-объектом.' };
    }

    const rules = fieldRules[resource];
    const unknownField = Object.keys(input).find((field) => !rules[field]);
    if (unknownField) {
        return { error: `Поле "${unknownField}" не поддерживается.`, field: unknownField };
    }

    if (partial && Object.keys(input).length === 0) {
        return { error: 'Передайте хотя бы одно поле для обновления.' };
    }

    const values = partial ? { ...existing, ...input } : input;
    const result = {};
    for (const [field, rule] of Object.entries(rules)) {
        if (!(field in values)) {
            if (!rule.optional) {
                return { error: `Поле "${field}" обязательно.`, field };
            }
            result[field] = null;
            continue;
        }

        const value = values[field];
        if (rule.type === 'string') {
            if (typeof value !== 'string') {
                return { error: `Поле "${field}" должно быть строкой.`, field };
            }
            const trimmed = value.trim();
            if (trimmed.length < rule.min || trimmed.length > rule.max) {
                return {
                    error: `Поле "${field}" должно содержать от ${rule.min} до ${rule.max} символов.`,
                    field
                };
            }
            result[field] = trimmed;
        } else if (rule.type === 'enum') {
            if (typeof value !== 'string' || !rule.values.includes(value)) {
                return {
                    error: `Поле "${field}" должно быть одним из значений: ${rule.values.join(', ')}.`,
                    field
                };
            }
            result[field] = value;
        } else if (rule.type === 'id') {
            if (!Number.isInteger(value) || value < 1) {
                return { error: `Поле "${field}" должно быть положительным целым числом.`, field };
            }
            result[field] = value;
        } else if (rule.type === 'url') {
            if (value === null || value === '') {
                result[field] = null;
                continue;
            }
            if (typeof value !== 'string' || value.trim().length > rule.max) {
                return { error: `Поле "${field}" должно быть корректной HTTP(S)-ссылкой.`, field };
            }
            const url = value.trim();
            try {
                if (!['http:', 'https:'].includes(new URL(url).protocol)) {
                    throw new Error('Unsupported URL protocol');
                }
            } catch {
                return { error: `Поле "${field}" должно быть корректной HTTP(S)-ссылкой.`, field };
            }
            result[field] = url;
        }
    }

    if (resource === 'comments' && !store.sketches.some((sketch) => sketch.id === result.sketchId)) {
        return { error: 'Публикация, указанная в поле "sketchId", не найдена.', field: 'sketchId' };
    }

    return { value: result };
};

const parseId = (value) => (/^[1-9]\d*$/.test(value) ? Number(value) : null);

const createResourceController = (resource, store) => ({
    list(req, res) {
        return res.json(store[resource]);
    },

    getById(req, res) {
        const id = parseId(req.params.id);
        const item = id === null ? null : store[resource].find((record) => record.id === id);
        if (!item) {
            return errorResponse(res, 404, 'NOT_FOUND', `${resource}: ресурс не найден.`);
        }
        return res.json(item);
    },

    create(req, res) {
        const validation = validateResource(resource, req.body, { store });
        if (validation.error) {
            return errorResponse(res, 400, 'VALIDATION_ERROR', validation.error,
                validation.field ? { field: validation.field } : undefined);
        }

        const item = { id: store.nextId[resource]++, ...validation.value };
        store[resource].push(item);
        return res.status(201).location(`/api/v1/${resource}/${item.id}`).json(item);
    },

    replace(req, res) {
        const id = parseId(req.params.id);
        const index = id === null ? -1 : store[resource].findIndex((record) => record.id === id);
        if (index === -1) {
            return errorResponse(res, 404, 'NOT_FOUND', `${resource}: ресурс не найден.`);
        }

        const validation = validateResource(resource, req.body, { store });
        if (validation.error) {
            return errorResponse(res, 400, 'VALIDATION_ERROR', validation.error,
                validation.field ? { field: validation.field } : undefined);
        }

        store[resource][index] = { id, ...validation.value };
        return res.json(store[resource][index]);
    },

    patch(req, res) {
        const id = parseId(req.params.id);
        const index = id === null ? -1 : store[resource].findIndex((record) => record.id === id);
        if (index === -1) {
            return errorResponse(res, 404, 'NOT_FOUND', `${resource}: ресурс не найден.`);
        }

        const validation = validateResource(resource, req.body, {
            partial: true,
            existing: store[resource][index],
            store
        });
        if (validation.error) {
            return errorResponse(res, 400, 'VALIDATION_ERROR', validation.error,
                validation.field ? { field: validation.field } : undefined);
        }

        store[resource][index] = { id, ...validation.value };
        return res.json(store[resource][index]);
    },

    remove(req, res) {
        const id = parseId(req.params.id);
        const index = id === null ? -1 : store[resource].findIndex((record) => record.id === id);
        if (index === -1) {
            return errorResponse(res, 404, 'NOT_FOUND', `${resource}: ресурс не найден.`);
        }

        store[resource].splice(index, 1);
        if (resource === 'sketches') {
            store.comments = store.comments.filter((comment) => comment.sketchId !== id);
        }
        return res.status(204).end();
    }
});

module.exports = { createResourceController, fieldRules, errorResponse };
