using Npgsql;

namespace Notes.Api.Database;

internal static class IncidentReadiness
{
    // Use the same role and pool as incident reads/writes. No schema changes or test writes on a probe.
    public static async Task<bool> CheckAsync(NpgsqlDataSource source, CancellationToken cancellationToken)
    {
        await using var command = source.CreateCommand("""
            SELECT has_function_privilege(current_user,
                       to_regprocedure('app.lock_catalog_option(text,text,text)'), 'EXECUTE')
                AND (SELECT count(*) = 2
                     FROM pg_attribute a
                     WHERE a.attrelid IN (to_regclass('app.phase_indications'), to_regclass('app.phase_surveillance'))
                       AND a.attname = 'event_time_zone' AND NOT a.attisdropped
                       AND has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
                       AND has_column_privilege(current_user, a.attrelid, a.attnum, 'UPDATE'))
                AND (SELECT count(*) = 12
                     FROM pg_attribute a
                     WHERE ((a.attrelid = to_regclass('app.phase_indications')
                             AND a.attname IN ('flight_duration_min', 'payload_lb', 'mission_speed_mph',
                                               'lidar_point_rate', 'wind_knots', 'surface_variation_mm', 'depression_depth_cm'))
                         OR (a.attrelid = to_regclass('app.phase_reconnaissance')
                             AND a.attname IN ('magnetic_reading_nt', 'gpr_depth_cm', 'rtk_accuracy_cm', 'localization_accuracy_cm'))
                         OR (a.attrelid = to_regclass('app.phase_mitigation') AND a.attname = 'safety_margin_m'))
                       AND a.atttypid = 'numeric'::regtype AND a.atttypmod = -1 AND NOT a.attisdropped)
            """);
        command.CommandTimeout = 3;
        return await command.ExecuteScalarAsync(cancellationToken) is true;
    }
}
