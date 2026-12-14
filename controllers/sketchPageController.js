const parseId = (value) => (/^[1-9]\d*$/.test(value) ? Number(value) : null);
const editableFields = ['title', 'author', 'content', 'paperType', 'imageUrl'];
const snapshotFields = {
    title: 'originalTitle',
    author: 'originalAuthor',
    content: 'originalContent',
    paperType: 'originalPaperType',
    imageUrl: 'originalImageUrl'
};
const fieldLabels = {
    title: 'Заголовок',
    author: 'Автор',
    content: 'Текст',
    paperType: 'Фактура бумаги',
    imageUrl: 'Ссылка на изображение'
};

const safeFormData = (existing, body) => {
    const formData = { ...existing };
    for (const field of editableFields) {
        if (typeof body[field] === 'string') {
            formData[field] = body[field];
        }
    }
    return formData;
};

const getDraft = (body) => {
    const draft = {};
    for (const field of editableFields) {
        if (Object.prototype.hasOwnProperty.call(body, field)) {
            draft[field] = body[field];
        }
    }
    return draft;
};

const getSnapshotFromRecord = (record) => Object.fromEntries(
    editableFields.map((field) => [field, record[field] == null ? '' : String(record[field])])
);

const getSnapshotFromBody = (body) => {
    const snapshot = {};
    for (const [field, bodyField] of Object.entries(snapshotFields)) {
        if (typeof body[bodyField] !== 'string') {
            return null;
        }
        snapshot[field] = body[bodyField];
    }
    return snapshot;
};

const snapshotsEqual = (left, right) =>
    editableFields.every((field) => left[field] === right[field]);

