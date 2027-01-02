using Notes.Api.Models;
using NpgsqlTypes;

namespace Notes.Api.Data;

public sealed partial class PostgresNoteRepository
{
    public Task<NotePage> Summaries(string userId, string query, int limit, NoteCursor? after,
        CancellationToken cancellationToken) => Database(async connection =>
    {
        Guid? lastId = null;
        if (after is not null)
        {
            if (!Guid.TryParse(after.Id, out var key))
                throw new WorkflowException("Continuación inválida.", "invalid_request", 400);
            lastId = key;
        }
        limit = Math.Min(limit, _maximumListResults);
        // Reduce the page before projecting progress. No detail, history or evidence joins.
        await using var command = OwnedCommand("""
            WITH page AS (
                SELECT id, public_id, title, content, area_of_interest, latitude, longitude, updated_at, status_code
                FROM app.incidents
                WHERE deleted_at IS NULL
                  AND ((@owner_id IS NOT NULL AND owner_user_id = @owner_id) OR legacy_user_id = @user_id)
                  AND (@q = '' OR strpos(lower(title), lower(@q)) > 0 OR strpos(lower(content), lower(@q)) > 0
                       OR strpos(lower(area_of_interest), lower(@q)) > 0)
                  AND (@last_id IS NULL OR updated_at < @last_time OR (updated_at = @last_time AND id > @last_id))
                ORDER BY updated_at DESC, id
                LIMIT @limit
            )
            SELECT i.id, i.public_id, i.title, i.content, i.area_of_interest, i.latitude, i.longitude,
                   i.updated_at, i.status_code,
                   CASE WHEN i.status_code = 'open' THEN (
                       SELECT p.stage_code FROM app.incident_phases p
                       LEFT JOIN app.phase_validations v ON v.phase_id = p.id
                       WHERE p.incident_id = i.id AND v.id IS NULL
                       ORDER BY array_position(@stages, p.stage_code) LIMIT 1
                   ) END
            FROM page i ORDER BY i.updated_at DESC, i.id
            """, connection, null, userId);
        command.Parameters.AddWithValue("limit", limit + 1);
        command.Parameters.AddWithValue("q", query);
        command.Parameters.AddWithValue("stages", NpgsqlDbType.Array | NpgsqlDbType.Text, WorkflowRules.Stages);
        AddGuid(command, "last_id", lastId);
        AddTimestamp(command, "last_time", after?.UpdatedAt);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var rows = new List<NoteSummary>(limit);
        Guid id = default;
        while (await reader.ReadAsync(cancellationToken))
        {
            if (rows.Count == limit)
                return new NotePage(rows, new NoteCursor(rows[^1].UpdatedAt, id.ToString("N")).Encode());
            id = reader.GetGuid(0);
            rows.Add(new NoteSummary(reader.GetString(1), reader.GetString(2), reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetDouble(5),
                reader.IsDBNull(6) ? null : reader.GetDouble(6),
                Timestamp(reader, 7), reader.GetString(8), reader.IsDBNull(9) ? null : reader.GetString(9)));
        }
        return new NotePage(rows, null);
    }, cancellationToken);
}
