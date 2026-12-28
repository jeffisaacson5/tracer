# Tracer

Visual tools for explaining and planning FP&A models, from the source system through the warehouse to the planning layer.

Finance teams get a number on a board and ask where it came from. Tracer answers by drawing the model, playing its formulas step by step, and following one figure from the ledger to the report.

![Blockflow: a planning model drawn as a data-flow map](docs/blockflow.jpg)

## What's inside

| Tool | What it does |
| :- | :- |
| **Blockflow** | Draws a planning model as a data-flow map, from concept level down to every block |
| **Formula Lens** | Plays a formula one step at a time and shows how each part reshapes the data |
| **Blueline** | Presents a model as a set of drawings, from sources to decisions |
| **Data underlayer** | Explains the warehouse side for finance people: load, staging, marts, planning import |
| **Data flow in 3D** | Follows sample deals from the CRM to a board |
| **Build Studio** | Lays out a build plan: who builds which block, in what order |
| **Spec to build** | Traces each requirement to the blocks that meet it |

## Run it

It's plain HTML, CSS and JavaScript, with no build step.

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://localhost:8000. An internet connection is needed for the charting, 3D and font libraries, which load from public CDNs.

## Data

Everything shown is sample data: Workforce Planning, Lumina and dbt Labs' Jaffle Shop demo. Live reads and "Ask Claude" work only when Tracer is published as a Claude artifact with a Pigment connector.

## Notes

Tracer is an independent project. It is not affiliated with or endorsed by Pigment, Snowflake, dbt Labs or Anthropic. Product names belong to their owners.
