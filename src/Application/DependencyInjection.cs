using System.Reflection;
using Smart_Routes.Application.Common.Behaviours;
using Smart_Routes.Domain.Factories;
using Smart_Routes.Domain.Services;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Reports;
using Smart_Routes.Application.Reports.Definitions;
using Smart_Routes.Application.Routes.Services;
using Microsoft.Extensions.Hosting;

namespace Microsoft.Extensions.DependencyInjection;

public static class DependencyInjection
{
    public static void AddApplicationServices(this IHostApplicationBuilder builder)
    {
        builder.Services.AddAutoMapper(cfg => 
            cfg.AddMaps(Assembly.GetExecutingAssembly()));

        builder.Services.AddSingleton<OrderFactory>();

        builder.Services.AddSingleton<IRouteBalanceMetricStrategy, OrderCountStrategy>();
        builder.Services.AddSingleton<IRouteBalanceMetricStrategy, DeliveryTypeProportionStrategy>();
        builder.Services.AddSingleton<IRouteBalanceMetricStrategy, ZoneCountStrategy>();
        builder.Services.AddSingleton<IRouteBalanceMetricStrategy, TotalWeightStrategy>();
        builder.Services.AddSingleton<IRouteBalanceMetricStrategy, StopCountStrategy>();
        builder.Services.AddSingleton<RouteBalanceMetricCalculator>();
        builder.Services.AddSingleton<RouteBalanceParameterEvaluator>();
        builder.Services.AddSingleton<RouteOrderSelector>();
        builder.Services.AddSingleton<IStopSequencingStrategy, NearestNeighborTwoOptSequencer>();
        builder.Services.AddScoped<RouteCandidateLoader>();
        builder.Services.AddScoped<StopLocator>();
        builder.Services.AddScoped<RouteItineraryPlanner>();
        builder.Services.AddScoped<IRouteGenerator, RouteGenerator>();

        builder.Services.AddScoped<IReport, GeneratedRoutesReport>();
        builder.Services.AddScoped<IReport, ValidatedRoutesReport>();
        builder.Services.AddScoped<IReport, ManagedOrdersReport>();
        builder.Services.AddScoped<IReport, DeliveryPerformanceReport>();
        builder.Services.AddScoped<IReport, CenterComparisonReport>();
        builder.Services.AddScoped<IReport, PriorityCorrelationReport>();

        builder.Services.AddValidatorsFromAssembly(Assembly.GetExecutingAssembly());

        builder.Services.AddMediatR(cfg => {
            cfg.RegisterServicesFromAssembly(Assembly.GetExecutingAssembly());
            cfg.AddOpenRequestPreProcessor(typeof(LoggingBehaviour<>));
            cfg.AddOpenBehavior(typeof(UnhandledExceptionBehaviour<,>));
            cfg.AddOpenBehavior(typeof(AuthorizationBehaviour<,>));
            cfg.AddOpenBehavior(typeof(ValidationBehaviour<,>));
            cfg.AddOpenBehavior(typeof(PerformanceBehaviour<,>));
        });
    }
}
