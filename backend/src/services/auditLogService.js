function createAuditLogService({ AdminAuditLogModel }) {
  if (!AdminAuditLogModel) {
    throw new Error("An administrator audit log model is required.");
  }

  async function recordAdminAction({
    actorId,
    action,
    targetType,
    targetId,
    details = {},
    session,
  }) {
    const options = session ? { session } : {};
    const [entry] = await AdminAuditLogModel.create(
      [
        {
          actorId: actorId ?? null,
          actorType: actorId ? "admin" : "system",
          action,
          targetType,
          targetId: String(targetId),
          details,
        },
      ],
      options,
    );
    return entry;
  }

  return { recordAdminAction };
}

module.exports = { createAuditLogService };
