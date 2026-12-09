using Smart_Routes.Application.Orders.Commands.UpdateOrderClassification;
using Smart_Routes.Domain.Enums;
using NUnit.Framework;
using Shouldly;

namespace Smart_Routes.Application.UnitTests.Orders;

/// <summary>Input constraints of the order reclassification.</summary>
public class UpdateOrderClassificationCommandValidatorTests
{
    private readonly UpdateOrderClassificationCommandValidator _validator = new();

    [Test]
    public void PriorityOnlyPassesValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 7,
            Priority = OrderPriority.Urgent
        });

        result.IsValid.ShouldBeTrue();
    }

    [Test]
    public void StopDetailsOnlyPassesValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 7,
            Stop = new UpdateOrderClassificationStop("12 Main Street", 5)
        });

        result.IsValid.ShouldBeTrue();
    }

    [Test]
    public void AnEmptyClassificationFailsValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand { Id = 7 });

        result.IsValid.ShouldBeFalse();
        result.Errors.ShouldContain(error =>
            error.PropertyName == "Classification" &&
            error.ErrorMessage.Contains("at least one", StringComparison.OrdinalIgnoreCase));
    }

    [Test]
    public void StopIdAndStopDetailsTogetherFailValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 7,
            StopId = 12,
            Stop = new UpdateOrderClassificationStop("12 Main Street", 5)
        });

        result.IsValid.ShouldBeFalse();
        result.Errors.ShouldContain(error => error.PropertyName == "Stop");
    }

    [Test]
    public void NonPositiveStopIdFailsValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 7,
            StopId = 0
        });

        result.IsValid.ShouldBeFalse();
        result.Errors.ShouldContain(error => error.PropertyName == nameof(UpdateOrderClassificationCommand.StopId));
    }

    [Test]
    public void StopWithoutAddressOrZoneFailsValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 7,
            Stop = new UpdateOrderClassificationStop(" ", 0)
        });

        result.IsValid.ShouldBeFalse();
        result.Errors.ShouldContain(error =>
            error.PropertyName == $"{nameof(UpdateOrderClassificationCommand.Stop)}.Address");
        result.Errors.ShouldContain(error =>
            error.PropertyName == $"{nameof(UpdateOrderClassificationCommand.Stop)}.ZoneId");
    }

    [Test]
    public void UndefinedDeliveryTypeFailsValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 7,
            DeliveryType = (DeliveryType)99
        });

        result.IsValid.ShouldBeFalse();
    }

    [Test]
    public void NonPositiveOrderIdFailsValidation()
    {
        var result = _validator.Validate(new UpdateOrderClassificationCommand
        {
            Id = 0,
            Priority = OrderPriority.Low
        });

        result.IsValid.ShouldBeFalse();
        result.Errors.ShouldContain(error => error.PropertyName == nameof(UpdateOrderClassificationCommand.Id));
    }
}
