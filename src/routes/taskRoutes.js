const express = require('express');
const authenticate = require('../middleware/authenticate');
const { upload } = require('../config/cloudinary');
const {
  getTasks,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
} = require('../controllers/taskController');

const router = express.Router();

router.use(authenticate);
router.get('/', getTasks);
router.post('/', upload.single('image'), createTask);
router.put('/:id', upload.single('image'), updateTask);
router.patch('/:id/status', updateTaskStatus);
router.delete('/:id', deleteTask);

module.exports = router;