import mongoose from "mongoose";
import { createPerson, deletePerson, getPersonById, listPeople, updatePerson } from "../repositories/personRepositories"
import { AppError } from "../utils/appError";
import type { CreatePersonData, ListPeopleQuery, UpdatePersonData } from "../validators/person";

export const listPeopleService = async (query: ListPeopleQuery) => {
    return await listPeople(query);
};

export const getPersonService = async(personId: string) => {
    const person = await getPersonById(personId);

    if(!person){
        throw new AppError("Person not found", 404);
    }

    return person;
};

export const createPersonService = async(personData: CreatePersonData) => {
    return await createPerson(personData);
};

export const updatePersonService = async (personId: string, personData: UpdatePersonData) => {
    const session = await mongoose.startSession();

    try {
        const person = await session.withTransaction(async () => {
            const updatedPerson = await updatePerson(personId, personData, session);

            if (!updatedPerson) {
                throw new AppError("Person not found", 404);
            }

            return updatedPerson;
        });

        if (!person) {
            throw new AppError("Person update did not complete", 500);
        }

        return person;
    } finally {
        await session.endSession();
    }
};

export const deletePersonService = async ( personId: string ) => {
    const session = await mongoose.startSession();

    try {
        const result = await session.withTransaction(() => deletePerson(personId, session));

        if (!result) {
            throw new AppError("Person deletion did not complete", 500);
        }

        if (result.status === 'not-found') {
            throw new AppError("Person not found", 404);
        }

        if (result.status === 'in-use') {
            throw new AppError("Person cannot be deleted while referenced by a movie", 409);
        }

        return result.person;
    } finally {
        await session.endSession();
    }
};