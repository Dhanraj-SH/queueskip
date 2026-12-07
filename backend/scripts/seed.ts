import argon2 from 'argon2';
import mongoose from 'mongoose';
import { z } from 'zod';
import { connectDatabase } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import Movie from '../src/models/Movie.js';
import Person from '../src/models/Person.js';
import User from '../src/models/User.js';
import { movieStatus, userRole, userStatus } from '../src/utils/constants.js';
import { movieGenres } from '../src/utils/genres.js';

const createSeedId = (namespace: number, index: number): mongoose.Types.ObjectId =>
    new mongoose.Types.ObjectId(
        `${namespace.toString(16).padStart(4, '0')}${index.toString(16).padStart(20, '0')}`,
    );

const userSeeds = [
    { name: 'QueueSkip Admin', email: env.ADMIN_EMAIL ?? 'admin@queueskip.local', role: userRole.admin },
    { name: 'Mira Manager', email: 'manager1@queueskip.local', role: userRole.manager },
    { name: 'Dev Manager', email: 'manager2@queueskip.local', role: userRole.manager },
    { name: 'Asha User', email: 'user1@queueskip.local', role: userRole.user },
    { name: 'Rohan User', email: 'user2@queueskip.local', role: userRole.user },
] as const;

const personNames = [
    'Ari Vale', 'Mira Sol', 'Niko Reed', 'Tara Wynn', 'Ilan Moss',
    'Sana Wren', 'Kavi North', 'Lena Quill', 'Omar Finch', 'Rhea Stone',
    'Dev Rowan', 'Anya Frost', 'Jules Marlow', 'Noor Ellis', 'Evan Park',
    'Zoya Bell', 'Theo Rivers', 'Isha Gray', 'Remy Cole', 'Mina Hart',
] as const;

const people = personNames.map((name, index) => ({
    _id: createSeedId(0x6501, index + 1),
    name,
    bio: `${name} is a fictional performer in the QueueSkip sample catalog.`,
    photoUrl: null,
    birthDate: new Date(Date.UTC(1970 + (index % 25), index % 12, 1 + (index % 27))),
}));

const movieSeeds = [
    { title: 'The Quiet Signal', synopsis: 'A remote radio operator discovers a signal that changes a small coastal town.', runtimeMin: 108, releaseDate: '2022-03-18', certification: 'UA', status: movieStatus.ended, genres: [movieGenres[6], movieGenres[11]] },
    { title: 'Paper Comets', synopsis: 'Two siblings rebuild their friendship while restoring an old planetarium.', runtimeMin: 96, releaseDate: '2023-07-14', certification: 'U', status: movieStatus.ended, genres: [movieGenres[7], movieGenres[6]] },
    { title: 'Northbound', synopsis: 'A rescue crew crosses an icy wilderness to deliver medicine before a storm.', runtimeMin: 124, releaseDate: '2024-01-26', certification: 'UA', status: movieStatus.ended, genres: [movieGenres[0], movieGenres[1]] },
    { title: 'Borrowed Time', synopsis: 'A watchmaker uncovers a mystery hidden in a clock inherited from a stranger.', runtimeMin: 112, releaseDate: '2024-09-06', certification: 'UA', status: movieStatus.ended, genres: [movieGenres[4], movieGenres[13], movieGenres[14]] },
    { title: 'Lantern House', synopsis: 'A family returns to its ancestral home and finds an unexpected community.', runtimeMin: 101, releaseDate: '2025-02-21', certification: 'U', status: movieStatus.nowShowing, genres: [movieGenres[7], movieGenres[6]] },
    { title: 'Blue Meridian', synopsis: 'A marine scientist and a young sailor investigate a changing ocean current.', runtimeMin: 117, releaseDate: '2025-05-09', certification: 'UA', status: movieStatus.nowShowing, genres: [movieGenres[1], movieGenres[6]] },
    { title: 'Second Draft', synopsis: 'A blocked novelist takes a temporary job that turns into a comic adventure.', runtimeMin: 99, releaseDate: '2025-08-15', certification: 'U', status: movieStatus.nowShowing, genres: [movieGenres[3], movieGenres[6]] },
    { title: 'Glass Orchard', synopsis: 'An architect returns home to protect a public garden from redevelopment.', runtimeMin: 105, releaseDate: '2025-11-28', certification: 'UA', status: movieStatus.nowShowing, genres: [movieGenres[6], movieGenres[13]] },
    { title: 'Signal at Dawn', synopsis: 'A volunteer radio team coordinates a search after a mountain blackout.', runtimeMin: 114, releaseDate: '2027-01-15', certification: 'UA', status: movieStatus.upcoming, genres: [movieGenres[0], movieGenres[5]] },
    { title: 'The Last Mapmaker', synopsis: 'A cartographer races to preserve a collection of hand-drawn city maps.', runtimeMin: 121, releaseDate: '2027-03-12', certification: 'U', status: movieStatus.upcoming, genres: [movieGenres[2], movieGenres[6]] },
    { title: 'Small Wonders', synopsis: 'A neighborhood music group prepares for its first public performance.', runtimeMin: 93, releaseDate: '2027-05-07', certification: 'U', status: movieStatus.upcoming, genres: [movieGenres[3], movieGenres[11]] },
    { title: 'Orbit of Ash', synopsis: 'Engineers aboard a research station work together through a systems failure.', runtimeMin: 128, releaseDate: '2027-07-23', certification: 'UA', status: movieStatus.upcoming, genres: [movieGenres[14], movieGenres[1], movieGenres[0]] },
] as const;

