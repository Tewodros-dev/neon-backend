const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const sendEmail = require('../utils/sendEmail');

const register = async (req, res) => {
  const { full_name, email, password } = req.body || {};

  if (!full_name?.trim() || !email?.trim() || !password?.trim()) {
    return res.status(400).json({ message: 'full_name, email, and password are required' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existing = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userRes = await pool.query(
       `INSERT INTO users (full_name, email, password_hash, is_verified)
        VALUES ($1, $2, $3, FALSE)
        RETURNING id, full_name, email, is_verified, created_at`,
       [full_name.trim(), normalizedEmail, passwordHash]
    );

    const user = userRes.rows[0];
    const otp = crypto.randomInt(100000, 999999).toString();
    const otpHash = await bcrypt.hash(otp, 10);

    await pool.query(
       `INSERT INTO email_verifications (user_id, otp_hash, expires_at)
        VALUES ($1, $2, NOW() + INTERVAL '10 minutes')`,
       [user.id, otpHash]
     );

    await sendEmail(
       normalizedEmail,
       'Daymark verification code',
       `<p>Your Daymark verification code is <strong>${otp}</strong>.</p><p>This code expires in 10 minutes.</p>`
     );

    return res.status(201).json({
       message: 'Registration successful. Check your email for the verification code.',
      user,
    });
  } catch (error) {
    console.error('Registration failed:', error);
    return res.status(500).json({ message: 'Unable to register user' });
  }
};

const verifyEmail = async (req, res) => {
  const { email, otp } = req.body || {};

  if (!email?.trim() || !String(otp ?? '').trim()) {
     return res.status(400).json({ message: 'email and otp are required' });
   }

   const normalizedEmail = email.trim().toLowerCase();
   const otpValue = String(otp).trim();

   try {
     const userRes = await pool.query(
       'SELECT id, is_verified FROM users WHERE email = $1',
       [normalizedEmail]
     );

     if (userRes.rows.length === 0) {
       return res.status(404).json({ message: 'User not found' });
     }

     const user = userRes.rows[0];
     if (user.is_verified) {
       return res.status(400).json({ message: 'Email is already verified' });
     }

     const verificationRes = await pool.query(
       `SELECT otp_hash, expires_at
        FROM email_verifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
       [user.id]
     );

     if (verificationRes.rows.length === 0) {
       return res.status(400).json({ message: 'Invalid or expired verification code' });
     }

     const record = verificationRes.rows[0];
     if (new Date(record.expires_at).getTime() <= Date.now()) {
       return res.status(400).json({ message: 'Invalid or expired verification code' });
     }

     const matches = await bcrypt.compare(otpValue, record.otp_hash);
     if (!matches) {
       return res.status(400).json({ message: 'Invalid verification code' });
     }

     await pool.query(
       'UPDATE users SET is_verified = TRUE, updated_at = NOW() WHERE id = $1',
       [user.id]
     );
     await pool.query('DELETE FROM email_verifications WHERE user_id = $1', [user.id]);

     return res.status(200).json({ message: 'Email verified successfully' });
   } catch (error) {
     console.error('Email verification failed:', error);
     return res.status(500).json({ message: 'Unable to verify email' });
   }
};

const forgotPassword = async (req, res) => {
  const { email } = req.body || {};

  if (!email?.trim()) {
     return res.status(400).json({ message: 'email is required' });
   }

   const normalizedEmail = email.trim().toLowerCase();

   try {
     const userRes = await pool.query(
       'SELECT id FROM users WHERE email = $1',
       [normalizedEmail]
     );

     if (userRes.rows.length === 0) {
       return res.status(404).json({ message: 'User not found' });
     }

     const user = userRes.rows[0];
     await pool.query('DELETE FROM password_resets WHERE user_id = $1', [user.id]);

     const otp = crypto.randomInt(100000, 999999).toString();
     const otpHash = await bcrypt.hash(otp, 10);

     await pool.query(
       `INSERT INTO password_resets (user_id, reset_otp_hash, expires_at)
        VALUES ($1, $2, NOW() + INTERVAL '10 minutes')`,
       [user.id, otpHash]
     );

     await sendEmail(
       normalizedEmail,
       'Daymark password reset code',
       `<p>Your Daymark password reset code is <strong>${otp}</strong>.</p><p>This code expires in 10 minutes.</p>`
     );

     return res.status(200).json({ message: 'Password reset code sent successfully' });
   } catch (error) {
     console.error('Forgot password failed:', error);
     return res.status(500).json({ message: 'Unable to send password reset code' });
   }
};

const resetPassword = async (req, res) => {
  const { email, otp, newPassword } = req.body || {};

  if (!email?.trim() || !String(otp ?? '').trim() || !newPassword?.trim()) {
     return res.status(400).json({ message: 'email, otp, and newPassword are required' });
   }

   const normalizedEmail = email.trim().toLowerCase();
   const otpValue = String(otp).trim();

   try {
     const userRes = await pool.query(
       'SELECT id FROM users WHERE email = $1',
       [normalizedEmail]
     );

     if (userRes.rows.length === 0) {
       return res.status(404).json({ message: 'User not found' });
     }

     const user = userRes.rows[0];
     const resetRes = await pool.query(
       `SELECT reset_otp_hash, expires_at
        FROM password_resets
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
       [user.id]
     );

     if (resetRes.rows.length === 0) {
       return res.status(400).json({ message: 'Invalid or expired reset code' });
     }

     const record = resetRes.rows[0];
     if (new Date(record.expires_at).getTime() <= Date.now()) {
       return res.status(400).json({ message: 'Invalid or expired reset code' });
     }

     const matches = await bcrypt.compare(otpValue, record.reset_otp_hash);
     if (!matches) {
       return res.status(400).json({ message: 'Invalid reset code' });
     }

     const passwordHash = await bcrypt.hash(newPassword, 12);
     await pool.query(
       'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
       [passwordHash, user.id]
     );
     await pool.query('DELETE FROM password_resets WHERE user_id = $1', [user.id]);

     return res.status(200).json({ message: 'Password reset successfully' });
   } catch (error) {
     console.error('Password reset failed:', error);
     return res.status(500).json({ message: 'Unable to reset password' });
   }
};

const login = async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ message: 'email and password are required' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const userRes = await pool.query(
      `SELECT id, full_name, email, password_hash, role, is_active
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const user = userRes.rows[0];

    if (!user.is_active) {
      return res.status(403).json({ message: 'Account is inactive' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role },
      process.env.JWT_SECRET || 'dev_secret',
      { expiresIn: '7d' }
    );

    delete user.password_hash;

    return res.json({
      message: 'Login successful',
      token,
      user,
    });
  } catch (error) {
    console.error('Login failed:', error);
    return res.status(500).json({ message: 'Unable to login' });
  }
};

module.exports = {
  register,
  verifyEmail,
  forgotPassword,
  resetPassword,
  login,
};