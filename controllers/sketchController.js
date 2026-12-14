const { Sketch, User, SketchLike } = require('../models');
const { Op } = require('sequelize');
const validateSketchInput = require('../utils/validateSketchInput');

const PAPER_TYPES = new Set(['parchment', 'kraft', 'linen', 'pressed-flower']);
const SORT_OPTIONS = new Set(['newest', 'oldest', 'readingTime']);

function parsePositiveInteger(value) {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
}

function isValidId(value) {
    return typeof value === 'string'
        && /^[1-9]\d*$/.test(value)
        && Number.isSafeInteger(Number(value));
}

async function addLikeStats(sketches, userId) {
    if (sketches.length === 0) return [];

    const ids = sketches.map((sketch) => sketch.id);
    const likes = await SketchLike.findAll({
        where: { sketchId: { [Op.in]: ids } },
        attributes: ['sketchId', 'userId'],
        raw: true
    });
    const stats = new Map();
    for (const like of likes) {
        const key = Number(like.sketchId);
        const stat = stats.get(key) || { likesCount: 0, likedByMe: false };
        stat.likesCount += 1;
        if (userId && Number(like.userId) === Number(userId)) stat.likedByMe = true;
        stats.set(key, stat);
    }

    return sketches.map((sketch) => ({
        ...sketch.toJSON(),
        ...(stats.get(sketch.id) || { likesCount: 0, likedByMe: false })
    }));
}

exports.getAllSketches = async (req, res, next) => {
    try {
        const page = req.query.page === undefined ? 1 : parsePositiveInteger(req.query.page);
        const limit = req.query.limit === undefined ? 12 : parsePositiveInteger(req.query.limit);
        const sort = req.query.sort || 'newest';
        const { search, paperType } = req.query;

        if (!page || !limit || limit > 50 || !Number.isSafeInteger((page - 1) * limit)) {
            return res.status(400).json({
                error: 'Параметры page и limit должны быть положительными числами, limit — не более 50.'
            });
        }
        if (typeof sort !== 'string' || !SORT_OPTIONS.has(sort)) {
            return res.status(400).json({ error: 'Недопустимый параметр сортировки.' });
        }
        if (paperType && (typeof paperType !== 'string' || !PAPER_TYPES.has(paperType))) {
            return res.status(400).json({ error: 'Недопустимый тип публикации.' });
        }
        if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
            return res.status(400).json({ error: 'Поисковый запрос не должен превышать 100 символов.' });
        }

        const whereCondition = {};
        if (search && search.trim()) {
            whereCondition[Op.or] = [
                { title: { [Op.iLike]: `%${search.trim()}%` } },
                { content: { [Op.iLike]: `%${search.trim()}%` } },
                { author: { [Op.iLike]: `%${search.trim()}%` } }
            ];
        }
        if (paperType) whereCondition.paperType = paperType;

        const order = sort === 'readingTime'
            ? [['readingTime', 'DESC'], ['id', 'DESC']]
            : [['id', sort === 'oldest' ? 'ASC' : 'DESC']];
        const result = await Sketch.findAndCountAll({
            where: whereCondition,
            include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatarUrl'] }],
            order,
            limit,
            offset: (page - 1) * limit
        });
        const items = await addLikeStats(result.rows, req.user && req.user.id);

        res.json({
            items,
            pagination: {
                page,
                limit,
                total: result.count,
                totalPages: Math.ceil(result.count / limit)
            }
        });
    } catch (err) {
        next(err);
    }
};

exports.getSketchById = async (req, res, next) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Некорректный ID публикации.' });
        }
        const sketch = await Sketch.findByPk(req.params.id, {
            include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatarUrl'] }]
        });
        if (!sketch) {
            return res.status(404).json({ error: 'Публикация не найдена.' });
        }
        const [result] = await addLikeStats([sketch], req.user && req.user.id);
        res.json(result);
    } catch (err) {
        next(err);
    }
};

exports.createSketch = async (req, res, next) => {
    try {
        const validation = validateSketchInput(req.body);
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }

        const user = await User.findByPk(req.user.id);
        if (!user) {
            return res.status(401).json({ error: 'Пользователь не найден. Войдите снова.' });
        }

        const newSketch = await Sketch.create({
            ...validation.value,
            author: user.name || 'Аноним',
            userId: req.user.id
        });

        res.status(201).json({
            ...newSketch.toJSON(),
            user: {
                id: user.id,
                name: user.name,
                avatarUrl: user.avatarUrl
            },
            likesCount: 0,
            likedByMe: false
        });
    } catch (err) {
        next(err);
    }
};

exports.updateSketch = async (req, res, next) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Некорректный ID публикации.' });
        }
        const validation = validateSketchInput(req.body, { partial: true });
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }

        const sketch = await Sketch.findByPk(req.params.id);
        if (!sketch) {
            return res.status(404).json({ error: 'Публикация не найдена.' });
        }
        if (sketch.userId !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Вы можете редактировать только свои публикации.' });
        }

        const updateValues = {
            ...validation.value,
            paperType: validation.value.paperType || sketch.paperType,
            imageUrl: validation.value.imageUrl === undefined ? sketch.imageUrl : validation.value.imageUrl
        };
        if (validation.value.inspirationBook === undefined) delete updateValues.inspirationBook;
        await sketch.update(updateValues);
        res.json({
            ...sketch.toJSON(),
            likesCount: await SketchLike.count({ where: { sketchId: sketch.id } })
        });
    } catch (err) {
        next(err);
    }
};

exports.deleteSketch = async (req, res, next) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Некорректный ID публикации.' });
        }
        const sketch = await Sketch.findByPk(req.params.id);
        if (!sketch) {
            return res.status(404).json({ error: 'Публикация не найдена.' });
        }
        if (Number(sketch.userId) !== Number(req.user.id) && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Вы можете удалять только свои публикации.' });
        }

        await sketch.destroy();
        res.json({ message: 'Публикация удалена.' });
    } catch (err) {
        next(err);
    }
};

exports.likeSketch = async (req, res, next) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Некорректный ID публикации.' });
        }
        const sketch = await Sketch.findByPk(req.params.id, { attributes: ['id'] });
        if (!sketch) {
            return res.status(404).json({ error: 'Публикация не найдена.' });
        }
        await SketchLike.findOrCreate({
            where: { sketchId: sketch.id, userId: req.user.id }
        });
        res.json({
            likedByMe: true,
            likesCount: await SketchLike.count({ where: { sketchId: sketch.id } })
        });
    } catch (err) {
        next(err);
    }
};

exports.unlikeSketch = async (req, res, next) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Некорректный ID публикации.' });
        }
        const sketch = await Sketch.findByPk(req.params.id, { attributes: ['id'] });
        if (!sketch) {
            return res.status(404).json({ error: 'Публикация не найдена.' });
        }
        await SketchLike.destroy({
            where: { sketchId: sketch.id, userId: req.user.id }
        });
        res.json({
            likedByMe: false,
            likesCount: await SketchLike.count({ where: { sketchId: sketch.id } })
        });
    } catch (err) {
        next(err);
    }
};
