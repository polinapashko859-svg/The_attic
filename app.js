require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const mongoose = require('mongoose');
const { sequelize } = require('./models');
const sketchRoutes = require('./routes/sketchRoutes');
const authRoutes = require('./routes/auth');
const mongoRoutes = require('./routes/mongoRoutes');
const inspirationRoutes = require('./routes/inspiration');

const app = express();
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
const allowedOrigins = (process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin(origin, callback) {
        if (
            !origin
            || allowedOrigins.includes(origin)
            || (!allowedOrigins.length && process.env.NODE_ENV !== 'production')
        ) {
            return callback(null, true);
        }
        const error = new Error('Источник запроса не разрешён настройками CORS.');
        error.status = 403;
        return callback(error);
    }
}));
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Слишком много попыток входа. Повторите позже.' }
});
app.use('/auth/login', authLimiter);
app.use('/auth/register', authLimiter);

const inspirationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Слишком много поисковых запросов. Повторите позже.' }
});
app.use('/inspiration/books', inspirationLimiter);

app.get('/health', async (req, res) => {
    try {
        await sequelize.authenticate();
        if (mongoose.connection.readyState !== 1) {
            throw new Error('MongoDB is not connected');
        }
        res.status(200).json({ status: 'ok' });
    } catch (error) {
        console.error('Health check failed:', error.message);
        res.status(503).json({ status: 'unhealthy' });
    }
});

app.use('/auth', authRoutes);
app.use('/sketches', sketchRoutes);
app.use('/api/mongo/sketches', mongoRoutes);
app.use('/inspiration', inspirationRoutes);

app.use((req, res) => {
    res.status(404).json({ error: 'Маршрут не найден.' });
});

app.use((error, req, res, next) => {
    const status = error.statusCode
        || error.status
        || (error.name === 'SequelizeValidationError' || error.name === 'SequelizeUniqueConstraintError' ? 400 : 500);
    if (status >= 500) console.error(error.stack || error.message);
    res.status(status).json({
        error: status >= 500 ? 'Внутренняя ошибка сервера.' : error.message
    });
});

module.exports = app;
