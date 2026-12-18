// 1. Import Router from Express to create order routes
import { Router } from 'express';
import mongoose from 'mongoose';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

// 2. Import the Order model to work with orders in MongoDB
import Order from '../modules/Order.js';
import PaymentAttempt from '../modules/PaymentAttempt.js';
import Restaurant from '../modules/Restaurant.js';

// 3. Import the MenuItem model to get food details
import MenuItem from '../modules/Menultem.js';

// 4. Import authentication and role-based authorization middleware
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';
import { createRazorpayClient } from '../services/razorpay.js';

// 5. Create a new Express router
const r = Router();
const paymentWindowMs = 30 * 60 * 1000;

async function prepareOrderItems(requestItems, restaurantId) {
    if (!Array.isArray(requestItems) || !requestItems.length) {
        throw new Error('Order items required');
    }

    if (requestItems.some(item =>
        !Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > 5
    )) {
        throw new Error('Each item quantity must be between 1 and 5.');
    }

    const menuIds = requestItems.map(item => item?.menuItem);
    const menu = await MenuItem.find({
        _id: { $in: menuIds },
        restaurant: restaurantId,
        available: true
    });
    const menuById = new Map(menu.map(item => [String(item._id), item]));

    const items = requestItems.map(item => {
        const menuItem = menuById.get(String(item?.menuItem));

        if (!menuItem) {
            throw new Error('Invalid menu item');
        }

        return {
            menuItem: menuItem._id,
            name: menuItem.name,
            quantity: item.quantity,
            unitPrice: menuItem.price
        };
    });

    const total = Number(items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
    ).toFixed(2));

    return { items, total };
}

function getDeliveryAddress(value, savedAddress) {
    if (typeof value !== 'string' || typeof savedAddress !== 'string') return '';
    const address = value.trim();
    const saved = savedAddress.trim();
    return address.length >= 5 &&
        address.length <= 300 &&
        address === saved
        ? address
        : '';
}

// 6. Apply authentication to every route in this file
// Only logged-in users can access these routes
r.use(auth);

r.post('/upi/create-order', allow('customer'), async (q, s) => {
    const restaurantId = q.body?.restaurantId;
    if (!mongoose.isValidObjectId(restaurantId)) {
        return s.status(400).json({ message: 'Choose an active restaurant before checking out.' });
    }

    const deliveryAddress = getDeliveryAddress(q.body?.deliveryAddress, q.user.deliveryAddress);
    if (!deliveryAddress) {
        return s.status(400).json({ message: 'Save your delivery address before placing an order.' });
    }

    let orderItems;
    try {
        if (!await Restaurant.exists({ _id: restaurantId, status: 'active' })) {
            return s.status(400).json({ message: 'Choose an active restaurant before checking out.' });
        }
        orderItems = await prepareOrderItems(q.body?.items, restaurantId);
    } catch (error) {
        return s.status(400).json({ message: error.message });
    }

    const amount = Math.round(orderItems.total * 100);
    if (!Number.isSafeInteger(amount) || amount < 100) {
        return s.status(400).json({ message: 'UPI payments must be at least ₹1.' });
    }

    try {
        const razorpay = createRazorpayClient();
        const currency = 'INR';
        const razorpayOrder = await razorpay.orders.create({
            amount,
            currency,
            receipt: `dineflow-${randomUUID().replace(/-/g, '')}`
        });

        await PaymentAttempt.create({
            restaurant: restaurantId,
            customer: q.user._id,
            items: orderItems.items,
            total: orderItems.total,
            deliveryAddress,
            currency,
            razorpayOrderId: razorpayOrder.id,
            expiresAt: new Date(Date.now() + paymentWindowMs)
        });

        return s.status(201).json({
            keyId: process.env.RAZORPAY_KEY_ID,
            razorpayOrderId: razorpayOrder.id,
            amount,
            currency
        });
    } catch (error) {
        console.error('Could not create Razorpay order:', error.message);
        return s.status(503).json({
            message: 'Could not start UPI checkout. Check Razorpay configuration and try again.'
        });
    }
});

