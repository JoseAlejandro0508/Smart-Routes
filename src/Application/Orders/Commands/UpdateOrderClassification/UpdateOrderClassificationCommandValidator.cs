using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.Orders.Commands.UpdateOrderClassification;

/// <summary>Defines the input constraints for reclassifying an order.</summary>
public class UpdateOrderClassificationCommandValidator : AbstractValidator<UpdateOrderClassificationCommand>
{
    /// <summary>At least one classification field must be present and both destination forms are exclusive.</summary>
    public UpdateOrderClassificationCommandValidator()
    {
        RuleFor(command => command.Id)
            .GreaterThan(0);

        RuleFor(command => command.DeliveryType)
            .Must(value => !value.HasValue || Enum.IsDefined(value.Value));

        RuleFor(command => command.Priority)
            .Must(value => !value.HasValue || Enum.IsDefined(value.Value));

        RuleFor(command => command)
            .Must(command => command.DeliveryType.HasValue
                || command.Priority.HasValue
                || command.StopId.HasValue
                || command.Stop is not null)
            .OverridePropertyName("Classification")
            .WithMessage("Provide at least one field to reclassify.");

        RuleFor(command => command)
            .Must(command => !(command.StopId.HasValue && command.Stop is not null))
            .OverridePropertyName("Stop")
            .WithMessage("Provide either an existing StopId or stop details, not both.");

        RuleFor(command => command.StopId)
            .GreaterThan(0)
            .When(command => command.StopId.HasValue);

        When(command => command.Stop is not null, () =>
        {
            RuleFor(command => command.Stop!.Address)
                .NotEmpty()
                .MaximumLength(300);

            RuleFor(command => command.Stop!.ZoneId)
                .GreaterThan(0);
        });
    }
}
