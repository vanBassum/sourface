using Godot;
using System.Collections.Generic;

[Tool]
public partial class WaypointsDebugDrawer : Node3D
{
    // Mesh instance and ImmediateMesh used for drawing the lines.
    private MeshInstance3D _lineMeshInstance;
    private ImmediateMesh _lineMesh;

    public override void _Ready()
    {
        GD.Print($"[DEBUG] WaypointsDebugDrawer '{Name}' _Ready() called. Editor hint? {Engine.IsEditorHint()}");

        // Only run in editor mode.
        if (!Engine.IsEditorHint())
            return;

        // Create a child MeshInstance3D for drawing lines.
        _lineMeshInstance = new MeshInstance3D { Name = "WaypointsLineMesh" };
        AddChild(_lineMeshInstance);

        // Create an ImmediateMesh and assign it to the MeshInstance3D.
        _lineMesh = new ImmediateMesh();
        _lineMeshInstance.Mesh = _lineMesh;

        GD.Print($"[DEBUG] WaypointsDebugDrawer '{Name}' setup complete.");
    }

    public override void _Process(double delta)
    {
        // Only run in the editor.
        if (!Engine.IsEditorHint())
            return;

        DrawWaypointLines();
    }

    private void DrawWaypointLines()
    {
        // Find all Waypoints in the edited scene.
        var _wayPoints = FindAllWaypoints();

        if (_wayPoints.Count == 0){
            GD.Print($"[DEBUG] No waypoints found!");
            return;
        }

        // Clear any previous drawing.
        _lineMesh.ClearSurfaces();

        // Create a bright, unshaded material for clarity.
        var mat = new StandardMaterial3D
        {
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
            AlbedoColor = new Color(1, 0, 0) // Red
        };

        // Begin drawing lines using the material.
        _lineMesh.SurfaceBegin(Mesh.PrimitiveType.Lines, mat);

        // Loop over each waypoint and get its neighbors.
        foreach (var waypoint in _wayPoints)
        {
            var neighbors = waypoint.GetNeighbors();
            GD.Print($"[DEBUG] Waypoint '{waypoint.Name}' has {neighbors.Count} neighbor(s).");
            foreach (var neighbor in neighbors)
            {
                // Draw a line between the two waypoints in global space.
                _lineMesh.SurfaceAddVertex(waypoint.GlobalTransform.Origin);
                _lineMesh.SurfaceAddVertex(neighbor.GlobalTransform.Origin);
                GD.Print($"[DEBUG] Drawing line '{waypoint.Name}' → '{neighbor.Name}'.");
            }
        }

        _lineMesh.SurfaceEnd();
    }

    private List<Waypoint> FindAllWaypoints()
    {
        var waypoints = new List<Waypoint>();

        // In the editor, use the edited scene root instead of the entire tree root.
        Node root = Engine.IsEditorHint() ? GetTree().EditedSceneRoot : GetTree().Root;

        if (root == null)
        {
            GD.Print("[DEBUG] No scene root found.");
            return waypoints;
        }

        AddWaypointsRecursively(root, waypoints);
        return waypoints;
    }

    private void AddWaypointsRecursively(Node node, List<Waypoint> list)
    {
        if (node is Waypoint wp)
        {
            list.Add(wp);
        }


        foreach (Node child in node.GetChildren())
        {
            AddWaypointsRecursively(child, list);
        }
    }
}
