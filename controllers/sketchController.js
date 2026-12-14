const { sequelize, Sketch } = require('../models');
const limits = require('../config/limits.json');

const editableFields = ['title', 'content', 'author', 'paperType', 'imageUrl'];

const calculateReadingTime = (content) => {
    const wordCount = (content.match(/[\p{L}\p{N}]+/gu) || []).length;
    return Math.max(1, Math.ceil(wordCount / limits.readingSpeedWpm));
};

const parseId = (value) => (/^[1-9]\d*$/.test(value) ? Number(value) : null);

const validateSketch = ({ title, content, author, paperType, imageUrl }) => {
    for (const [value, rule] of [
        [title, limits.title],
        [content, limits.content],
        [author, limits.author]
    ]) {
        if (typeof value !== 'string' || value.trim().length < rule.minLength ||
            value.trim().length > rule.maxLength) {
            return rule.errorMessage;
        }
    }

    if (!limits.paperTypes.includes(paperType)) {
        return limits.paperTypeErrorMessage;
    }

    if (imageUrl !== undefined && imageUrl !== null && imageUrl !== '') {
        if (typeof imageUrl !== 'string' || imageUrl.trim().length > limits.imageUrl.maxLength) {
            return limits.imageUrl.errorMessage;
        }
        try {
            if (!['http:', 'https:'].includes(new URL(imageUrl).protocol)) {
                return limits.imageUrl.errorMessage;
            }
        } catch {
            return limits.imageUrl.errorMessage;
        }
    }

    return null;
};

const getInput = (body, existing = {}) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { error: 'Тело запроса должно быть JSON-объектом.' };
    }
    const unknownField = Object.keys(body).find((field) => !editableFields.includes(field));
    if (unknownField) {
        return { error: `Поле "${unknownField}" не поддерживается.` };
    }

    const input = {
        title: body.title === undefined ? existing.title : body.title,
        content: body.content === undefined ? existing.content : body.content,
        author: body.author === undefined ? existing.author : body.author,
        paperType: body.paperType === undefined ? existing.paperType : body.paperType,
        imageUrl: body.imageUrl === undefined
            ? Object.prototype.hasOwnProperty.call(existing, 'imageUrl') ? existing.imageUrl : null
            : body.imageUrl
    };
    const validationError = validateSketch(input);
    if (validationError) {
        return { error: validationError };
    }

    input.title = input.title.trim();
    input.content = input.content.trim();
    input.author = input.author.trim();
    if (typeof input.imageUrl === 'string') {
        input.imageUrl = input.imageUrl.trim() || null;
    }
    return { value: input };
};

const missingSketch = (res) => res.status(404).json({
    error: {
        code: 'NOT_FOUND',
        message: 'Набросок не найден в архивах чердака.'
    }
});

exports.getAllSketches = async (req, res, next) => {
    try {
        const sketches = await Sketch.findAll({
            order: [['id', 'ASC']]
        });
        return res.json(sketches);
    } catch (error) {
        return next(error);
    }
};

exports.getSketchById = async (req, res, next) => {
    const id = parseId(req.params.id);
    if (id === null) {
        return missingSketch(res);
    }

    try {
        const sketch = await Sketch.findByPk(id);
        if (!sketch) {
            return missingSketch(res);
        }
        return res.json(sketch);
    } catch (error) {
        return next(error);
    }
};

exports.createSketch = async (req, res, next) => {
    const input = getInput(req.body);
    if (input.error) {
        return res.status(400).json({ error: input.error });
    }

    try {
        const newSketch = await Sketch.create({
            ...input.value,
            warmth: 1,
            readingTime: calculateReadingTime(input.value.content)
        });
        return res.status(201).json(newSketch);
    } catch (error) {
        return next(error);
    }
};

exports.updateSketch = async (req, res, next) => {
    return updateSketch(req, res, next, false);
};

exports.patchSketch = async (req, res, next) => {
    if (!req.body || typeof req.body !== 'object' ||
        Array.isArray(req.body) || Object.keys(req.body).length === 0) {
        return res.status(400).json({ error: 'Передайте хотя бы одно поле для обновления.' });
    }
    return updateSketch(req, res, next, true);
};

const updateSketch = async (req, res, next, partial) => {
    const id = parseId(req.params.id);
    if (id === null) {
        return missingSketch(res);
    }

    try {
        const updated = await sequelize.transaction(async (transaction) => {
            const sketch = await Sketch.findByPk(id, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!sketch) {
                return null;
            }

            const input = getInput(req.body, partial ? sketch.get({ plain: true }) : {});
            if (input.error) {
                return { validationError: input.error };
            }

            await sketch.update({
                ...input.value,
                readingTime: calculateReadingTime(input.value.content)
            }, { transaction });
            return { sketch };
        });

        if (updated === null) {
            return missingSketch(res);
        }
        if (updated.validationError) {
            return res.status(400).json({ error: updated.validationError });
        }
        return res.json(updated.sketch);
    } catch (error) {
        return next(error);
    }
};

exports.deleteSketch = async (req, res, next) => {
    const id = parseId(req.params.id);
    if (id === null) {
        return missingSketch(res);
    }

    try {
        const deleted = await sequelize.transaction(async (transaction) => {
            const sketch = await Sketch.findByPk(id, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!sketch) {
                return false;
            }

            await sketch.destroy({ transaction });
            return true;
        });

        if (!deleted) {
            return missingSketch(res);
        }
        return res.status(204).end();
    } catch (error) {
        return next(error);
    }
};

exports.validateSketchInput = getInput;
exports.calculateReadingTime = calculateReadingTime;
