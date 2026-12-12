using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;
using AppValidationException = Smart_Routes.Application.Common.Exceptions.ValidationException;

namespace Smart_Routes.Application.Deliveries.Commands.UpdateDeliveryPersonAvailability;

/// <summary>Reports the delivery person's availability and location, and optionally the status of
/// the stop they are serving. Both are applied together as an atomic operational update (issue #19).</summary>
[Authorize(Roles = Roles.DeliveryPerson)]
public record UpdateDeliveryPersonAvailabilityCommand : IRequest
{
    /// <summary>Whether the delivery person can receive a new stop.</summary>
    public bool IsAvailable { get; init; }

    /// <summary>Longitude of the last known position, or null when unknown.</summary>
    public double? Longitude { get; init; }

    /// <summary>Latitude of the last known position, or null when unknown.</summary>
    public double? Latitude { get; init; }

    /// <summary>Stop the delivery person is serving right now, if any.</summary>
    public int? StopId { get; init; }

    /// <summary>Route the stop belongs to. Required when <see cref="StopId"/> is provided.</summary>
    public int? RouteId { get; init; }

    /// <summary>Current status of the stop. Required when <see cref="StopId"/> is provided.</summary>
    public Smart_Routes.Domain.Enums.StopStatus? StopStatus { get; init; }
}

/// <summary>Validates the command and queues the compound operational update in the outbox.</summary>
public class UpdateDeliveryPersonAvailabilityCommandHandler : IRequestHandler<UpdateDeliveryPersonAvailabilityCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IOutboxWriter _outbox;
    private readonly TimeProvider _timeProvider;

    public UpdateDeliveryPersonAvailabilityCommandHandler(
        IApplicationDbContext context,
        IUser user,
        IOutboxWriter outbox,
        TimeProvider timeProvider)
    {
        _context = context;
        _user = user;
        _outbox = outbox;
        _timeProvider = timeProvider;
    }

    public async Task Handle(UpdateDeliveryPersonAvailabilityCommand request, CancellationToken cancellationToken)
    {
        var deliveryPersonId = _user.Id
            ?? throw new ForbiddenAccessException();

        var now = _timeProvider.GetUtcNow();
        var location = GeoPoint.From(request.Longitude, request.Latitude);

        var availability = new DeliveryAvailability(
            deliveryPersonId,
            request.IsAvailable,
            location,
            now);

        var stop = BuildStopState(request, now);

        var update = new OperationalUpdate(
            Guid.NewGuid().ToString(),
            availability,
            stop);

        _outbox.EnqueueOperationalUpdate(update);
        await _context.SaveChangesAsync(cancellationToken);
    }

    private static StopOperationalState? BuildStopState(UpdateDeliveryPersonAvailabilityCommand request, DateTimeOffset now)
    {
        if (request.StopId is not null)
        {
            if (request.RouteId is null || request.StopStatus is null)
            {
                throw new AppValidationException(
                    new[]
                    {
                        new FluentValidation.Results.ValidationFailure(
                            nameof(request.StopId),
                            "RouteId and StopStatus are required when StopId is provided.")
                    });
            }

            var location = GeoPoint.From(request.Longitude, request.Latitude);
            return new StopOperationalState(
                request.StopId.Value,
                request.RouteId.Value,
                request.StopStatus.Value,
                Array.Empty<int>(),
                location,
                now);
        }

        // No stop reported: the compound update only changes the availability.
        return null;
    }
}
