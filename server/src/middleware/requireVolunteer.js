import { HttpError } from "../utils/httpError.js";

export function requireVolunteer(req, _res, next) {
    const user = req.session?.user;
    if (!user) {
        return next(new HttpError(401, "Please sign in to continue."));
    }
    next();
}
