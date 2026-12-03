namespace Smart_Routes.Application.Reschedulings.Commands.CreateRescheduling;

/// <summary>Validates the data that does not depend on the database.</summary>
public class CreateReschedulingCommandValidator : AbstractValidator<CreateReschedulingCommand>
{
    public CreateReschedulingCommandValidator()
    {
        RuleFor(x => x.RouteId).GreaterThan(0);
        RuleFor(x => x.OrderId).GreaterThan(0);
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(500);
        RuleFor(x => x.ResolverCoordinatorId).NotEmpty().MaximumLength(450);
    }
}
