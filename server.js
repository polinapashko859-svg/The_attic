require('dotenv').config();
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const app = require('./app');
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

const { sequelize } = require('./models');
const registerSketchDiscussion = require('./sockets/sketchDiscussion');

const io = new Server(server, {
    cors: {
        origin: process.env.CLIENT_URL
            ? process.env.CLIENT_URL.split(',').map((origin) => origin.trim()).filter(Boolean)
            : process.env.NODE_ENV === 'production' ? false : '*'
    }
});
registerSketchDiscussion(io);

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

server.listen(PORT, async () => {
    try {
        await sequelize.authenticate();
        console.log(`=========================================`);
        console.log(`База данных PostgreSQL успешно подключена!`);
        console.log(`Сервер "The Attic" запущен: http://localhost:${PORT}`);
        console.log(`=========================================`);
    } catch (error) {
        console.error('Ошибка подключения к базе данных:', error.message);
    }
});
