/** Record a group event inside the caller's existing transaction. Keep payloads free of secrets. */
export async function recordActivity(connection, { groupId, userId, action, entityType, entityId, before, after }) {
  await connection.execute(
    "INSERT INTO activity_log (group_id, user_id, action, entity_type, entity_id, before_json, after_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [groupId ?? null, userId ?? null, action, entityType, entityId ?? null, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after)],
  );
}
