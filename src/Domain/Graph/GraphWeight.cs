namespace Smart_Routes.Domain.Graph;

/// <summary>Metric used as the weight of the connections of the zone graph.</summary>
public enum GraphWeight
{
    /// <summary>The weight of a connection is its distance in meters.</summary>
    Distance,

    /// <summary>The weight of a connection is its travel time in seconds.</summary>
    Duration
}
