namespace Smart_Routes.Application.DistributionCenters.Queries.GetByFilter;

public class GetByFilterQueryValidator : AbstractValidator<GetByFilterQuery>
{
    public GetByFilterQueryValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).When(x => x.Id.HasValue);
        RuleFor(x => x.ZoneId).GreaterThan(0).When(x => x.ZoneId.HasValue);
        RuleFor(x => x.RouteId).GreaterThan(0).When(x => x.RouteId.HasValue);
        RuleFor(x => x.OrderId).GreaterThan(0).When(x => x.OrderId.HasValue);
        RuleFor(x => x.Name).MaximumLength(200).When(x => !string.IsNullOrWhiteSpace(x.Name));
        RuleFor(x => x.LogisticsProgram).MaximumLength(200).When(x => !string.IsNullOrWhiteSpace(x.LogisticsProgram));
    }
}
