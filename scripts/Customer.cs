using Godot;
using System;
using System.Collections.Generic;



public partial class Customer : CharacterBody3D
{
    private const float Speed = 2.5f;
    private CustomerState currentState;

    // Set externally during spawn
    public SpawnPoint SpawnOrigin { get; set; }
    public List<SpawnPoint> AllSpawnPoints { get; set; }
    public WaypointContainer waypoints;


    public override void _Ready()
    {
        Node root = Engine.IsEditorHint() ? GetTree().EditedSceneRoot : GetTree().Root;
        waypoints = new ( NodeHelper.FindNodesRecurively<Waypoint>(root));

        // Start by moving to the closest waypoint
        ChangeState(new Customer_MoveToClosestWaypointState());
    }

    public override void _PhysicsProcess(double delta)
    {
        currentState?.PhysicsProcess(this, delta);
    }

    public void ChangeState(CustomerState newState)
    {
        currentState = newState;
        currentState.Enter(this);
    }

    public bool StepTowards(Vector3 target, double delta)
    {
        var dir = target - GlobalTransform.Origin;
        dir.Y = 0;
        if (dir.Length() < 0.1f)
        {
            Velocity = Vector3.Zero;
            return true;
        }
        dir = dir.Normalized();
        Velocity = dir * Speed;
        MoveAndSlide();
        return false;
    }

    public Vector3 GetStallPosition()
    {
        return new Vector3(0, 0, 0); // todo, replace with stall
    }
       
    // Returns a random exit spawn point.
    public SpawnPoint GetRandomExit()
    {
        if (AllSpawnPoints == null || AllSpawnPoints.Count <= 1)
            return SpawnOrigin;

        var candidates = new List<SpawnPoint>(AllSpawnPoints);
        candidates.Remove(SpawnOrigin);

        var rand = new RandomNumberGenerator();
        rand.Randomize();
        return candidates[rand.RandiRange(0, candidates.Count - 1)];
    }

}

public abstract class CustomerState
{
    public virtual void Enter(Customer customer) { }
    public virtual void PhysicsProcess(Customer customer, double delta) { }
}


public class Customer_IdleState : CustomerState
{
    private Vector3 target;

    public override void Enter(Customer customer)
    {

    }

    public override void PhysicsProcess(Customer customer, double delta)
    {

    }
}


public class Customer_MoveToClosestWaypointState : CustomerState
{
    private Waypoint targetWaypoint;

    public override void Enter(Customer customer)
    {
        targetWaypoint = customer.waypoints.GetClosestWaypoint(customer.GlobalTransform.Origin);
    }

    public override void PhysicsProcess(Customer customer, double delta)
    {
        if(targetWaypoint == null)
            return;

        if (customer.StepTowards(targetWaypoint.GlobalTransform.Origin , delta))
            customer.ChangeState(new Customer_MoveToStallWaypointState());  
    }
}

public class Customer_MoveToStallWaypointState : CustomerState
{   
    int routeStep = 0;
    private List<Waypoint> route;

    public override void Enter(Customer customer)
    {
        Waypoint firstWayPoint = customer.waypoints.GetClosestWaypoint(customer.GlobalTransform.Origin);
        Waypoint lastWayPoint = customer.waypoints.GetClosestWaypoint(customer.GetStallPosition());
        route = customer.waypoints.GetPath(firstWayPoint, lastWayPoint);
    }

    public override void PhysicsProcess(Customer customer, double delta)
    {
        if(routeStep >= route.Count)
        {
            customer.ChangeState(new Customer_WaitForDrinkState());
            return;
        }

        Waypoint step = route[routeStep];

        if (customer.StepTowards(step.GlobalTransform.Origin, delta))
        {
            routeStep++;
        }
    }
}


public class Customer_WaitForDrinkState : CustomerState
{
    private double timer = 2.0; // Wait for 2 seconds

    public override void PhysicsProcess(Customer customer, double delta)
    {
        timer -= delta;
        if (timer <= 0)
        {
            customer.ChangeState(new Customer_MoveToExitWaypointState());
        }
    }
}


public class Customer_MoveToExitWaypointState : CustomerState
{
    int routeStep = 0;
    private List<Waypoint> route;

    public override void Enter(Customer customer)
    {
        SpawnPoint target = customer.GetRandomExit();
        Waypoint firstWayPoint = customer.waypoints.GetClosestWaypoint(customer.GlobalTransform.Origin);
        Waypoint lastWayPoint = customer.waypoints.GetClosestWaypoint(target.GlobalTransform.Origin);
        route = customer.waypoints.GetPath(firstWayPoint, lastWayPoint);
    }

    public override void PhysicsProcess(Customer customer, double delta)
    {
        if(routeStep >= route.Count)
        {
            GD.Print("Customer: Exited");
            customer.QueueFree();
            return;
        }

        Waypoint step = route[routeStep];

        if (customer.StepTowards(step.GlobalTransform.Origin, delta))
        {
            routeStep++;
        }
    }
}

