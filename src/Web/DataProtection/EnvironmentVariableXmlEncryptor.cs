using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection.XmlEncryption;

namespace Smart_Routes.Web.DataProtection;

/// <summary>
/// Encripta las claves de ASP.NET Core DataProtection usando una clave maestra
/// provista por variable de entorno (<c>DATA_PROTECTION_MASTER_KEY</c>).
/// Así las claves de protección sobreviven a un redeploy del contenedor en Render
/// (que no persiste el disco) y no se invalidan las cookies de sesión en cada despliegue.
/// </summary>
public sealed class EnvironmentVariableXmlEncryptor : IXmlEncryptor
{
    internal const string EnvVarName = "DATA_PROTECTION_MASTER_KEY";

    public EncryptedXmlInfo Encrypt(XElement plaintextElement)
    {
        var keyString = Environment.GetEnvironmentVariable(EnvVarName);
        if (string.IsNullOrWhiteSpace(keyString))
        {
            throw new InvalidOperationException(
                $"Environment variable '{EnvVarName}' is required to encrypt DataProtection keys. " +
                "Set it in Render (Environment → Add variable) or run without key encryption (keys will be ephemeral).");
        }

        using var rng = RandomNumberGenerator.Create();
        var iv = new byte[16];
        rng.GetBytes(iv);

        using var aes = Aes.Create();
        aes.Key = DeriveKey(keyString);
        aes.IV = iv;

        var plaintextBytes = Encoding.UTF8.GetBytes(plaintextElement.ToString(SaveOptions.DisableFormatting));
        using var encryptor = aes.CreateEncryptor();
        var ciphertext = encryptor.TransformFinalBlock(plaintextBytes, 0, plaintextBytes.Length);

        var encryptedElement = new XElement(
            "encryptedKey",
            new XElement("ciphertext", Convert.ToBase64String(ciphertext)),
            new XElement("iv", Convert.ToBase64String(iv)));

        return new EncryptedXmlInfo(encryptedElement, typeof(EnvironmentVariableXmlDecryptor));
    }

    internal static byte[] DeriveKey(string keyString)
    {
        using var sha256 = SHA256.Create();
        return sha256.ComputeHash(Encoding.UTF8.GetBytes(keyString));
    }
}

/// <summary>Descifra los elementos XML producidos por <see cref="EnvironmentVariableXmlEncryptor"/>.</summary>
public sealed class EnvironmentVariableXmlDecryptor : IXmlDecryptor
{
    public XElement Decrypt(XElement encryptedElement)
    {
        var keyString = Environment.GetEnvironmentVariable(EnvironmentVariableXmlEncryptor.EnvVarName);
        if (string.IsNullOrWhiteSpace(keyString))
        {
            throw new InvalidOperationException(
                $"Environment variable '{EnvironmentVariableXmlEncryptor.EnvVarName}' is required to decrypt DataProtection keys.");
        }

        var iv = Convert.FromBase64String(encryptedElement.Element("iv")?.Value ?? string.Empty);
        var ciphertext = Convert.FromBase64String(encryptedElement.Element("ciphertext")?.Value ?? string.Empty);

        using var aes = Aes.Create();
        aes.Key = EnvironmentVariableXmlEncryptor.DeriveKey(keyString);
        aes.IV = iv;

        using var decryptor = aes.CreateDecryptor();
        var plaintextBytes = decryptor.TransformFinalBlock(ciphertext, 0, ciphertext.Length);
        var plaintext = Encoding.UTF8.GetString(plaintextBytes);

        return XElement.Parse(plaintext);
    }
}
