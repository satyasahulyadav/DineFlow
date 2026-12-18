import { Router } from 'express';
import mongoose from 'mongoose';
import Reservation from '../modules/Reservation.js';
import Table from '../modules/Table.js';
import Restaurant from '../modules/Restaurant.js';
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

const r = Router();
const hourInMs = 60 * 60 * 1000;
const maxDurationHours = 12;

const isValidDuration = durationHours =>
    Number.isFinite(durationHours) &&
    durationHours >= 0.5 &&
    durationHours <= maxDurationHours &&
    Number.isInteger(durationHours * 2);

async function findAvailableTables(start, durationHours, partySize, restaurantId, excludeReservationId) {
    const end = new Date(start.getTime() + durationHours * hourInMs);
    const tables = await Table.find({
        restaurant: restaurantId,
        status: 'available',
        seats: { $gte: partySize }
    }).sort('number');

    if (!tables.length) return [];

    const reservationQuery = {
        table: { $in: tables.map(table => table._id) },
        status: 'confirmed',
        date: {
            $gte: new Date(start.getTime() - maxDurationHours * hourInMs),
            $lt: end
        }
    };

    if (excludeReservationId) {
        reservationQuery._id = { $ne: excludeReservationId };
    }

    const confirmedReservations = await Reservation.find(reservationQuery)
        .select('table date durationHours endsAt');
    const reservedTableIds = new Set(
        confirmedReservations
            .filter(reservation => {
                const reservationStart = new Date(reservation.date).getTime();
                const reservationEnd = reservation.endsAt
                    ? new Date(reservation.endsAt).getTime()
                    : reservationStart + (reservation.durationHours || 2) * hourInMs;

                return reservationStart < end.getTime() && reservationEnd > start.getTime();
            })
            .map(reservation => String(reservation.table))
    );

    return tables.filter(table => !reservedTableIds.has(String(table._id)));
}

async function findBookedTableIds(tables, start, durationHours, excludeReservationId) {
    if (!tables.length) return new Set();

    const end = new Date(start.getTime() + durationHours * hourInMs);
    const reservationQuery = {
        table: { $in: tables.map(table => table._id) },
        status: 'confirmed',
        date: {
            $gte: new Date(start.getTime() - maxDurationHours * hourInMs),
            $lt: end
        }
    };

    if (excludeReservationId) {
        reservationQuery._id = { $ne: excludeReservationId };
    }

    const confirmedReservations = await Reservation.find(reservationQuery)
        .select('table date durationHours endsAt');
    return new Set(
        confirmedReservations
            .filter(reservation => {
                const reservationStart = new Date(reservation.date).getTime();
                const reservationEnd = reservation.endsAt
                    ? new Date(reservation.endsAt).getTime()
                    : reservationStart + (reservation.durationHours || 2) * hourInMs;

                return reservationStart < end.getTime() && reservationEnd > start.getTime();
            })
            .map(reservation => String(reservation.table))
    );
}

r.use(auth);

r.get('/availability', async (q, s) => {
    if (!['customer', 'restaurant_owner'].includes(q.user.role)) {
        return s.status(403).json({ message: 'Forbidden for this role' });
    }
    const start = new Date(String(q.query.date || ''));
    const durationHours = Number(q.query.durationHours);
    const partySize = Number(q.query.partySize);
    const restaurantId = String(q.query.restaurantId || '');

    if (!Number.isFinite(start.getTime()) || start <= new Date()) {
        return s.status(400).json({ message: 'Choose a future reservation date and time.' });
    }

    if (!isValidDuration(durationHours)) {
        return s.status(400).json({ message: 'Reservation duration must be from 0.5 to 12 hours in half-hour steps.' });
    }

    if (!Number.isInteger(partySize) || partySize < 1) {
        return s.status(400).json({ message: 'Party size must be at least one guest.' });
    }
    if (!mongoose.isValidObjectId(restaurantId)) {
        return s.status(400).json({ message: 'Choose an active restaurant.' });
    }

    try {
        if (!await Restaurant.exists({ _id: restaurantId, status: 'active' })) {
            return s.status(400).json({ message: 'Choose an active restaurant.' });
        }
        return s.json(await findAvailableTables(start, durationHours, partySize, restaurantId));
    } catch (error) {
        console.error('Could not check table availability:', error.message);
        return s.status(500).json({ message: 'Could not check table availability.' });
    }
});

