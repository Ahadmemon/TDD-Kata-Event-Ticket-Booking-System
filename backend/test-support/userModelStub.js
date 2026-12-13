function createUserModelStub(users = []) {
  const documents = new Map(
    users.map((user) => [String(user._id ?? user.id), { ...user }]),
  );

  return {
    find(filter = {}) {
      return {
        select: async () =>
          [...documents.values()].filter((document) =>
            Object.entries(filter).every(([key, value]) =>
              value && typeof value === "object" && "$ne" in value
                ? String(document[key]) !== String(value.$ne)
                : String(document[key]) === String(value),
            ),
          ),
      };
    },
    findById(id) {
      return {
        select: async () => documents.get(String(id)) ?? null,
      };
    },
    getUser(id) {
      return documents.get(String(id));
    },
  };
}

module.exports = { createUserModelStub };
