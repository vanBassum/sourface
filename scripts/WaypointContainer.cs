using Godot;
using System.Collections.Generic;

public class WaypointContainer
{
    private List<Waypoint> waypoints;
    private AStar3D aStar;
    private Dictionary<long, Waypoint> idToWaypoint;

    /// <summary>
    /// Creates a new WaypointContainer from a list of waypoints.
    /// It builds an A* graph connecting each waypoint with its neighbors.
    /// </summary>
    public WaypointContainer(List<Waypoint> waypoints)
    {
        this.waypoints = waypoints;
        idToWaypoint = new Dictionary<long, Waypoint>();
        aStar = new AStar3D();
        BuildGraph();
    }

    /// <summary>
    /// Populates the AStar graph with waypoints and connects neighbors.
    /// </summary>
    private void BuildGraph()
    {
        // Add every waypoint as a point in the A* graph.
        foreach (Waypoint wp in waypoints)
        {
            long id = (long)wp.GetInstanceId();
            aStar.AddPoint(id, wp.GlobalTransform.Origin);
            if (!idToWaypoint.ContainsKey(id))
            {
                idToWaypoint.Add(id, wp);
            }
        }

        // Connect each waypoint to its neighbors.
        // We assume that each waypoint’s GetNeighbors() method returns nearby waypoints.
        foreach (Waypoint wp in waypoints)
        {
            long idA = (long)wp.GetInstanceId();
            List<Waypoint> neighbors = wp.GetNeighbors();
            foreach (Waypoint neighbor in neighbors)
            {
                long idB = (long)neighbor.GetInstanceId();
                if (!aStar.ArePointsConnected(idA, idB))
                {
                    aStar.ConnectPoints(idA, idB, true);
                }
            }
        }
    }

    /// <summary>
    /// Returns the waypoint from the container that is closest to the target position.
    /// </summary>
    public Waypoint GetClosestWaypoint(Vector3 target)
    {
        Waypoint closest = null;
        float minDistance = float.MaxValue;
        foreach (Waypoint wp in waypoints)
        {
            float d = wp.GlobalTransform.Origin.DistanceTo(target);
            if (d < minDistance)
            {
                minDistance = d;
                closest = wp;
            }
        }
        return closest;
    }

    /// <summary>
    /// Returns a list of waypoints representing the path from source to destination,
    /// using Godot’s AStar3D for pathfinding.
    /// </summary>
    public List<Waypoint> GetPath(Waypoint source, Waypoint destination)
    {
        List<Waypoint> path = new List<Waypoint>();

        long sourceId = (long)source.GetInstanceId();
        long destId = (long)destination.GetInstanceId();

        if (aStar.HasPoint(sourceId) && aStar.HasPoint(destId))
        {
            // Get the path as a list of positions.
            var pointPath = aStar.GetPointPath(sourceId, destId);

            // For each position in the returned path, find the matching waypoint.
            // We use IsEqualApprox with a tolerance.
            foreach (Vector3 pos in pointPath)
            {
                foreach (var kvp in idToWaypoint)
                {
                    if (kvp.Value.GlobalTransform.Origin.IsEqualApprox(pos))
                    {
                        if (!path.Contains(kvp.Value))
                            path.Add(kvp.Value);
                        break;
                    }
                }
            }
        }
        return path;
    }
}
