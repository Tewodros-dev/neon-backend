const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const authenticate = async (req, res, next) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authorization token is required' });
  }

  const token = authorization.slice('Bearer '.length);
  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  if (!decoded || typeof decoded !== 'object' || !decoded.id) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  try {
    const result = await pool.query(
      'SELECT id, is_active FROM users WHERE id = $1',
      [decoded.id],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }

    if (!result.rows[0].is_active) {
      return res.status(403).json({ message: 'Account is inactive' });
    }

    req.user = { ...decoded, id: result.rows[0].id };
    return next();
  } catch (error) {
    console.error('Authentication failed:', error);
    return res.status(500).json({ message: 'Unable to authenticate user' });
  }
};

module.exports = authenticate;
