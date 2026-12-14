const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const BCRYPT_COST = 12;

const normalizeEmail = (value) =>
    typeof value === 'string' ? value.trim().toLowerCase() : '';

const createCredentialMaterial = (email, password) =>
    crypto.createHash('sha256')
        .update(JSON.stringify([email, password]), 'utf8')
        .digest('hex');

const validateCredentials = (email, password) => {
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return 'Введите корректный email (не более 254 символов).';
    }
    if (typeof password !== 'string' ||
        Array.from(password).length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72) {
        return 'Пароль должен содержать не менее 8 символов и не более 72 байт в UTF-8.';
    }
    return null;
};

const createAuthController = ({
    User: userModel,
    bcrypt: bcryptLibrary,
    jwt: jwtLibrary,
    getJwtSecret
}) => ({
    async register(req, res, next) {
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? req.body
            : {};
        const email = normalizeEmail(body.email);
        const password = body.password;
        const validationError = validateCredentials(email, password);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        try {
            const existingUser = await userModel.findOne({ where: { email } });
            if (existingUser) {
                return res.status(409).json({
                    error: 'Пользователь с таким email уже зарегистрирован.'
                });
            }

            const passwordHash = await bcryptLibrary.hash(
                createCredentialMaterial(email, password),
                BCRYPT_COST
            );
            const newUser = await userModel.create({
                email,
                passwordHash,
                role: 'user'
            });

            return res.status(201).json({
                message: 'Пользователь успешно зарегистрирован.',
                user: {
                    id: newUser.id,
                    email: newUser.email,
                    role: newUser.role,
                    createdAt: newUser.createdAt
                }
            });
        } catch (error) {
            if (error.name === 'SequelizeUniqueConstraintError') {
                return res.status(409).json({
                    error: 'Пользователь с таким email уже зарегистрирован.'
                });
            }
            return next(error);
        }
    },

    async login(req, res, next) {
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? req.body
            : {};
        const email = normalizeEmail(body.email);
        const password = body.password;

        if (!email || typeof password !== 'string' || password.length === 0) {
            return res.status(400).json({ error: 'Укажите email и пароль для входа.' });
        }
        if (Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(400).json({
                error: 'Пароль не должен превышать 72 байта в UTF-8.'
            });
        }

        try {
            const user = await userModel.findOne({ where: { email } });
            if (!user) {
                return res.status(401).json({ error: 'Неверный email или пароль.' });
            }

            const credentialMaterial = createCredentialMaterial(email, password);
            const isCredentialValid = await bcryptLibrary.compare(
                credentialMaterial,
                user.passwordHash
            );
            if (!isCredentialValid) {
                const isLegacyPasswordValid = await bcryptLibrary.compare(
                    password,
                    user.passwordHash
                );
                if (!isLegacyPasswordValid) {
                    return res.status(401).json({ error: 'Неверный email или пароль.' });
                }

                user.passwordHash = await bcryptLibrary.hash(credentialMaterial, BCRYPT_COST);
                await user.save();
            }

            const token = jwtLibrary.sign(
                { id: user.id, email: user.email, role: user.role },
                getJwtSecret(),
                { expiresIn: '1h' }
            );

            return res.json({
                message: 'Вход выполнен успешно.',
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    role: user.role
                }
            });
        } catch (error) {
            return next(error);
        }
    },

    async getProfile(req, res, next) {
        try {
            const user = await userModel.findByPk(req.user.id, {
                attributes: { exclude: ['passwordHash'] }
            });

            if (!user) {
                return res.status(404).json({ error: 'Пользователь не найден.' });
            }

            return res.json(user);
        } catch (error) {
            return next(error);
        }
    },

    async deleteUser(req, res, next) {
        try {
            const user = await userModel.findByPk(req.params.id);
            if (!user) {
                return res.status(404).json({ error: 'Пользователь не найден.' });
            }

            await user.destroy();
            return res.json({ message: `Пользователь с ID ${req.params.id} успешно удален.` });
        } catch (error) {
            return next(error);
        }
    },

    async getAllUsers(req, res, next) {
        try {
            const users = await userModel.findAll({
                attributes: { exclude: ['passwordHash'] },
                order: [['id', 'ASC']]
            });
            return res.json(users);
        } catch (error) {
            return next(error);
        }
    }
});

module.exports = createAuthController({
    User,
    bcrypt,
    jwt,
    getJwtSecret: () => process.env.JWT_SECRET
});
module.exports.createAuthController = createAuthController;
module.exports.createCredentialMaterial = createCredentialMaterial;
