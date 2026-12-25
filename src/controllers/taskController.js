const pool = require('../config/db');
const { cloudinary } = require('../config/cloudinary');

const taskFields = `
  t.id, t.user_id, t.name, t.description, t.scheduled_at, t.status,
  t.created_at, t.updated_at, m.secure_url AS image_url,
  m.public_id AS image_public_id, m.original_filename AS image_filename,
  m.format AS image_format, m.bytes AS image_bytes
`;

const isValidId = (id) => /^[1-9]\d*$/.test(id);

const validTaskDetails = (body) => {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const scheduledAt = typeof body.scheduled_at === 'string' ? body.scheduled_at.trim() : '';

  if (!name) return { error: 'Task name is required.' };
  if (name.length > 150) return { error: 'Task name must be 150 characters or fewer.' };
  if (!description) return { error: 'Description is required.' };
  if (description.length > 5000) return { error: 'Description must be 5000 characters or fewer.' };
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduledAt) ||
    Number.isNaN(Date.parse(scheduledAt))
  ) {
    return { error: 'A valid specific date and time is required.' };
  }

  return { name, description, scheduledAt: new Date(scheduledAt).toISOString() };
};

const uploadImage = (buffer) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream(
    { resource_type: 'image', folder: 'daymark/tasks' },
    (error, result) => (error ? reject(error) : resolve(result)),
  );
  stream.end(buffer);
});

const deleteCloudinaryImage = async (publicId) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  } catch (error) {
    console.error('Cloudinary cleanup failed:', error.message);
  }
};

const fetchTask = async (client, id, userId) => {
  const result = await client.query(
    `SELECT ${taskFields}
     FROM tasks t
     JOIN media_files m ON m.task_id = t.id
     WHERE t.id = $1 AND t.user_id = $2`,
    [id, userId],
  );
  return result.rows[0];
};

const getTasks = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${taskFields}
       FROM tasks t
       JOIN media_files m ON m.task_id = t.id
       WHERE t.user_id = $1
       ORDER BY t.scheduled_at ASC, t.id DESC`,
      [req.user.id],
    );
    return res.json({ tasks: result.rows });
  } catch (error) {
    console.error('Task retrieval failed:', error);
    return res.status(500).json({ message: 'Unable to retrieve tasks.' });
  }
};

const createTask = async (req, res) => {
  const details = validTaskDetails(req.body || {});
  if (details.error) return res.status(400).json({ message: details.error });
  if (!req.file) return res.status(400).json({ message: 'An image is required.' });

  let uploadedImage;
  const client = await pool.connect();
  try {
    uploadedImage = await uploadImage(req.file.buffer);
    await client.query('BEGIN');
    const taskResult = await client.query(
      `INSERT INTO tasks (user_id, name, description, scheduled_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [req.user.id, details.name, details.description, details.scheduledAt],
    );
    const taskId = taskResult.rows[0].id;
    await client.query(
      `INSERT INTO media_files (
         task_id, user_id, original_filename, public_id, secure_url,
         resource_type, format, bytes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [taskId, req.user.id, req.file.originalname, uploadedImage.public_id,
        uploadedImage.secure_url, uploadedImage.resource_type,
        uploadedImage.format, uploadedImage.bytes],
    );
      const task = await fetchTask(client, taskId, req.user.id);
    await client.query('COMMIT');
    return res.status(201).json({ task });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    await deleteCloudinaryImage(uploadedImage?.public_id);
    console.error('Task creation failed:', error);
    return res.status(500).json({ message: 'Unable to create task. Please try again.' });
  } finally {
    client.release();
  }
};

const updateTask = async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid task ID.' });
  const details = validTaskDetails(req.body || {});
  if (details.error) return res.status(400).json({ message: details.error });

  let uploadedImage;
  const client = await pool.connect();
  try {
    const currentTask = await fetchTask(client, req.params.id, req.user.id);
    if (!currentTask) return res.status(404).json({ message: 'Task not found.' });
    if (req.file) uploadedImage = await uploadImage(req.file.buffer);

    await client.query('BEGIN');
    await client.query(
      `UPDATE tasks
       SET name = $1, description = $2, scheduled_at = $3, updated_at = NOW()
       WHERE id = $4 AND user_id = $5`,
      [details.name, details.description, details.scheduledAt, req.params.id, req.user.id],
    );
    if (uploadedImage) {
      await client.query(
        `UPDATE media_files
         SET original_filename = $1, public_id = $2, secure_url = $3,
             resource_type = $4, format = $5, bytes = $6
         WHERE task_id = $7 AND user_id = $8`,
        [req.file.originalname, uploadedImage.public_id, uploadedImage.secure_url,
          uploadedImage.resource_type, uploadedImage.format, uploadedImage.bytes,
          req.params.id, req.user.id],
      );
    }
    const task = await fetchTask(client, req.params.id, req.user.id);
    await client.query('COMMIT');
    if (uploadedImage) await deleteCloudinaryImage(currentTask.image_public_id);
    return res.json({ task });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    await deleteCloudinaryImage(uploadedImage?.public_id);
    console.error('Task update failed:', error);
    return res.status(500).json({ message: 'Unable to update task. Please try again.' });
  } finally {
    client.release();
  }
};

const updateTaskStatus = async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid task ID.' });
  if (!['pending', 'completed'].includes(req.body?.status)) {
    return res.status(400).json({ message: 'Status must be pending or completed.' });
  }

  try {
    const result = await pool.query(
      `UPDATE tasks SET status = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3 RETURNING id`,
      [req.body.status, req.params.id, req.user.id],
    );
    if (!result.rows.length) return res.status(404).json({ message: 'Task not found.' });
    const task = await fetchTask(pool, req.params.id, req.user.id);
    return res.json({ task });
  } catch (error) {
    console.error('Task status update failed:', error);
    return res.status(500).json({ message: 'Unable to update task status.' });
  }
};

const deleteTask = async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid task ID.' });
  try {
    const currentTask = await fetchTask(pool, req.params.id, req.user.id);
    if (!currentTask) return res.status(404).json({ message: 'Task not found.' });
    const result = await pool.query(
      `DELETE FROM tasks
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [req.params.id, req.user.id],
    );
    if (!result.rows.length) return res.status(404).json({ message: 'Task not found.' });
    await deleteCloudinaryImage(currentTask.image_public_id);
    return res.json({ message: 'Task deleted.' });
  } catch (error) {
    console.error('Task deletion failed:', error);
    return res.status(500).json({ message: 'Unable to delete task.' });
  }
};

module.exports = { getTasks, createTask, updateTask, updateTaskStatus, deleteTask };