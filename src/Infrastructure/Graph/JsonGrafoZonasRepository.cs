using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;
using Smart_Routes.Application.DTOs;
using Smart_Routes.Application.Interfaces;
using Smart_Routes.Domain.Graph;

namespace SmartRoute.Infrastructure.Graph;


    /// <summary>
    /// Persistencia del grafo en archivos JSON.
    /// Modelo independiente del esquema relacional (requisito del enunciado).
    /// </summary>
    public class JsonGrafoZonasRepository : IGrafoZonasRepository
    {
     
        private readonly string _rutaBase;
     
        private readonly JsonSerializerOptions _opciones = new()
        {
     
            WriteIndented = true,
     
            PropertyNameCaseInsensitive = true
     
        };

        public JsonGrafoZonasRepository(string rutaBase)
        {
     
            _rutaBase = rutaBase;
     
            Directory.CreateDirectory(_rutaBase);
     
        }

        private string RutaArchivo(string grafoId) =>
            Path.Combine(_rutaBase, $"{grafoId}.json");

        public async Task<GrafoZonas?> ObtenerAsync(string grafoId)
        {
     
            var ruta = RutaArchivo(grafoId);
     
            if (!File.Exists(ruta)) return null;

     
            var json = await File.ReadAllTextAsync(ruta);
     
            var dto = JsonSerializer.Deserialize<GrafoZonasDto>(json, _opciones);
     
            if (dto == null) return null;

     
            var grafo = dto.ToDomain();
     
            grafo.ConstruirIndice();
     
            return grafo;
        }

        public async Task GuardarAsync(GrafoZonas grafo)
        {
     
            var dto = GrafoZonasDto.FromDomain(grafo);
     
            var json = JsonSerializer.Serialize(dto, _opciones);
     
            await File.WriteAllTextAsync(RutaArchivo(grafo.Id), json);
     
        }

        public async Task<List<GrafoZonas>> ListarAsync()
        {
     
            var resultado = new List<GrafoZonas>();
     
            if (!Directory.Exists(_rutaBase)) return resultado;

            foreach (var archivo in Directory.GetFiles(_rutaBase, "*.json"))
            {
     
                var json = await File.ReadAllTextAsync(archivo);
     
                var dto = JsonSerializer.Deserialize<GrafoZonasDto>(json, _opciones);
     
                if (dto == null) continue;

                var grafo = dto.ToDomain();
     
                grafo.ConstruirIndice();
     
                resultado.Add(grafo);
     
            }
     
            return resultado;
     
        }
    }
