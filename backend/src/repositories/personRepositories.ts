import Movie from "../models/Movie"
import Person, { PersonRecord } from "../models/Person"
import type { CreatePersonData } from "../validators/person";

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