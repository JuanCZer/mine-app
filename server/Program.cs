using Microsoft.EntityFrameworkCore;
using Notes.Api;
using Notes.Api.Auth;
using Notes.Api.Catalogs;
using Notes.Api.Data;
using Notes.Api.Database;
using Notes.Api.HttpSecurity;
using Notes.Api.IdentityAdministration;
using Notes.Api.Models;
using Notes.Api.Swagger;

var provisioning = args.FirstOrDefault() == "provision-user";
var commandArgs = provisioning ? args.Skip(1).ToArray() : args;
var bootstrap = provisioning && commandArgs.Contains("--bootstrap", StringComparer.Ordinal);
var builder = WebApplication.CreateBuilder(provisioning ? [] : args);
if (provisioning) builder.Logging.ClearProviders();
if (bootstrap)
{
    builder.Services.AddSingleton(services =>
        IdentityBootstrapConnectionFactory.CreateFromEnvironment(services.GetRequiredService<IHostEnvironment>()));
    builder.Services.AddDbContext<ApplicationIdentityDbContext>((services, options) =>
        options.UseNpgsql(services.GetRequiredService<Npgsql.NpgsqlDataSource>()));
    builder.Services.AddIdentityPolicy();
    builder.Services.AddScoped<ProvisionUserCommand>();
}
else
{
    builder.Services.AddSingleton<PostgresDataSources>();
    builder.Services.AddPersistedIdentity();
}
if (provisioning)
{
    try
    {
        await using var cli = builder.Build();
        if (!bootstrap) _ = cli.Services.GetRequiredService<PostgresDataSources>();
        await using var scope = cli.Services.CreateAsyncScope();
        var command = scope.ServiceProvider.GetRequiredService<ProvisionUserCommand>();
        Environment.ExitCode = await command.RunAsync(commandArgs, Console.In, Console.Out);
    }
    catch (Exception)
    {
        Console.Error.WriteLine("No se pudo aprovisionar la cuenta. Revise conexión, esquema y permisos administrativos.");
        Environment.ExitCode = 1;
    }
    return;
}

builder.Services.AddSessionAuthentication(builder.Configuration, builder.Environment);
builder.AddHttpSecurity();
builder.AddApplicationCors();
if (builder.Environment.IsDevelopment())
    builder.Services.AddDevelopmentSwagger();