r.post('/upi/verify', allow('customer'), async (q, s) => {
    const body = q.body || {};
    const razorpayOrderId = body.razorpay_order_id;
    const razorpayPaymentId = body.razorpay_payment_id;
    const razorpaySignature = body.razorpay_signature;

    if (![razorpayOrderId, razorpayPaymentId, razorpaySignature].every(value =>
        typeof value === 'string' && value.length > 0
    )) {
        return s.status(400).json({ message: 'Razorpay payment details are incomplete.' });
    }

    try {
        const attempt = await PaymentAttempt.findOne({
            razorpayOrderId,
            customer: q.user._id
        });
        if (!attempt) {
            return s.status(404).json({ message: 'Payment attempt not found.' });
        }
        if (!await Restaurant.exists({ _id: attempt.restaurant, status: 'active' })) {
            return s.status(409).json({ message: 'This restaurant is unavailable. Contact the restaurant before retrying payment.' });
        }

        if (attempt.status === 'paid' && attempt.resultingOrder) {
            const existingOrder = await Order.findById(attempt.resultingOrder);
            if (existingOrder) return s.json({ order: existingOrder });
        }

        if (attempt.expiresAt <= new Date()) {
            return s.status(410).json({ message: 'This checkout session expired. Please start checkout again.' });
        }

        const razorpay = createRazorpayClient();
        const expectedSignature = createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpayOrderId}|${razorpayPaymentId}`)
            .digest();
        const receivedSignature = Buffer.from(razorpaySignature, 'hex');

        if (
            expectedSignature.length !== receivedSignature.length ||
            !timingSafeEqual(expectedSignature, receivedSignature)
        ) {
            return s.status(400).json({ message: 'Razorpay payment signature is invalid.' });
        }

        let payment = await razorpay.payments.fetch(razorpayPaymentId);
        const expectedAmount = Math.round(attempt.total * 100);
        if (
            payment.order_id !== attempt.razorpayOrderId ||
            payment.amount !== expectedAmount ||
            payment.currency !== attempt.currency
        ) {
            return s.status(400).json({ message: 'Payment details do not match this order.' });
        }

        if (payment.status === 'authorized') {
            payment = await razorpay.payments.capture(
                razorpayPaymentId,
                expectedAmount,
                attempt.currency
            );
        }

        if (payment.status !== 'captured') {
            return s.status(409).json({ message: 'The UPI payment has not been captured.' });
        }

        const existingOrder = await Order.findOne({ razorpayPaymentId });
        if (existingOrder) {
            await PaymentAttempt.updateOne(
                { _id: attempt._id },
                { $set: { status: 'paid', razorpayPaymentId, resultingOrder: existingOrder._id } }
            );
            return s.json({ order: existingOrder });
        }

        if (attempt.status !== 'created') {
            return s.status(409).json({ message: 'This payment is already being processed.' });
        }

        const claimedAttempt = await PaymentAttempt.findOneAndUpdate(
            {
                _id: attempt._id,
                status: 'created',
                expiresAt: { $gt: new Date() }
            },
            { $set: { status: 'processing', razorpayPaymentId } },
            { new: true }
        );
        if (!claimedAttempt) {
            return s.status(409).json({ message: 'This payment is already being processed.' });
        }

        let order;
        try {
            order = await Order.create({
                restaurant: attempt.restaurant,
                customer: attempt.customer,
                items: attempt.items,
                total: attempt.total,
                deliveryAddress: attempt.deliveryAddress,
                paymentMethod: 'upi',
                paymentStatus: 'paid',
                status: q.user.role === 'customer' ? 'pending_confirmation' : 'placed',
                razorpayPaymentId
            });
        } catch (error) {
            await PaymentAttempt.updateOne(
                { _id: attempt._id, status: 'processing' },
                { $set: { status: 'created' }, $unset: { razorpayPaymentId: 1 } }
            );
            throw error;
        }

        await PaymentAttempt.updateOne(
            { _id: attempt._id, status: 'processing' },
            { $set: { status: 'paid', resultingOrder: order._id } }
        );
        return s.json({ order });
    } catch (error) {
        console.error('Could not verify Razorpay payment:', error.message);
        return s.status(503).json({ message: 'Could not verify the UPI payment. Please contact the restaurant.' });
    }
});


// 7. GET route: Retrieve orders
r.get('/today-summary', allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfNextDay = new Date(startOfDay);
    startOfNextDay.setDate(startOfNextDay.getDate() + 1);
    const startOfThirtyDays = new Date(startOfDay);
    startOfThirtyDays.setDate(startOfThirtyDays.getDate() - 29);

    try {
        const [summary = {}, monthlySummary = {}] = await Promise.all([
            Order.aggregate([
                {
                    $match: {
                        restaurant: q.restaurant._id,
                        createdAt: { $gte: startOfDay, $lt: startOfNextDay }
                    }
                },
                {
                    $facet: {
                        orders: [
                            { $match: { status: { $ne: 'cancelled' } } },
                            { $count: 'count' }
                        ],
                        collections: [
                            { $match: { paymentStatus: 'paid' } },
                            { $group: { _id: null, total: { $sum: '$total' } } }
                        ]
                    }
                }
            ]),
            Order.aggregate([
            {
                $match: {
                    restaurant: q.restaurant._id,
                    createdAt: { $gte: startOfThirtyDays, $lt: startOfNextDay }
                }
            },
            {
                $facet: {
                    orders: [
                        { $match: { status: { $ne: 'cancelled' } } },
                        { $count: 'count' }
                    ],
                    collections: [
                        { $match: { paymentStatus: 'paid' } },
                        { $group: { _id: null, total: { $sum: '$total' } } }
                    ]
                }
            }
            ])
        ]);

        return s.json({
            date: startOfDay.toISOString().slice(0, 10),
            orderCount: summary.orders?.[0]?.count || 0,
            amountCollected: summary.collections?.[0]?.total || 0,
            ordersLast30Days: monthlySummary.orders?.[0]?.count || 0,
            amountCollectedLast30Days: monthlySummary.collections?.[0]?.total || 0
        });
    } catch (error) {
        console.error('Could not load today’s order summary:', error.message);
        return s.status(500).json({ message: 'Could not load today’s order summary.' });
    }
});

r.get('/', allow('restaurant_owner', 'customer'), async (q, s, next) => {
    if (q.user.role === 'restaurant_owner') {
        return ownerRestaurant(q, s, next);
    }
    return next();
}, async (q, s) => {

    // Restaurant owners manage the restaurant queue; customers see only their orders.
    const orders = await Order.find(
        q.user.role === 'restaurant_owner'
            ? { restaurant: q.restaurant._id }
            : { customer: q.user._id }
    )

    // 9. Get customer name instead of only customer ID
    .populate('customer', 'name')

    // 10. Display the newest orders first
    .sort('-createdAt');

    // 11. Send the orders as JSON response
    s.json(orders);
});


// 12. POST route: Create a new order
// Only customers can place food orders.
r.post('/', allow('customer'), async (q, s) => {

    try {
        const body = q.body || {};
        if (!mongoose.isValidObjectId(body.restaurantId) ||
            !await Restaurant.exists({ _id: body.restaurantId, status: 'active' })) {
            return s.status(400).json({ message: 'Choose an active restaurant before placing your order.' });
        }
        const deliveryAddress = getDeliveryAddress(body.deliveryAddress, q.user.deliveryAddress);
        if (!deliveryAddress) {
            return s.status(400).json({ message: 'Save your delivery address before placing an order.' });
        }
        if (body.paymentMethod && body.paymentMethod !== 'cash') {
            return s.status(400).json({ message: 'Use UPI checkout to pay online.' });
        }
        const { items, total } = await prepareOrderItems(body.items, body.restaurantId);

        // 22. Save the new order in MongoDB
        const order = await Order.create({
            restaurant: body.restaurantId,
            customer: q.user._id,
            items,
            total,
            deliveryAddress,
            paymentMethod: 'cash',
            status: q.user.role === 'customer' ? 'pending_confirmation' : 'placed'
        });

        // 23. Send the created order with HTTP status 201
        s.status(201).json(order);

    } catch (e) {

        // 24. Send an error response if order creation fails
        s.status(400).json({
            message: e.message
        });
    }
});


// 25. PATCH route: Update order status
// Only restaurant owners can update restaurant order status.
r.patch('/:id/status',
    allow('restaurant_owner'),
    ownerRestaurant,
    async (q, s) => {

        try {
            const { status } = q.body || {};
            const validStatuses = [
                'placed',
                'accepted',
                'preparing',
                'ready',
                'served',
                'delivered',
                'cancelled'
            ];
            if (!validStatuses.includes(status)) {
                return s.status(400).json({ message: 'Invalid order status.' });
            }

            const order = await Order.findOne({
                _id: q.params.id,
                restaurant: q.restaurant._id
            });
            if (!order) {
                return s.status(404).json({ message: 'Order not found.' });
            }

            if (order.status === 'pending_confirmation') {
                if (status !== 'placed') {
                    return s.status(400).json({ message: 'Confirm the order before changing its status.' });
                }
            }

            order.status = status;
            await order.save();
            s.json(order);

        } catch (e) {

            // 28. Return an error if updating fails
            s.status(400).json({
                message: e.message
            });
        }
    }
);


// 29. PATCH route: Update payment status
// Restaurant owners can reconcile cash payments for their orders.
r.patch('/:id/payment',
    allow('restaurant_owner'),
    ownerRestaurant,
    async (q, s) => {

        try {

            const paymentStatus = q.body?.paymentStatus;
            if (!['paid', 'unpaid'].includes(paymentStatus)) {
                return s.status(400).json({ message: 'Payment status must be paid or unpaid.' });
            }
            const order = await Order.findOne({
                _id: q.params.id,
                restaurant: q.restaurant._id
            });
            if (!order) return s.status(404).json({ message: 'Order not found in your restaurant.' });
            if (order.paymentMethod === 'upi' && paymentStatus !== 'paid') {
                return s.status(409).json({ message: 'Online payment status is controlled by payment verification.' });
            }
            order.paymentStatus = paymentStatus;
            await order.save();

            // 31. Return the updated order
            s.json(order);

        } catch (e) {

            // 32. Return an error if updating fails
            s.status(400).json({
                message: e.message
            });
        }
    }
);


// 33. Export the router so it can be used in server.js
export default r;
