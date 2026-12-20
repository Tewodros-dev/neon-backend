 return res.json({ user, token });
  } catch (error) {
    console.error('Login failed:', error);
    return res.status(500).json({ message: 'Unable to login' });
  }
};

const verifyEmail = async (req, res) => {
  const rawToken = (req.body?.token  req.query?.token  '').trim();

  if (!rawToken) {
    return res.status(400).json({ message: 'Verification token is required' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const tokenHash = hashToken(rawToken);
    const tokenRes = await client.query(
      UPDATE email_verification_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING user_id,
      [tokenHash],
    );

    if (tokenRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Invalid or expired verification token' });
    }

    const userId = tokenRes.rows[0].user_id;
    const userRes = await client.query(
      UPDATE users
       SET email_verified = TRUE, updated_at = NOW()
       WHERE id = $1
       RETURNING id, full_name, email, role, is_active, email_verified, updated_at,
      [userId],
    );

    await client.query('COMMIT');

    return res.json({
      message: 'Email verified successfully',
      user: userRes.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Email verification failed:', error);
    return res.status(500).json({ message: 'Unable to verify email' });
  } finally {
    client.release();
  }
};

const resendVerification = async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'email is required' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const normalizedEmail = email.trim().toLowerCase();
    const userRes = await client.query(
      SELECT id, email_verified, is_active
       FROM users
       WHERE email = $1,
      [normalizedEmail],
    );

    // Avoid leaking whether an email exists
    if (userRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.json({
        message: 'If the account exists and is unverified, a verification token has been issued.',
      });
    }

    const user = userRes.rows[0];

    if (!user.is_active) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Account is inactive' });
    }

    if (user.email_verified) {
      await client.query('ROLLBACK');
      return res.json({ message: 'Email is already verified' });
    }

    const { rawToken, expiresAt } = await createVerificationToken(client, user.id);
    await client.query('COMMIT');

    return res.json({
      message: 'Verification token generated',
      expires_at: expiresAt,
      ...(process.env.NODE_ENV !== 'production' ? { token: rawToken } : {}),
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Resend verification failed:', error);
    return res.status(500).json({ message: 'Unable to resend verification' });
  } finally {
    client.release();
  }
};

module.exports = {
  register,
  login,
  verifyEmail,
  resendVerification,
};