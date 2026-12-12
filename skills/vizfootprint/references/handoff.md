# Prompt for a dashboard integration agent

> Build a dashboard assistant that can see the chart I just changed. Use the installed VizFootprint public APIs. Start with the skill index and open only the relevant topic. Show the code path from committed chart to model input, tool request, verified result and visible response.
>
> Keep stable instructions and tool schemas separate from changing data. Give the model the previous delivered exchange for follow-ups. Send a full chart description first. After a click send only a safe update against an acknowledged base when smaller. Show the two payloads side by side, their UTF-8 byte sizes and the reason for each full refresh. Reset after compaction or a permission change.
>
> Test “Which group stands out?”, then “then do that” after suggesting a historical check. Let the model choose a fresh read. Show the missing measurement if there is no comparable history. When evidence exists, plot the same metric and period for that group. Preserve the person's filters when pointing. Get approval for changes. Report what actually ran, what was simulated, and what remains unverified.
>
> Demonstrate an approved addition, a selection, a note citing that selection and a removal. Restore the ordered checkpoint, replay those steps and open the same findings as slides and a scrolling article. Show related charts together only when cited. Verify that focusing a phrase highlights just its own evidence without moving the timeline.
>
> Use small files for rendering, context, tools and tests. Run the example against an installed package. Prove a stale point cannot land and a revoked viewer gets no data. Keep keys, raw records and private app names out of the handoff.
