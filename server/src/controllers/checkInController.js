import {
    assignVolunteerToTeam,
    closeVolunteerCheckIn,
    createVolunteerCheckIn,
    hasActiveIncidentCheckIn,
    lockSubmittedCheckIn,
    saveVolunteerResources,
} from "../services/checkInService.js";
import {
    extractVolunteerIdentity,
    getCurrentVolunteerIdentity,
} from "../services/authService.js";
import { HttpError } from "../utils/httpError.js";

export { hasActiveIncidentCheckIn };

// POST /api/check-ins — creates a check-in with the authenticated volunteer's name and SAR badge number,
// and prevents a volunteer from checking into more than one active incident at a time.
export async function createCheckIn(req, res, next) {
    try {
        const body = req.body ?? {};
        const hasAuthContext = Boolean(
            req?.user ||
                req?.volunteer ||
                req?.session ||
                req?.headers?.["x-volunteer-name"] ||
                req?.headers?.["x-sar-badge-number"],
        );

        let identity = extractVolunteerIdentity(req);
        if (hasAuthContext && !identity) {
            // Will throw 401 Unauthorized when an unauthenticated session attempts to check in
            identity = getCurrentVolunteerIdentity(req);
        }

        if (identity) {
            const attemptedName = body.volunteerName ?? body.name;
            const attemptedBadge = body.sarBadgeNumber ?? body.badgeNumber;
            const attemptedVolunteerId = body.volunteerId;

            if (
                (attemptedName != null &&
                    String(attemptedName).trim() !== "" &&
                    String(attemptedName).trim() !== identity.name) ||
                (attemptedBadge != null &&
                    String(attemptedBadge).trim() !== "" &&
                    String(attemptedBadge).trim() !== identity.badgeNumber) ||
                (attemptedVolunteerId != null &&
                    identity.volunteerId != null &&
                    String(attemptedVolunteerId) !== String(identity.volunteerId))
            ) {
                throw new HttpError(
                    403,
                    "Volunteers cannot submit a check-in for another volunteer.",
                );
            }
        }

        const volunteerId =
            identity?.volunteerId ??
            body.volunteerId ??
            req.session?.user?.volunteerId ??
            req.session?.user?.id;
        const incidentId = body.incidentId ?? (identity ? 1 : undefined);

        const checkIn = await createVolunteerCheckIn(
            {
                volunteerId,
                incidentId,
                name: identity?.name ?? body.volunteerName ?? body.name ?? null,
                badgeNumber:
                    identity?.badgeNumber ??
                    body.sarBadgeNumber ??
                    body.badgeNumber ??
                    null,
                arrivalTime: body.arrivalTime ?? null,
                checkoutTime: body.checkoutTime ?? null,
                teamId: body.teamId ?? null,
            },
            { db: req.app?.locals?.db },
        );

        res.status(201);
        if (typeof res.location === "function") {
            res.location(`/api/check-ins/${checkIn.id}`);
        }
        res.json(checkIn);
    } catch (err) {
        next(err);
    }
}

// POST /api/check-ins/:checkInId/close — closes an active check-in so the volunteer can check in again.
export async function closeCheckIn(req, res, next) {
    try {
        const checkIn = await closeVolunteerCheckIn(req.params.checkInId, {
            db: req.app?.locals?.db,
        });
        res.status(200).json(checkIn);
    } catch (err) {
        next(err);
    }
}

// PUT /api/check-ins/:checkInId/resources — saves the volunteer's selected resources.
export async function saveCheckInResources(req, res, next) {
    try {
        const { checkInId, resources } = res.locals.checkInResources; // set by validateCheckInResources
        const saved = await saveVolunteerResources(checkInId, resources, { db: req.app.locals.db });
        res.status(200).json(saved);
    } catch (err) {
        next(err);
    }
}

export async function assignCheckInTeam(req, res, next) {
    try {
        const { checkInId, teamId } = res.locals.checkInTeam; // set by validateCheckInTeam
        const checkIn = await assignVolunteerToTeam(checkInId, teamId, { db: req.app.locals.db });
        res.status(200).json(checkIn);
    } catch (err) {
        next(err);
    }
}

// POST /api/check-ins/:checkInId/submit — locks the check-in so the volunteer can't edit it.
export async function submitCheckIn(req, res, next) {
    try {
        const checkInId = Number(req.params.checkInId);
        if (!Number.isInteger(checkInId) || checkInId <= 0) {
            throw new HttpError(400, "Check-in ID must be a positive whole number.", {
                checkInId: "Check-in ID must be a positive whole number.",
            });
        }
        const checkIn = await lockSubmittedCheckIn(checkInId, { db: req.app.locals.db });
        res.status(200).json(checkIn);
    } catch (err) {
        next(err);
    }
}