r.get('/table-status', async (q, s) => {
    if (q.user.role !== 'customer') {
        return s.status(403).json({ message: 'Forbidden for this role' });
    }
    const start = new Date(String(q.query.date || ''));
    const durationHours = Number(q.query.durationHours);
    const partySize = Number(q.query.partySize);
    const restaurantId = String(q.query.restaurantId || '');

    if (!Number.isFinite(start.getTime()) || start <= new Date()) {
        return s.status(400).json({ message: 'Choose a future reservation date and time.' });
    }

    if (!isValidDuration(durationHours)) {
        return s.status(400).json({ message: 'Reservation duration must be from 0.5 to 12 hours in half-hour steps.' });
    }

    if (!Number.isInteger(partySize) || partySize < 1) {
        return s.status(400).json({ message: 'Party size must be at least one guest.' });
    }
    if (!mongoose.isValidObjectId(restaurantId)) {
        return s.status(400).json({ message: 'Choose an active restaurant.' });
    }

    try {
        if (!await Restaurant.exists({ _id: restaurantId, status: 'active' })) {
            return s.status(400).json({ message: 'Choose an active restaurant.' });
        }
        const tables = await Table.find({ restaurant: restaurantId }).sort('number');
        const activeTables = tables.filter(table => table.status === 'available');
        const bookedTableIds = await findBookedTableIds(activeTables, start, durationHours);

        return s.json(tables.map(table => ({
            _id: table._id,
            number: table.number,
            seats: table.seats,
            availability: table.status !== 'available'
                ? 'unavailable'
                : bookedTableIds.has(String(table._id))
                    ? 'booked'
                    : 'available',
            fitsPartySize: table.seats >= partySize
        })));
    } catch (error) {
        console.error('Could not load reservation table status:', error.message);
        return s.status(500).json({ message: 'Could not load table availability.' });
    }
});

r.get('/', allow('customer', 'restaurant_owner'), async (q, s, next) => {
    if (q.user.role === 'restaurant_owner') {
        return ownerRestaurant(q, s, next);
    }
    return next();
}, async (q, s) =>
    s.json(
        await Reservation.find(
            q.user.role === 'restaurant_owner'
                ? { restaurant: q.restaurant._id }
                : { customer: q.user._id }
        )
        .populate('customer', 'name email')
        .populate('table')
    )
);

r.post('/', allow('customer'), async (q, s) => {
    const body = q.body || {};
    const start = new Date(body.date);
    const durationHours = Number(body.durationHours);
    const partySize = Number(body.partySize);
    const restaurantId = String(body.restaurantId || '');

    if (!Number.isFinite(start.getTime()) || start <= new Date()) {
        return s.status(400).json({ message: 'Choose a future reservation date and time.' });
    }

    if (!isValidDuration(durationHours)) {
        return s.status(400).json({ message: 'Reservation duration must be from 0.5 to 12 hours in half-hour steps.' });
    }

    if (!Number.isInteger(partySize) || partySize < 1) {
        return s.status(400).json({ message: 'Party size must be at least one guest.' });
    }
    if (!mongoose.isValidObjectId(restaurantId)) {
        return s.status(400).json({ message: 'Choose an active restaurant.' });
    }

    try {
        if (!await Restaurant.exists({ _id: restaurantId, status: 'active' })) {
            return s.status(400).json({ message: 'Choose an active restaurant.' });
        }
        let selectedTable;
        if (body.table !== undefined) {
            if (typeof body.table !== 'string' || !body.table) {
                return s.status(400).json({ message: 'Table selection is invalid.' });
            }

            const availableTables = await findAvailableTables(start, durationHours, partySize, restaurantId);
            selectedTable = availableTables.find(table => String(table._id) === body.table);
            if (!selectedTable) {
                return s.status(409).json({
                    message: 'That table is no longer available for the selected time.'
                });
            }
        }

        const reservation = await Reservation.create({
            restaurant: restaurantId,
            date: start,
            durationHours,
            endsAt: new Date(start.getTime() + durationHours * hourInMs),
            partySize,
            notes: typeof body.notes === 'string' ? body.notes.trim() : '',
            table: selectedTable?._id,
            customer: q.user._id
        });

        await reservation.populate('customer', 'name email');
        await reservation.populate('table');
        s.status(201).json(reservation);

    } catch (e) {
        console.error('Could not create reservation:', e.message);
        s.status(400).json({ message: e.message });
    }
});

r.patch('/:id', allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    try {
        const status = q.body?.status;
        if (!['pending', 'confirmed', 'cancelled', 'completed'].includes(status)) {
            return s.status(400).json({ message: 'Invalid reservation status.' });
        }

        const reservation = await Reservation.findOne({
            _id: q.params.id,
            restaurant: q.restaurant._id
        });
        if (!reservation) {
            return s.status(404).json({ message: 'Reservation not found.' });
        }

        if (status === 'confirmed') {
            if (reservation.date <= new Date()) {
                return s.status(409).json({ message: 'A reservation in the past cannot be confirmed.' });
            }

            const durationHours = reservation.durationHours || 2;
            const availableTables = await findAvailableTables(
                reservation.date,
                durationHours,
                reservation.partySize,
                q.restaurant._id,
                reservation._id
            );
            const selectedTable = reservation.table
                ? availableTables.find(table => String(table._id) === String(reservation.table))
                : availableTables[0];

            if (!selectedTable) {
                const configuredTables = await Table.countDocuments();
                return s.status(409).json({
                    message: configuredTables === 0
                        ? 'No restaurant tables are configured. Add tables in the admin dashboard before confirming reservations.'
                        : 'No available table can fit this party at the requested time. Check table capacity and overlapping reservations.'
                });
            }

            reservation.table = selectedTable._id;
            reservation.durationHours = durationHours;
            reservation.endsAt = reservation.endsAt ||
                new Date(reservation.date.getTime() + durationHours * hourInMs);
        }

        reservation.status = status;
        await reservation.save();
        await reservation.populate('customer', 'name email');
        await reservation.populate('table');
        s.json(reservation);

    } catch (e) {
        console.error('Could not update reservation:', e.message);
        s.status(400).json({ message: e.message });
    }
});

export default r;