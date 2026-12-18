import jwt from 'jsonwebtoken';
import User from '../modules/User.js';
import Restaurant from '../modules/Restaurant.js';

// Authentication middleware
export async function auth(req, res, next) {
    try {
        // Get token from request header
        const token = (req.headers.authorization || '').replace(/^Bearer /, '');

        // Check whether token exists
        if (!token)
            return res.status(401).json({ message: 'Authentication required' });

        // Verify JWT token using secret key
        const payload = jwt.verify(token, process.env.JWT_SECRET);

        // Find user in database using ID
        req.user = await User.findById(payload.id).select('-passwordHash');

        // Check whether user exists
        if (!req.user)
            return res.status(401).json({ message: 'Invalid user' });

        if (!['customer', 'restaurant_owner', 'admin'].includes(req.user.role)) {
            return res.status(401).json({ message: 'This account role is no longer supported. Contact DineFlow support.' });
        }

        if (req.user.accountStatus === 'suspended') {
            return res.status(401).json({ message: 'This account has been suspended. Sign in after contacting DineFlow support.' });
        }
        if (req.user.accountStatus === 'pending') {
            return res.status(401).json({ message: 'This account is awaiting platform admin approval.' });
        }

        // Move to next middleware or route
        next();

    } catch {
        // Handle invalid or expired token
        return res.status(401).json({ message: 'Invalid or expired token' });
    }
}

// Authorization middleware
export const allow = (...roles) =>
    (req, res, next) =>
        roles.includes(req.user?.role)
            ? next()
            : res.status(403).json({ message: 'Forbidden for this role' });

export async function ownerRestaurant(req, res, next) {
    if (req.user?.role !== 'restaurant_owner' || !req.user.restaurantId) {
        return res.status(403).json({ message: 'This owner account has no restaurant assigned.' });
    }

    try {
        const restaurant = await Restaurant.findOne({
            _id: req.user.restaurantId,
            owner: req.user._id,
            status: 'active'
        });
        if (!restaurant) {
            return res.status(403).json({ message: 'This restaurant is unavailable or not assigned to your account.' });
        }
        req.restaurant = restaurant;
        return next();
    } catch (error) {
        console.error('Could not verify restaurant ownership:', error.message);
        return res.status(500).json({ message: 'Could not verify restaurant access.' });
    }
}