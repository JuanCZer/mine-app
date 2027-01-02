using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;

namespace Notes.Api.Models;

public sealed record NoteSummary(string Id, string Title, string Content, string? State,
    double? Altitude, double? Longitude, DateTimeOffset UpdatedAt, string Status, string? CurrentStage);

public sealed record NotePage(IReadOnlyList<NoteSummary> Items, string? NextCursor);

public sealed record NoteCursor(DateTimeOffset UpdatedAt, string Id)
{
    public string Encode() => WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(this));

    public static NoteCursor? Decode(string? token)
    {
        if (token is null) return null;
        if (token.Length is > 0 and <= 2048)
        {
            try
            {
                var value = JsonSerializer.Deserialize<NoteCursor>(WebEncoders.Base64UrlDecode(token));
                if (value is { Id.Length: > 0 } && value.UpdatedAt != default)
                    return value with { UpdatedAt = value.UpdatedAt.ToUniversalTime() };
            }
            catch (Exception error) when (error is FormatException or JsonException or ArgumentException) { }
        }
        throw new WorkflowException("Continuación inválida.", "invalid_request", 400);
    }
}