builder.WebHost.UseUrls(builder.Configuration["urls"] ?? "http://localhost:5068");
var catalogProvider = builder.Configuration["Catalogs:Provider"] ?? "PostgreSql";
if (string.Equals(catalogProvider, "InMemory", StringComparison.OrdinalIgnoreCase))
{
    if (!builder.Environment.IsEnvironment("Testing"))
        throw new InvalidOperationException("The in-memory catalog provider is permitted only in the Testing environment.");
    builder.Services.AddSingleton<ICatalogRepository, InMemoryCatalogRepository>();
}
else if (string.Equals(catalogProvider, "PostgreSql", StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddSingleton<ICatalogRepository, PostgresCatalogRepository>();
}
else
{
    throw new InvalidOperationException("Catalogs:Provider must be PostgreSql or InMemory.");
}
builder.Services.AddSingleton<CatalogService>();
var noteProvider = builder.Configuration["Notes:Provider"] ?? "PostgreSql";
if (string.Equals(noteProvider, "Json", StringComparison.OrdinalIgnoreCase))
{
    if (!builder.Environment.IsEnvironment("Testing"))
        throw new InvalidOperationException("The JSON note provider is permitted only in the Testing environment.");
    builder.Services.AddSingleton<NoteStore>();
    builder.Services.AddSingleton<INoteRepository>(services => services.GetRequiredService<NoteStore>());
    builder.Services.AddSingleton<IMapRepository>(services => services.GetRequiredService<NoteStore>());
}
else if (string.Equals(noteProvider, "PostgreSql", StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddSingleton<PostgresNoteRepository>();
    builder.Services.AddSingleton<INoteRepository>(services => services.GetRequiredService<PostgresNoteRepository>());
    builder.Services.AddSingleton<IMapRepository>(services => services.GetRequiredService<PostgresNoteRepository>());
}
else
{
    throw new InvalidOperationException("Notes:Provider must be PostgreSql or Json.");
}
var app = builder.Build();
// Validate transport policy before serving requests.
// Construction creates shared pools but does not open a physical connection.
var dataSources = app.Services.GetRequiredService<PostgresDataSources>();
_ = IdentitySecurityStartupValidator.Validate(builder.Configuration, dataSources);
app.UseHttpSecurity();
app.UseCors();
var serveSpa = app.Configuration.GetValue<bool>("Spa:Enabled");
if (serveSpa)
{
    app.UseWhen(context => !context.Request.Path.StartsWithSegments("/api")
        && !context.Request.Path.StartsWithSegments("/swagger"), branch => branch.UseStaticFiles());
}
// Keep infrastructure details, connection strings and credential material out of HTTP responses.
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
        context.Response.Headers["X-Correlation-ID"] = context.TraceIdentifier;
    if (context.Request.Path.StartsWithSegments("/api/auth")
        || context.Request.Path.StartsWithSegments("/api/admin"))
        IdentityHttpResults.NoStore(context.Response);
    try
    {
        await next(context);
        if (context.Response.StatusCode == StatusCodes.Status401Unauthorized && !context.Response.HasStarted)
            await IdentityHttpResults.WriteErrorAsync(context, StatusCodes.Status401Unauthorized,
                "authentication_required", "Se requiere una sesión activa.");
    }
    catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
    {
        // Kestrel owns the disconnected request. Never attempt to write a 503 to it.
        throw;
    }
    catch (BadHttpRequestException error) when (!context.Response.HasStarted)
    {
        await IdentityHttpResults.WriteErrorAsync(context, error.StatusCode,
            "validation_failed", "Solicitud inválida.");
    }
    catch (UnauthorizedAccessException) when (!context.Response.HasStarted)
    {
        await IdentityHttpResults.WriteErrorAsync(context, StatusCodes.Status401Unauthorized,
            "authentication_required", "Se requiere una sesión activa.");
    }
    catch (Exception failure) when (!context.Response.HasStarted)
    {
        var operation = (context.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText ?? "unmatched";
        var category = failure switch
        {
            TimeoutException or OperationCanceledException => "timeout",
            Npgsql.NpgsqlException or IOException or AuthenticationAuditUnavailableException => "storage",
            _ => "unexpected"
        };
        app.Logger.LogError("API operation failed {Operation} {Category} {StatusCode} {TraceId}",
            operation, category, StatusCodes.Status503ServiceUnavailable, context.TraceIdentifier);
        await IdentityHttpResults.WriteErrorAsync(context, StatusCodes.Status503ServiceUnavailable,
            "service_unavailable", "El servicio no está disponible temporalmente.", traceId: context.TraceIdentifier);
    }
});
if (app.Environment.IsDevelopment())
{
    app.UseDevelopmentSwagger();
}
else
{
    app.Use(async (context, next) =>
    {
        if (context.Request.Path.StartsWithSegments("/swagger"))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        await next(context);
    });
}
app.UseAuthentication();
app.UseMiddleware<RequiredPasswordChangeFilter>();
app.UseAuthorization();
app.UseRateLimiter();

app.MapGet("/api/health", async (HttpContext context) =>
{
    IdentityReadinessResult result;
    var failure = "identity_readiness_unavailable";
    using var deadline = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
    deadline.CancelAfter(TimeSpan.FromSeconds(5));
    try
    {
        var readiness = context.RequestServices.GetRequiredService<IIdentityReadiness>();
        result = await readiness.CheckAsync(deadline.Token);
        if (result.IsReady && string.Equals(noteProvider, "PostgreSql", StringComparison.OrdinalIgnoreCase))
        {
            failure = "incident_schema_unavailable";
            if (!await IncidentReadiness.CheckAsync(dataSources.Primary, deadline.Token))
                result = new(false, failure, Array.Empty<string>());
        }
        if (result.IsReady && string.Equals(catalogProvider, "PostgreSql", StringComparison.OrdinalIgnoreCase))
        {
            failure = "catalog_unavailable";
            await PostgresCatalogRepository.CheckReadinessAsync(dataSources.Catalogs, deadline.Token);
        }
    }
    catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested) { throw; }
    catch (Exception)
    {
        result = new(false, failure, Array.Empty<string>());
    }
    return result.IsReady
        ? Results.Ok(new { status = "ok" })
        : Results.Json(new { status = "unavailable", code = result.Code }, statusCode: StatusCodes.Status503ServiceUnavailable);
}).AllowAnonymous();
app.MapCatalogEndpoints();
app.MapAuthEndpoints();
app.MapIdentityAdministrationEndpoints();
app.MapMapEndpoints();

