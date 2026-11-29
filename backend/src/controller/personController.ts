import { RequestHandler } from "express";
import { getPersonService } from "../service/personService";
import { validateObjectId } from "../validators/common";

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