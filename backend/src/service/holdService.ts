import { randomUUID } from 'node:crypto';
import { criticalRedis } from '../config/redis';
import Show from '../models/Show';
import ShowSeat from '../models/ShowSeat';
import { AppError } from '../utils/appError';
import { limits } from '../utils/constants';

const HOLD_SECONDS = limits.hold.holdSeconds;
const holdSeatsScript = `
local oldId = redis.call('GET', KEYS[1])
for i = 3, #KEYS do
    local current = redis.call('GET', KEYS[i])
    if current and current ~= oldId then return 0 end
end
if oldId then
    local oldRecord = redis.call('GET', 'hold:' .. oldId)
    if oldRecord then
        local decoded = cjson.decode(oldRecord)
        for _, seatId in ipairs(decoded.seatIds) do
            local seatKey = 'seat-hold:' .. decoded.showId .. ':' .. seatId
            if redis.call('GET', seatKey) == oldId then redis.call('DEL', seatKey) end
        end
        redis.call('DEL', 'hold:' .. oldId)
    end
end
local record = ARGV[1]
local holdId = ARGV[2]
local ttl = tonumber(ARGV[3])
redis.call('SET', KEYS[1], holdId, 'EX', ttl)
redis.call('SET', KEYS[2], record, 'EX', ttl)
for i = 3, #KEYS do redis.call('SET', KEYS[i], holdId, 'EX', ttl) end
return 1
`;

const releaseHoldScript = `
local record = redis.call('GET', KEYS[1])
if not record then return 0 end
local decoded = cjson.decode(record)
if decoded.userId ~= ARGV[1] then return 0 end
for _, seatId in ipairs(decoded.seatIds) do
    local seatKey = 'seat-hold:' .. decoded.showId .. ':' .. seatId
    if redis.call('GET', seatKey) == ARGV[2] then redis.call('DEL', seatKey) end
end
redis.call('DEL', KEYS[1])
local userKey = 'user-hold:' .. decoded.userId .. ':' .. decoded.showId
if redis.call('GET', userKey) == ARGV[2] then redis.call('DEL', userKey) end
return 1
`;

export type SeatHold = {
    holdId: string;
    userId: string;
    showId: string;
    seatIds: string[];
    expiresAt: string;
};

export const createSeatHold = async (userId: string, showId: string, seatIds: string[]): Promise<SeatHold> => {
    const show = await Show.findById(showId).select('status startsAt').lean();
    if (!show || !['SCHEDULED', 'ON_SALE'].includes(show.status) || show.startsAt <= new Date()) {
        throw new AppError('Show is unavailable for seat holds', 409);
    }
    const seats = await ShowSeat.find({
        _id: { $in: seatIds },
        showId,
        status: 'AVAILABLE',
    }).select('_id').lean();
    if (seats.length !== seatIds.length) throw new AppError('SEAT_UNAVAILABLE', 409);

    const holdId = randomUUID();
    const expiresAt = new Date(Date.now() + HOLD_SECONDS * 1000);
    const hold: SeatHold = { holdId, userId, showId, seatIds, expiresAt: expiresAt.toISOString() };
    const keys = [
        `user-hold:${userId}:${showId}`,
        `hold:${holdId}`,
        ...seatIds.map((seatId) => `seat-hold:${showId}:${seatId}`),
    ];
    const result = await criticalRedis.eval(
        holdSeatsScript,
        keys.length,
        ...keys,
        JSON.stringify(hold),
        holdId,
        String(HOLD_SECONDS),
    );
    if (Number(result) !== 1) throw new AppError('SEAT_UNAVAILABLE', 409);
    return hold;
};

export const getSeatHold = async (holdId: string): Promise<SeatHold | null> => {
    const value = await criticalRedis.get(`hold:${holdId}`);
    return value ? JSON.parse(value) as SeatHold : null;
};

export const releaseSeatHold = async (holdId: string, userId: string): Promise<boolean> => {
    const result = await criticalRedis.eval(
        releaseHoldScript,
        1,
        `hold:${holdId}`,
        userId,
        holdId,
    );
    return Number(result) === 1;
};

export const extendSeatHold = async (holdId: string, seconds: number): Promise<boolean> => {
    const hold = await getSeatHold(holdId);
    if (!hold) return false;
    const ttl = Math.max(1, seconds);
    const multi = criticalRedis.multi();
    multi.expire(`hold:${holdId}`, ttl);
    multi.expire(`user-hold:${hold.userId}:${hold.showId}`, ttl);
    for (const seatId of hold.seatIds) multi.expire(`seat-hold:${hold.showId}:${seatId}`, ttl);
    await multi.exec();
    return true;
};
