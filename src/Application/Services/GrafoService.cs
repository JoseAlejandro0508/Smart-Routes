using System.Collections.Generic;
using System.Threading.Tasks;
using SmartRoute.Application.Interfaces;
using SmartRoute.Domain.Graph;

namespace SmartRoute.Application.Services
{
    /// <summary>
    /// Servicio que orquesta el repositorio de grafos y los algoritmos de camino.
    /// </summary>
    public class GrafoService
    {
        private readonly IGrafoZonasRepository _repo;

        public GrafoService(IGrafoZonasRepository repo)
        {
            _repo = repo;
        }

        /// <summary>
        /// Sugiere hasta K trayectos alternativos entre dos nodos del grafo.
        /// Se usa cuando una entrega no puede completarse según lo previsto.
        /// </summary>
        public async Task<List<List<ConexionZona>>> SugerirAlternativasAsync(
            string grafoId, string origenNodoId, string destinoNodoId, int k = 3)
        {
            var grafo = await _repo.ObtenerAsync(grafoId);
            if (grafo == null) return new();

            grafo.ConstruirIndice();
            return grafo.CaminosAlternativos(origenNodoId, destinoNodoId, k);
        }

        /// <summary>
        /// Calcula la distancia o tiempo mínimo entre dos nodos.
        /// </summary>
        public async Task<double?> CalcularMinimoAsync(
            string grafoId, string origenNodoId, string destinoNodoId, bool porTiempo = true)
        {
            var grafo = await _repo.ObtenerAsync(grafoId);
            if (grafo == null) return null;

            grafo.ConstruirIndice();
            var camino = grafo.CaminoMasCorto(origenNodoId, destinoNodoId, porTiempo);
            if (camino == null) return null;

            double total = 0;
            foreach (var c in camino)
                total += porTiempo ? c.TiempoEstimadoMin : c.DistanciaKm;
            return total;
        }

        /// <summary>Lista todos los grafos disponibles.</summary>
        public Task<List<GrafoZonas>> ListarGrafosAsync() => _repo.ListarAsync();
    }
}