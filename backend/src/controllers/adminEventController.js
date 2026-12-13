const ApiResponse = require("../utils/ApiResponse");

function createAdminEventController({
  eventService,
  auditLogService,
  notificationService,
  reviewService,
}) {
  async function auditMutation(req, action, event) {
    await auditLogService.recordAdminAction({
      actorId: req.auth.userId,
      action,
      targetType: "event",
      targetId: event.id,
      details: {
        eventCode: event.eventCode,
        status: event.status,
        ...(event.capacity === undefined ? {} : { capacity: event.capacity }),
      },
    });
  }

  async function create(req, res) {
    const event = await eventService.createEvent(req.body, req.auth.userId);
    await auditMutation(req, "event.created", event);
    return res
      .status(201)
      .json(new ApiResponse("Event created successfully.", { event }));
  }

  async function list(req, res) {
    const data = await eventService.listEvents(req.query);
    return res.status(200).json(new ApiResponse("Events retrieved successfully.", data));
  }

  async function listPublic(req, res) {
    const data = await eventService.listPublicEvents(req.query);
    if (reviewService) {
      const summaries = await reviewService.getEventRatingSummaries(
        data.events.map((event) => event.id),
      );
      data.events = data.events.map((event) => ({
        ...event,
        reviewSummary: summaries[event.id] ?? { averageRating: 0, total: 0 },
      }));
    }
    return res.status(200).json(new ApiResponse("Events retrieved successfully.", data));
  }

  async function get(req, res) {
    const event = await eventService.getEvent(req.params.eventId);
    return res
      .status(200)
      .json(new ApiResponse("Event retrieved successfully.", { event }));
  }

  async function getPublic(req, res) {
    let event = await eventService.getPublicEvent(req.params.eventId);
    if (reviewService) {
      const summaries = await reviewService.getEventRatingSummaries([event.id]);
      event = {
        ...event,
        reviewSummary: summaries[event.id] ?? { averageRating: 0, total: 0 },
      };
    }
    return res
      .status(200)
      .json(new ApiResponse("Event retrieved successfully.", { event }));
  }

  async function update(req, res) {
    const previous = await eventService.getEvent(req.params.eventId);
    const event = await eventService.updateEvent(req.params.eventId, req.body);
    if (
      notificationService &&
      (previous.startsAt !== event.startsAt || previous.endsAt !== event.endsAt)
    ) {
      await notificationService.notifyEventAttendees(event, {
        type: "rescheduled",
      });
    }
    await auditMutation(req, "event.updated", event);
    return res
      .status(200)
      .json(new ApiResponse("Event updated successfully.", { event }));
  }

  async function updateStatus(req, res) {
    const previous = await eventService.getEvent(req.params.eventId);
    const event = await eventService.updateEventStatus(
      req.params.eventId,
      req.body?.status,
    );
    if (
      notificationService &&
      previous.status !== "cancelled" &&
      event.status === "cancelled"
    ) {
      await notificationService.notifyEventAttendees(event, {
        type: "cancelled",
      });
    }
    await auditMutation(req, "event.status_updated", event);
    return res
      .status(200)
      .json(new ApiResponse("Event status updated successfully.", { event }));
  }

  async function remove(req, res) {
    const event = await eventService.deleteEvent(req.params.eventId);
    await auditMutation(req, "event.deleted", event);
    return res
      .status(200)
      .json(new ApiResponse("Event deleted successfully.", { event }));
  }

  async function addSeats(req, res) {
    const event = await eventService.addSeats(req.params.eventId, req.body);
    await auditMutation(req, "event.seats_added", event);
    return res
      .status(200)
      .json(new ApiResponse("Seats added successfully.", { event }));
  }

  return {
    addSeats,
    create,
    get,
    getPublic,
    list,
    listPublic,
    remove,
    update,
    updateStatus,
  };
}

module.exports = { createAdminEventController };
