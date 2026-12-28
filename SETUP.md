# Set up a Tracer copy

Tracer opens on sample data and needs no setup. See README.md for how to run it.

## Connect a Pigment app (optional)

1. Publish the folder as a Claude artifact.
2. In claude.ai, open **Customize, Connectors** and connect your own Pigment workspace.
3. Put the connector's exact name in `engagement/tracer.config.js`.
4. Open **More, Settings** in Tracer and select **Run the checks**.

Tracer only reads. It uses each person's own Pigment login, so nobody sees more than Pigment already lets them see.
