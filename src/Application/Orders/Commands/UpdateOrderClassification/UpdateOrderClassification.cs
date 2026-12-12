using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.Orders.Commands.UpdateOrderClassification;

/// <summary>
/// RF-07: command that reclassifies an order entered by the current coordinator. Only pending orders
/// can be reclassified, because the classification of an order that already belongs to a route is
/// frozen by the parameters the route was generated with.
/// </summary>
[Authorize(Roles = Roles.LogisticsCoordinator)]
public record UpdateOrderClassificationCommand : IRequest<int>
{
    /// <summary>Identifier of the order to reclassify.</summary>
    public int Id { get; init; }

    /// <summary>New delivery type; when absent it is not changed.</summary>
    public DeliveryType? DeliveryType { get; init; }

    /// <summary>New priority; when absent it is not changed.</summary>
    public OrderPriority? Priority { get; init; }

    /// <summary>New destination stop when it already exists.</summary>
    public int? StopId { get; init; }

    /// <summary>New destination stop to find or register using its address and zone.</summary>
    public UpdateOrderClassificationStop? Stop { get; init; }
}

/// <summary>Destination details submitted when the order changes its zone or address.</summary>
public sealed record UpdateOrderClassificationStop(string Address, int ZoneId);

/// <summary>
/// Reclassifies a pending order of the coordinator who entered it. The zone is not stored on the
/// order: changing it means changing the destination stop, so the coverage of the center and the
/// duplicate-prevention key are validated again.
/// </summary>
public class UpdateOrderClassificationCommandHandler : IRequestHandler<UpdateOrderClassificationCommand, int>
{
    private readonly IOrderRepository _orderRepository;
    private readonly IUser _user;

    /// <summary>Creates the handler.</summary>
    public UpdateOrderClassificationCommandHandler(IOrderRepository orderRepository, IUser user)
    {
        _orderRepository = orderRepository;
        _user = user;
    }

    /// <inheritdoc />
    public async Task<int> Handle(UpdateOrderClassificationCommand request, CancellationToken cancellationToken)
    {
        var coordinatorId = _user.Id ?? throw new UnauthorizedAccessException();

        var order = await _orderRepository.GetByIdAsync(request.Id, cancellationToken)
            ?? throw new NotFoundException(request.Id.ToString(), nameof(Order));

        if (order.EntryCoordinatorId != coordinatorId)
        {
            throw new ForbiddenAccessException();
        }

        if (order.Status != OrderStatus.Pending)
        {
            throw new ConflictException("Only pending orders can be reclassified.");
        }

        var changesStop = request.StopId.HasValue || request.Stop is not null;
        var stop = order.Stop;
        string? normalizedAddress = null;

        if (request.StopId.HasValue)
        {
            stop = await _orderRepository.GetStopByIdAsync(request.StopId.Value, cancellationToken)
                ?? throw new NotFoundException(request.StopId.Value.ToString(), nameof(Stop));
        }
        else if (request.Stop is not null)
        {
            normalizedAddress = request.Stop.Address.Trim();
            stop = await _orderRepository.GetStopByAddressAndZoneAsync(
                    normalizedAddress,
                    request.Stop.ZoneId,
                    cancellationToken)
                ?? new Stop { Address = normalizedAddress, ZoneId = request.Stop.ZoneId };
        }

        if (changesStop)
        {
            var centerCoversStop = await _orderRepository.DoesCenterCoverZoneAsync(
                order.DistributionCenterId,
                stop.ZoneId,
                cancellationToken);

            if (!centerCoversStop)
            {
                throw new Smart_Routes.Application.Common.Exceptions.ValidationException(
                [new FluentValidation.Results.ValidationFailure(
                    request.StopId.HasValue ? nameof(request.StopId) : nameof(request.Stop),
                    "The selected stop is outside the distribution center's coverage.")]);
            }
        }

        var deliveryType = request.DeliveryType ?? order.DeliveryType;
        var priority = request.Priority ?? order.Priority;

        var duplicateExists = await _orderRepository.ExistsOutsideOrderAsync(
            order.Id,
            order.DistributionCenterId,
            stop.Id,
            deliveryType,
            order.Description,
            order.EntryDate,
            cancellationToken);

        if (duplicateExists)
        {
            throw new ConflictException("An order with the same center, stop, delivery type, description and entry date already exists.");
        }

        order.DeliveryType = deliveryType;
        order.Priority = priority;

        if (changesStop)
        {
            order.StopId = stop.Id;
            order.Stop = stop;
        }

        try
        {
            await _orderRepository.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            var duplicateStop = stop.Id == 0 && normalizedAddress is not null
                ? await _orderRepository.GetStopByAddressAndZoneAsync(normalizedAddress, stop.ZoneId, cancellationToken)
                : stop;
            var duplicateCreatedConcurrently = duplicateStop is not null
                && await _orderRepository.ExistsOutsideOrderAsync(
                    order.Id,
                    order.DistributionCenterId,
                    duplicateStop.Id,
                    deliveryType,
                    order.Description,
                    order.EntryDate,
                    cancellationToken);

            if (duplicateCreatedConcurrently)
            {
                throw new ConflictException("An order with the same center, stop, delivery type, description and entry date already exists.");
            }

            throw;
        }

        return order.Id;
    }
}
