import { RequestHandler } from "express";
import { createPersonService, getPersonService, listPeopleService } from "../service/personService";
import { validateObjectId } from "../validators/common";
import { createPersonSchema, listPeopleQuerySchema } from "../validators/person";

export const listPeople: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const result = await listPeopleService(listPeopleQuerySchema.parse(req.query));

        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};

export const getPerson: RequestHandler = async(req, res, next): Promise<void> => {
    try{
        const person = await getPersonService(validateObjectId.parse(req.params.id));
    
        res.status(200).json({
            person
        });
    } catch(error) {
        next(error);
    }
};

export const createPerson: RequestHandler = async(req, res, next): Promise<void> => {
    try{
        const person = await createPersonService(createPersonSchema.parse(req.body));

        res.status(201).json({
            person
        });
    } catch(error) {
        next(error);
    }
};