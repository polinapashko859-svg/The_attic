const express = require('express');
const router = express.Router();
const sketchController = require('../controllers/sketchController');
const { authMiddleware, optionalAuthMiddleware } = require('../middleware/auth');

router.get('/', optionalAuthMiddleware, sketchController.getAllSketches);
router.get('/:id', optionalAuthMiddleware, sketchController.getSketchById);

router.post('/', authMiddleware, sketchController.createSketch);
router.put('/:id/like', authMiddleware, sketchController.likeSketch);
router.delete('/:id/like', authMiddleware, sketchController.unlikeSketch);
router.put('/:id', authMiddleware, sketchController.updateSketch);
router.delete('/:id', authMiddleware, sketchController.deleteSketch);


module.exports = router;