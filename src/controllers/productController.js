const pool = require('../config/db');

const isValidProductId = (id) => /^[1-9]\d*$/.test(id);
const productFields = 'id, user_id, title, description, price, created_at';
const maxPrice = 9999999999.99;

const getProducts = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${productFields}
       FROM products
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id],
    );

    return res.json({ products: result.rows });
  } catch (error) {
    console.error('Product retrieval failed:', error);
    return res.status(500).json({ message: 'Unable to retrieve products' });
  }
};

const getProduct = async (req, res) => {
  if (!isValidProductId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid product ID' });
  }

  try {
    const result = await pool.query(
      `SELECT ${productFields}
       FROM products
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({ product: result.rows[0] });
  } catch (error) {
    console.error('Product retrieval failed:', error);
    return res.status(500).json({ message: 'Unable to retrieve product' });
  }
};

const createProduct = async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { title, description, price } = body;

  if (
    typeof title !== 'string' ||
    title.trim().length === 0 ||
    Array.from(title.trim()).length > 150
  ) {
    return res.status(400).json({
      message: 'title is required and must be 150 characters or fewer',
    });
  }

  if (
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > maxPrice
  ) {
    return res.status(400).json({
      message: 'price must be a valid number between 0 and 9999999999.99',
    });
  }

  if (
    description !== undefined &&
    description !== null &&
    typeof description !== 'string'
  ) {
    return res.status(400).json({
      message: 'description must be a string or null',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO products (user_id, title, description, price)
       VALUES ($1, $2, $3, $4)
       RETURNING ${productFields}`,
      [req.user.id, title.trim(), description ?? null, price],
    );

    return res.status(201).json({ product: result.rows[0] });
  } catch (error) {
    console.error('Product creation failed:', error);
    return res.status(500).json({ message: 'Unable to create product' });
  }
};

const updateProduct = async (req, res) => {
  if (!isValidProductId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid product ID' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { title, description, price } = body;

  if (
    typeof title !== 'string' ||
    title.trim().length === 0 ||
    Array.from(title.trim()).length > 150
  ) {
    return res.status(400).json({
      message: 'title is required and must be 150 characters or fewer',
    });
  }

  if (
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > maxPrice
  ) {
    return res.status(400).json({
      message: 'price must be a valid number between 0 and 9999999999.99',
    });
  }

  if (
    description !== undefined &&
    description !== null &&
    typeof description !== 'string'
  ) {
    return res.status(400).json({
      message: 'description must be a string or null',
    });
  }

  try {
    const result = await pool.query(
      `UPDATE products
       SET title = $1, description = $2, price = $3
       WHERE id = $4 AND user_id = $5
       RETURNING ${productFields}`,
      [
        title.trim(),
        description ?? null,
        price,
        req.params.id,
        req.user.id,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({ product: result.rows[0] });
  } catch (error) {
    console.error('Product update failed:', error);
    return res.status(500).json({ message: 'Unable to update product' });
  }
};

const deleteProduct = async (req, res) => {
  if (!isValidProductId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid product ID' });
  }

  try {
    const result = await pool.query(
      'DELETE FROM products WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({ message: 'Product deleted' });
  } catch (error) {
    console.error('Product deletion failed:', error);
    return res.status(500).json({ message: 'Unable to delete product' });
  }
};

module.exports = {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};
