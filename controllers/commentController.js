const parseId = (value) => (/^[1-9]\d*$/.test(value) ? Number(value) : null);

const isForeignKeyViolation = (error) => Boolean(error &&
    (error.name === 'SequelizeForeignKeyConstraintError' ||
        (error.original && error.original.code === '23503')));

const createCommentHandler = ({ sequelize, Sketch, Comment, limits, validateText, withDisplayData }) =>
    async (req, res, next) => {
        const sketchId = parseId(req.params.id);
        if (sketchId === null) {
            return next();
        }

        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? req.body
            : {};
        const author = typeof body.commentAuthor === 'string' ? body.commentAuthor.trim() : '';
        const text = typeof body.commentText === 'string' ? body.commentText.trim() : '';
        const validationError = validateText(author, limits.commentAuthor) ||
            validateText(text, limits.commentText);

        try {
            if (validationError) {
                const item = await Sketch.findByPk(sketchId, {
                    include: [{
                        model: Comment,
                        as: 'comments',
                        separate: true,
                        order: [['createdAt', 'DESC']]
                    }]
                });
                if (!item) {
                    return next();
                }

                return res.status(400).render('item', {
                    title: `${item.title} — The Attic`,
                    item: withDisplayData(item),
                    commentError: validationError,
                    commentDraft: { author, text }
                });
            }

            const result = await sequelize.transaction(async (transaction) => {
                const item = await Sketch.findByPk(sketchId, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (!item) {
                    return null;
                }

                await Comment.create({ author, text, sketchId: item.id }, { transaction });
                return item.id;
            });

            if (result === null) {
                return next();
            }
            return res.redirect(`/item/${result}#comments`);
        } catch (error) {
            if (isForeignKeyViolation(error)) {
                return next();
            }
            return next(error);
        }
    };

module.exports = createCommentHandler;
