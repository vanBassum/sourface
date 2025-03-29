using Godot;
using System;
using System.Collections.Generic;

public partial class Customer : CharacterBody3D
{
    private const float Speed = 2.5f;
    private Vector3 _targetPosition;
    private CustomerState currentState;

    // Set externally during spawn
    public SpawnPoint SpawnOrigin { get; set; }
    public List<SpawnPoint> AllSpawnPoints { get; set; }

    public override void _Ready()
    {
        ChangeState(new Customer_IdleState());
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

    public void SetTarget(Vector3 pos)
    {
        _targetPosition = pos;
    }

    public bool MoveTowardsTarget(double delta)
    {
        var dir = _targetPosition - GlobalTransform.Origin;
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
        // TODO: Replace with real stall logic
        return new Vector3(0, 0, 0);
    }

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
    public override void Enter(Customer customer)
    {
        GD.Print("Customer: Idle → MoveToStall");
        customer.ChangeState(new Customer_MoveToStallState());
    }
}

public class Customer_MoveToStallState : CustomerState
{
    private Vector3 target;

    public override void Enter(Customer customer)
    {
        target = customer.GetStallPosition(); // Implement this in Customer.cs
        customer.SetTarget(target);
    }

    public override void PhysicsProcess(Customer customer, double delta)
    {
        if (customer.MoveTowardsTarget(delta))
        {
            customer.ChangeState(new Customer_WaitForDrinkState());
        }
    }
}

public class Customer_WaitForDrinkState : CustomerState
{
    private double timer = 2.0;

    public override void PhysicsProcess(Customer customer, double delta)
    {
        timer -= delta;
        if (timer <= 0)
        {
            customer.ChangeState(new Customer_MoveToExitState());
        }
    }
}

public class Customer_MoveToExitState : CustomerState
{
    private Vector3 target;

    public override void Enter(Customer customer)
    {
        target = customer.GetRandomExit().GlobalTransform.Origin; // Random spawn point
        customer.SetTarget(target);
    }

    public override void PhysicsProcess(Customer customer, double delta)
    {
        if (customer.MoveTowardsTarget(delta))
        {
            GD.Print("Customer: Exited");
            customer.QueueFree();
        }
    }
}



