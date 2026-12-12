using System.Net.Http.Headers;
using System.Text;
using Microsoft.Extensions.Options;

namespace Smart_Routes.Web.Sms;

/// <summary>Envía SMS con la API REST de Twilio (sin SDK adicional).</summary>
public sealed class TwilioSmsSender(
    IHttpClientFactory httpClientFactory,
    IOptions<SmsOptions> options,
    ILogger<TwilioSmsSender> logger) : ISmsDelivery
{
    public async Task SendAsync(string phoneNumber, string message, CancellationToken cancellationToken = default)
    {
        var settings = options.Value;
        var client = httpClientFactory.CreateClient(nameof(TwilioSmsSender));

        var credentials = Convert.ToBase64String(
            Encoding.UTF8.GetBytes($"{settings.AccountSid}:{settings.AuthToken}"));

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"https://api.twilio.com/2010-04-01/Accounts/{settings.AccountSid}/Messages.json")
        {
            Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["To"] = phoneNumber,
                ["From"] = settings.From,
                ["Body"] = message
            })
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);

        using var response = await client.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var detail = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new InvalidOperationException(
                $"Twilio respondió {(int)response.StatusCode} al enviar el SMS: {detail}");
        }

        logger.LogInformation("SMS enviado a {Phone}.", phoneNumber);
    }
}
