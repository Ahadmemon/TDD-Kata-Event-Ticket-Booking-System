const ApiResponse = require("../utils/ApiResponse");

function createAdminEventController({ eventService }) {
  async function create(req, res) {
    const event = await eventService.createEvent(req.body, req.auth.userId);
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
    return res.status(200).json(new ApiResponse("Events retrieved successfully.", data));
  }

  async function get(req, res) {
    const event = await eventService.getEvent(req.params.eventId);
    return res
      .status(200)
      .json(new ApiResponse("Event retrieved successfully.", { event }));
  }

  async function getPublic(req, res) {
    const event = await eventService.getPublicEvent(req.params.eventId);
    return res
      .status(200)
      .json(new ApiResponse("Event retrieved successfully.", { event }));
  }

  async function update(req, res) {
    const event = await eventService.updateEvent(req.params.eventId, req.body);
    return res
      .status(200)
      .json(new ApiResponse("Event updated successfully.", { event }));
  }

  async function updateStatus(req, res) {
    const event = await eventService.updateEventStatus(
      req.params.eventId,
      req.body?.status,
    );
    return res
      .status(200)
      .json(new ApiResponse("Event status updated successfully.", { event }));
  }

  async function remove(req, res) {
    const event = await eventService.deleteEvent(req.params.eventId);
    return res
      .status(200)
      .json(new ApiResponse("Event deleted successfully.", { event }));
  }

  async function addSeats(req, res) {
    const event = await eventService.addSeats(req.params.eventId, req.body);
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
