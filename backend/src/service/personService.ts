import { createPerson, getPersonById } from "../repositories/personRepositories"
import { AppError } from "../utils/appError";
import type { CreatePersonData } from "../validators/person";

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