namespace Smart_Routes.Web.Sms;

/// <summary>Envío de SMS transaccionales (códigos de verificación).</summary>
public interface ISmsDelivery
{
    /// <summary>Envía un SMS al número indicado en formato internacional.</summary>
    Task SendAsync(string phoneNumber, string message, CancellationToken cancellationToken = default);
}
