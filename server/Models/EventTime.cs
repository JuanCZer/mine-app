using System.Globalization;

namespace Notes.Api.Models;

// A datetime-local value describes wall time at the site, never the time zone of the API host.
internal static class EventTime
{
    private static readonly string[] LocalFormats =
        ["yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF"];

    public static void CheckZone(string? id)
    {
        if (string.IsNullOrEmpty(id)) return; // A partial draft can still be saved.
        if (id.Length > 100 || (id != "UTC" && !TimeZoneInfo.TryConvertIanaIdToWindowsId(id, out _))
            || !TimeZoneInfo.TryFindSystemTimeZoneById(id, out _))
            throw new WorkflowException("Selecciona la zona horaria del sitio.", "event_time_zone_invalid", 400);
    }

    public static bool HasOffset(string text)
    {
        var separator = text.IndexOf('T');
        return text.EndsWith("Z", StringComparison.OrdinalIgnoreCase)
            || separator >= 0 && text.AsSpan(separator).IndexOfAny('+', '-') >= 0;
    }

    public static DateTimeOffset? Resolve(string? value, string? zoneId)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var text = value.Trim();
        if (!text.Contains('T')) return null;
        // Historical instants already carrying an offset don't need an inferred site zone.
        if (HasOffset(text))
        {
            if (!DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var instant))
                return null;
            return instant.ToUniversalTime();
        }
        if (string.IsNullOrEmpty(zoneId) || !TimeZoneInfo.TryFindSystemTimeZoneById(zoneId, out var zone)
            || !DateTime.TryParseExact(text, LocalFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var local)
            || zone.IsInvalidTime(local) || zone.IsAmbiguousTime(local)) return null;
        return ToInstant(local, zone);
    }

    public static DateTimeOffset? ToInstant(DateTime local, TimeZoneInfo zone)
    {
        try { return new DateTimeOffset(local, zone.GetUtcOffset(local)).ToUniversalTime(); }
        catch (ArgumentOutOfRangeException) { return null; }
    }

    public static void CheckPeriod(SurveillanceIntake value)
    {
        CheckZone(value.EventTimeZone);
        if (Resolve(value.ObservationStartedAt, value.EventTimeZone) > Resolve(value.ObservationEndedAt, value.EventTimeZone))
            throw new WorkflowException("El cierre debe ser posterior o igual al inicio.", "event_period_inverted", 400);
    }
}
