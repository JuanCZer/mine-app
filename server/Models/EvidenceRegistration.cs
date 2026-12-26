using System.Globalization;

namespace Notes.Api.Models;

// Registration metadata belongs to the stored record, not to the current editor's payload.
public static class EvidenceRegistration
{
    public static List<PhaseEvidence> Apply(
        IReadOnlyList<PhaseEvidence> incoming, IReadOnlyList<PhaseEvidence> stored,
        string authenticatedUserId, DateTimeOffset now)
    {
        var previous = stored.ToDictionary(entry => entry.Id, StringComparer.Ordinal);
        return incoming.Select(entry => previous.TryGetValue(entry.Id, out var original)
            ? entry with { RecordedBy = original.RecordedBy, RecordedAt = original.RecordedAt }
            : entry with
            {
                RecordedBy = new EvidenceAuthor(authenticatedUserId),
                RecordedAt = DateTimeOffset.TryParse(entry.RecordedAt, CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal, out _) ? entry.RecordedAt : now.ToString("O")
            }).ToList();
    }
}
