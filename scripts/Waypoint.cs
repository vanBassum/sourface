using Godot;
using System.Collections.Generic;

[Tool]
public partial class Waypoint : Node3D
{
    [Export]
    public float Reach = 1.8f;


    public List<Waypoint> GetNeighbors()
    {
        var neighbors = new List<Waypoint>();

        Node parent = GetParent();
        if (parent == null)
        {
            GD.Print("[DEBUG] Waypoint has no parent, cannot determine neighbors.");
            return neighbors;
        }

        foreach (Node node in parent.GetChildren())
        {
            if (node is Waypoint wp && wp != this)
            {
                float distance = GlobalTransform.Origin.DistanceTo(wp.GlobalTransform.Origin);
                if (distance <= Reach)
                {
                    neighbors.Add(wp);
                }
            }
        }
        return neighbors;
    }
}
