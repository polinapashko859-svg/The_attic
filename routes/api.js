const express = require('express');
const { createResourceController, fieldRules, errorResponse } = require('../controllers/apiController');

const createApiRouter = () => {
    const router = express.Router();
    const store = {
        sketches: [],
        comments: [],
        messages: [],
        nextId: { sketches: 1, comments: 1, messages: 1 }
    };

    for (const resource of Object.keys(fieldRules)) {
        const controller = createResourceController(resource, store);
        router.get(`/${resource}`, controller.list);
        router.get(`/${resource}/:id`, controller.getById);
        router.post(`/${resource}`, controller.create);
        router.put(`/${resource}/:id`, controller.replace);
        router.patch(`/${resource}/:id`, controller.patch);
        router.delete(`/${resource}/:id`, controller.remove);
    }

    router.use((req, res) => errorResponse(res, 404, 'NOT_FOUND', 'Маршрут API не найден.'));
    return router;
};

module.exports = createApiRouter;
