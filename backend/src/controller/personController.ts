import { RequestHandler } from "express";
import { createPersonService, deletePersonService, getPersonService, listPeopleService, updatePersonService } from "../service/personService";
import { validateObjectId } from "../validators/common";
import { createPersonSchema, listPeopleQuerySchema, updatePersonSchema } from "../validators/person";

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

export const updatePerson: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const person = await updatePersonService( validateObjectId.parse(req.params.id), updatePersonSchema.parse(req.body));

        res.status(200).json({
            person
        });
    } catch (error) {
        next(error);
    }
};

export const deletePerson: RequestHandler = async (req, res, next): Promise<void> => {
    try{
        const person = await deletePersonService(validateObjectId.parse(req.params.id));

        res.status(200).json({
            person
        });
    } catch(error) {
        next(error);
    }
};