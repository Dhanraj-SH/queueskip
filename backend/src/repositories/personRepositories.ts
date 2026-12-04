import Movie from "../models/Movie"
import Person, { PersonRecord } from "../models/Person"
import { escapeRegex } from "../utils/escapeRegex";
import type { CreatePersonData, ListPeopleQuery } from "../validators/person";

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