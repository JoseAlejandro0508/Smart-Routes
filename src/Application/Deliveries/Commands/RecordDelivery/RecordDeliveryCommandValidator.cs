using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.Deliveries.Commands.RecordDelivery;

/// <summary>Validates the data that does not depend on the database.</summary>
public class RecordDeliveryCommandValidator : AbstractValidator<RecordDeliveryCommand>
{
    public RecordDeliveryCommandValidator()
    {
        RuleFor(x => x.RouteId).GreaterThan(0);
        RuleFor(x => x.OrderId).GreaterThan(0);
        RuleFor(x => x.Result).IsInEnum();
        RuleFor(x => x.Observations).MaximumLength(1000);
        RuleFor(x => x.Observations)
            .NotEmpty()
            .When(x => x.Result == DeliveryResult.Failed)
            .WithMessage("Indica el motivo de la entrega fallida.");
    }
}
