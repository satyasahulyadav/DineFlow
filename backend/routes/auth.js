// 1. Import Router from Express
import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';

// 2. Import bcrypt for password hashing
import bcrypt from 'bcryptjs';

// 3. Import JWT for token generation
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';

// 4. Import User model
import User from '../modules/User.js';

// 5. Import authentication middleware
import { auth } from '../middleware/auth.js';
import { createEmailTransporter } from '../services/email.js';

// 6. Create Express router
const r = Router();
const passwordRecoveryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many password recovery attempts. Please wait and try again.' }
});
const resetRequestMessage =
    'If an account with that email exists, password reset instructions will be sent.';


// 7. REGISTER API
r.post('/register', async (req, res) => {
    try {

        // 8. Get user details from request body
        const { name, email, password, ownerApplication, restaurantName } = req.body;

        // 9. Validate user details
        if (!name || !email || !password || password.length < 8)
            return res.status(400).json({
                message: 'Name, email and password (8+ chars) required'
            });

        const isOwnerApplication = ownerApplication === true;
        const requestedRestaurantName = typeof restaurantName === 'string'
            ? restaurantName.trim()
            : '';
        if (isOwnerApplication && (!requestedRestaurantName || requestedRestaurantName.length > 120)) {
            return res.status(400).json({
                message: 'Enter a restaurant name of no more than 120 characters.'
            });
        }

        // 11. Hash the password
        const passwordHash = await bcrypt.hash(password, 12);

        // 12. Create new user in MongoDB
        const user = await User.create({
            name,
            email,
            passwordHash,
            role: 'customer',
            accountStatus: isOwnerApplication ? 'pending' : 'active',
            restaurantName: isOwnerApplication ? requestedRestaurantName : undefined
        });

        // 13. Send successful registration response
        return res.status(201).json({
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            accountStatus: user.accountStatus,
            message: isOwnerApplication
                ? 'Your restaurant-owner application was submitted and is waiting for admin approval.'
                : 'Customer account created.'
        });

    } catch (e) {

        // 14. Handle registration errors
        res.status(400).json({
            message: e.code === 11000
                ? 'Email already registered'
                : e.message
        });
    }
});


// 15. LOGIN API
r.post('/login', async (req, res) => {

    // 16. Find user using email
    const user = await User.findOne({
        email: req.body.email
    });

    // 17. Check email and password
    if (!user || !await bcrypt.compare(req.body.password, user.passwordHash))
        return res.status(401).json({
            message: 'Invalid credentials'
        });

    if (!['customer', 'restaurant_owner', 'admin'].includes(user.role)) {
        return res.status(403).json({ message: 'This account role is no longer supported. Contact DineFlow support.' });
    }

    if (user.accountStatus === 'suspended') {
        return res.status(403).json({ message: 'This account has been suspended. Contact DineFlow support.' });
    }
    if (user.accountStatus === 'pending') {
        return res.status(403).json({ message: 'Your restaurant-owner application is awaiting admin approval.' });
    }

    // 18. Generate JWT token
    const token = jwt.sign(
        { id: user._id },
        process.env.JWT_SECRET,
        { expiresIn: '1d' }
    );

    // 19. Send token and user details
    res.json({
        token,
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            accountStatus: user.accountStatus,
            restaurantName: user.restaurantName || '',
            restaurantId: user.restaurantId || '',
            deliveryAddress: user.deliveryAddress || ''
        }
    });
});

