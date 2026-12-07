using System;
using System.Collections.Generic;
using System.Linq;

namespace Domain.Graph;

public static class MethodContainer
{
    // Asumimos que estas propiedades o variables estáticas existen en algún lugar 
    // (ya sea aquí o en tu clase GraphZones). Si no existen, debes declararlas.
    // public static List<NodoZona> Nodos { get; set; } = new();
    // public static List<ConexionZona> Conexiones { get; set; } = new();

    /// <summary>
    /// Calcula la ruta más corta entre dos nodos usando Dijkstra.
    /// </summary>
    public static List<ConexionZona>? CaminoMasCortoDijkstra(GraphZones graph, NodoZona origenId, NodoZona destinoId, bool porTiempo = true)
    {
        // Validaciones iniciales
        if (origenId == null || destinoId == null) return null;

        // Construimos un grafo local para evitar depender de variables estáticas sueltas
        var nodos = graph.Nodos; 
        var conexiones = graph.Conexiones;

        if (nodos == null || conexiones == null) return null;

        var dist = new Dictionary<string, double>();
        var prev = new Dictionary<string, ConexionZona?>();
        var visitados = new HashSet<string>();

        // Inicializar distancias
        foreach (var n in nodos)
        {
            dist[n.Id] = double.PositiveInfinity;
            prev[n.Id] = null;
        }

        // Verificar que el origen y destino existan en el grafo
        if (!dist.ContainsKey(origenId.Id) || !dist.ContainsKey(destinoId.Id))
            return null;

        dist[origenId.Id] = 0;
        var cola = new PriorityQueue<string, double>();
        cola.Enqueue(origenId.Id, 0);

        while (cola.Count > 0)
        {
            var actualId = cola.Dequeue();

            if (visitados.Contains(actualId)) continue;
            visitados.Add(actualId);

            if (actualId == destinoId.Id) break;

            // Buscar vecinos
            var vecinos = conexiones.Where(c => c.NodoOrigenId == actualId);
            foreach (var conexion in vecinos)
            {
                var peso = porTiempo ? conexion.TiempoEstimadoMin : conexion.DistanciaKm;
                var nuevoCosto = dist[actualId] + peso;

                if (nuevoCosto < dist[conexion.NodoDestinoId])
                {
                    dist[conexion.NodoDestinoId] = nuevoCosto;
                    prev[conexion.NodoDestinoId] = conexion;
                    cola.Enqueue(conexion.NodoDestinoId, nuevoCosto);
                }
            }
        }

        if (double.IsPositiveInfinity(dist[destinoId.Id])) return null;

        // Reconstruir camino
        var camino = new List<ConexionZona>();
        var cursor = destinoId.Id;

        while (prev[cursor] != null)
        {
            camino.Insert(0, prev[cursor]!);
            cursor = prev[cursor]!.NodoOrigenId;
        }

        return camino;
    }

    /// <summary>
    /// Devuelve hasta K caminos alternativos entre origen y destino.
    /// </summary>
    public static List<List<ConexionZona>> CaminosAlternativos(GraphZones graph, string origenId, string destinoId, int k = 3, bool porTiempo = true)
    {
        var resultados = new List<List<ConexionZona>>();

        // Validar que existan los nodos
        var nodoOrigen = graph.Nodos.FirstOrDefault(n => n.Id == origenId);
        var nodoDestino = graph.Nodos.FirstOrDefault(n => n.Id == destinoId);

        if (nodoOrigen == null || nodoDestino == null) return resultados;

        // 1. Obtener el primer camino
        var primero = CaminoMasCortoDijkstra(graph, nodoOrigen, nodoDestino, porTiempo);
        if (primero == null) return resultados;
        resultados.Add(primero);

        // 2. Generar alternativos eliminando aristas del camino original
        foreach (var arista in primero)
        {
            // Hacemos una copia temporal de las conexiones sin la arista actual
            var conexionesBackup = graph.Conexiones;
            graph.Conexiones = conexionesBackup
                .Where(c => !(c.NodoOrigenId == arista.NodoOrigenId && c.NodoDestinoId == arista.NodoDestinoId))
                .ToList();

            // Buscamos el camino alternativo
            var alterno = CaminoMasCortoDijkstra(graph, nodoOrigen, nodoDestino, porTiempo);

            if (alterno != null && !resultados.Any(r => MismoCamino(r, alterno)))
            {
                resultados.Add(alterno);
            }

            // Restauramos las conexiones originales
            graph.Conexiones = conexionesBackup;

            if (resultados.Count >= k) break;
        }

        return resultados;
    }

    private static bool MismoCamino(List<ConexionZona> a, List<ConexionZona> b)
    {
        if (a.Count != b.Count) return false;

        for (int i = 0; i < a.Count; i++)
        {
            if (a[i].NodoOrigenId != b[i].NodoOrigenId ||
                a[i].NodoDestinoId != b[i].NodoDestinoId)
                return false;
        }
        return true;
    }
}