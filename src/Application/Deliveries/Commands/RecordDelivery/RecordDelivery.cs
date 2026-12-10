using FluentValidation.Results;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;
using AppValidationException = Smart_Routes.Application.Common.Exceptions.ValidationException;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Deliveries.Commands.RecordDelivery;

/// <summary>Records the delivery attempt of an order in a route of the current delivery person (RF-13).</summary>
[Authorize(Roles = Roles.DeliveryPerson)]
public record RecordDeliveryCommand : IRequest<AssignedStopDto>
{
    /// <summary>Route being executed; taken from the URL.</summary>
    public int RouteId { get; init; }

    /// <summary>Order of the route; taken from the URL.</summary>
    public int OrderId { get; init; }

    /// <summary>Result of the attempt.</summary>
    public DeliveryResult Result { get; init; }

    /// <summary>Date of the attempt; the current time if it is not sent.</summary>
    public DateTimeOffset? DeliveredAt { get; init; }

    /// <summary>Observations; required when the delivery fails.</summary>
    public string? Observations { get; init; }
}

/// <summary>Checks the route, the order and the dates, and saves the record with the new order status.</summary>
public class RecordDeliveryCommandHandler : IRequestHandler<RecordDeliveryCommand, AssignedStopDto>
{
    // The clock of the delivery person's device can be slightly ahead of the server's.
    private static readonly TimeSpan ClockTolerance = TimeSpan.FromMinutes(5);

    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IOutboxWriter _outbox;
    private readonly TimeProvider _timeProvider;

    /// <summary>Creates the handler.</summary>
    public RecordDeliveryCommandHandler(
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

    /// <inheritdoc />
    public async Task<AssignedStopDto> Handle(RecordDeliveryCommand request, CancellationToken cancellationToken)
    {
        var route = await _context.Routes
            .Include(r => r.Reviews)
            .FirstOrDefaultAsync(r => r.Id == request.RouteId, cancellationToken)
            ?? throw new NotFoundException(request.RouteId.ToString(), nameof(Route));

        if (route.DeliveryPersonId != _user.Id)
        {
            throw new ForbiddenAccessException();
        }

        var routeOrder = await _context.RouteOrders
            .Include(ro => ro.Order).ThenInclude(o => o.Stop).ThenInclude(s => s.Zone)
            .Include(ro => ro.DeliveryRecord)
            .Include(ro => ro.Rescheduling)
            .FirstOrDefaultAsync(ro => ro.RouteId == request.RouteId && ro.OrderId == request.OrderId, cancellationToken)
            ?? throw new NotFoundException(request.OrderId.ToString(), nameof(Order));

        if (routeOrder.DeliveryRecord is not null)
        {
            throw AlreadyRecorded();
        }

        if (RouteStatusRules.From(route.Reviews) != RouteStatus.Approved)
        {
            throw Invalid(nameof(request.RouteId), "Solo se pueden registrar entregas en rutas aprobadas.");
        }

        if (request.Result == DeliveryResult.Successful && routeOrder.Rescheduling is not null)
        {
            throw Invalid(nameof(request.Result), "El pedido tiene una solicitud de reprogramación: la entrega solo puede registrarse como fallida.");
        }

        if (routeOrder.Rescheduling?.Status == ReschedulingStatus.Resolved)
        {
            throw Invalid(nameof(request.OrderId), "La reprogramación del pedido ya fue resuelta: el pedido ya no se entrega en esta ruta.");
        }

        var now = _timeProvider.GetUtcNow();
        var deliveredAt = request.DeliveredAt ?? now;
        var approvedAt = route.Reviews.Max(r => r.Created);

        if (deliveredAt > now + ClockTolerance)
        {
            throw Invalid(nameof(request.DeliveredAt), "La fecha de entrega no puede ser futura.");
        }

        if (deliveredAt < DeliveryRules.EarliestDelivery(route.ScheduledDate, approvedAt))
        {
            throw Invalid(nameof(request.DeliveredAt), "La entrega no puede ser anterior al día programado de la ruta ni a su aprobación.");
        }

        if (deliveredAt > routeOrder.Rescheduling?.RequestDate)
        {
            throw Invalid(nameof(request.DeliveredAt), "El pedido ya tiene una solicitud de reprogramación: el intento de entrega no puede ser posterior a ella.");
        }

        var record = new DeliveryRecord
        {
            RouteId = request.RouteId,
            OrderId = request.OrderId,
            DeliveredAt = deliveredAt,
            Result = request.Result,
            Observations = string.IsNullOrWhiteSpace(request.Observations) ? null : request.Observations.Trim()
        };
        _context.DeliveryRecords.Add(record);

        // After a failed attempt the order stays in route until a coordinator resolves its rescheduling (RF-15).
        routeOrder.Order.Status = request.Result == DeliveryResult.Successful ? OrderStatus.Delivered : OrderStatus.InRoute;

        // Operational state (issue #19): the stop status is derived from every order consolidated
        // there in this route. It travels through the outbox in the same transaction as the record.
        var stopOrders = await _context.RouteOrders
            .Where(ro => ro.RouteId == request.RouteId && ro.Order.StopId == routeOrder.Order.StopId)
            .Select(ro => new
            {
                ro.OrderId,
                Recorded = ro.DeliveryRecord != null,
                Successful = ro.DeliveryRecord != null && ro.DeliveryRecord.Result == DeliveryResult.Successful
            })
            .ToListAsync(cancellationToken);

        var ordersAtStop = stopOrders
            .Select(order => order.OrderId == request.OrderId
                ? new { order.OrderId, Recorded = true, Successful = request.Result == DeliveryResult.Successful }
                : order)
            .ToList();

        var allRecorded = ordersAtStop.All(order => order.Recorded);
        var anyFailed = ordersAtStop.Any(order => order.Recorded && !order.Successful);
        var stopStatus = !allRecorded
            ? StopStatus.InProgress
            : anyFailed
                ? StopStatus.Failed
                : StopStatus.Completed;

        _outbox.EnqueueStopState(new StopOperationalState(
            routeOrder.Order.StopId,
            request.RouteId,
            stopStatus,
            ordersAtStop.Select(order => order.OrderId).OrderBy(id => id).ToList(),
            GeoPoint.From(routeOrder.Order.Stop.X, routeOrder.Order.Stop.Y),
            now));

        try
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Two requests at the same time: the unique index rejects the second one.
            if (await _context.DeliveryRecords.AsNoTracking().AnyAsync(
                    d => d.RouteId == request.RouteId && d.OrderId == request.OrderId, cancellationToken))
            {
                throw AlreadyRecorded();
            }

            throw;
        }

        return AssignedStopDto.From(routeOrder.Order, record);
    }

    private static ConflictException AlreadyRecorded() => new("Esta entrega ya fue registrada.");

    private static AppValidationException Invalid(string property, string message) =>
        new(new[] { new ValidationFailure(property, message) });
}
