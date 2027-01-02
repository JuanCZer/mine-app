using System.Globalization;
using System.Data;
using Npgsql;
using NpgsqlTypes;

namespace Notes.Api.IdentityAdministration;

public sealed partial class IdentityAdministrationStore
{
    public async Task<AdminUserDirectoryResponse> ListUsersAsync(
        AdminUserDirectoryQuery query,
        CancellationToken cancellationToken)
    {
        await using var connection = await _connectionFactory.OpenVerifiedAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(
            IsolationLevel.RepeatableRead, cancellationToken);
        var total = await CountAsync(connection, transaction, query, cancellationToken);
        var items = await ReadPageAsync(connection, transaction, query, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(items, query.Page, query.PageSize, total);
    }

    public static string EscapeLikeLiteral(string value) =>
        value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

    private static async Task<long> CountAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        AdminUserDirectoryQuery query,
        CancellationToken cancellationToken)
    {
        await using var command = CreateCommand("""
            SELECT count(*)
            FROM public."AspNetUsers" AS u
            INNER JOIN public."AspNetUserRoles" AS ur ON ur."UserId" = u."Id"
            INNER JOIN public."AspNetRoles" AS r ON r."Id" = ur."RoleId"
            WHERE (@pattern IS NULL OR u."UserName" ILIKE @pattern ESCAPE '\' OR u."DisplayName" ILIKE @pattern ESCAPE '\')
              AND (@role IS NULL OR r."Name" = @role)
              AND (@is_active IS NULL OR u."IsActive" = @is_active)
            """, connection, transaction, query);
        return Convert.ToInt64(await command.ExecuteScalarAsync(cancellationToken), CultureInfo.InvariantCulture);
    }

    private static async Task<IReadOnlyList<AdminUserSummary>> ReadPageAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        AdminUserDirectoryQuery query,
        CancellationToken cancellationToken)
    {
        await using var command = CreateCommand("""
            SELECT u."Id", u."UserName", u."DisplayName", r."Name", u."IsActive",
                   u."MustChangePassword", u."CreatedAt", u."UpdatedAt", u."ManagementVersion"
            FROM public."AspNetUsers" AS u
            INNER JOIN public."AspNetUserRoles" AS ur ON ur."UserId" = u."Id"
            INNER JOIN public."AspNetRoles" AS r ON r."Id" = ur."RoleId"
            WHERE (@pattern IS NULL OR u."UserName" ILIKE @pattern ESCAPE '\' OR u."DisplayName" ILIKE @pattern ESCAPE '\')
              AND (@role IS NULL OR r."Name" = @role)
              AND (@is_active IS NULL OR u."IsActive" = @is_active)
            ORDER BY u."NormalizedUserName", u."Id"
            LIMIT @page_size OFFSET @offset
            """, connection, transaction, query);
        command.Parameters.AddWithValue("page_size", query.PageSize);
        command.Parameters.AddWithValue("offset", checked((query.Page - 1L) * query.PageSize));
        var items = new List<AdminUserSummary>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            items.Add(new(
                reader.GetGuid(0).ToString("D"),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.GetBoolean(4),
                reader.GetBoolean(5),
                reader.GetFieldValue<DateTimeOffset>(6),
                reader.GetFieldValue<DateTimeOffset>(7),
                reader.GetInt64(8).ToString(CultureInfo.InvariantCulture)));
        }
        return items;
    }

    private static NpgsqlCommand CreateCommand(
        string sql,
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        AdminUserDirectoryQuery query)
    {
        var command = new NpgsqlCommand(sql, connection, transaction);
        command.Parameters.Add("pattern", NpgsqlDbType.Text).Value = query.Search is null
            ? DBNull.Value : $"%{EscapeLikeLiteral(query.Search)}%";
        command.Parameters.Add("role", NpgsqlDbType.Varchar).Value = query.Role ?? (object)DBNull.Value;
        command.Parameters.Add("is_active", NpgsqlDbType.Boolean).Value = query.IsActive ?? (object)DBNull.Value;
        return command;
    }
}