// Request a time-limited password reset link.
r.post('/forgot-password', passwordRecoveryLimiter, async (req, res) => {
    const email = typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';

    if (!email) {
        return res.status(400).json({ message: 'A valid email address is required.' });
    }

    let frontendUrl;
    try {
        frontendUrl = new URL(process.env.FRONTEND_URL || 'http://localhost:5173');
    } catch (error) {
        console.error('Invalid FRONTEND_URL for password reset:', error.message);
        return res.status(503).json({ message: 'Password reset email is not configured correctly.' });
    }

    const developmentResetLinkEnabled =
        process.env.NODE_ENV !== 'production' &&
        process.env.DEV_PASSWORD_RESET_LINK === 'true';

    let transporter;
    if (!developmentResetLinkEnabled) {
        try {
            transporter = createEmailTransporter();
            await transporter.verify();
        } catch (error) {
            console.error('Password reset email service unavailable:', error.message);
            return res.status(503).json({
                message: 'Password reset email is unavailable. Configure SMTP settings in backend .env.'
            });
        }
    }

    let user;
    try {
        user = await User.findOne({ email });
    } catch (error) {
        console.error('Password reset account lookup failed:', error.message);
        return res.status(500).json({ message: 'Could not process the password reset request.' });
    }

    if (!user) {
        return res.json({ message: resetRequestMessage });
    }

    const resetToken = randomBytes(32).toString('hex');
    frontendUrl.searchParams.set('resetToken', resetToken);

    user.passwordResetTokenHash = createHash('sha256').update(resetToken).digest('hex');
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);

    if (developmentResetLinkEnabled) {
        try {
            await user.save();
            return res.json({
                message: 'Development reset link generated. It expires in 15 minutes.',
                developmentResetUrl: frontendUrl.href
            });
        } catch (error) {
            console.error('Could not save development password reset token:', error.message);
            return res.status(500).json({ message: 'Could not create a password reset link.' });
        }
    }

    try {
        await user.save();
        await transporter.sendMail({
            from: process.env.MAIL_FROM,
            to: user.email,
            subject: 'Reset your DineFlow password',
            text: `Use this link to reset your DineFlow password. It expires in 15 minutes:\n\n${frontendUrl.href}\n\nIf you did not request this, you can ignore this email.`,
            html: `<p>Use the link below to reset your DineFlow password. It expires in 15 minutes.</p><p><a href="${frontendUrl.href}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`
        });
    } catch (error) {
        user.passwordResetTokenHash = undefined;
        user.passwordResetExpires = undefined;
        try {
            await user.save();
        } catch (cleanupError) {
            console.error('Could not clear failed password reset token:', cleanupError.message);
        }
        console.error('Password reset email delivery failed:', error.message);
        return res.status(503).json({
            message: 'Could not send the reset email. Check SMTP settings and try again.'
        });
    }

    return res.json({ message: resetRequestMessage });
});

// Verify a reset link and update the password.
r.post('/reset-password', passwordRecoveryLimiter, async (req, res) => {
    const { token, password } = req.body || {};

    if (typeof token !== 'string' || !token || typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({
            message: 'A valid reset link and a password of at least 8 characters are required.'
        });
    }

    try {
        const tokenHash = createHash('sha256').update(token).digest('hex');
        const user = await User.findOne({
            passwordResetTokenHash: tokenHash,
            passwordResetExpires: { $gt: new Date() }
        }).select('+passwordResetTokenHash +passwordResetExpires');

        if (!user) {
            return res.status(400).json({ message: 'This password reset link is invalid or expired.' });
        }

        user.passwordHash = await bcrypt.hash(password, 12);
        user.passwordResetTokenHash = undefined;
        user.passwordResetExpires = undefined;
        await user.save();

        return res.json({ message: 'Password updated. You can now sign in.' });
    } catch (error) {
        console.error('Password reset failed:', error.message);
        return res.status(500).json({ message: 'Could not reset the password. Please try again.' });
    }
});


// 20. GET LOGGED-IN USER PROFILE
r.get('/me', auth, (req, res) => {

    // 21. Return logged-in user details
    res.json(req.user);

});

r.patch('/address', auth, async (req, res) => {
    const deliveryAddress = typeof req.body?.deliveryAddress === 'string'
        ? req.body.deliveryAddress.trim()
        : '';

    if (deliveryAddress.length < 5 || deliveryAddress.length > 300) {
        return res.status(400).json({
            message: 'Enter a delivery address between 5 and 300 characters.'
        });
    }

    try {
        req.user.deliveryAddress = deliveryAddress;
        await req.user.save();
        return res.json({ deliveryAddress: req.user.deliveryAddress });
    } catch (error) {
        console.error('Could not save delivery address:', error.message);
        return res.status(400).json({ message: 'Could not save the delivery address.' });
    }
});


// 22. Export router
export default r;