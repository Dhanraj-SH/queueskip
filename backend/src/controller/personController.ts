import { RequestHandler } from "express";
import { createPersonService, getPersonService } from "../service/personService";
import { validateObjectId } from "../validators/common";
import { createPersonSchema } from "../validators/person";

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