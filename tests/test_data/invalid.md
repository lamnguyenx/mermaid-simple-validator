# Broken Diagrams

A valid block first:

```mermaid
flowchart TD
    A --> B
```

Now an invalid one with `->`:

```mermaid
flowchart LR
    X -> Y
```

Another invalid block — missing connector:

```mermaid
flowchart TD
    A --> B
    C - D
```
