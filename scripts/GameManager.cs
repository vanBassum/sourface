using Godot;
using System;
using System.Collections.Generic;

public partial class GameManager : Node
{
    [Export]
    public PackedScene CharacterScene;

    [Export]
    public float CustomerSpawnInterval = 3;

    private List<SpawnPoint> spawnPoints;
    private Timer spawnTimer;

    public override void _Ready()
    {
        GD.Print("GameManager started.");

        spawnPoints = FindAllSpawnPoints();

        if (spawnPoints.Count == 0)
        {
            GD.PushError("No spawn points found, can't spawn customers.");
            return;
        }

        // Create and start the timer
        spawnTimer = new Timer();
        AddChild(spawnTimer);
        spawnTimer.WaitTime = CustomerSpawnInterval;
        spawnTimer.OneShot = false;
        spawnTimer.Timeout += SpawnCustomer;
        spawnTimer.Start();

    }


    private void SpawnCustomer()
    {
        var rand = new RandomNumberGenerator();
        rand.Randomize();

        var spawnPoint = spawnPoints[rand.RandiRange(0, spawnPoints.Count - 1)];

        Customer customerInstance = CharacterScene.Instantiate() as Customer;

        if (customerInstance == null)
        {
            GD.PushError("Failed to instantiate Customer.");
            return;
        }

        customerInstance.GlobalTransform = spawnPoint.GlobalTransform;
        customerInstance.SpawnOrigin = spawnPoint;
        customerInstance.AllSpawnPoints = spawnPoints;

        var runtimeParent = GetNodeOrNull<Node>("../World/Runtime");
        if (runtimeParent != null)
            runtimeParent.AddChild(customerInstance);
        else
            AddChild(customerInstance);
    }


    private List<SpawnPoint> FindAllSpawnPoints()
    {
        var spawnPoints = new List<SpawnPoint>();

        // Find parent node of all spawn points
        var spawnPointsRoot = GetNodeOrNull<Node>("../World/Logic/SpawnPoints");

        if (spawnPointsRoot == null)
        {
            GD.PushError("SpawnPoints root not found!");
            return spawnPoints;
        }

        // Recursively find all SpawnPoint nodes under that
        foreach (var node in spawnPointsRoot.GetChildren())
        {
            if (node is SpawnPoint sp)
                spawnPoints.Add(sp);
        }

        if (spawnPoints.Count == 0)
        {
            GD.PushError("No spawn points found!");
            return spawnPoints;
        }
        return spawnPoints;
    }

}
