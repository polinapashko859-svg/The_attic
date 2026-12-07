const express = require('express');
const router = express.Router();
const Sketch = require('../models_mongo/Sketch');
const { User } = require('../models');
const { authMiddleware } = require('../middleware/auth');
const validateSketchInput = require('../utils/validateSketchInput');
const MAX_COMMENT_LENGTH = 2000;

function isValidId(id) {
    return typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);
}

async function findSketch(id, res) {
    if (!isValidId(id)) {
        res.status(400).json({ error: 'Некорректный ID публикации.' });
        return null;
    }

    const sketch = await Sketch.findById(id);
    if (!sketch) {
        res.status(404).json({ error: 'Публикация не найдена.' });
        return null;
    }
    return sketch;
}

async function findOwnedSketch(id, user, res) {
    const sketch = await findSketch(id, res);
    if (!sketch) return null;
    if (sketch.userId !== user.id && user.role !== 'admin') {
        res.status(403).json({ error: 'Недостаточно прав для изменения публикации.' });
        return null;
    }
    return sketch;
}

router.get('/', async (req, res, next) => {
    try {
        const sketches = await Sketch.find().sort({ createdAt: -1 }).limit(50);
        res.json(sketches);
    } catch (err) {
        next(err);
    }
});

router.get('/:id', async (req, res, next) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Некорректный ID публикации.' });
        }
        const sketch = await Sketch.findById(req.params.id);
        if (!sketch) {
            return res.status(404).json({ error: 'Публикация не найдена в MongoDB.' });
        }
        res.json(sketch);
    } catch (err) {
        next(err);
    }
});

router.post('/', authMiddleware, async (req, res, next) => {
    try {
        const validation = validateSketchInput(req.body);
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }
        const user = await User.findByPk(req.user.id);
        if (!user) {
            return res.status(401).json({ error: 'Пользователь не найден. Войдите снова.' });
        }
        const sketch = await Sketch.create({
            ...validation.value,
            author: user.name || 'Аноним',
            userId: user.id
        });
        res.status(201).json(sketch);
    } catch (err) {
        next(err);
    }
});

router.put('/:id', authMiddleware, async (req, res, next) => {
    try {
        const sketch = await findOwnedSketch(req.params.id, req.user, res);
        if (!sketch) return;

        const validation = validateSketchInput(req.body, { partial: true });
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }
        await sketch.update({
            ...validation.value,
            paperType: validation.value.paperType || sketch.paperType,
            imageUrl: validation.value.imageUrl === undefined ? sketch.imageUrl : validation.value.imageUrl
        });
        res.json(sketch);
    } catch (err) {
        next(err);
    }
});

router.delete('/:id', authMiddleware, async (req, res, next) => {
    try {
        const sketch = await findOwnedSketch(req.params.id, req.user, res);
        if (!sketch) return;
        await sketch.deleteOne();
        res.json({ message: 'Публикация удалена.' });
    } catch (err) {
        next(err);
    }
});

router.post('/:id/comments', authMiddleware, async (req, res, next) => {
    try {
        const sketch = await findSketch(req.params.id, res);
        if (!sketch) return;
        const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
        if (!text || text.length > MAX_COMMENT_LENGTH) {
            return res.status(400).json({
                error: `Комментарий должен содержать от 1 до ${MAX_COMMENT_LENGTH} символов.`
            });
        }

        const user = await User.findByPk(req.user.id);
        if (!user) {
            return res.status(401).json({ error: 'Пользователь не найден. Войдите снова.' });
        }
        sketch.comments.push({ userId: user.id, author: user.name || 'Аноним', text });
        await sketch.save();
        res.status(201).json({ comments: sketch.comments });
    } catch (err) {
        next(err);
    }
});

router.put('/:id/comments/:commentId', authMiddleware, async (req, res, next) => {
    try {
        const sketch = await findSketch(req.params.id, res);
        if (!sketch) return;
        const comment = sketch.comments.id(req.params.commentId);
        if (!comment) {
            return res.status(404).json({ error: 'Комментарий не найден.' });
        }
        if (comment.userId !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Вы можете редактировать только свои комментарии.' });
        }
        const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
        if (!text || text.length > MAX_COMMENT_LENGTH) {
            return res.status(400).json({
                error: `Комментарий должен содержать от 1 до ${MAX_COMMENT_LENGTH} символов.`
            });
        }
        comment.text = text;
        await sketch.save();
        res.json({ comments: sketch.comments });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
