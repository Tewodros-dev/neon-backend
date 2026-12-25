const pool = require('../config/db');
const { cloudinary } = require('../config/cloudinary');

const isValidProductId = (id) => /^[1-9]\d*$/.test(id);

const uploadToCloudinary = (fileBuffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'auto' },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        return resolve(result);
      },
    );

    stream.end(fileBuffer);
  });

const uploadMedia = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'A file is required' });
  }

  const productId = req.body?.product_id || null;

  if (productId !== null && !isValidProductId(productId)) {
    return res.status(400).json({ message: 'Invalid product ID' });
  }

  try {
    if (productId !== null) {
      const productResult = await pool.query(
        'SELECT id FROM products WHERE id = $1 AND user_id = $2',
        [productId, req.user.id],
      );

      if (productResult.rows.length === 0) {
        return res.status(404).json({ message: 'Product not found' });
      }
    }

    const cloudinaryResult = await uploadToCloudinary(req.file.buffer);
    const result = await pool.query(
      `INSERT INTO media_files (
         user_id, product_id, original_filename, public_id, secure_url,
         resource_type, format, bytes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        req.user.id,
        productId,
        req.file.originalname,
        cloudinaryResult.public_id,
        cloudinaryResult.secure_url,
        cloudinaryResult.resource_type,
        cloudinaryResult.format,
        cloudinaryResult.bytes,
      ],
    );

    return res.status(201).json({ media: result.rows[0] });
  } catch (error) {
    console.error('Media upload failed:', error);
    return res.status(500).json({ message: 'Unable to upload media' });
  }
};

module.exports = { uploadMedia };