const movies = movieSeeds.map((seed, movieIndex) => {
    const cast = Array.from({ length: 4 + (movieIndex % 3) }, (_, billingOrder) => {
        const person = people[(movieIndex * 3 + billingOrder) % people.length];

        return {
            personId: person._id,
            name: person.name,
            characterName: `Character ${billingOrder + 1}`,
            billingOrder,
        };
    });
    const director = people[(movieIndex * 3 + 7) % people.length];

    return {
        _id: createSeedId(0x6601, movieIndex + 1),
        title: seed.title,
        synopsis: seed.synopsis,
        runtimeMin: seed.runtimeMin,
        language: 'en',
        releaseDate: new Date(`${seed.releaseDate}T00:00:00.000Z`),
        certification: seed.certification,
        posterUrl: null,
        trailerUrl: null,
        status: seed.status,
        genres: [...seed.genres],
        cast,
        crew: [{ personId: director._id, name: director.name, job: 'Director' }],
    };
});

const run = async (): Promise<void> => {
    const args = process.argv.slice(2);
    const reset = args.includes('--reset');

    if (args.some((arg) => arg !== '--reset')) {
        throw new Error('The only supported option is --reset');
    }

    if (reset && env.NODE_ENV === 'production') {
        throw new Error('Refusing to reset the database in production');
    }

    const password = z.string().min(12).parse(process.env.SEED_USER_PASSWORD);

    await connectDatabase();

    if (reset) {
        await mongoose.connection.dropDatabase();
    }

    await Promise.all([User.init(), Person.init(), Movie.init()]);

    const passwordHash = await argon2.hash(password);

    await User.bulkWrite(userSeeds.map((user, index) => ({
        updateOne: {
            filter: { _id: createSeedId(0x6401, index + 1) },
            update: {
                $set: {
                    ...user,
                    emailVerified: true,
                    passwordHash,
                    status: userStatus.active,
                    tokenVersion: 0,
                    schemaVersion: 1,
                },
            },
            upsert: true,
        },
    })));

    await Person.bulkWrite(people.map((person) => ({
        updateOne: {
            filter: { _id: person._id },
            update: { $set: person },
            upsert: true,
        },
    })));

    await Movie.bulkWrite(movies.map((movie) => ({
        updateOne: {
            filter: { _id: movie._id },
            update: { $set: movie },
            upsert: true,
        },
    })));

    console.log(`Seeded ${userSeeds.length} users, ${people.length} people, and ${movies.length} movies.`);
};

run()
    .catch((error: unknown) => {
        console.error('Seed failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
