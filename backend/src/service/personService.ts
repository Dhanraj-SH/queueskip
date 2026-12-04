import { createPerson, getPersonById, listPeople } from "../repositories/personRepositories"
import { AppError } from "../utils/appError";
import type { CreatePersonData, ListPeopleQuery } from "../validators/person";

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