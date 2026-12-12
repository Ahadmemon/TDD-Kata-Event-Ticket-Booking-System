const mongoose = require("mongoose");

function cloneEvent(event) {
  return {
    ...event,
    _id: event._id,
    startsAt: new Date(event.startsAt),
    endsAt: new Date(event.endsAt),
    registrationDeadline: new Date(event.registrationDeadline),
    venue: { ...event.venue },
    images: [...event.images],
    bookingLimits: { ...event.bookingLimits },
    ticketTypes: event.ticketTypes.map((ticketType) => ({
      ...ticketType,
      _id: ticketType._id,
    })),
  };
}

function createEventModelStub() {
  const events = new Map();
  let latestAggregatePipeline;

  class EventModelStub {
    constructor(input) {
      Object.assign(this, input);
      this._id = input._id ?? new mongoose.Types.ObjectId();
      this.ticketTypes = (input.ticketTypes ?? []).map((ticketType) => ({
        ...ticketType,
        _id: ticketType._id ?? new mongoose.Types.ObjectId(),
      }));
    }

    toObject() {
      return cloneEvent(this);
    }

    async save() {
      const duplicate = [...events.values()].find(
        (event) =>
          event.eventCode === this.eventCode &&
          String(event._id) !== String(this._id),
      );
      if (duplicate) {
        const error = new Error("Duplicate event code.");
        error.code = 11000;
        error.keyPattern = { eventCode: 1 };
        throw error;
      }

      events.set(String(this._id), cloneEvent(this));
      return this;
    }

    static async create(input) {
      return new EventModelStub(input).save();
    }

    static async findOne({ eventCode }) {
      const match = [...events.values()].find(
        (event) => event.eventCode === eventCode,
      );
      return match ? new EventModelStub(cloneEvent(match)) : null;
    }

    static async findById(id) {
      const event = events.get(String(id));
      return event ? new EventModelStub(cloneEvent(event)) : null;
    }

    static async findByIdAndDelete(id) {
      const event = events.get(String(id));
      if (event) events.delete(String(id));
      return event ? cloneEvent(event) : null;
    }

    static async aggregate(pipeline) {
      latestAggregatePipeline = pipeline;
      const eventsInStore = [...events.values()];
      const facet = pipeline.find((stage) => stage.$facet)?.$facet;
      const dataStages = facet?.data ?? [];
      const skip = dataStages.find((stage) => stage.$skip)?.$skip ?? 0;
      const limit = dataStages.find((stage) => stage.$limit)?.$limit ?? 20;

      return [
        {
          metadata: eventsInStore.length ? [{ total: eventsInStore.length }] : [],
          data: eventsInStore.slice(skip, skip + limit).map(cloneEvent),
        },
      ];
    }
  }

  return {
    EventModel: EventModelStub,
    getLatestAggregatePipeline: () => latestAggregatePipeline,
    setSold(eventId, ticketTypeId, sold) {
      const event = events.get(String(eventId));
      const ticketType = event.ticketTypes.find(
        (item) => String(item._id) === String(ticketTypeId),
      );
      ticketType.sold = sold;
      events.set(String(eventId), event);
    },
    getEvents: () => [...events.values()].map(cloneEvent),
  };
}

module.exports = { createEventModelStub };