var notes = app.MapGroup("/api/notes").RequireAuthorization();
notes.AddEndpointFilter<CsrfFilter>();
notes.AddEndpointFilter(async (context, next) =>
{
    try { return await next(context); }
    catch (WorkflowException error) { return Results.Json(new { error = error.Message, code = error.Code, parameters = error.Parameters, issues = error.Issues, issueDetails = error.IssueDetails }, statusCode: error.StatusCode); }
    catch (CatalogUnavailableException) { return Results.Json(new { error = "El servicio de catálogos no está disponible temporalmente.", code = "catalog_unavailable" }, statusCode: StatusCodes.Status503ServiceUnavailable); }
    catch (NoteRepositoryUnavailableException) { return Results.Json(new { error = "El servicio de incidencias no está disponible temporalmente.", code = "incident_service_unavailable" }, statusCode: StatusCodes.Status503ServiceUnavailable); }
});
notes.MapGet("/", async (HttpContext context, INoteRepository store) => Results.Ok(await store.List(CurrentUser.GetRequiredId(context.User).ToString(), context.RequestAborted)));
notes.MapGet("/summaries/page", async (HttpContext context, INoteRepository store, string? q, int? limit, string? after) =>
{
    if (limit is < 1 or > 500 || q is { Length: > 256 } || q?.Contains('\0') == true)
        return Results.BadRequest(new { code = "invalid_request", error = "Filtro o límite inválido." });
    var page = await store.Summaries(CurrentUser.GetRequiredId(context.User).ToString(),
        q?.Trim() ?? "", limit ?? 100, NoteCursor.Decode(after), context.RequestAborted);
    return Results.Ok(page);
});
notes.MapGet("/{id}", async (string id, HttpContext context, INoteRepository store) =>
{
    var note = await store.Get(CurrentUser.GetRequiredId(context.User).ToString(), id, context.RequestAborted);
    return note is null ? Results.NotFound(new { error = "La incidencia no existe.", code = "incident_not_found" }) : Results.Ok(note);
});
notes.MapPost("/", async (HttpContext context, INoteRepository store, NoteInput input) => Invalid(input) is { } error ? Results.BadRequest(new { error = error.Text, code = error.Code, parameters = error.Parameters }) : Results.Ok(await store.Create(CurrentUser.GetRequiredId(context.User).ToString(), input, context.RequestAborted, context.TraceIdentifier)));
notes.MapPut("/{id}", async (string id, HttpContext context, INoteRepository store, NoteInput input) => { if (Invalid(input) is { } error) return Results.BadRequest(new { error = error.Text, code = error.Code, parameters = error.Parameters }); var note = await store.Update(CurrentUser.GetRequiredId(context.User).ToString(), id, input, context.RequestAborted, context.TraceIdentifier); return note is null ? Results.NotFound(new { error = "La incidencia no existe.", code = "incident_not_found" }) : Results.Ok(note); });
notes.MapDelete("/{id}", async (string id, int expectedRevision, HttpContext context, INoteRepository store) => await store.Delete(CurrentUser.GetRequiredId(context.User).ToString(), id, expectedRevision, context.RequestAborted, context.TraceIdentifier) ? Results.NoContent() : Results.NotFound(new { error = "La incidencia no existe.", code = "incident_not_found" }));
notes.MapPut("/{id}/phases/{stage}", async (string id, string stage, SavePhaseRequest request, HttpContext context, INoteRepository store) =>
{
    var note = await store.SavePhase(CurrentUser.GetRequiredId(context.User).ToString(), id, stage, request, context.RequestAborted, context.TraceIdentifier);
    return note is null ? Results.NotFound(new { error = "La incidencia no existe.", code = "incident_not_found" }) : Results.Ok(note);
});
notes.MapPost("/{id}/phases/{stage}/validate", async (string id, string stage, ValidatePhaseRequest request, HttpContext context, INoteRepository store) =>
{
    var note = await store.ValidatePhase(CurrentUser.GetRequiredId(context.User).ToString(), id, stage, request, context.RequestAborted, context.TraceIdentifier);
    return note is null ? Results.NotFound(new { error = "La incidencia no existe.", code = "incident_not_found" }) : Results.Ok(note);
}).RequireAuthorization("CanValidatePhase");
if (serveSpa)
{
    // API and Swagger misses must never be treated as client-side routes.
    app.MapFallback("/api/{**path}", () => Results.NotFound()).RequireAuthorization();
    app.MapFallback("/swagger/{**path}", () => Results.NotFound()).AllowAnonymous();
    app.MapFallback((HttpContext context) =>
    {
        if (!HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method))
        {
            context.Response.Headers.Allow = "GET, HEAD";
            return Results.StatusCode(StatusCodes.Status405MethodNotAllowed);
        }
        var index = Path.Combine(context.RequestServices.GetRequiredService<IWebHostEnvironment>().WebRootPath ?? string.Empty, "index.html");
        return File.Exists(index) ? TypedResults.PhysicalFile(index, "text/html") : Results.NotFound();
    }).AllowAnonymous();
}
app.Run();

static ApiMessage? Invalid(NoteInput input)
{
    if (string.IsNullOrWhiteSpace(input.Title) || input.Title.Length > 120)
        return new("incident_title_invalid", "El identificador de la incidencia es obligatorio y admite hasta 120 caracteres.");
    if (string.IsNullOrWhiteSpace(input.Content) || input.Content.Length > 10000)
        return new("incident_description_invalid", "La descripción del indicio es obligatoria y admite hasta 10000 caracteres.");
    if (string.IsNullOrWhiteSpace(input.State) || input.State.Length > 100)
        return new("incident_area_invalid", "El área o corredor de interés es obligatorio y admite hasta 100 caracteres.");
    if (input.Altitude is null || !double.IsFinite(input.Altitude.Value) || Math.Abs(input.Altitude.Value) > 90)
        return new("latitude_invalid", "La latitud debe estar entre -90 y 90.");
    if (input.Longitude is null || !double.IsFinite(input.Longitude.Value) || Math.Abs(input.Longitude.Value) > 180)
        return new("longitude_invalid", "La longitud debe estar entre -180 y 180.");
    return null;
}
