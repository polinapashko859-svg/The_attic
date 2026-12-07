const express = require('express');
const inspirationController = require('../controllers/inspirationController');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/books', authMiddleware, inspirationController.searchBooks);

module.exports = router;
