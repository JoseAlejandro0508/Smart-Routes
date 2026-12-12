using MediatR;
using Smart_Routes.Application.Common.Behaviours;
using Smart_Routes.Application.Common.Interfaces;
using Microsoft.Extensions.Logging;
using Moq;
using NUnit.Framework;

namespace Smart_Routes.Application.UnitTests.Common.Behaviours;

public class RequestLoggerTests
{
    private Mock<ILogger<SampleRequest>> _logger = null!;
    private Mock<IUser> _user = null!;
    private Mock<IIdentityService> _identityService = null!;

    /// <summary>Request of the test: the logging behaviour is generic and only needs one.</summary>
    /// <remarks>It must be public: Moq creates a proxy of <see cref="ILogger{T}"/> for it.</remarks>
    public sealed record SampleRequest : IRequest<int>;

    [SetUp]
    public void Setup()
    {
        _logger = new Mock<ILogger<SampleRequest>>();
        _user = new Mock<IUser>();
        _identityService = new Mock<IIdentityService>();
    }

    [Test]
    public async Task ShouldCallGetUserNameAsyncOnceIfAuthenticated()
    {
        _user.Setup(x => x.Id).Returns(Guid.NewGuid().ToString());

        var requestLogger = new LoggingBehaviour<SampleRequest>(_logger.Object, _user.Object, _identityService.Object);

        await requestLogger.Process(new SampleRequest(), new CancellationToken());

        _identityService.Verify(i => i.GetUserNameAsync(It.IsAny<string>()), Times.Once);
    }

    [Test]
    public async Task ShouldNotCallGetUserNameAsyncOnceIfUnauthenticated()
    {
        var requestLogger = new LoggingBehaviour<SampleRequest>(_logger.Object, _user.Object, _identityService.Object);

        await requestLogger.Process(new SampleRequest(), new CancellationToken());

        _identityService.Verify(i => i.GetUserNameAsync(It.IsAny<string>()), Times.Never);
    }
}
