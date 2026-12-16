using Smart_Routes.Application.Common.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Smart_Routes.Web.Infrastructure;

/// <summary>
/// Converts well-known application exceptions into RFC 9110-compliant <see cref="ProblemDetails"/> responses,
/// mapping <see cref="ValidationException"/> → 400, <see cref="NotFoundException"/> → 404,
/// <see cref="UnauthorizedAccessException"/> → 401, and <see cref="ForbiddenAccessException"/> → 403.
/// Unrecognised exceptions are not handled and fall through to the default middleware.
/// </summary>
/// <remarks>
/// Database errors raised by the integrity triggers or by the unique indexes become a 409 Conflict
/// with the message of the trigger, so a rule enforced in PostgreSQL is reported like any other
/// conflict instead of a 500.
/// </remarks>
public class ProblemDetailsExceptionHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var (statusCode, problemDetails) = exception switch
        {
            ValidationException ve => (StatusCodes.Status400BadRequest, (ProblemDetails)new ValidationProblemDetails(ve.Errors)
            {
                Status = StatusCodes.Status400BadRequest,
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.1"
            }),
            // Some handlers throw FluentValidation's exception (it is a global using in Application);
            // it is a validation error too, so it is a 400 and not an unhandled 500.
            FluentValidation.ValidationException fve => (StatusCodes.Status400BadRequest, (ProblemDetails)new ValidationProblemDetails(ToErrors(fve))
            {
                Status = StatusCodes.Status400BadRequest,
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.1"
            }),
            NotFoundException ne => (StatusCodes.Status404NotFound, new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.5",
                Title = "The specified resource was not found.",
                Detail = ne.Message
            }),
            ConflictException ce => (StatusCodes.Status409Conflict, new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.10",
                Title = "Conflict",
                Detail = ce.Message
            }),
            // Integrity trigger (report 3.1-3.3): RAISE EXCEPTION in PL/pgSQL with an "SR" SQLSTATE.
            DbUpdateException { InnerException: PostgresException pg } when pg.SqlState.StartsWith("SR", StringComparison.Ordinal) =>
                (StatusCodes.Status409Conflict, new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Type = "https://tools.ietf.org/html/rfc9110#section-15.5.10",
                    Title = "Conflict",
                    Detail = pg.MessageText.Trim()
                }),
            // Unique index (duplicate prevention of orders, one record per order-in-route, ...).
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } } =>
                (StatusCodes.Status409Conflict, new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Type = "https://tools.ietf.org/html/rfc9110#section-15.5.10",
                    Title = "Conflict",
                    Detail = "Ya existe un registro con los mismos datos (restricción de unicidad)."
                }),
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Unauthorized",
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.2"
            }),
            ForbiddenAccessException => (StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Forbidden",
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.4"
            }),
            _ => (-1, null)
        };

        if (problemDetails is null) return false;

        httpContext.Response.StatusCode = statusCode;
        // Serialized with its runtime type: as ProblemDetails, a ValidationProblemDetails would lose its "errors" list.
        await httpContext.Response.WriteAsJsonAsync(problemDetails, problemDetails.GetType(), cancellationToken);
        return true;
    }

    /// <summary>
    /// Groups FluentValidation failures by property. An exception built only with a message
    /// has no failures, so its message is returned under an empty key.
    /// </summary>
    private static IDictionary<string, string[]> ToErrors(FluentValidation.ValidationException exception)
    {
        if (!exception.Errors.Any())
        {
            return new Dictionary<string, string[]> { [string.Empty] = [exception.Message] };
        }

        return exception.Errors
            .GroupBy(failure => failure.PropertyName, failure => failure.ErrorMessage)
            .ToDictionary(group => group.Key, group => group.ToArray());
    }
}
