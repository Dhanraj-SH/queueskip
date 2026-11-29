import { getPersonById } from "../repositories/personRepositories"
import { AppError } from "../utils/appError";

export const getPersonService = async(personId: string) => {
    const person = await getPersonById(personId);

    if(!person){
        throw new AppError("Person not found", 404);
    }

    return person;
};