const createSketchPageController = ({
    sequelize,
    Sketch,
    limits,
    validateSketchInput,
    calculateReadingTime
}) => {
    const renderEditForm = (res, status, id, formData, error = null, originalSnapshot = null) =>
        res.status(status).render('add', {
            title: 'Редактировать публикацию — The Attic',
            pageHeading: 'Редактирование публикации',
            formAction: `/item/${id}/edit`,
            cancelUrl: `/item/${id}`,
            submitLabel: 'Сохранить изменения',
            error,
            formData,
            originalSnapshot: originalSnapshot || getSnapshotFromRecord(formData),
            readingSpeedWpm: limits.readingSpeedWpm
        });

    const renderConflict = (res, id, original, current, draft, mergeConflicts = []) => {
        const draftSnapshot = getSnapshotFromRecord(draft);
        const fields = editableFields
            .filter((field) =>
                original[field] !== current[field] ||
                original[field] !== draftSnapshot[field]
            )
            .map((field) => ({
                key: field,
                label: fieldLabels[field],
                original: original[field] || '(пусто)',
                current: current[field] || '(пусто)',
                draft: typeof draft[field] === 'string' && draft[field]
                    ? draft[field]
                    : '(пусто)'
            }));
        const mergeConflictLabels = (mergeConflicts.length
            ? mergeConflicts
            : editableFields.filter((field) =>
                original[field] !== current[field] &&
                draft[field] !== original[field] &&
                draft[field] !== current[field]
            )).map((field) => fieldLabels[field]);

        return res.status(412).render('edit-conflict', {
            title: 'Конфликт изменений — The Attic',
            id,
            fields,
            draft,
            currentSnapshot: current,
            mergeSnapshot: original,
            mergeConflictLabels
        });
    };

    const updateRecord = async (sketch, draft, transaction) => sketch.update({
        ...draft,
        readingTime: calculateReadingTime(draft.content)
    }, { transaction });

    return {
        async editForm(req, res, next) {
            const id = parseId(req.params.id);
            if (id === null) {
                return next();
            }

            try {
                const sketch = await Sketch.findByPk(id);
                if (!sketch) {
                    return next();
                }
                return renderEditForm(res, 200, id, sketch.get({ plain: true }));
            } catch (error) {
                return next(error);
            }
        },

        async updateFromForm(req, res, next) {
            const id = parseId(req.params.id);
            if (id === null) {
                return next();
            }

            const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
                ? req.body
                : {};
            const originalSnapshot = getSnapshotFromBody(body);
            const draft = getDraft(body);

            try {
                const result = await sequelize.transaction(async (transaction) => {
                    const sketch = await Sketch.findByPk(id, {
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    });
                    if (!sketch) {
                        return null;
                    }

                    const existing = sketch.get({ plain: true });
                    const currentSnapshot = getSnapshotFromRecord(existing);
                    const validation = validateSketchInput(draft);
                    if (validation.error) {
                        return {
                            formData: safeFormData(existing, body),
                            validationError: validation.error
                        };
                    }

                    if (!originalSnapshot) {
                        return {
                            formData: safeFormData(existing, body),
                            validationError: 'Не удалось проверить исходную версию. Обновите страницу редактирования и повторите попытку.',
                            originalSnapshot: currentSnapshot
                        };
                    }

                    if (!snapshotsEqual(originalSnapshot, currentSnapshot)) {
                        return { conflict: { originalSnapshot, currentSnapshot, draft: validation.value } };
                    }

                    await updateRecord(sketch, validation.value, transaction);
                    return { updated: true };
                });

                if (result === null) {
                    return next();
                }
                if (result.conflict) {
                    return renderConflict(
                        res,
                        id,
                        result.conflict.originalSnapshot,
                        result.conflict.currentSnapshot,
                        result.conflict.draft,
                        result.conflict.mergeConflicts
                    );
                }
                if (result.validationError) {
                    return renderEditForm(
                        res,
                        400,
                        id,
                        result.formData,
                        result.validationError,
                        result.originalSnapshot || originalSnapshot
                    );
                }
                return res.redirect(`/item/${id}`);
            } catch (error) {
                return next(error);
            }
        },

        async copyConflict(req, res, next) {
            const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
                ? req.body
                : {};
            const id = parseId(req.params.id);
            if (id === null) {
                return next();
            }

            const draft = getDraft(body);
            const validation = validateSketchInput(draft);
            if (validation.error) {
                return res.status(400).send(validation.error);
            }

            try {
                const copy = await Sketch.create({
                    ...validation.value,
                    warmth: 1,
                    readingTime: calculateReadingTime(validation.value.content)
                });
                return res.redirect(`/item/${copy.id}`);
            } catch (error) {
                return next(error);
            }
        },

        async overwriteConflict(req, res, next) {
            const id = parseId(req.params.id);
            if (id === null) {
                return next();
            }

            const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
                ? req.body
                : {};
            const originalSnapshot = getSnapshotFromBody(body);
            const draft = getDraft(body);
            const validation = validateSketchInput(draft);
            if (validation.error) {
                return res.status(400).send(validation.error);
            }
            if (!originalSnapshot) {
                return res.status(400).send('Не удалось проверить версию записи. Откройте редактирование заново.');
            }

            try {
                const result = await sequelize.transaction(async (transaction) => {
                    const sketch = await Sketch.findByPk(id, {
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    });
                    if (!sketch) {
                        return null;
                    }

                    const currentSnapshot = getSnapshotFromRecord(sketch.get({ plain: true }));
                    if (!snapshotsEqual(originalSnapshot, currentSnapshot)) {
                        return { conflict: { originalSnapshot, currentSnapshot, draft: validation.value } };
                    }

                    await updateRecord(sketch, validation.value, transaction);
                    return { updated: true };
                });

                if (result === null) {
                    return next();
                }
                if (result.conflict) {
                    return renderConflict(
                        res,
                        id,
                        result.conflict.originalSnapshot,
                        result.conflict.currentSnapshot,
                        result.conflict.draft,
                        result.conflict.mergeConflicts
                    );
                }
                return res.redirect(`/item/${id}`);
            } catch (error) {
                return next(error);
            }
        },

        async mergeConflict(req, res, next) {
            const id = parseId(req.params.id);
            if (id === null) {
                return next();
            }

            const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
                ? req.body
                : {};
            const originalSnapshot = getSnapshotFromBody(body);
            const draft = getDraft(body);
            const validation = validateSketchInput(draft);
            if (validation.error) {
                return res.status(400).send(validation.error);
            }
            if (!originalSnapshot) {
                return res.status(400).send('Не удалось проверить версию записи. Откройте редактирование заново.');
            }

            try {
                const result = await sequelize.transaction(async (transaction) => {
                    const sketch = await Sketch.findByPk(id, {
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    });
                    if (!sketch) {
                        return null;
                    }

                    const existing = sketch.get({ plain: true });
                    const currentSnapshot = getSnapshotFromRecord(existing);
                    const draftSnapshot = getSnapshotFromRecord(validation.value);
                    const changedFields = editableFields.filter((field) =>
                        draftSnapshot[field] !== originalSnapshot[field]
                    );
                    const mergeConflicts = changedFields.filter((field) =>
                        currentSnapshot[field] !== originalSnapshot[field] &&
                        currentSnapshot[field] !== draftSnapshot[field]
                    );
                    const safeFields = changedFields.filter((field) =>
                        currentSnapshot[field] === originalSnapshot[field]
                    );

                    if (safeFields.length === 0) {
                        return { updated: true, appliedFields: [], skippedFields: mergeConflicts };
                    }

                    const merged = { ...currentSnapshot };
                    for (const field of safeFields) {
                        merged[field] = draftSnapshot[field];
                    }
                    const mergedValidation = validateSketchInput(merged);
                    if (mergedValidation.error) {
                        return { validationError: mergedValidation.error };
                    }

                    await updateRecord(sketch, mergedValidation.value, transaction);
                    return { updated: true, appliedFields: safeFields, skippedFields: mergeConflicts };
                });

                if (result === null) {
                    return next();
                }
                if (result.validationError) {
                    return res.status(400).send(result.validationError);
                }

                const skipped = result.skippedFields.length
                    ? `&skipped=${encodeURIComponent(result.skippedFields.join(','))}`
                    : '';
                return res.redirect(`/item/${id}?merged=1&applied=${result.appliedFields.length}${skipped}`);
            } catch (error) {
                return next(error);
            }
        },

        async deleteFromPage(req, res, next) {
            const id = parseId(req.params.id);
            if (id === null) {
                return next();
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
                    return next();
                }
                return res.redirect('/');
            } catch (error) {
                return next(error);
            }
        }
    };
};

module.exports = createSketchPageController;
