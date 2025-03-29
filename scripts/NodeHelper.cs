using Godot;
using System.Collections.Generic;

public static class NodeHelper
{

    public static List<T> FindNodesRecurively<T>(Node node)
    {
        List<T> list = new ();

        if (node is T item)
            list.Add(item);

        foreach (Node child in node.GetChildren())
            list.AddRange(FindNodesRecurively<T>(child));

        return list;
    }

}
