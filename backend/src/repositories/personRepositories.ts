import Movie from "../models/Movie"
import Person, { PersonRecord } from "../models/Person"
import type { ClientSession } from "mongoose";
import { escapeRegex } from "../utils/escapeRegex";
import type { CreatePersonData, ListPeopleQuery, UpdatePersonData } from "../validators/person";

export const fetchPersonById = async (personId: string, session?: ClientSession) => {
    const query = Person.findById(personId);

    if (session) {
        query.session(session);
    }

    return await query.lean();
};

export const getPersonById = async (personId: string) => {
    const [person, movies] = await Promise.all([
        Person.findById(personId).lean(),
        Movie.find({
            $or: [
                { 'cast.personId': personId },
                { 'crew.personId': personId },
            ],
        })
            .select('_id title posterUrl releaseDate status cast crew')
            .sort({ releaseDate: -1 })
            .lean(),
    ]);

    if (!person) return null;

    const filmography = movies.map((movie) => ({
        _id: movie._id,
        title: movie.title,
        posterUrl: movie.posterUrl,
        releaseDate: movie.releaseDate,
        status: movie.status,
        cast: movie.cast.filter(
            (member) => member.personId.toString() === personId
        ),
        crew: movie.crew.filter(
            (member) => member.personId.toString() === personId
        ),
    }));

    return {
        person,
        movies: filmography,
    };
};

export const createPerson = async (personData: CreatePersonData): Promise<PersonRecord> => {
    return await Person.create(personData);
};

export const listPeople = async (query: ListPeopleQuery) => {
    const { q, page, limit } = query;
    const filter = q ? { name: new RegExp(escapeRegex(q), 'i') } : {};
    const skip = (page - 1) * limit;

    const [people, total] = await Promise.all([
        Person.find(filter)
            .sort({ name: 1, _id: 1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Person.countDocuments(filter),
    ]);

    return {
        people,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

export const updatePerson = async ( personId: string, personData: UpdatePersonData, session: ClientSession ): Promise<PersonRecord | null> => {
    const currentPerson = await fetchPersonById(personId, session);

    if (!currentPerson) {
        return null;
    }

    const updatedPerson = await Person.findByIdAndUpdate(
        personId,
        { $set: personData },
        { returnDocument: "after", runValidators: true, session },
    );

    if (!updatedPerson) {
        return null;
    }

    if (personData.name !== undefined && personData.name !== currentPerson.name) {
        await Movie.updateMany(
            {
                $or: [
                    { 'cast.personId': personId },
                    { 'crew.personId': personId },
                ],
            },
            {
                $set: {
                    'cast.$[castMember].name': personData.name,
                    'crew.$[crewMember].name': personData.name,
                },
            },
            {
                arrayFilters: [
                    { 'castMember.personId': personId },
                    { 'crewMember.personId': personId },
                ],
                session,
            },
        );
    }

    return updatedPerson;
};

export type DeletePersonResult =
    | { status: 'not-found' }
    | { status: 'in-use' }
    | { status: 'deleted'; person: PersonRecord };

export const deletePerson = async ( personId: string, session: ClientSession ): Promise<DeletePersonResult> => {
    const person = await fetchPersonById(personId, session);

    if (!person) {
        return { status: 'not-found' };
    }

    const isPresent = await Movie.exists({
        $or: [
            { 'cast.personId': personId },
            { 'crew.personId': personId },
        ],
    }).session(session);

    if (isPresent) {
        return { status: 'in-use' };
    }

    const deletedPerson = await Person.findByIdAndDelete(personId, { session });

    if (!deletedPerson) {
        return { status: 'not-found' };
    }

    return { status: 'deleted', person: deletedPerson };
};